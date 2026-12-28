import { useEffect, useState } from 'react';
import { Radio, X } from 'lucide-react';
import { ZONES } from '../firebase.js';
import type { Driver, Trip } from '../types';
import { formatCurrencyINR } from '../utils/dispatchLogic';

interface ReassignModalProps {
  trip: Trip | null;
  drivers: Driver[];
  onClose: () => void;
  onConfirm: (tripId: string, driverMobile: string, driverName: string, zone: string) => Promise<void>;
}

export function ReassignModal({ trip, onClose, onConfirm }: ReassignModalProps) {
  const [zone, setZone] = useState(trip?.approxLocation ?? ZONES[0]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (trip) setZone(trip.approxLocation || ZONES[0]);
  }, [trip]);

  useEffect(() => {
    if (!trip) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [trip, onClose]);

  if (!trip) return null;

  const handleSubmit = async () => {
    if (!zone || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(trip.id, '', '', zone);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="reassign-modal-title" className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 id="reassign-modal-title" className="text-base font-semibold text-slate-900">Reopen Trip for Dispatch</h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">{trip.id} · {trip.customerName} · {formatCurrencyINR(trip.fare)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-6 space-y-4">
          <label htmlFor="reopen-zone-select" className="block text-sm font-medium text-slate-700">Service zone</label>
          <select id="reopen-zone-select" value={zone} onChange={e => setZone(e.target.value)} className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500">
            {ZONES.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm text-slate-600 leading-relaxed">
            <Radio className="w-4 h-4 inline mr-2 text-amber-600" />
            The previous driver assignment will be cleared. The trip returns to OPEN for the first eligible, approved driver to claim. No driver is manually selected.
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700">Cancel</button>
          <button type="button" disabled={!zone || submitting} onClick={handleSubmit} className="px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold">{submitting ? 'Reopening…' : 'Reopen to Eligible Drivers'}</button>
        </div>
      </div>
    </div>
  );
}
