import { useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import type { Trip, TripStatus } from '../types';
import {
  canCancelTrip,
  canEditTripFare,
  canReassignTrip,
  formatCurrencyINR,
  formatRelativeTime,
  formatTripStatusLabel,
  validateFareEdit,
} from '../utils/dispatchLogic';

interface TripsTabProps {
  trips: Trip[];
  loading: boolean;
  nowMs: number;
  onUpdateFare: (tripId: string, newFare: number) => Promise<void>;
  onOpenReassign: (trip: Trip) => void;
  onCancelTrip: (tripId: string) => Promise<void>;
  onUpdateSettlement: (tripId: string, settlement: {
    vendorCommissionAmount: number;
    driverBalanceAmount: number;
    vendorCommissionPaid: boolean;
    driverBalancePaid: boolean;
  }) => Promise<void>;
  onGoToDispatch: () => void;
}

type StatusFilter = 'all' | 'active' | TripStatus;

const STATUS_STYLE: Record<TripStatus, string> = {
  searching: 'text-amber-700 font-semibold',
  accepted: 'text-blue-700 font-semibold',
  arrived: 'text-blue-800 font-semibold',
  started: 'text-indigo-700 font-semibold',
  completed: 'text-emerald-700 font-medium',
  cancelled: 'text-red-700 font-medium',
};

export function TripsTab({
  trips,
  loading,
  nowMs,
  onUpdateFare,
  onOpenReassign,
  onCancelTrip,
  onUpdateSettlement,
  onGoToDispatch,
}: TripsTabProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [fareDraft, setFareDraft] = useState('');
  const [fareError, setFareError] = useState<string | null>(null);
  const [savingFare, setSavingFare] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [settlementTripId, setSettlementTripId] = useState<string | null>(null);
  const [settlementDrafts, setSettlementDrafts] = useState<Record<string, {
    vendorCommissionAmount: string; driverBalanceAmount: string;
    vendorCommissionPaid: boolean; driverBalancePaid: boolean;
  }>>({});
  const [savingSettlementId, setSavingSettlementId] = useState<string | null>(null);

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trips.filter((trip) => {
      if (filter === 'active') {
        if (trip.status === 'completed' || trip.status === 'cancelled') return false;
      } else if (filter !== 'all' && trip.status !== filter) {
        return false;
      }

      if (!q) return true;
      return (
        trip.id.toLowerCase().includes(q) ||
        trip.customerName.toLowerCase().includes(q) ||
        trip.customerPhone.toLowerCase().includes(q) ||
        trip.pickupAddress.toLowerCase().includes(q) ||
        trip.dropAddress.toLowerCase().includes(q) ||
        trip.approxLocation.toLowerCase().includes(q) ||
        trip.assignedDriverName.toLowerCase().includes(q) ||
        trip.assignedDriverMobile.toLowerCase().includes(q)
      );
    });
  }, [trips, filter, searchQuery]);

  const counts = useMemo(() => {
    const map = {
      all: trips.length,
      active: 0,
      searching: 0,
      accepted: 0,
      arrived: 0,
      started: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const trip of trips) {
      map[trip.status] += 1;
      if (trip.status !== 'completed' && trip.status !== 'cancelled') {
        map.active += 1;
      }
    }
    return map;
  }, [trips]);

  const startEditFare = (trip: Trip) => {
    setEditingTripId(trip.id);
    setFareDraft(String(trip.fare));
    setFareError(null);
    setConfirmCancelId(null);
  };

  const cancelEditFare = () => {
    setEditingTripId(null);
    setFareDraft('');
    setFareError(null);
  };

  const saveFare = async (tripId: string) => {
    const check = validateFareEdit(fareDraft);
    if (!check.valid) {
      setFareError(check.error);
      return;
    }
    setSavingFare(true);
    try {
      await onUpdateFare(tripId, check.fare);
      cancelEditFare();
    } finally {
      setSavingFare(false);
    }
  };

  const handleConfirmCancel = async (tripId: string) => {
    setCancellingId(tripId);
    try {
      await onCancelTrip(tripId);
      setConfirmCancelId(null);
    } finally {
      setCancellingId(null);
    }
  };

  const filterTabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'active', label: 'Active', count: counts.active },
    { id: 'searching', label: 'Searching', count: counts.searching },
    { id: 'accepted', label: 'Accepted', count: counts.accepted },
    { id: 'started', label: 'Started', count: counts.started },
    { id: 'completed', label: 'Completed', count: counts.completed },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <section
      aria-labelledby="live-trips-heading"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 id="live-trips-heading" className="text-base font-semibold text-slate-900">
              Live Trips & Pricing
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Edit fare (₹) inline on any active or pending trip—updates sync live to the driver app.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, zone, driver..."
              aria-label="Search trips"
              className="w-full h-9 pl-9 pr-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
            />
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filter trips by status"
          className="inline-flex max-w-full items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[920px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <th className="py-3 pl-5 pr-3 whitespace-nowrap">Trip / Created</th>
              <th className="py-3 px-3 whitespace-nowrap">Customer</th>
              <th className="py-3 px-3 whitespace-nowrap">Route & Zone</th>
              <th className="py-3 px-3 whitespace-nowrap">Status</th>
              <th className="py-3 px-3 whitespace-nowrap">Driver</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">Fare (₹)</th>
              <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-slate-500 text-sm">
                  Loading trips...
                </td>
              </tr>
            ) : filteredTrips.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-14 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No trips match this view
                  </p>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    {trips.length === 0
                      ? 'Create your first booking to start dispatching.'
                      : 'Try clearing your search or switching the status filter.'}
                  </p>
                  {trips.length === 0 && (
                    <button
                      type="button"
                      onClick={onGoToDispatch}
                      className="px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Create First Booking
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filteredTrips.map((trip) => {
                const isEditingFare = editingTripId === trip.id;
                const isConfirmingCancel = confirmCancelId === trip.id;
                const editable = canEditTripFare(trip.status);
                const reassignable = canReassignTrip(trip.status);
                const cancellable = canCancelTrip(trip.status);

                return (
                  <>
                  <tr
                    key={trip.id}
                    className="hover:bg-slate-50/80 transition-colors align-top"
                  >
                    <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                        {trip.id.slice(0, 12)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                        {formatRelativeTime(trip.createdAt, nowMs)}
                      </p>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <p className="font-medium text-slate-900">{trip.customerName}</p>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                        {trip.customerPhone}
                      </p>
                    </td>

                    <td className="py-3.5 px-3 max-w-[260px]">
                      <p className="text-slate-900 text-xs font-medium truncate" title={trip.pickupAddress}>
                        From: {trip.pickupAddress}
                      </p>
                      <p className="text-slate-600 text-xs truncate mt-0.5" title={trip.dropAddress}>
                        To: {trip.dropAddress}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {trip.approxLocation} · {trip.vehicleType}
                      </p>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className={`text-xs ${STATUS_STYLE[trip.status]}`}>
                        {formatTripStatusLabel(trip.status)}
                      </span>
                      {trip.rejectedBy.length > 0 && (
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                          {trip.rejectedBy.length} declined
                        </p>
                      )}
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {trip.assignedDriverMobile ? (
                        <div>
                          <p className="text-xs font-medium text-slate-900">
                            {trip.assignedDriverName || 'Assigned Driver'}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {trip.assignedDriverMobile}
                          </p>
                        </div>
                      ) : trip.status === 'searching' ? (
                        <p className="text-xs text-amber-800 font-medium">
                          Broadcast ({trip.approxLocation})
                        </p>
                      ) : (
                        <p className="text-xs text-slate-400">Unassigned</p>
                      )}
                    </td>

                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      {isEditingFare ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <div className="inline-flex items-center gap-1">
                            <span className="text-xs text-slate-500">₹</span>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              autoFocus
                              value={fareDraft}
                              onChange={(e) => {
                                setFareDraft(e.target.value);
                                if (fareError) setFareError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveFare(trip.id);
                                if (e.key === 'Escape') cancelEditFare();
                              }}
                              aria-label={`New fare for ${trip.customerName}`}
                              className="w-20 h-8 px-2 text-right font-mono tabular-nums text-xs border border-amber-500 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                            <button
                              type="button"
                              disabled={savingFare}
                              onClick={() => saveFare(trip.id)}
                              aria-label={`Save fare for ${trip.customerName}`}
                              className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#0f172a] text-white hover:bg-slate-800 disabled:bg-slate-300"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditFare}
                              aria-label={`Cancel fare edit for ${trip.customerName}`}
                              className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {fareError && (
                            <p role="alert" className="text-[11px] text-red-700">
                              {fareError}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="inline-flex flex-col items-end">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrencyINR(trip.fare)}
                          </span>
                          {editable && (
                            <button
                              type="button"
                              onClick={() => startEditFare(trip)}
                              aria-label={`Edit fare for ${trip.customerName}`}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 hover:text-amber-900 hover:underline whitespace-nowrap"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              Edit Fare (₹)
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      {isConfirmingCancel ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={cancellingId === trip.id}
                            onClick={() => handleConfirmCancel(trip.id)}
                            className="px-2.5 py-1.5 rounded-md bg-red-700 hover:bg-red-800 text-white text-xs font-semibold whitespace-nowrap"
                          >
                            {cancellingId === trip.id ? 'Cancelling...' : 'Confirm Cancel'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium whitespace-nowrap"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-2">
                          {reassignable && (
                            <button
                              type="button"
                              onClick={() => onOpenReassign(trip)}
                              aria-label={`Reassign trip for ${trip.customerName}`}
                              className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              Reassign
                            </button>
                          )}
                          {cancellable && (
                            <button
                              type="button"
                              onClick={() => {
                                cancelEditFare();
                                setConfirmCancelId(trip.id);
                              }}
                              aria-label={`Cancel trip for ${trip.customerName}`}
                              className="px-2.5 py-1.5 rounded-md border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <XCircle className="w-3 h-3" aria-hidden="true" />
                              Cancel
                            </button>
                          )}
                          {trip.status === 'completed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSettlementTripId(settlementTripId === trip.id ? null : trip.id);
                                setSettlementDrafts((current) => ({
                                  ...current,
                                  [trip.id]: current[trip.id] ?? {
                                    vendorCommissionAmount: String(trip.vendorCommissionAmount ?? 0),
                                    driverBalanceAmount: String(trip.driverBalanceAmount ?? 0),
                                    vendorCommissionPaid: trip.vendorCommissionPaid === true,
                                    driverBalancePaid: trip.driverBalancePaid === true,
                                  },
                                }));
                              }}
                              className="px-2.5 py-1.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold whitespace-nowrap"
                            >
                              {settlementTripId === trip.id ? 'Close' : 'Settlement'}
                            </button>
                          )}
                          {!reassignable && !cancellable && trip.status !== 'completed' && (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                  {trip.status === 'completed' && settlementTripId === trip.id && (
                    <tr className="bg-slate-50">
                      <td colSpan={7} className="px-5 py-4">
                        {(() => {
                          const draft = settlementDrafts[trip.id] ?? {
                            vendorCommissionAmount: String(trip.vendorCommissionAmount ?? 0),
                            driverBalanceAmount: String(trip.driverBalanceAmount ?? 0),
                            vendorCommissionPaid: trip.vendorCommissionPaid === true,
                            driverBalancePaid: trip.driverBalancePaid === true,
                          };
                          const patch = (key: keyof typeof draft, value: string | boolean) =>
                            setSettlementDrafts((current) => ({ ...current, [trip.id]: { ...draft, [key]: value } }));
                          return (
                            <div className="max-w-3xl space-y-3">
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-slate-900">Trip settlement</p>
                                  <p className="text-xs text-slate-500">Record the amounts and confirm each payout separately.</p>
                                </div>
                                <span className="text-xs font-semibold text-slate-700">{trip.settlementStatus ?? 'PENDING'}</span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <label className="text-xs text-slate-600">
                                  Vendor commission (₹)
                                  <input type="number" min="0" step="0.01" value={draft.vendorCommissionAmount}
                                    onChange={(e) => patch('vendorCommissionAmount', e.target.value)}
                                    className="mt-1 w-full h-9 rounded-md border border-slate-300 px-3 text-sm text-slate-900" />
                                  <span className="mt-2 flex items-center gap-2">
                                    <input type="checkbox" checked={draft.vendorCommissionPaid}
                                      onChange={(e) => patch('vendorCommissionPaid', e.target.checked)} />
                                    Confirmed paid
                                  </span>
                                </label>
                                <label className="text-xs text-slate-600">
                                  Driver balance (₹)
                                  <input type="number" min="0" step="0.01" value={draft.driverBalanceAmount}
                                    onChange={(e) => patch('driverBalanceAmount', e.target.value)}
                                    className="mt-1 w-full h-9 rounded-md border border-slate-300 px-3 text-sm text-slate-900" />
                                  <span className="mt-2 flex items-center gap-2">
                                    <input type="checkbox" checked={draft.driverBalancePaid}
                                      onChange={(e) => patch('driverBalancePaid', e.target.checked)} />
                                    Confirmed paid
                                  </span>
                                </label>
                              </div>
                              <button type="button" disabled={savingSettlementId === trip.id}
                                onClick={async () => {
                                  const vendorCommissionAmount = Number(draft.vendorCommissionAmount);
                                  const driverBalanceAmount = Number(draft.driverBalanceAmount);
                                  if (!Number.isFinite(vendorCommissionAmount) || vendorCommissionAmount < 0 ||
                                      !Number.isFinite(driverBalanceAmount) || driverBalanceAmount < 0) return;
                                  setSavingSettlementId(trip.id);
                                  try {
                                    await onUpdateSettlement(trip.id, {
                                      vendorCommissionAmount, driverBalanceAmount,
                                      vendorCommissionPaid: draft.vendorCommissionPaid,
                                      driverBalancePaid: draft.driverBalancePaid,
                                    });
                                  } finally { setSavingSettlementId(null); }
                                }}
                                className="px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-semibold disabled:opacity-50">
                                {savingSettlementId === trip.id ? 'Saving…' : 'Save settlement'}
                              </button>
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  )}
                  </>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
