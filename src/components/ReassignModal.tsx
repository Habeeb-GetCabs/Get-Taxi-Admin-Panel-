import { useEffect, useMemo, useState } from 'react';
import { Radio, UserCheck, X } from 'lucide-react';
import { ZONES } from '../firebase.js';
import type { Driver, Trip } from '../types';
import {
  filterOnlineDriversByZone,
  formatCurrencyINR,
  formatRelativeTime,
} from '../utils/dispatchLogic';

interface ReassignModalProps {
  trip: Trip | null;
  drivers: Driver[];
  onClose: () => void;
  onConfirm: (
    tripId: string,
    driverMobile: string,
    driverName: string,
    zone: string
  ) => Promise<void>;
}

export function ReassignModal({
  trip,
  drivers,
  onClose,
  onConfirm,
}: ReassignModalProps) {
  const [zone, setZone] = useState(trip?.approxLocation ?? ZONES[0]);
  const [mode, setMode] = useState<'broadcast' | 'direct'>('broadcast');
  const [selectedMobile, setSelectedMobile] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!trip) return;
    setZone(trip.approxLocation);
    setMode('broadcast');
    setSelectedMobile('');
  }, [trip]);

  useEffect(() => {
    if (!trip) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [trip, onClose]);

  const zoneDrivers = useMemo(
    () => filterOnlineDriversByZone(drivers, zone),
    [drivers, zone]
  );

  if (!trip) return null;

  const selectedDriver = zoneDrivers.find((d) => d.mobile === selectedMobile);
  const canSubmit =
    mode === 'broadcast' ? Boolean(zone) : Boolean(selectedDriver);

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      if (mode === 'broadcast') {
        await onConfirm(trip.id, '', '', zone);
      } else if (selectedDriver) {
        await onConfirm(trip.id, selectedDriver.mobile, selectedDriver.name, zone);
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reassign-modal-title"
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 id="reassign-modal-title" className="text-base font-semibold text-slate-900">
              Reassign Trip
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {trip.id} · {trip.customerName} · {formatCurrencyINR(trip.fare)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reassign dialog"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <label
              htmlFor="reassign-zone-select"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Zone / Approx Location
            </label>
            <select
              id="reassign-zone-select"
              value={zone}
              onChange={(e) => {
                setZone(e.target.value);
                setSelectedMobile('');
              }}
              className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
            >
              {ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>

          <div
            role="tablist"
            aria-label="Reassign mode"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'broadcast'}
              onClick={() => setMode('broadcast')}
              className={`h-9 px-3 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                mode === 'broadcast'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              Broadcast to Zone
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'direct'}
              onClick={() => setMode('direct')}
              className={`h-9 px-3 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                mode === 'direct'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Direct Assign
            </button>
          </div>

          {mode === 'broadcast' ? (
            <p className="text-sm text-slate-600 leading-relaxed">
              Sets trip status back to <span className="font-mono text-slate-900">searching</span> with no assigned driver so all{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {zoneDrivers.length}
              </span>{' '}
              online driver{zoneDrivers.length === 1 ? '' : 's'} in <span className="font-medium text-slate-900">{zone}</span> receive the alert.
            </p>
          ) : (
            <div>
              {zoneDrivers.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center border border-dashed border-slate-300 rounded-lg">
                  No online approved drivers in {zone} right now. Try broadcasting to the zone or pick another zone.
                </p>
              ) : (
                <fieldset className="space-y-2 max-h-56 overflow-y-auto">
                  <legend className="text-xs font-medium text-slate-600 mb-1">
                    Select an online driver in {zone}
                  </legend>
                  {zoneDrivers.map((driver) => {
                    const checked = selectedMobile === driver.mobile;
                    return (
                      <label
                        key={driver.id}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'border-amber-500 bg-amber-50/50'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="radio"
                            name="reassign-driver"
                            checked={checked}
                            onChange={() => setSelectedMobile(driver.mobile)}
                            className="accent-amber-600"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {driver.name}
                            </p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {driver.vehicleType} · {driver.vehicleNumber || driver.mobile}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
                          {formatRelativeTime(driver.lastLocationUpdate)}
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit || submitting}
            onClick={handleSubmit}
            className="px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold whitespace-nowrap"
          >
            {submitting
              ? 'Updating...'
              : mode === 'broadcast'
              ? `Broadcast to ${zone}`
              : 'Assign Selected Driver'}
          </button>
        </div>
      </div>
    </div>
  );
}
