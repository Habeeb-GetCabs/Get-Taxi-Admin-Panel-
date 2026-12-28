import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowUpRight } from 'lucide-react';
import { auth, isFirebaseConfigured } from './firebase.js';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import type { Driver, PanelTab, ToastMessage, Trip, VehicleType } from './types';
import {
  approveDriver,
  cancelTrip,
  createTrip,
  reassignTrip,
  regenerateDriverCode,
  resetPreviewData,
  subscribeDrivers,
  subscribeTrips,
  toggleDriverSuspension,
  updateTripFare,
  updateTripSettlement,
} from './services/dataService';
import {
  computeFleetSummary,
  generateUniqueActivationCode,
} from './utils/dispatchLogic';
import { LoginScreen } from './components/LoginScreen';
import { Sidebar } from './components/Sidebar';
import { DispatchTab } from './components/DispatchTab';
import { TripsTab } from './components/TripsTab';
import { DriversTab } from './components/DriversTab';
import { ReassignModal } from './components/ReassignModal';
import { SetupModal } from './components/SetupModal';
import { Toast } from './components/Toast';

const TAB_TITLES: Record<PanelTab, { title: string; subtitle: string }> = {
  dispatch: {
    title: 'Create Booking & Dispatch',
    subtitle: 'Create an open trip for eligible drivers in the selected service zone.',
  },
  trips: {
    title: 'Live Trips & Changeable Price',
    subtitle: 'Real-time open trips with live fare editing, reopening, and cancellation.',
  },
  drivers: {
    title: 'Driver Approvals & Activation Codes',
    subtitle: 'Approve pending signups, issue 6-digit codes, and manage active driver accounts.',
  },
};

export default function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [activeTab, setActiveTab] = useState<PanelTab>('dispatch');
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loadingDrivers, setLoadingDrivers] = useState(true);
  const [loadingTrips, setLoadingTrips] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [reassignTarget, setReassignTarget] = useState<Trip | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const firebaseAuth = auth;
    if (!isFirebaseConfigured || !firebaseAuth) {
      setAuthReady(true);
      return;
    }
    return onAuthStateChanged(firebaseAuth, async (user) => {
      if (!user) {
        setAuthenticated(false);
        setAuthReady(true);
        return;
      }
      try {
        const token = await user.getIdTokenResult(true);
        if (token.claims.role === 'admin') {
          setAuthenticated(true);
        } else {
          await signOut(firebaseAuth);
          setAuthenticated(false);
        }
      } catch {
        await signOut(firebaseAuth);
        setAuthenticated(false);
      } finally {
        setAuthReady(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    setLoadingDrivers(true);
    setLoadingTrips(true);
    setSyncError(null);

    const unsubDrivers = subscribeDrivers(
      (list) => {
        setDrivers(list);
        setLoadingDrivers(false);
      },
      (message) => {
        setSyncError(message);
        setLoadingDrivers(false);
      }
    );

    const unsubTrips = subscribeTrips(
      (list) => {
        setTrips(list);
        setLoadingTrips(false);
      },
      (message) => {
        setSyncError(message);
        setLoadingTrips(false);
      }
    );

    return () => {
      unsubDrivers();
      unsubTrips();
    };
  }, [authenticated]);

  const summary = useMemo(
    () => computeFleetSummary(drivers, trips),
    [drivers, trips]
  );

  const handleLoginSuccess = () => {
    if (!isFirebaseConfigured) setAuthenticated(true);
  };

  const handleSignOut = () => {
    if (auth) void signOut(auth);
    setAuthenticated(false);
    setActiveTab('dispatch');
  };

  const handleCreateTrip = async (payload: {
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
  }) => {
    try {
      const created = await createTrip(payload);
      if (created.tripAccessOtp) {
        try { await navigator.clipboard.writeText(created.tripAccessOtp); } catch { /* OTP remains visible in toast */ }
        showToast(`Trip created. Access OTP: ${created.tripAccessOtp} (copied if clipboard permission was available)`);
      } else {
        showToast(`Trip opened for eligible drivers in ${payload.approxLocation}`);
      }
      setActiveTab('trips');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to create trip.',
        'error'
      );
      throw err;
    }
  };

  const handleUpdateFare = async (tripId: string, newFare: number) => {
    try {
      await updateTripFare(tripId, newFare);
      showToast(`Fare updated to ₹${newFare}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not update fare.',
        'error'
      );
      throw err;
    }
  };

  const handleReassignConfirm = async (
    tripId: string,
    driverMobile: string,
    driverName: string,
    zone: string
  ) => {
    try {
      const tripAccessOtp = await reassignTrip(tripId, '', '', zone);
      if (tripAccessOtp) {
        try { await navigator.clipboard.writeText(tripAccessOtp); } catch { /* OTP remains visible in toast */ }
        showToast(`Trip reopened for ${zone}. New Trip Access OTP: ${tripAccessOtp}`);
      } else {
        showToast(`Trip reopened for the first eligible driver in ${zone}`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not reassign trip.',
        'error'
      );
      throw err;
    }
  };

  const handleUpdateSettlement = async (tripId: string, settlement: {
    vendorCommissionAmount: number;
    driverBalanceAmount: number;
    vendorCommissionPaid: boolean;
    driverBalancePaid: boolean;
  }) => {
    try {
      await updateTripSettlement(tripId, settlement);
      showToast('Settlement details saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save settlement.', 'error');
      throw err;
    }
  };

  const handleCancelTrip = async (tripId: string) => {
    try {
      await cancelTrip(tripId);
      showToast('Trip marked as cancelled', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not cancel trip.',
        'error'
      );
      throw err;
    }
  };

  const handleApproveDriver = async (driver: Driver): Promise<string> => {
    const previewCode = generateUniqueActivationCode(drivers.map((d) => d.activationCode));
    try {
      const code = await approveDriver(driver.id, previewCode);
      showToast(`${driver.name} approved. Activation code: ${code}`);
      return code;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to approve driver.',
        'error'
      );
      throw err;
    }
  };

  const handleRegenerateCode = async (driver: Driver): Promise<string> => {
    const previewCode = generateUniqueActivationCode(drivers.map((d) => d.activationCode));
    try {
      const code = await regenerateDriverCode(driver.id, previewCode);
      showToast(`New activation code for ${driver.name}: ${code}`);
      return code;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to regenerate code.',
        'error'
      );
      throw err;
    }
  };

  const handleToggleSuspension = async (driver: Driver): Promise<string | null> => {
    const nextStatus = driver.status === 'suspended' ? 'approved' : 'suspended';
    try {
      const activationCode = await toggleDriverSuspension(driver.id, nextStatus);
      showToast(
        nextStatus === 'suspended'
          ? `${driver.name} suspended`
          : `${driver.name} restored. New activation code: ${activationCode ?? 'contact dispatch'}`,
        'info'
      );
      return activationCode;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update driver status.',
        'error'
      );
      throw err;
    }
  };

  const handleCopyCode = async (code: string, driverName: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Copied code ${code} for ${driverName}`);
    } catch {
      showToast(`Activation code: ${code}`, 'info');
    }
  };

  const handleResetPreview = () => {
    resetPreviewData();
    showToast('Preview data restored to default fleet', 'info');
  };

  if (!authReady) {
    return <div className="min-h-screen grid place-items-center text-sm text-slate-500">Checking administrator session…</div>;
  }

  if (!authenticated) {
    return (
      <LoginScreen
        onAuthenticated={handleLoginSuccess}
        isLiveFirestore={isFirebaseConfigured}
      />
    );
  }

  const currentMeta = TAB_TITLES[activeTab];

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col lg:flex-row">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onlineDriversCount={summary.onlineDrivers}
        activeTripsCount={summary.activeTrips}
        pendingApprovalsCount={summary.pendingApprovals}
        isLiveFirestore={isFirebaseConfigured}
        onOpenSetup={() => setSetupOpen(true)}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop top header bar */}
        <header className="hidden lg:flex h-16 px-8 bg-white border-b border-slate-200 items-center justify-between gap-8 sticky top-0 z-20">
          <h1 className="text-lg font-semibold text-slate-900 tracking-tight whitespace-nowrap truncate">
            {currentMeta.title}
          </h1>

          <div className="flex items-center gap-4 shrink-0">
            <span className="text-xs text-slate-500 whitespace-nowrap">
              {isFirebaseConfigured ? 'Firestore Live Sync' : 'Preview Workspace'}
            </span>
            {activeTab !== 'dispatch' && (
              <button
                type="button"
                onClick={() => setActiveTab('dispatch')}
                className="px-3.5 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-500"
              >
                New Booking
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Quiet mobile page heading */}
          <div className="lg:hidden">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {currentMeta.title}
            </h1>
            <p className="text-sm text-slate-500 mt-1">{currentMeta.subtitle}</p>
          </div>

          {/* Preview mode notice when firebase.js still has placeholder credentials */}
          {!isFirebaseConfigured && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-amber-950">
                <span className="font-semibold">Local preview mode active.</span>{' '}
                Paste your Firebase Web App credentials into{' '}
                <span className="font-mono font-medium">src/firebase.js</span> to sync live with Firestore.
              </p>
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="text-xs font-semibold text-amber-900 hover:text-amber-950 inline-flex items-center gap-1 whitespace-nowrap shrink-0 underline underline-offset-2"
              >
                View Setup Guide
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Firestore error banner */}
          {syncError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-xl px-5 py-3 flex items-start gap-2.5 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{syncError}</span>
            </div>
          )}

          {/* Compact 4-column summary strip with uniform 1px grid hairlines */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Online Drivers</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {summary.onlineDrivers}
              </p>
            </div>
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Active Trips</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {summary.activeTrips}
              </p>
            </div>
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Searching Broadcasts</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                {summary.searchingTrips}
              </p>
            </div>
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Pending Approvals</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {summary.pendingApprovals}
              </p>
            </div>
          </div>

          {activeTab === 'dispatch' && (
            <DispatchTab
              drivers={drivers}
              onCreateTrip={handleCreateTrip}
              loading={loadingDrivers}
              nowMs={nowMs}
            />
          )}

          {activeTab === 'trips' && (
            <TripsTab
              trips={trips}
              loading={loadingTrips}
              nowMs={nowMs}
              onUpdateFare={handleUpdateFare}
              onOpenReassign={(trip) => setReassignTarget(trip)}
              onCancelTrip={handleCancelTrip}
              onUpdateSettlement={handleUpdateSettlement}
              onGoToDispatch={() => setActiveTab('dispatch')}
            />
          )}

          {activeTab === 'drivers' && (
            <DriversTab
              drivers={drivers}
              loading={loadingDrivers}
              nowMs={nowMs}
              onApproveDriver={handleApproveDriver}
              onRegenerateCode={handleRegenerateCode}
              onToggleSuspension={handleToggleSuspension}
              onCopyCode={handleCopyCode}
            />
          )}
        </main>
      </div>

      <ReassignModal
        trip={reassignTarget}
        drivers={drivers}
        onClose={() => setReassignTarget(null)}
        onConfirm={handleReassignConfirm}
      />

      <SetupModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        isLiveFirestore={isFirebaseConfigured}
        onResetPreview={handleResetPreview}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
