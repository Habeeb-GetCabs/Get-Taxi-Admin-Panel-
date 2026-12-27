import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  type DocumentData,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase.js';
import type {
  Driver,
  DriverStatus,
  Trip,
  TripStatus,
  VehicleType,
} from '../types';
import { createSeedDrivers, createSeedTrips } from './seedData';

const STORAGE_DRIVERS_KEY = 'citycab_dispatch_preview_drivers_v1';
const STORAGE_TRIPS_KEY = 'citycab_dispatch_preview_trips_v1';

const driverListeners = new Set<(drivers: Driver[]) => void>();
const tripListeners = new Set<(trips: Trip[]) => void>();

function toMillis(value: unknown): number | null {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  return null;
}

function mapDriverDoc(id: string, data: DocumentData): Driver {
  const vehicle = String(data.vehicleType ?? 'Sedan');
  const status = String(data.status ?? 'pending');
  return {
    id,
    name: String(data.name ?? 'Unnamed Driver'),
    mobile: String(data.mobile ?? id),
    vehicleType: (['Sedan', 'SUV', 'Hatchback', 'Auto'].includes(vehicle)
      ? vehicle
      : 'Sedan') as VehicleType,
    vehicleNumber: String(data.vehicleNumber ?? ''),
    status: (['pending', 'approved', 'suspended'].includes(status)
      ? status
      : 'pending') as DriverStatus,
    activationCode: String(data.activationCode ?? ''),
    isActivated: Boolean(data.isActivated),
    isOnline: Boolean(data.isOnline),
    lat: Number.isFinite(Number(data.lat)) ? Number(data.lat) : 0,
    lng: Number.isFinite(Number(data.lng)) ? Number(data.lng) : 0,
    approxLocation: String(data.approxLocation ?? ''),
    lastLocationUpdate: toMillis(data.lastLocationUpdate),
  };
}

function mapTripDoc(id: string, data: DocumentData): Trip {
  const vehicle = String(data.vehicleType ?? 'Sedan');
  const status = String(data.status ?? 'searching');
  return {
    id,
    customerName: String(data.customerName ?? ''),
    customerPhone: String(data.customerPhone ?? ''),
    pickupAddress: String(data.pickupAddress ?? ''),
    dropAddress: String(data.dropAddress ?? ''),
    approxLocation: String(data.approxLocation ?? ''),
    vehicleType: (['Sedan', 'SUV', 'Hatchback', 'Auto'].includes(vehicle)
      ? vehicle
      : 'Sedan') as VehicleType,
    fare: Number.isFinite(Number(data.fare)) ? Number(data.fare) : 0,
    status: (
      ['searching', 'accepted', 'arrived', 'started', 'completed', 'cancelled'].includes(status)
        ? status
        : 'searching'
    ) as TripStatus,
    assignedDriverMobile: String(data.assignedDriverMobile ?? ''),
    assignedDriverName: String(data.assignedDriverName ?? ''),
    rejectedBy: Array.isArray(data.rejectedBy)
      ? data.rejectedBy.map((item) => String(item))
      : [],
    createdAt: toMillis(data.createdAt),
  };
}

function loadPreviewDrivers(): Driver[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_DRIVERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Driver[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors and fall back to deterministic seeds
  }
  const seeded = createSeedDrivers();
  savePreviewDrivers(seeded);
  return seeded;
}

function savePreviewDrivers(drivers: Driver[]) {
  try {
    window.localStorage.setItem(STORAGE_DRIVERS_KEY, JSON.stringify(drivers));
  } catch {
    // Ignore storage quota errors
  }
  driverListeners.forEach((cb) => cb(drivers));
}

function loadPreviewTrips(): Trip[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_TRIPS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Trip[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors and fall back to deterministic seeds
  }
  const seeded = createSeedTrips();
  savePreviewTrips(seeded);
  return seeded;
}

function savePreviewTrips(trips: Trip[]) {
  const sorted = [...trips].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  try {
    window.localStorage.setItem(STORAGE_TRIPS_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore storage quota errors
  }
  tripListeners.forEach((cb) => cb(sorted));
}

export function subscribeDrivers(
  onData: (drivers: Driver[]) => void,
  onError: (message: string) => void
): () => void {
  if (isFirebaseConfigured && db) {
    const q = query(collection(db, 'drivers'));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((snap) => mapDriverDoc(snap.id, snap.data()));
        list.sort((a, b) => a.name.localeCompare(b.name));
        onData(list);
      },
      (err) => {
        onError(err.message || 'Failed to sync drivers from Firestore.');
      }
    );
  }

  driverListeners.add(onData);
  onData(loadPreviewDrivers());
  return () => {
    driverListeners.delete(onData);
  };
}

export function subscribeTrips(
  onData: (trips: Trip[]) => void,
  onError: (message: string) => void
): () => void {
  if (isFirebaseConfigured && db) {
    const q = query(collection(db, 'trips'), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((snap) => mapTripDoc(snap.id, snap.data()));
        onData(list);
      },
      (err) => {
        onError(err.message || 'Failed to sync trips from Firestore.');
      }
    );
  }

  tripListeners.add(onData);
  onData(loadPreviewTrips());
  return () => {
    tripListeners.delete(onData);
  };
}

export interface CreateTripPayload {
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  dropAddress: string;
  approxLocation: string;
  vehicleType: VehicleType;
  fare: number;
  assignedDriverMobile: string;
  assignedDriverName: string;
}

export async function createTrip(payload: CreateTripPayload): Promise<string> {
  const newTripData = {
    customerName: payload.customerName.trim(),
    customerPhone: payload.customerPhone.trim(),
    pickupAddress: payload.pickupAddress.trim(),
    dropAddress: payload.dropAddress.trim(),
    approxLocation: payload.approxLocation.trim(),
    vehicleType: payload.vehicleType,
    fare: Number(payload.fare),
    status: 'searching' as TripStatus,
    assignedDriverMobile: payload.assignedDriverMobile.trim(),
    assignedDriverName: payload.assignedDriverName.trim(),
    rejectedBy: [] as string[],
  };

  if (isFirebaseConfigured && db) {
    const docRef = await addDoc(collection(db, 'trips'), {
      ...newTripData,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  }

  const trips = loadPreviewTrips();
  const id = `TRIP-${Math.floor(1000 + Math.random() * 9000)}`;
  const trip: Trip = {
    id,
    ...newTripData,
    createdAt: Date.now(),
  };
  savePreviewTrips([trip, ...trips]);
  return id;
}

export async function updateTripFare(tripId: string, fare: number): Promise<void> {
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'trips', tripId), { fare: Number(fare) });
    return;
  }

  const trips = loadPreviewTrips();
  savePreviewTrips(
    trips.map((trip) => (trip.id === tripId ? { ...trip, fare: Number(fare) } : trip))
  );
}

export async function reassignTrip(
  tripId: string,
  driverMobile: string,
  driverName: string,
  zone?: string
): Promise<void> {
  const patch: Record<string, unknown> = {
    status: 'searching' as TripStatus,
    assignedDriverMobile: driverMobile,
    assignedDriverName: driverName,
  };
  if (zone && zone.trim()) {
    patch.approxLocation = zone.trim();
  }

  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'trips', tripId), patch);
    return;
  }

  const trips = loadPreviewTrips();
  savePreviewTrips(
    trips.map((trip) =>
      trip.id === tripId
        ? {
            ...trip,
            status: 'searching',
            assignedDriverMobile: driverMobile,
            assignedDriverName: driverName,
            approxLocation: zone && zone.trim() ? zone.trim() : trip.approxLocation,
          }
        : trip
    )
  );
}

export async function cancelTrip(tripId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'trips', tripId), { status: 'cancelled' });
    return;
  }

  const trips = loadPreviewTrips();
  savePreviewTrips(
    trips.map((trip) => (trip.id === tripId ? { ...trip, status: 'cancelled' } : trip))
  );
}

export async function approveDriver(
  driverMobileId: string,
  activationCode: string
): Promise<void> {
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'drivers', driverMobileId), {
      status: 'approved',
      activationCode,
      isActivated: false,
    });
    return;
  }

  const drivers = loadPreviewDrivers();
  savePreviewDrivers(
    drivers.map((driver) =>
      driver.id === driverMobileId
        ? { ...driver, status: 'approved', activationCode, isActivated: false }
        : driver
    )
  );
}

export async function regenerateDriverCode(
  driverMobileId: string,
  activationCode: string
): Promise<void> {
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'drivers', driverMobileId), {
      activationCode,
      isActivated: false,
    });
    return;
  }

  const drivers = loadPreviewDrivers();
  savePreviewDrivers(
    drivers.map((driver) =>
      driver.id === driverMobileId
        ? { ...driver, activationCode, isActivated: false }
        : driver
    )
  );
}

export async function toggleDriverSuspension(
  driverMobileId: string,
  nextStatus: 'approved' | 'suspended'
): Promise<void> {
  const patch =
    nextStatus === 'suspended'
      ? { status: 'suspended', isOnline: false }
      : { status: 'approved' };

  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'drivers', driverMobileId), patch);
    return;
  }

  const drivers = loadPreviewDrivers();
  savePreviewDrivers(
    drivers.map((driver) =>
      driver.id === driverMobileId
        ? {
            ...driver,
            status: nextStatus,
            isOnline: nextStatus === 'suspended' ? false : driver.isOnline,
          }
        : driver
    )
  );
}

export function resetPreviewData(): void {
  if (isFirebaseConfigured) return;
  savePreviewDrivers(createSeedDrivers());
  savePreviewTrips(createSeedTrips());
}
