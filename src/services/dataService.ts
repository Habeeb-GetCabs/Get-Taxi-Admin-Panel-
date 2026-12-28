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
import { httpsCallable } from 'firebase/functions';
import { db, functions, isFirebaseConfigured } from '../firebase.js';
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

async function callBackend<T>(name: string, data: Record<string, unknown>): Promise<T> {
  if (!functions) throw new Error('Firebase Functions is not configured.');
  const callable = httpsCallable<Record<string, unknown>, T>(functions, name);
  const result = await callable(data);
  return result.data;
}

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
  const vehicle = String(data.vehicle_type ?? data.vehicleType ?? 'Sedan');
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
    approxLocation: String(data.zone ?? data.approxLocation ?? ''),
    lastLocationUpdate: toMillis(data.lastLocationUpdate),
  };
}

function mapTripDoc(id: string, data: DocumentData): Trip {
  const vehicle = String(data.vehicle_type ?? data.vehicleType ?? 'Sedan');
  const rawStatus = String(data.status ?? 'searching');
  const statusMap: Record<string, TripStatus> = {
    OPEN: 'searching', CLAIMED: 'accepted', ARRIVED: 'arrived', STARTED: 'started',
    COMPLETED: 'completed', CANCELLED: 'cancelled'
  };
  const status = statusMap[rawStatus] ?? rawStatus;
  const rejectedBy = data.rejected_by ?? data.rejectedBy;
  return {
    id,
    customerName: String(data.customer_name ?? data.customerName ?? ''),
    customerPhone: String(data.customer_phone ?? data.customerPhone ?? ''),
    pickupAddress: String(data.pickup_address ?? data.pickupAddress ?? ''),
    dropAddress: String(data.drop_address ?? data.dropAddress ?? ''),
    approxLocation: String(data.zone ?? data.approxLocation ?? ''),
    vehicleType: (['Sedan', 'SUV', 'Hatchback', 'Auto'].includes(vehicle)
      ? vehicle
      : 'Sedan') as VehicleType,
    fare: Number.isFinite(Number(data.fare)) ? Number(data.fare) : 0,
    tariffConfig: data.tariff_config && typeof data.tariff_config === 'object' ? data.tariff_config as Record<string, unknown> : undefined,
    vendorCommissionAmount: Number.isFinite(Number(data.vendor_commission_amount)) ? Number(data.vendor_commission_amount) : 0,
    driverBalanceAmount: Number.isFinite(Number(data.driver_balance_amount)) ? Number(data.driver_balance_amount) : 0,
    vendorCommissionPaid: data.vendor_commission_paid === true,
    driverBalancePaid: data.driver_balance_paid === true,
    settlementStatus: (['PENDING', 'PARTIAL', 'SETTLED'].includes(String(data.settlement_status)) ? String(data.settlement_status) : 'PENDING') as Trip['settlementStatus'],
    status: (
      ['searching', 'accepted', 'arrived', 'started', 'completed', 'cancelled'].includes(status)
        ? status
        : 'searching'
    ) as TripStatus,
    assignedDriverMobile: String(data.driver_mobile ?? data.assignedDriverMobile ?? ''),
    assignedDriverName: String(data.driver_name ?? data.assignedDriverName ?? ''),
    rejectedBy: Array.isArray(rejectedBy) ? rejectedBy.map((item: unknown) => String(item)) : [],
    createdAt: toMillis(data.created_at ?? data.createdAt),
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
    const q = query(collection(db, 'trips'));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((snap) => mapTripDoc(snap.id, snap.data()));
        list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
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
  tariffConfig: Record<string, unknown>;
  assignedDriverMobile: string;
  assignedDriverName: string;
}

export interface CreatedTripResult { id: string; tripAccessOtp?: string; }

export async function createTrip(payload: CreateTripPayload): Promise<CreatedTripResult> {
  const newTripData = {
    customerName: payload.customerName.trim(),
    customerPhone: payload.customerPhone.trim(),
    pickupAddress: payload.pickupAddress.trim(),
    dropAddress: payload.dropAddress.trim(),
    approxLocation: payload.approxLocation.trim(),
    vehicleType: payload.vehicleType,
    fare: Number(payload.fare),
    tariffConfig: payload.tariffConfig,
    status: 'searching' as TripStatus,
    assignedDriverMobile: payload.assignedDriverMobile.trim(),
    assignedDriverName: payload.assignedDriverName.trim(),
    rejectedBy: [] as string[],
  };

  if (isFirebaseConfigured && db) {
    const result = await callBackend<{ tripId: string; tripAccessOtp: string }>('createTrip', {
      customerName: newTripData.customerName,
      customerPhone: newTripData.customerPhone,
      pickupAddress: newTripData.pickupAddress,
      dropAddress: newTripData.dropAddress,
      zone: newTripData.approxLocation,
      vehicleType: newTripData.vehicleType,
      fare: newTripData.fare,
      tariff_config: newTripData.tariffConfig
    });
    return { id: result.tripId, tripAccessOtp: result.tripAccessOtp };
  }

  const trips = loadPreviewTrips();
  const id = `TRIP-${Math.floor(1000 + Math.random() * 9000)}`;
  const trip: Trip = {
    id,
    ...newTripData,
    createdAt: Date.now(),
  };
  savePreviewTrips([trip, ...trips]);
  return { id };
}

export async function updateTripFare(tripId: string, fare: number): Promise<void> {
  if (isFirebaseConfigured && db) {
    await callBackend('adminUpdateFare', { tripId, fare: Number(fare) });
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
): Promise<string | null> {
  const patch: Record<string, unknown> = {
    status: 'searching' as TripStatus,
    assignedDriverMobile: driverMobile,
    assignedDriverName: driverName,
  };
  if (zone && zone.trim()) {
    patch.approxLocation = zone.trim();
  }

  if (isFirebaseConfigured && db) {
    const result = await callBackend<{ tripAccessOtp?: string }>('adminManage', { action: 'reopenTrip', tripId, zone: zone?.trim() ?? '' });
    return result.tripAccessOtp ?? null;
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
  return null;
}

export interface TripSettlementInput {
  vendorCommissionAmount: number;
  driverBalanceAmount: number;
  vendorCommissionPaid: boolean;
  driverBalancePaid: boolean;
}

export async function updateTripSettlement(tripId: string, settlement: TripSettlementInput): Promise<void> {
  if (isFirebaseConfigured && db) {
    await callBackend('adminManage', {
      action: 'updateSettlement',
      tripId,
      ...settlement,
    });
    return;
  }
  const status = settlement.vendorCommissionPaid && settlement.driverBalancePaid
    ? 'SETTLED'
    : settlement.vendorCommissionPaid || settlement.driverBalancePaid ? 'PARTIAL' : 'PENDING';
  const trips = loadPreviewTrips();
  savePreviewTrips(trips.map((trip) => trip.id === tripId
    ? { ...trip, ...settlement, settlementStatus: status }
    : trip));
}

export async function cancelTrip(tripId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await callBackend('adminManage', { action: 'cancelTrip', tripId });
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
 ): Promise<string> {
  if (isFirebaseConfigured && db) {
    const result = await callBackend<{ activationCode: string }>('adminManage', { action: 'approveDriver', mobile: driverMobileId });
    return result.activationCode;
  }

  const drivers = loadPreviewDrivers();
  savePreviewDrivers(
    drivers.map((driver) =>
      driver.id === driverMobileId
        ? { ...driver, status: 'approved', activationCode, isActivated: false }
        : driver
    )
  );
  return activationCode;
}

export async function regenerateDriverCode(
  driverMobileId: string,
  activationCode: string
 ): Promise<string> {
  if (isFirebaseConfigured && db) {
    const result = await callBackend<{ activationCode: string }>('adminManage', { action: 'approveDriver', mobile: driverMobileId });
    return result.activationCode;
  }

  const drivers = loadPreviewDrivers();
  savePreviewDrivers(
    drivers.map((driver) =>
      driver.id === driverMobileId
        ? { ...driver, activationCode, isActivated: false }
        : driver
    )
  );
  return activationCode;
}

export async function toggleDriverSuspension(
  driverMobileId: string,
  nextStatus: 'approved' | 'suspended'
): Promise<string | null> {
  const patch =
    nextStatus === 'suspended'
      ? { status: 'suspended', isOnline: false }
      : { status: 'approved' };

  if (isFirebaseConfigured && db) {
    const result = await callBackend<{ activationCode?: string }>('adminManage', {
      action: nextStatus === 'suspended' ? 'suspendDriver' : 'reactivateDriver',
      mobile: driverMobileId
    });
    return result.activationCode ?? null;
  }

  const drivers = loadPreviewDrivers();
  savePreviewDrivers(
    drivers.map((driver) =>
      driver.id === driverMobileId
        ? { ...driver, status: nextStatus, isOnline: nextStatus === 'suspended' ? false : driver.isOnline }
        : driver
    )
  );
  return null;
}

export function resetPreviewData(): void {
  if (isFirebaseConfigured) return;
  savePreviewDrivers(createSeedDrivers());
  savePreviewTrips(createSeedTrips());
}
