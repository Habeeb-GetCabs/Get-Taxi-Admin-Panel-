import type {
  BookingInput,
  Driver,
  Trip,
  TripStatus,
  VehicleType,
} from '../types';

const TEN_DIGIT_MOBILE_REGEX = /^\d{10}$/;

export function normalizeMobile(input: string): string {
  return input.replace(/\D/g, '').slice(-10);
}

export function isValidTenDigitMobile(input: string): boolean {
  const digits = input.replace(/\D/g, '');
  return TEN_DIGIT_MOBILE_REGEX.test(digits);
}

/**
 * Generates a unique 6-digit numeric activation code that does not collide
 * with any currently assigned code. Accepts an optional randomFn for
 * deterministic unit testing.
 */
export function generateUniqueActivationCode(
  existingCodes: Iterable<string>,
  randomFn: () => number = Math.random
): string {
  const used = new Set<string>();
  for (const code of existingCodes) {
    if (code && code.trim().length > 0) {
      used.add(code.trim());
    }
  }

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const raw = Math.floor(100000 + randomFn() * 900000);
    const candidate = String(raw).padStart(6, '0').slice(0, 6);
    if (!used.has(candidate)) {
      return candidate;
    }
  }

  // Deterministic fallback scan if RNG collided repeatedly
  for (let num = 100000; num <= 999999; num += 1) {
    const candidate = String(num);
    if (!used.has(candidate)) {
      return candidate;
    }
  }

  throw new Error('Unable to generate a unique 6-digit activation code.');
}

/**
 * Lists online, approved drivers currently inside the selected zone.
 * Optionally filters by vehicle type. Sorted by most recent GPS update first.
 */
export function filterOnlineDriversByZone(
  drivers: Driver[],
  zone: string,
  vehicleType?: VehicleType | 'All'
): Driver[] {
  const normalizedZone = zone.trim().toLowerCase();
  if (!normalizedZone) return [];

  return drivers
    .filter((driver) => {
      if (!driver.isOnline) return false;
      if (driver.status !== 'approved') return false;
      if (driver.approxLocation.trim().toLowerCase() !== normalizedZone) {
        return false;
      }
      if (vehicleType && vehicleType !== 'All' && driver.vehicleType !== vehicleType) {
        return false;
      }
      return true;
    })
    .sort((a, b) => (b.lastLocationUpdate ?? 0) - (a.lastLocationUpdate ?? 0));
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof BookingInput, string>>;
  parsedFare: number;
  normalizedPhone: string;
}

export function validateBookingInput(input: BookingInput): ValidationResult {
  const errors: Partial<Record<keyof BookingInput, string>> = {};

  if (!input.customerName.trim()) {
    errors.customerName = 'Enter the customer name.';
  }

  const digits = input.customerPhone.replace(/\D/g, '');
  if (!TEN_DIGIT_MOBILE_REGEX.test(digits)) {
    errors.customerPhone = 'Enter a valid 10-digit mobile number.';
  }

  if (!input.pickupAddress.trim()) {
    errors.pickupAddress = 'Enter the pickup address.';
  }

  if (!input.dropAddress.trim()) {
    errors.dropAddress = 'Enter the drop address.';
  }

  if (!input.approxLocation.trim()) {
    errors.approxLocation = 'Select an approximate zone.';
  }

  const parsedFare = Number(input.fare);
  if (!Number.isFinite(parsedFare) || parsedFare <= 0) {
    errors.fare = 'Enter a fare greater than ₹0.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    parsedFare: Math.round(parsedFare * 100) / 100,
    normalizedPhone: digits,
  };
}

export function validateFareEdit(rawFare: string | number): {
  valid: boolean;
  fare: number;
  error: string | null;
} {
  const text = String(rawFare).trim();
  if (!text) {
    return { valid: false, fare: 0, error: 'Fare is required.' };
  }
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) {
    return { valid: false, fare: 0, error: 'Enter a fare above ₹0.' };
  }
  if (value > 100000) {
    return { valid: false, fare: 0, error: 'Fare cannot exceed ₹1,00,000.' };
  }
  return { valid: true, fare: Math.round(value), error: null };
}

export function formatCurrencyINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatRelativeTime(
  timestampMs: number | null | undefined,
  nowMs: number = Date.now()
): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) {
    return 'No update yet';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function formatCoordinates(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return '—';
  }
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

export function buildGoogleMapsUrl(lat: number, lng: number): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return null;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${lat},${lng}`
  )}`;
}

export function buildWhatsAppUrl(
  mobile: string,
  driverName: string,
  activationCode: string
): string {
  const digits = mobile.replace(/\D/g, '');
  const fullNumber = digits.length === 10 ? `91${digits}` : digits;
  const message = `Hi ${driverName}, your CityCab driver account is approved! Open the Driver App and enter this 6-digit activation code: ${activationCode}`;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message)}`;
}

export function canEditTripFare(status: TripStatus): boolean {
  return status !== 'completed' && status !== 'cancelled';
}

export function canReassignTrip(status: TripStatus): boolean {
  return status === 'searching' || status === 'accepted' || status === 'arrived';
}

export function canCancelTrip(status: TripStatus): boolean {
  return status !== 'completed' && status !== 'cancelled';
}

export function formatTripStatusLabel(status: TripStatus): string {
  switch (status) {
    case 'searching':
      return 'Searching';
    case 'accepted':
      return 'Accepted';
    case 'arrived':
      return 'Arrived';
    case 'started':
      return 'Started';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function computeFleetSummary(drivers: Driver[], trips: Trip[]) {
  const onlineDrivers = drivers.filter((d) => d.isOnline && d.status === 'approved').length;
  const pendingApprovals = drivers.filter((d) => d.status === 'pending').length;
  const activeTrips = trips.filter(
    (t) =>
      t.status === 'searching' ||
      t.status === 'accepted' ||
      t.status === 'arrived' ||
      t.status === 'started'
  ).length;
  const searchingTrips = trips.filter((t) => t.status === 'searching').length;

  return {
    onlineDrivers,
    pendingApprovals,
    activeTrips,
    searchingTrips,
  };
}
