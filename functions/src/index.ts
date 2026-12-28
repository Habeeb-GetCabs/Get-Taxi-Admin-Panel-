import { createHash, randomBytes, randomInt, pbkdf2Sync, timingSafeEqual } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

initializeApp();
const db = getFirestore();
const auth = getAuth();
const REGION = "asia-south1";

type CallableData = Record<string, unknown>;
type TripStatus = "OPEN" | "CLAIMED" | "ARRIVED" | "STARTED" | "COMPLETED" | "CANCELLED";

const clean = (value: unknown, max = 300): string =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const fail = (code: ConstructorParameters<typeof HttpsError>[0], message: string): never => {
  throw new HttpsError(code, message);
};

const sha256 = (value: string): string =>
  createHash("sha256").update(value, "utf8").digest("hex");

const makeOtp = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");
const makeSalt = (): string => randomBytes(16).toString("hex");
const hashOtp = (value: string, salt: string): string => pbkdf2Sync(value, salt, 120_000, 32, "sha256").toString("hex");
const secureHashMatches = (value: string, salt: string, expected: string): boolean => {
  if (!salt || !/^[a-f0-9]{64}$/i.test(expected)) return false;
  const actual = Buffer.from(hashOtp(value, salt), "hex");
  const stored = Buffer.from(expected, "hex");
  return actual.length === stored.length && timingSafeEqual(actual, stored);
};


async function issueUniqueActivationCode(
  tx: Transaction,
  driverUid: string,
  previousReservationId: string
): Promise<{ code: string; salt: string; hash: string; reservationId: string }> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = makeOtp();
    const reservationId = sha256(code);
    const reservationRef = db.collection("activationCodeReservations").doc(reservationId);
    const existing = await tx.get(reservationRef);
    if (existing.exists) continue;
    const salt = makeSalt();
    tx.create(reservationRef, {
      driverUid,
      createdAt: FieldValue.serverTimestamp()
    });
    if (previousReservationId) {
      tx.delete(db.collection("activationCodeReservations").doc(previousReservationId));
    }
    return { code, salt, hash: hashOtp(code, salt), reservationId };
  }
  return fail("resource-exhausted", "Unable to issue a unique activation code. Retry the operation.");
}

function requireAdmin(request: { auth?: { uid: string; token: Record<string, unknown> } }): string {
  if (!request.auth || request.auth.token.role !== "admin") {
    return fail("permission-denied", "Administrator access is required.");
  }
  return request.auth.uid;
}

function requireDriver(request: { auth?: { uid: string; token: Record<string, unknown> } }): string {
  if (!request.auth || request.auth.token.role !== "driver") {
    return fail("permission-denied", "An authenticated driver session is required.");
  }
  return request.auth.uid;
}

function requireObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return fail("invalid-argument", label + " must be an object.");
  }
  return value as Record<string, unknown>;
}

function requireMoney(value: unknown, label: string): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) {
    return fail("invalid-argument", label + " must be a valid non-negative amount.");
  }
  return Math.round(amount * 100) / 100;
}

function requireDistanceTariff(value: unknown): { baseFare: number; perKm: number; waitingPerMinute: number; minimumFare: number } {
  const config = requireObject(value, "tariff_config");
  if (clean(config.mode, 32) !== "distance") {
    return fail("invalid-argument", "Only the distance tariff mode is currently supported by the driver meter.");
  }
  if (config.currency !== undefined && clean(config.currency, 8).toUpperCase() !== "INR") {
    return fail("invalid-argument", "Trip tariff currency must be INR.");
  }
  const read = (key: string, required: boolean): number => {
    const raw = config[key];
    if (raw === undefined && !required) return 0;
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0 || raw > 1_000_000) {
      return fail("invalid-argument", "Trip tariff " + key + " must be a non-negative INR number.");
    }
    return raw;
  };
  return {
    baseFare: read("baseFare", true),
    perKm: read("perKm", true),
    waitingPerMinute: read("waitingPerMinute", false),
    minimumFare: read("minimumFare", false)
  };
}

function calculateDistanceFare(
  tariff: { baseFare: number; perKm: number; waitingPerMinute: number; minimumFare: number },
  distanceMeters: number,
  waitingSeconds: number
): number {
  const distanceFare = tariff.baseFare + (distanceMeters / 1000) * tariff.perKm;
  const waitingFare = (waitingSeconds / 60) * tariff.waitingPerMinute;
  return Math.round(Math.max(tariff.minimumFare, distanceFare + waitingFare) * 100) / 100;
}

function audit(actorUid: string, action: string, tripId?: string, driverUid?: string) {
  return db.collection("auditEvents").add({
    actorUid, action, tripId: tripId ?? null, driverUid: driverUid ?? null,
    createdAt: FieldValue.serverTimestamp()
  });
}

/**
 * Public signup creates only a pending driver profile. It cannot approve or activate.
 * The driver's Firebase Auth identity is provisioned only after activation.
 */
export const registerDriver = onCall({ region: REGION, maxInstances: 20 }, async (request) => {
  const data = requireObject(request.data, "Registration");
  const mobile = clean(data.mobile, 10).replace(/\D/g, "");
  const name = clean(data.name, 80);
  const vehicleType = clean(data.vehicleType, 32);
  const vehicleNumber = clean(data.vehicleNumber, 24).toUpperCase();
  const approxLocation = clean(data.approxLocation, 80);

  if (!/^\d{10}$/.test(mobile)) return fail("invalid-argument", "Enter a valid 10-digit mobile number.");
  if (name.length < 2 || vehicleNumber.length < 4 || !vehicleType) {
    return fail("invalid-argument", "Name, vehicle type and vehicle number are required.");
  }

  const ref = db.collection("drivers").doc(mobile);
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) fail("already-exists", "A driver account already exists for this mobile number.");
    tx.create(ref, {
      name, mobile, vehicleType, vehicleNumber,
      status: "pending", isActivated: false, isOnline: false,
      lat: 0, lng: 0, approxLocation,
      createdAt: FieldValue.serverTimestamp(),
      lastLocationUpdate: FieldValue.serverTimestamp()
    });
  });
  return { success: true, status: "pending" };
});

/**
 * Driver sign-in exchanges the Admin-issued six digit code for a Firebase custom token.
 * The salted hash remains private until Admin rotates the code; legacy plaintext fields are migrated on first successful use.
 */
export const activateDriver = onCall({ region: REGION, maxInstances: 20 }, async (request) => {
  const data = requireObject(request.data, "Activation");
  const mobile = clean(data.mobile, 10).replace(/\D/g, "");
  const code = clean(data.activationCode, 6).replace(/\D/g, "");
  if (!/^\d{10}$/.test(mobile) || !/^\d{6}$/.test(code)) {
    return fail("invalid-argument", "Enter your registered mobile number and six-digit activation code.");
  }

  const driverRef = db.collection("drivers").doc(mobile);
  const driverSecretRef = db.collection("driverSecrets").doc(mobile);
  const attemptRef = db.collection("activationAttempts").doc(mobile);
  const now = Date.now();

  const activation = await db.runTransaction(async (tx) => {
    const [driverSnap, attemptSnap, secretSnap] = await Promise.all([tx.get(driverRef), tx.get(attemptRef), tx.get(driverSecretRef)]);
    if (!driverSnap.exists) return { error: "not-found" as const };
    const driver = driverSnap.data()!;
    if (driver.status === "pending") return { error: "pending" as const };
    if (driver.status === "suspended") return { error: "suspended" as const };
    if (driver.status !== "approved") return { error: "invalid" as const };

    const attempt = attemptSnap.data();
    const lockedUntil = Number(attempt?.lockedUntil ?? 0);
    if (lockedUntil > now) return { error: "locked" as const };

    const secret = secretSnap.data() ?? {};
    const storedHash = clean(secret.activationCodeHash, 64);
    const salt = clean(secret.activationCodeSalt, 64);
    const legacyCode = clean(driver.activationCode, 6);
    const valid = storedHash && salt
      ? secureHashMatches(code, salt, storedHash)
      : legacyCode.length === 6 && legacyCode === code;

    if (!valid) {
      const windowStart = Number(attempt?.windowStart ?? now);
      const count = windowStart + 15 * 60_000 < now ? 1 : Number(attempt?.count ?? 0) + 1;
      tx.set(attemptRef, {
        count, windowStart: windowStart + 15 * 60_000 < now ? now : windowStart,
        lockedUntil: count >= 8 ? now + 15 * 60_000 : 0
      });
      return { error: count >= 8 ? "locked" as const : "invalid" as const };
    }

    const legacyNeedsHash = !storedHash && legacyCode.length === 6 && legacyCode === code;
    const legacySalt = legacyNeedsHash ? makeSalt() : "";
    if (legacyNeedsHash) {
      tx.set(driverSecretRef, {
        activationCodeHash: hashOtp(code, legacySalt),
        activationCodeSalt: legacySalt,
        activationCodeReservationId: "",
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    tx.update(driverRef, {
      isActivated: true,
      ...(legacyNeedsHash ? { activationCode: FieldValue.delete() } : {}),
      activatedAt: FieldValue.serverTimestamp()
    });
    tx.delete(attemptRef);
    return { error: null };
  });

  if (activation.error === "pending") return fail("failed-precondition", "Your application is awaiting admin approval.");
  if (activation.error === "suspended") return fail("permission-denied", "Your driver account is suspended.");
  if (activation.error === "not-found") return fail("not-found", "No driver account was found for this mobile number.");
  if (activation.error === "locked") return fail("resource-exhausted", "Too many attempts. Please try again after 15 minutes.");
  if (activation.error) return fail("unauthenticated", "Invalid activation code.");

  const customToken = await auth.createCustomToken(mobile, { role: "driver" });
  return { customToken };
});

/** Admin-only trip creation. OTP hash lives in a private collection, never in client-readable trip data. */
export const createTrip = onCall({ region: REGION, maxInstances: 30 }, async (request) => {
  const adminUid = requireAdmin(request);
  const data = requireObject(request.data, "Trip");
  const customerName = clean(data.customerName, 100);
  const customerPhone = clean(data.customerPhone, 20);
  const pickupAddress = clean(data.pickupAddress, 300);
  const dropAddress = clean(data.dropAddress, 300);
  const vehicleType = clean(data.vehicleType, 32);
  const zone = clean(data.zone, 80);
  const tariffConfig = requireObject(data.tariff_config, "tariff_config");
  if (Object.keys(tariffConfig).length === 0) return fail("invalid-argument", "A non-empty per-trip tariff_config is required.");
  requireDistanceTariff(tariffConfig);
  if (!customerName || !/^\+?[0-9 ()-]{7,20}$/.test(customerPhone) || !pickupAddress || !dropAddress || !vehicleType || !zone) {
    return fail("invalid-argument", "Customer, route and vehicle details are required.");
  }
  const fare = requireMoney(data.fare, "fare");
  if (fare <= 0) return fail("invalid-argument", "The initial trip fare must be greater than zero.");
  const otp = makeOtp();
  const otpSalt = makeSalt();
  const tripRef = db.collection("trips").doc();
  const tripSecretRef = db.collection("tripSecrets").doc(tripRef.id);

  await db.runTransaction(async (tx) => {
    tx.create(tripRef, {
      schemaVersion: 2, status: "OPEN",
      customer_name: customerName, customer_phone: customerPhone,
      pickup_address: pickupAddress, drop_address: dropAddress,
      zone, vehicle_type: vehicleType, fare,
      tariff_config: tariffConfig,
      driver_uid: null, driver_mobile: "", driver_name: "",
      rejected_by: [],
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
      created_by: adminUid
    });
    tx.create(tripSecretRef, {
      trip_access_otp_hash: hashOtp(otp, otpSalt),
      trip_access_otp_salt: otpSalt,
      created_at: FieldValue.serverTimestamp(),
      created_by: adminUid
    });
  });
  await audit(adminUid, "TRIP_CREATED", tripRef.id);
  return { tripId: tripRef.id, tripAccessOtp: otp };
});

/** First eligible driver with the correct OTP wins. The entire claim is server-atomic. */
export const claimTrip = onCall({ region: REGION, maxInstances: 50 }, async (request) => {
  const driverUid = requireDriver(request);
  const data = requireObject(request.data, "Claim");
  const tripId = clean(data.tripId, 128);
  const otp = clean(data.tripAccessOtp, 6).replace(/\D/g, "");
  if (!tripId || !/^\d{6}$/.test(otp)) return fail("invalid-argument", "Trip ID and six-digit trip access OTP are required.");

  const driverRef = db.collection("drivers").doc(driverUid);
  const tripRef = db.collection("trips").doc(tripId);
  const secretRef = db.collection("tripSecrets").doc(tripId);
  const attemptRef = db.collection("tripClaimAttempts").doc(sha256(tripId + ":" + driverUid));

  const claimResult = await db.runTransaction(async (tx) => {
    const [driverSnap, tripSnap, secretSnap, attemptSnap] = await Promise.all([
      tx.get(driverRef), tx.get(tripRef), tx.get(secretRef), tx.get(attemptRef)
    ]);
    if (!driverSnap.exists) fail("permission-denied", "Driver profile not found.");
    const driver = driverSnap.data()!;
    if (driver.status !== "approved" || driver.isActivated !== true || driver.isOnline !== true) {
      fail("permission-denied", "Only approved, activated and online drivers can claim trips.");
    }
    if (!tripSnap.exists || tripSnap.get("status") !== "OPEN") {
      fail("aborted", "This trip is no longer available.");
    }
    const attempt = attemptSnap.data();
    if (Number(attempt?.lockedUntil ?? 0) > Date.now()) return { error: "locked" as const };
    const secretSalt = clean(secretSnap.get("trip_access_otp_salt"), 64);
    const secretHash = clean(secretSnap.get("trip_access_otp_hash"), 64);
    if (!secretSnap.exists || !secureHashMatches(otp, secretSalt, secretHash)) {
      const start = Number(attempt?.windowStart ?? Date.now());
      const count = start + 5 * 60_000 < Date.now() ? 1 : Number(attempt?.count ?? 0) + 1;
      tx.set(attemptRef, { count, windowStart: start + 5 * 60_000 < Date.now() ? Date.now() : start, lockedUntil: count >= 8 ? Date.now() + 5 * 60_000 : 0 });
      return { error: count >= 8 ? "locked" as const : "invalid" as const };
    }
    const trip = tripSnap.data()!;
    if (String(trip.zone ?? "").toLowerCase() !== String(driver.approxLocation ?? "").toLowerCase()) {
      fail("permission-denied", "This trip is outside your active service zone.");
    }
    if (String(trip.vehicle_type ?? "").toLowerCase() !== String(driver.vehicleType ?? "").toLowerCase()) {
      fail("failed-precondition", "This trip requires a different vehicle type.");
    }
    tx.update(tripRef, {
      status: "CLAIMED",
      driver_uid: driverUid,
      driver_mobile: driver.mobile ?? driverUid,
      driver_name: driver.name ?? "",
      claimed_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp()
    });
    tx.delete(secretRef);
    tx.delete(attemptRef);
    return { error: null };
  });
  if (claimResult.error === "locked") return fail("resource-exhausted", "Too many OTP attempts. Try again in five minutes.");
  if (claimResult.error) return fail("permission-denied", "Invalid trip access OTP.");
  await audit(driverUid, "TRIP_CLAIMED", tripId, driverUid);
  return { success: true, status: "CLAIMED" };
});

/** Driver lifecycle updates are constrained to the exact next state. */
export const advanceTrip = onCall({ region: REGION, maxInstances: 50 }, async (request) => {
  const driverUid = requireDriver(request);
  const data = requireObject(request.data, "Trip transition");
  const tripId = clean(data.tripId, 128);
  const nextStatus = clean(data.nextStatus, 16) as TripStatus;
  const transitions: Record<string, TripStatus> = {
    CLAIMED: "ARRIVED", ARRIVED: "STARTED", STARTED: "COMPLETED"
  };
  if (!tripId || !Object.values(transitions).includes(nextStatus)) {
    return fail("invalid-argument", "A valid trip ID and next lifecycle status are required.");
  }
  const tripRef = db.collection("trips").doc(tripId);
  const driverRef = db.collection("drivers").doc(driverUid);
  await db.runTransaction(async (tx) => {
    const [driverSnap, snap] = await Promise.all([tx.get(driverRef), tx.get(tripRef)]);
    if (!driverSnap.exists || driverSnap.get("status") !== "approved" || driverSnap.get("isActivated") !== true) {
      fail("permission-denied", "An approved, activated driver session is required.");
    }
    if (!snap.exists || snap.get("driver_uid") !== driverUid) fail("permission-denied", "This trip does not belong to this driver.");
    const current = String(snap.get("status"));
    if (transitions[current] !== nextStatus) fail("failed-precondition", "Invalid trip status transition.");
    const patch: Record<string, unknown> = { status: nextStatus, updated_at: FieldValue.serverTimestamp() };
    if (nextStatus === "ARRIVED") patch.arrived_at = FieldValue.serverTimestamp();
    if (nextStatus === "STARTED") patch.started_at = FieldValue.serverTimestamp();
    if (nextStatus === "COMPLETED") patch.completed_at = FieldValue.serverTimestamp();
    if (nextStatus === "COMPLETED") {
      if (data.finalFare === undefined) fail("invalid-argument", "A final metered fare is required to complete this trip.");
      const finalFare = requireMoney(data.finalFare, "finalFare");
      const tariff = requireDistanceTariff(snap.get("tariff_config"));
      const evidence = requireObject(data.meterEvidence, "meterEvidence");
      const distanceMeters = evidence.distanceMeters;
      const waitingSeconds = evidence.waitingSeconds;
      const acceptedPoints = evidence.acceptedPoints;
      if (typeof distanceMeters !== "number" || !Number.isFinite(distanceMeters) || distanceMeters < 0 || distanceMeters > 1_000_000_000 ||
          typeof waitingSeconds !== "number" || !Number.isSafeInteger(waitingSeconds) || waitingSeconds < 0 || waitingSeconds > 2_592_000 ||
          typeof acceptedPoints !== "number" || !Number.isSafeInteger(acceptedPoints) || acceptedPoints < 1 || acceptedPoints > 2_000_000) {
        fail("invalid-argument", "Trip meter evidence is missing or outside supported limits.");
      }
      const validatedDistanceMeters = distanceMeters as number;
      const validatedWaitingSeconds = waitingSeconds as number;
      const validatedAcceptedPoints = acceptedPoints as number;
      const serverCalculatedFare = calculateDistanceFare(tariff, validatedDistanceMeters, validatedWaitingSeconds);
      if (Math.abs(serverCalculatedFare - finalFare) > 0.01) {
        fail("failed-precondition", "Submitted fare does not match the server recalculation from the reported meter totals.");
      }
      patch.final_fare = serverCalculatedFare;
      patch.meter_evidence = {
        distance_meters: validatedDistanceMeters,
        waiting_seconds: validatedWaitingSeconds,
        accepted_points: validatedAcceptedPoints,
        driver_submitted_fare: finalFare,
        server_recalculated_fare: serverCalculatedFare,
        verification: "server_recalculated_from_driver_reported_totals",
        recorded_at: FieldValue.serverTimestamp()
      };
    }
    tx.update(tripRef, patch);
  });
  await audit(driverUid, "TRIP_" + nextStatus, tripId, driverUid);
  return { success: true, status: nextStatus };
});


/** Driver rejection is recorded by trusted code; drivers cannot mutate trip documents directly. */
export const rejectTrip = onCall({ region: REGION, maxInstances: 50 }, async (request) => {
  const driverUid = requireDriver(request);
  const data = requireObject(request.data, "Trip rejection");
  const tripId = clean(data.tripId, 128);
  if (!tripId) return fail("invalid-argument", "Trip ID is required.");
  const driverRef = db.collection("drivers").doc(driverUid);
  const tripRef = db.collection("trips").doc(tripId);
  await db.runTransaction(async (tx) => {
    const [driverSnap, tripSnap] = await Promise.all([tx.get(driverRef), tx.get(tripRef)]);
    if (!driverSnap.exists || driverSnap.get("status") !== "approved" || driverSnap.get("isActivated") !== true || driverSnap.get("isOnline") !== true) {
      fail("permission-denied", "An approved, activated and online driver session is required.");
    }
    if (!tripSnap.exists || tripSnap.get("status") !== "OPEN") {
      fail("failed-precondition", "This trip is no longer open.");
    }
    const trip = tripSnap.data()!;
    if (String(trip.zone ?? "").toLowerCase() !== String(driverSnap.get("approxLocation") ?? "").toLowerCase() ||
        String(trip.vehicle_type ?? "").toLowerCase() !== String(driverSnap.get("vehicleType") ?? "").toLowerCase()) {
      fail("permission-denied", "This trip is outside your eligible zone or vehicle type.");
    }
    tx.update(tripRef, { rejected_by: FieldValue.arrayUnion(driverUid), updated_at: FieldValue.serverTimestamp() });
  });
  await audit(driverUid, "TRIP_REJECTED", tripId, driverUid);
  return { success: true };
});

/** Account deletion removes credentials and profile, and anonymizes retained trip history. */
export const deleteDriverAccount = onCall({ region: REGION, maxInstances: 10 }, async (request) => {
  const driverUid = requireDriver(request);
  const driverRef = db.collection("drivers").doc(driverUid);
  const active = await db.collection("trips")
    .where("driver_uid", "==", driverUid)
    .where("status", "in", ["CLAIMED", "ARRIVED", "STARTED"])
    .limit(1).get();
  if (!active.empty) return fail("failed-precondition", "Complete or cancel your active trip before deleting your account.");

  const [driverSnap, secretSnap] = await Promise.all([driverRef.get(), db.collection("driverSecrets").doc(driverUid).get()]);
  const reservationId = clean(secretSnap.get("activationCodeReservationId"), 64);
  const [ownedTrips, rejectedTrips, auditDriverEvents, auditActorEvents] = await Promise.all([
    db.collection("trips").where("driver_uid", "==", driverUid).get(),
    db.collection("trips").where("rejected_by", "array-contains", driverUid).get(),
    db.collection("auditEvents").where("driverUid", "==", driverUid).get(),
    db.collection("auditEvents").where("actorUid", "==", driverUid).get()
  ]);

  const tripPatches = new Map<string, { ref: (typeof ownedTrips.docs)[number]["ref"]; data: Record<string, unknown> }>();
  const mergeTripPatch = (doc: (typeof ownedTrips.docs)[number], data: Record<string, unknown>) => {
    const current = tripPatches.get(doc.id);
    tripPatches.set(doc.id, { ref: doc.ref, data: { ...(current?.data ?? {}), ...data } });
  };
  for (const doc of ownedTrips.docs) {
    mergeTripPatch(doc, { driver_uid: null, driver_mobile: "", driver_name: "" });
  }
  for (const doc of rejectedTrips.docs) {
    mergeTripPatch(doc, { rejected_by: FieldValue.arrayRemove(driverUid) });
  }

  const auditPatches = new Map<string, { ref: (typeof auditDriverEvents.docs)[number]["ref"]; data: Record<string, unknown> }>();
  const mergeAuditPatch = (doc: (typeof auditDriverEvents.docs)[number], data: Record<string, unknown>) => {
    const current = auditPatches.get(doc.id);
    auditPatches.set(doc.id, { ref: doc.ref, data: { ...(current?.data ?? {}), ...data } });
  };
  for (const doc of auditDriverEvents.docs) mergeAuditPatch(doc, { driverUid: FieldValue.delete() });
  for (const doc of auditActorEvents.docs) mergeAuditPatch(doc, { actorUid: "deleted-driver" });

  const writer = db.bulkWriter();
  for (const item of tripPatches.values()) writer.update(item.ref, item.data);
  for (const item of auditPatches.values()) writer.update(item.ref, item.data);
  await writer.close();

  await db.runTransaction(async (tx) => {
    if (reservationId) tx.delete(db.collection("activationCodeReservations").doc(reservationId));
    tx.delete(db.collection("activationAttempts").doc(driverUid));
    tx.delete(db.collection("driverSecrets").doc(driverUid));
    tx.delete(driverRef);
  });

  try {
    await auth.deleteUser(driverUid);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== "auth/user-not-found") throw error;
  }
  return { success: true };
});

/** Admin can adjust the live fare without mutating the per-trip tariff snapshot. */
export const adminUpdateFare = onCall({ region: REGION }, async (request) => {
  const adminUid = requireAdmin(request);
  const data = requireObject(request.data, "Fare update");
  const tripId = clean(data.tripId, 128);
  const fare = requireMoney(data.fare, "fare");
  if (!tripId) return fail("invalid-argument", "Trip ID is required.");
  const ref = db.collection("trips").doc(tripId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || !["OPEN", "CLAIMED", "ARRIVED", "STARTED"].includes(String(snap.get("status")))) {
      fail("failed-precondition", "Fare can no longer be edited for this trip.");
    }
    tx.update(ref, { fare, fare_updated_by: adminUid, updated_at: FieldValue.serverTimestamp() });
  });
  await audit(adminUid, "TRIP_FARE_UPDATED", tripId);
  return { success: true };
});

/** Admin-only operations: approve, suspend, reactivate, cancel or reopen a trip. */
export const adminManage = onCall({ region: REGION, maxInstances: 20 }, async (request) => {
  const adminUid = requireAdmin(request);
  const data = requireObject(request.data, "Admin action");
  const action = clean(data.action, 32);

  if (action === "updateSettlement") {
    const tripId = clean(data.tripId, 128);
    if (!tripId) return fail("invalid-argument", "Trip ID is required.");
    const vendorCommissionAmount = requireMoney(data.vendorCommissionAmount, "vendorCommissionAmount");
    const driverBalanceAmount = requireMoney(data.driverBalanceAmount, "driverBalanceAmount");
    if (typeof data.vendorCommissionPaid !== "boolean" || typeof data.driverBalancePaid !== "boolean") {
      return fail("invalid-argument", "Both settlement payment confirmations must be boolean values.");
    }
    const vendorCommissionPaid = data.vendorCommissionPaid;
    const driverBalancePaid = data.driverBalancePaid;
    const settlementStatus = vendorCommissionPaid && driverBalancePaid ? "SETTLED"
      : vendorCommissionPaid || driverBalancePaid ? "PARTIAL" : "PENDING";
    const settlementRef = db.collection("trips").doc(tripId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(settlementRef);
      if (!snap.exists) fail("not-found", "Trip not found.");
      if (snap.get("status") !== "COMPLETED") fail("failed-precondition", "Settlement can only be updated for a completed trip.");
      tx.update(settlementRef, {
        vendor_commission_amount: vendorCommissionAmount,
        driver_balance_amount: driverBalanceAmount,
        vendor_commission_paid: vendorCommissionPaid,
        driver_balance_paid: driverBalancePaid,
        settlement_status: settlementStatus,
        settlement_updated_at: FieldValue.serverTimestamp(),
        settlement_updated_by: adminUid,
        updated_at: FieldValue.serverTimestamp()
      });
    });
    await audit(adminUid, "TRIP_SETTLEMENT_UPDATED", tripId);
    return { success: true, settlementStatus };
  }


  if (["approveDriver", "suspendDriver", "reactivateDriver"].includes(action)) {
    const mobile = clean(data.mobile, 10).replace(/\D/g, "");
    if (!/^\d{10}$/.test(mobile)) return fail("invalid-argument", "A valid driver mobile is required.");
    const ref = db.collection("drivers").doc(mobile);
    const secretRef = db.collection("driverSecrets").doc(mobile);
    let activationCode: string | undefined;
    await db.runTransaction(async (tx) => {
      const [snap, secretSnap] = await Promise.all([tx.get(ref), tx.get(secretRef)]);
      if (!snap.exists) fail("not-found", "Driver profile not found.");
      if (action === "suspendDriver") {
        tx.update(ref, { status: "suspended", isOnline: false, suspendedAt: FieldValue.serverTimestamp() });
      } else {
        const issued = await issueUniqueActivationCode(
          tx,
          mobile,
          clean(secretSnap.get("activationCodeReservationId"), 64)
        );
        activationCode = issued.code;
        tx.set(secretRef, {
          activationCodeHash: issued.hash,
          activationCodeSalt: issued.salt,
          activationCodeReservationId: issued.reservationId,
          updatedAt: FieldValue.serverTimestamp()
        });
        tx.update(ref, {
          status: "approved", isActivated: false,
          activationCode: FieldValue.delete(),
          approvedAt: FieldValue.serverTimestamp()
        });
      }
    });
    await audit(adminUid, action.toUpperCase(), undefined, mobile);
    return { success: true, ...(activationCode ? { activationCode } : {}) };
  }

  const tripId = clean(data.tripId, 128);
  if (!tripId) return fail("invalid-argument", "Trip ID is required.");
  const ref = db.collection("trips").doc(tripId);
  let reopenedOtp: string | undefined;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) fail("not-found", "Trip not found.");
    const status = String(snap.get("status"));
    if (action === "cancelTrip") {
      if (status === "COMPLETED" || status === "CANCELLED") fail("failed-precondition", "This trip cannot be cancelled.");
      tx.update(ref, { status: "CANCELLED", cancelled_at: FieldValue.serverTimestamp(), updated_at: FieldValue.serverTimestamp() });
      tx.delete(db.collection("tripSecrets").doc(tripId));
    } else if (action === "reopenTrip") {
      if (!["CLAIMED", "ARRIVED"].includes(status)) fail("failed-precondition", "Only a claimed or arrived trip can be reopened.");
      const zone = clean(data.zone, 80);
      reopenedOtp = makeOtp();
      const reopenedSalt = makeSalt();
      tx.set(db.collection("tripSecrets").doc(tripId), {
        trip_access_otp_hash: hashOtp(reopenedOtp, reopenedSalt),
        trip_access_otp_salt: reopenedSalt,
        created_at: FieldValue.serverTimestamp(),
        created_by: adminUid
      });
      tx.update(ref, {
        ...(zone ? { zone } : {}),
        status: "OPEN", driver_uid: null, driver_mobile: "", driver_name: "", rejected_by: [],
        claimed_at: FieldValue.delete(), arrived_at: FieldValue.delete(),
        updated_at: FieldValue.serverTimestamp()
      });
    } else {
      fail("invalid-argument", "Unsupported admin action.");
    }
  });
  await audit(adminUid, action.toUpperCase(), tripId);
  return { success: true, ...(reopenedOtp ? { tripAccessOtp: reopenedOtp } : {}) };
});
