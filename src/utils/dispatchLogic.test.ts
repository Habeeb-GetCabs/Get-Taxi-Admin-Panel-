import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateUniqueActivationCode,
  filterOnlineDriversByZone,
  validateBookingInput,
  validateFareEdit,
  formatRelativeTime,
  buildGoogleMapsUrl,
  buildWhatsAppUrl,
  canEditTripFare,
  canReassignTrip,
  canCancelTrip,
  computeFleetSummary,
} from './dispatchLogic';
import type { Driver, Trip } from '../types';

const sampleDrivers: Driver[] = [
  {
    id: '9842100001',
    name: 'Karthik Rajan',
    mobile: '9842100001',
    vehicleType: 'Sedan',
    vehicleNumber: 'TN 37 CX 4412',
    status: 'approved',
    activationCode: '482910',
    isActivated: true,
    isOnline: true,
    lat: 11.0168,
    lng: 76.9558,
    approxLocation: 'Gandhipuram',
    lastLocationUpdate: 100000,
  },
  {
    id: '9842100002',
    name: 'Senthil Kumar',
    mobile: '9842100002',
    vehicleType: 'SUV',
    vehicleNumber: 'TN 37 DF 8821',
    status: 'approved',
    activationCode: '591023',
    isActivated: true,
    isOnline: true,
    lat: 11.0182,
    lng: 76.9612,
    approxLocation: 'Gandhipuram',
    lastLocationUpdate: 200000,
  },
  {
    id: '9842100003',
    name: 'Manoj Prabhu',
    mobile: '9842100003',
    vehicleType: 'Sedan',
    vehicleNumber: 'TN 38 AB 1209',
    status: 'suspended',
    activationCode: '771234',
    isActivated: true,
    isOnline: true,
    lat: 11.0155,
    lng: 76.9541,
    approxLocation: 'Gandhipuram',
    lastLocationUpdate: 300000,
  },
  {
    id: '9842100004',
    name: 'Arun Vijay',
    mobile: '9842100004',
    vehicleType: 'Auto',
    vehicleNumber: 'TN 37 E 3901',
    status: 'pending',
    activationCode: '',
    isActivated: false,
    isOnline: false,
    lat: 11.0312,
    lng: 77.0436,
    approxLocation: 'Airport',
    lastLocationUpdate: null,
  },
];

test('generateUniqueActivationCode avoids collisions and always returns 6 digits', () => {
  const seq = [0.0, 0.0, 0.5];
  let idx = 0;
  const code = generateUniqueActivationCode(['100000'], () => {
    const val = seq[idx] ?? 0.5;
    idx += 1;
    return val;
  });
  assert.equal(code, '550000');
  assert.match(code, /^\d{6}$/);
});

test('filterOnlineDriversByZone excludes suspended/offline and sorts newest first', () => {
  const result = filterOnlineDriversByZone(sampleDrivers, 'Gandhipuram');
  assert.equal(result.length, 2);
  assert.equal(result[0].mobile, '9842100002');
  assert.equal(result[1].mobile, '9842100001');

  const sedansOnly = filterOnlineDriversByZone(sampleDrivers, 'Gandhipuram', 'Sedan');
  assert.equal(sedansOnly.length, 1);
  assert.equal(sedansOnly[0].mobile, '9842100001');
});

test('validateBookingInput enforces required fields, 10-digit phone, and positive fare', () => {
  const invalid = validateBookingInput({
    customerName: ' ',
    customerPhone: '12345',
    pickupAddress: '',
    dropAddress: 'Airport Terminal',
    approxLocation: 'Gandhipuram',
    vehicleType: 'Sedan',
    fare: '0',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.customerName);
  assert.ok(invalid.errors.customerPhone);
  assert.ok(invalid.errors.pickupAddress);
  assert.ok(invalid.errors.fare);

  const valid = validateBookingInput({
    customerName: 'Priya Nair',
    customerPhone: '+91 9876543210'.slice(3),
    pickupAddress: 'Cross Cut Road',
    dropAddress: 'Coimbatore Airport',
    approxLocation: 'Gandhipuram',
    vehicleType: 'Sedan',
    fare: '450',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.normalizedPhone, '9876543210');
  assert.equal(valid.parsedFare, 450);
});

test('validateFareEdit handles empty, negative, huge, and valid fares', () => {
  assert.equal(validateFareEdit('').valid, false);
  assert.equal(validateFareEdit('-50').valid, false);
  assert.equal(validateFareEdit('250000').valid, false);
  const ok = validateFareEdit('625');
  assert.equal(ok.valid, true);
  assert.equal(ok.fare, 625);
});

test('formatRelativeTime and URL builders produce clean values', () => {
  assert.equal(formatRelativeTime(null, 100000), 'No update yet');
  assert.equal(formatRelativeTime(95000, 100000), 'Just now');
  assert.equal(formatRelativeTime(60000, 100000), '40s ago');
  assert.equal(formatRelativeTime(100000 - 5 * 60000, 100000), '5m ago');

  assert.equal(buildGoogleMapsUrl(0, 0), null);
  assert.equal(
    buildGoogleMapsUrl(11.0168, 76.9558),
    'https://www.google.com/maps/search/?api=1&query=11.0168%2C76.9558'
  );

  const wa = buildWhatsAppUrl('9842100001', 'Karthik', '482910');
  assert.ok(wa.startsWith('https://wa.me/919842100001?text='));
  assert.ok(wa.includes('482910'));
});

test('trip state permission helpers match dispatch lifecycle', () => {
  assert.equal(canEditTripFare('searching'), true);
  assert.equal(canEditTripFare('started'), true);
  assert.equal(canEditTripFare('completed'), false);
  assert.equal(canEditTripFare('cancelled'), false);

  assert.equal(canReassignTrip('searching'), true);
  assert.equal(canReassignTrip('accepted'), true);
  assert.equal(canReassignTrip('started'), false);

  assert.equal(canCancelTrip('arrived'), true);
  assert.equal(canCancelTrip('completed'), false);
});

test('computeFleetSummary counts online, pending, active, and searching records accurately', () => {
  const sampleTrips: Trip[] = [
    {
      id: 't1',
      customerName: 'A',
      customerPhone: '9000000001',
      pickupAddress: 'P1',
      dropAddress: 'D1',
      approxLocation: 'Gandhipuram',
      vehicleType: 'Sedan',
      fare: 300,
      status: 'searching',
      assignedDriverMobile: '',
      assignedDriverName: '',
      rejectedBy: [],
      createdAt: 1000,
    },
    {
      id: 't2',
      customerName: 'B',
      customerPhone: '9000000002',
      pickupAddress: 'P2',
      dropAddress: 'D2',
      approxLocation: 'Airport',
      vehicleType: 'SUV',
      fare: 600,
      status: 'started',
      assignedDriverMobile: '9842100002',
      assignedDriverName: 'Senthil Kumar',
      rejectedBy: [],
      createdAt: 2000,
    },
    {
      id: 't3',
      customerName: 'C',
      customerPhone: '9000000003',
      pickupAddress: 'P3',
      dropAddress: 'D3',
      approxLocation: 'RS Puram',
      vehicleType: 'Auto',
      fare: 120,
      status: 'completed',
      assignedDriverMobile: '9842100001',
      assignedDriverName: 'Karthik Rajan',
      rejectedBy: [],
      createdAt: 3000,
    },
  ];

  const summary = computeFleetSummary(sampleDrivers, sampleTrips);
  assert.deepEqual(summary, {
    onlineDrivers: 2,
    pendingApprovals: 1,
    activeTrips: 2,
    searchingTrips: 1,
  });
});
