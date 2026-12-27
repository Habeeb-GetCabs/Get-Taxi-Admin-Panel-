import { useMemo, useState } from 'react';
import {
  ExternalLink,
  MapPin,
  Radio,
  UserCheck,
} from 'lucide-react';
import { VEHICLE_TYPES, ZONES } from '../firebase.js';
import type { BookingInput, Driver, VehicleType } from '../types';
import {
  buildGoogleMapsUrl,
  filterOnlineDriversByZone,
  formatCoordinates,
  formatRelativeTime,
  validateBookingInput,
} from '../utils/dispatchLogic';

interface DispatchTabProps {
  drivers: Driver[];
  onCreateTrip: (payload: {
    customerName: string;
    customerPhone: string;
    pickupAddress: string;
    dropAddress: string;
    approxLocation: string;
    vehicleType: VehicleType;
    fare: number;
    assignedDriverMobile: string;
    assignedDriverName: string;
  }) => Promise<void>;
  loading: boolean;
  nowMs: number;
}

const INITIAL_FORM: BookingInput = {
  customerName: '',
  customerPhone: '',
  pickupAddress: '',
  dropAddress: '',
  approxLocation: ZONES[0],
  vehicleType: 'Sedan',
  fare: '',
};

export function DispatchTab({
  drivers,
  onCreateTrip,
  loading,
  nowMs,
}: DispatchTabProps) {
  const [form, setForm] = useState<BookingInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof BookingInput, string>>>({});
  const [selectedDriverMobile, setSelectedDriverMobile] = useState('');
  const [matchVehicleOnly, setMatchVehicleOnly] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<'broadcast' | 'direct' | null>(null);

  const onlineDriversInZone = useMemo(
    () =>
      filterOnlineDriversByZone(
        drivers,
        form.approxLocation,
        matchVehicleOnly ? form.vehicleType : 'All'
      ),
    [drivers, form.approxLocation, form.vehicleType, matchVehicleOnly]
  );

  const totalOnlineInZone = useMemo(
    () => filterOnlineDriversByZone(drivers, form.approxLocation, 'All').length,
    [drivers, form.approxLocation]
  );

  const selectedDriver = onlineDriversInZone.find(
    (d) => d.mobile === selectedDriverMobile
  );

  const updateField = <K extends keyof BookingInput>(key: K, value: BookingInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (key === 'approxLocation') {
      setSelectedDriverMobile('');
    }
  };

  const handleDispatch = async (mode: 'broadcast' | 'direct') => {
    const result = validateBookingInput(form);
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    if (mode === 'direct' && !selectedDriver) {
      return;
    }

    setSubmittingMode(mode);
    try {
      await onCreateTrip({
        customerName: form.customerName.trim(),
        customerPhone: result.normalizedPhone,
        pickupAddress: form.pickupAddress.trim(),
        dropAddress: form.dropAddress.trim(),
        approxLocation: form.approxLocation,
        vehicleType: form.vehicleType,
        fare: result.parsedFare,
        assignedDriverMobile: mode === 'direct' && selectedDriver ? selectedDriver.mobile : '',
        assignedDriverName: mode === 'direct' && selectedDriver ? selectedDriver.name : '',
      });
      setForm((prev) => ({
        ...INITIAL_FORM,
        approxLocation: prev.approxLocation,
        vehicleType: prev.vehicleType,
      }));
      setErrors({});
      setSelectedDriverMobile('');
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left column: Create Booking Form */}
      <section
        aria-labelledby="booking-form-heading"
        className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="mb-6 pb-4 border-b border-slate-200">
          <h2 id="booking-form-heading" className="text-base font-semibold text-slate-900">
            New Trip Booking
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Broadcast to all online drivers in a zone or assign directly to one driver.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleDispatch('broadcast');
          }}
          noValidate
          className="space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="customer-name"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Customer Name
              </label>
              <input
                id="customer-name"
                type="text"
                value={form.customerName}
                onChange={(e) => updateField('customerName', e.target.value)}
                placeholder="e.g. Suresh Natarajan"
                aria-invalid={Boolean(errors.customerName)}
                className={`w-full h-10 px-3 bg-white border rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 ${
                  errors.customerName ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {errors.customerName && (
                <p role="alert" className="text-xs text-red-700 mt-1">
                  {errors.customerName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="customer-phone"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Customer Phone
              </label>
              <input
                id="customer-phone"
                type="tel"
                inputMode="numeric"
                value={form.customerPhone}
                onChange={(e) => updateField('customerPhone', e.target.value)}
                placeholder="10-digit mobile number"
                aria-invalid={Boolean(errors.customerPhone)}
                className={`w-full h-10 px-3 bg-white border rounded-lg text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 ${
                  errors.customerPhone ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {errors.customerPhone && (
                <p role="alert" className="text-xs text-red-700 mt-1">
                  {errors.customerPhone}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="pickup-address"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Pickup Address
              </label>
              <input
                id="pickup-address"
                type="text"
                value={form.pickupAddress}
                onChange={(e) => updateField('pickupAddress', e.target.value)}
                placeholder="Landmark, street name, or gate number"
                aria-invalid={Boolean(errors.pickupAddress)}
                className={`w-full h-10 px-3 bg-white border rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 ${
                  errors.pickupAddress ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {errors.pickupAddress && (
                <p role="alert" className="text-xs text-red-700 mt-1">
                  {errors.pickupAddress}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="drop-address"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Drop Address
              </label>
              <input
                id="drop-address"
                type="text"
                value={form.dropAddress}
                onChange={(e) => updateField('dropAddress', e.target.value)}
                placeholder="Destination address or landmark"
                aria-invalid={Boolean(errors.dropAddress)}
                className={`w-full h-10 px-3 bg-white border rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 ${
                  errors.dropAddress ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {errors.dropAddress && (
                <p role="alert" className="text-xs text-red-700 mt-1">
                  {errors.dropAddress}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="zone-select"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Approx Location / Zone
              </label>
              <select
                id="zone-select"
                value={form.approxLocation}
                onChange={(e) => updateField('approxLocation', e.target.value)}
                className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              >
                {ZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="vehicle-type"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Vehicle Type
              </label>
              <select
                id="vehicle-type"
                value={form.vehicleType}
                onChange={(e) => updateField('vehicleType', e.target.value as VehicleType)}
                className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              >
                {VEHICLE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="booking-fare"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Fare (₹)
              </label>
              <input
                id="booking-fare"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={form.fare}
                onChange={(e) => updateField('fare', e.target.value)}
                placeholder="450"
                aria-invalid={Boolean(errors.fare)}
                className={`w-full h-10 px-3 bg-white border rounded-lg text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 ${
                  errors.fare ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {errors.fare && (
                <p role="alert" className="text-xs text-red-700 mt-1">
                  {errors.fare}
                </p>
              )}
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              disabled={submittingMode !== null}
              className="flex-1 h-11 px-4 rounded-lg bg-[#0f172a] hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-500"
            >
              <Radio className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              {submittingMode === 'broadcast'
                ? 'Broadcasting...'
                : `Broadcast to ${form.approxLocation}`}
            </button>

            <button
              type="button"
              disabled={submittingMode !== null || !selectedDriver}
              onClick={() => handleDispatch('direct')}
              className="flex-1 h-11 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-500"
            >
              <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              {submittingMode === 'direct'
                ? 'Assigning...'
                : selectedDriver
                ? `Assign ${selectedDriver.name.split(' ')[0]}`
                : 'Select Driver to Assign'}
            </button>
          </div>

          <p className="text-xs text-slate-500">
            Broadcast sends to all online drivers in <span className="font-medium text-slate-700">{form.approxLocation}</span> (first to accept wins). Pick a driver on the right to enable Direct Assign.
          </p>
        </form>
      </section>

      {/* Right column: Live Online Drivers in Selected Zone */}
      <section
        aria-labelledby="zone-drivers-heading"
        className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-3">
          <div>
            <h2 id="zone-drivers-heading" className="text-base font-semibold text-slate-900">
              Online in {form.approxLocation}
            </h2>
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              {totalOnlineInZone} online approved driver{totalOnlineInZone === 1 ? '' : 's'}
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer shrink-0 pt-0.5 select-none">
            <input
              type="checkbox"
              checked={matchVehicleOnly}
              onChange={(e) => {
                setMatchVehicleOnly(e.target.checked);
                setSelectedDriverMobile('');
              }}
              className="rounded border-slate-300 accent-amber-600"
            />
            {form.vehicleType} only
          </label>
        </div>

        <div className="divide-y divide-slate-200">
          {loading ? (
            <div className="p-6 space-y-4">
              {[0, 1].map((row) => (
                <div key={row} className="animate-pulse space-y-2">
                  <div className="h-4 w-1/2 bg-slate-200 rounded" />
                  <div className="h-3 w-3/4 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : onlineDriversInZone.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <MapPin className="w-6 h-6 text-slate-300 mx-auto mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900">
                No online drivers in {form.approxLocation}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                {matchVehicleOnly
                  ? `No online ${form.vehicleType} drivers found here. Uncheck "${form.vehicleType} only" to view other vehicles.`
                  : 'You can still broadcast the trip—any approved driver entering this zone will see it.'}
              </p>
            </div>
          ) : (
            onlineDriversInZone.map((driver) => {
              const isSelected = selectedDriverMobile === driver.mobile;
              const mapsUrl = buildGoogleMapsUrl(driver.lat, driver.lng);
              return (
                <div
                  key={driver.id}
                  className={`px-6 py-4 transition-colors ${
                    isSelected ? 'bg-amber-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex items-start gap-3 cursor-pointer min-w-0 flex-1">
                      <input
                        type="radio"
                        name="direct-assign-driver"
                        checked={isSelected}
                        onChange={() =>
                          setSelectedDriverMobile(isSelected ? '' : driver.mobile)
                        }
                        aria-label={`Select ${driver.name} for direct assign`}
                        className="mt-1 accent-amber-600 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900">
                            {driver.name}
                          </span>
                          <span className="text-xs text-emerald-700 font-medium">
                            Online
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
                          {driver.vehicleType} · {driver.vehicleNumber || 'No plate'} · {driver.mobile}
                        </p>
                        <div className="mt-2 flex items-center gap-3 flex-wrap text-xs text-slate-500">
                          <span className="font-mono tabular-nums">
                            GPS {formatRelativeTime(driver.lastLocationUpdate, nowMs)}
                          </span>
                          <span aria-hidden="true">·</span>
                          {mapsUrl ? (
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-amber-800 hover:text-amber-900 hover:underline font-mono tabular-nums"
                            >
                              {formatCoordinates(driver.lat, driver.lng)}
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          ) : (
                            <span>No GPS coordinates</span>
                          )}
                        </div>
                      </div>
                    </label>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDriverMobile(isSelected ? '' : driver.mobile)
                      }
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-[#0f172a] text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Select'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-600">
          <span>Click any coordinate to open live location in Google Maps.</span>
          <span className="font-mono tabular-nums font-medium text-slate-900 shrink-0">
            {ZONES.length} zones
          </span>
        </div>
      </section>
    </div>
  );
}
