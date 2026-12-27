import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { ZONES } from '../firebase.js';
import type { Driver } from '../types';
import {
  buildGoogleMapsUrl,
  buildWhatsAppUrl,
  formatRelativeTime,
} from '../utils/dispatchLogic';

interface DriversTabProps {
  drivers: Driver[];
  loading: boolean;
  nowMs: number;
  onApproveDriver: (driver: Driver) => Promise<string>;
  onRegenerateCode: (driver: Driver) => Promise<string>;
  onToggleSuspension: (driver: Driver) => Promise<string | null>;
  onCopyCode: (code: string, driverName: string) => void;
}

interface RecentApproval {
  mobile: string;
  name: string;
  activationCode: string;
}

export function DriversTab({
  drivers,
  loading,
  nowMs,
  onApproveDriver,
  onRegenerateCode,
  onToggleSuspension,
  onCopyCode,
}: DriversTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'approved' | 'suspended'>('all');
  const [busyMobile, setBusyMobile] = useState<string | null>(null);
  const [recentApproval, setRecentApproval] = useState<RecentApproval | null>(null);

  const pendingDrivers = useMemo(
    () => drivers.filter((d) => d.status === 'pending'),
    [drivers]
  );

  const managedDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drivers
      .filter((driver) => {
        if (driver.status === 'pending') return false;
        if (zoneFilter !== 'All' && driver.approxLocation !== zoneFilter) return false;
        if (statusFilter === 'online' && !(driver.isOnline && driver.status === 'approved')) {
          return false;
        }
        if (statusFilter === 'approved' && driver.status !== 'approved') return false;
        if (statusFilter === 'suspended' && driver.status !== 'suspended') return false;
        if (!q) return true;
        return (
          driver.name.toLowerCase().includes(q) ||
          driver.mobile.toLowerCase().includes(q) ||
          driver.vehicleNumber.toLowerCase().includes(q) ||
          driver.vehicleType.toLowerCase().includes(q) ||
          driver.approxLocation.toLowerCase().includes(q) ||
          driver.activationCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [drivers, searchQuery, zoneFilter, statusFilter]);

  const handleApprove = async (driver: Driver) => {
    setBusyMobile(driver.id);
    try {
      const code = await onApproveDriver(driver);
      setRecentApproval({
        mobile: driver.mobile,
        name: driver.name,
        activationCode: code,
      });
    } finally {
      setBusyMobile(null);
    }
  };

  const handleRegenerate = async (driver: Driver) => {
    setBusyMobile(driver.id);
    try {
      const code = await onRegenerateCode(driver);
      setRecentApproval({ mobile: driver.mobile, name: driver.name, activationCode: code });
    } finally {
      setBusyMobile(null);
    }
  };

  const handleToggleSuspend = async (driver: Driver) => {
    setBusyMobile(driver.id);
    try {
      const code = await onToggleSuspension(driver);
      if (driver.status === 'suspended' && code) {
        setRecentApproval({ mobile: driver.mobile, name: driver.name, activationCode: code });
      }
    } finally {
      setBusyMobile(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pending Signups Section */}
      <section
        aria-labelledby="pending-signups-heading"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="pending-signups-heading" className="text-base font-semibold text-slate-900">
              Pending Signups
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Approve new driver registrations to generate a unique 6-digit activation code.
            </p>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums text-amber-700 shrink-0">
            {pendingDrivers.length} waiting
          </span>
        </div>

        {/* Highlight freshly generated code right after approving */}
        {recentApproval && (
          <div className="px-6 py-4 bg-emerald-50/70 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {recentApproval.name} approved — Code:{' '}
                  <span className="font-mono tabular-nums tracking-wider text-emerald-800">
                    {recentApproval.activationCode}
                  </span>
                </p>
                <p className="text-xs text-slate-600">
                  Share this 6-digit code so the driver can activate the Android Driver App.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onCopyCode(recentApproval.activationCode, recentApproval.name)
                }
                className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Copy Code
              </button>
              <a
                href={buildWhatsAppUrl(
                  recentApproval.mobile,
                  recentApproval.name,
                  recentApproval.activationCode
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                Send via WhatsApp
              </a>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-200">
          {loading ? (
            <div className="px-6 py-8 text-sm text-slate-500">Loading driver signups...</div>
          ) : pendingDrivers.length === 0 ? (
            <div className="px-6 py-8 text-center">
              <p className="text-sm font-medium text-slate-900">No pending signups</p>
              <p className="text-xs text-slate-500 mt-1">
                New driver registrations from the Android Driver App will appear here automatically.
              </p>
            </div>
          ) : (
            pendingDrivers.map((driver) => (
              <div
                key={driver.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-slate-900">{driver.name}</p>
                    <span className="text-xs text-amber-700 font-medium">Pending</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
                    {driver.mobile} · {driver.vehicleType} · {driver.vehicleNumber || 'No plate'} · {driver.approxLocation}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyMobile === driver.id}
                  onClick={() => handleApprove(driver)}
                  className="px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  {busyMobile === driver.id ? 'Approving...' : 'Approve & Generate Code'}
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Manage Drivers Table */}
      <section
        aria-labelledby="manage-drivers-heading"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <h2 id="manage-drivers-heading" className="text-base font-semibold text-slate-900">
                Manage Drivers
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live online status, current zone, 6-digit activation codes, and account access.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, mobile, plate"
                  aria-label="Search drivers"
                  className="w-full sm:w-64 h-9 pl-9 pr-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
              </div>

              <select
                aria-label="Filter drivers by zone"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              >
                <option value="All">All Zones</option>
                {ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter drivers by availability"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(
              [
                { id: 'all', label: 'All Drivers' },
                { id: 'online', label: 'Online' },
                { id: 'approved', label: 'Approved' },
                { id: 'suspended', label: 'Suspended' },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 pl-5 pr-3 whitespace-nowrap">Driver</th>
                <th className="py-3 px-3 whitespace-nowrap">Vehicle</th>
                <th className="py-3 px-3 whitespace-nowrap">Status & Presence</th>
                <th className="py-3 px-3 whitespace-nowrap">Current Zone</th>
                <th className="py-3 px-3 whitespace-nowrap">Activation Code</th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {managedDrivers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                    No drivers match the selected filters.
                  </td>
                </tr>
              ) : (
                managedDrivers.map((driver) => {
                  const isSuspended = driver.status === 'suspended';
                  const isBusy = busyMobile === driver.id;
                  const mapsUrl = buildGoogleMapsUrl(driver.lat, driver.lng);

                  return (
                    <tr
                      key={driver.id}
                      className="hover:bg-slate-50/80 transition-colors align-middle"
                    >
                      <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{driver.name}</p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                          {driver.mobile}
                        </p>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="text-xs font-medium text-slate-900">
                          {driver.vehicleType}
                        </p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {driver.vehicleNumber || '—'}
                        </p>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isSuspended ? (
                          <span className="text-xs font-semibold text-red-700">
                            Suspended
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs">
                            <span
                              className={
                                driver.isOnline
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-slate-500 font-medium'
                              }
                            >
                              {driver.isOnline ? 'Online' : 'Offline'}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="text-slate-600">
                              {driver.isActivated ? 'Activated' : 'Not activated'}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="text-xs font-medium text-slate-900">
                          {driver.approxLocation || '—'}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                          <span>{formatRelativeTime(driver.lastLocationUpdate, nowMs)}</span>
                          {mapsUrl && (
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${driver.name} location in Google Maps`}
                              className="inline-flex items-center gap-0.5 text-amber-800 hover:underline"
                            >
                              Map
                              <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {driver.activationCode ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold tabular-nums tracking-wider text-slate-900">
                              {driver.activationCode}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onCopyCode(driver.activationCode, driver.name)
                              }
                              aria-label={`Copy activation code for ${driver.name}`}
                              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                              title="Copy Code"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={buildWhatsAppUrl(
                                driver.mobile,
                                driver.name,
                                driver.activationCode
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Send activation code via WhatsApp to ${driver.name}`}
                              className="p-1.5 rounded-md text-emerald-700 hover:bg-emerald-50"
                              title="Send via WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Not issued</span>
                        )}
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRegenerate(driver)}
                            aria-label={`Regenerate code for ${driver.name}`}
                            className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <RefreshCw className="w-3 h-3" aria-hidden="true" />
                            Regenerate Code
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleSuspend(driver)}
                            aria-label={
                              isSuspended
                                ? `Unsuspend ${driver.name}`
                                : `Suspend ${driver.name}`
                            }
                            className={`px-2.5 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50 ${
                              isSuspended
                                ? 'border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800'
                                : 'border-red-200 bg-white hover:bg-red-50 text-red-700'
                            }`}
                          >
                            {isSuspended ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                Unsuspend
                              </>
                            ) : (
                              <>
                                <Ban className="w-3 h-3" aria-hidden="true" />
                                Suspend
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
