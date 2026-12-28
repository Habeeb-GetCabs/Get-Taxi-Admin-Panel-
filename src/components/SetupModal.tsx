import { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';

interface SetupModalProps {
  open: boolean;
  onClose: () => void;
  isLiveFirestore: boolean;
  onResetPreview: () => void;
}

export function SetupModal({ open, onClose, isLiveFirestore, onResetPreview }: SetupModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="setup-modal-title" className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="setup-modal-title" className="text-base font-semibold text-slate-900">Get Taxi Firebase Setup</h2>
            <p className="text-xs text-slate-500 mt-0.5">Status: <span className={`font-medium ${isLiveFirestore ? 'text-emerald-700' : 'text-amber-700'}`}>{isLiveFirestore ? 'Firebase web configuration detected' : 'Local Preview Mode'}</span></p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close setup guide" className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto text-sm text-slate-700">
          <section>
            <h3 className="font-semibold text-slate-900 mb-1.5">1. Connect the shared Firebase project</h3>
            <p className="text-slate-600 mb-3">Open <span className="font-mono text-slate-900">src/firebase.js</span> and replace the placeholder values in <span className="font-mono">firebaseConfig</span> with the Web App configuration from Firebase Console. Use the same Firebase project configured in the native Driver App.</p>
            <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed">{`export const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef"
};`}</pre>
          </section>

          <section className="pt-4 border-t border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-1.5">2. Provision administrator access</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>Enable Email/Password in Firebase Authentication and create your administrator user.</li>
              <li>Assign the custom claim <span className="font-mono text-slate-900">role=admin</span> using <span className="font-mono text-slate-900">scripts/set-admin-claim.mjs</span> in this repository.</li>
              <li>The old client-side PIN has been removed. A browser-only PIN is not accepted as administrator authentication.</li>
            </ul>
          </section>

          <section className="pt-4 border-t border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-1.5">3. Deploy the trusted backend</h3>
            <p className="text-slate-600 mb-2">From the Admin repository root, install the Functions dependencies and deploy to a staging Firebase project first:</p>
            <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed">{`npm --prefix functions install
npm --prefix functions run build
firebase use --add
firebase deploy --only functions,firestore:rules,firestore:indexes`}</pre>
            <p className="text-xs text-red-700 mt-2">Do not deploy the restrictive rules to production until both clients have been migrated and staging tests pass. Legacy app builds still perform direct trip writes.</p>
          </section>

          <section className="pt-4 border-t border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-1.5">4. Shared Firestore contract</h3>
            <div className="space-y-2 text-xs text-slate-600">
              <p><span className="font-mono text-slate-900">drivers/&#123;10-digit-mobile&#125;</span> stores driver profile, approval, activation state, online state and location. The private <span className="font-mono text-slate-900">driverSecrets/&#123;mobile&#125;</span> collection stores only salted activation-code hashes; clients cannot read it.</p>
              <p><span className="font-mono text-slate-900">trips/&#123;auto-id&#125;</span> stores an OPEN trip, customer/route details, service zone, vehicle type, fare and required per-trip <span className="font-mono">tariff_config</span> snapshot. Statuses: OPEN, CLAIMED, ARRIVED, STARTED, COMPLETED, CANCELLED.</p>
              <p><span className="font-mono text-slate-900">tripSecrets/&#123;trip-id&#125;</span> is private and holds the salted hash for the one-time Trip Access OTP. The raw OTP is shown once to dispatch and consumed on a successful claim.</p>
              <p>Only trusted callable Functions can create trips, claim them, change lifecycle state, edit fare, approve/suspend drivers, cancel or reopen trips.</p>
            </div>
          </section>

          <section className="pt-4 border-t border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-1.5">5. Zones and vehicle types</h3>
            <p className="text-slate-600">Keep <span className="font-mono text-slate-900">ZONES</span> and <span className="font-mono text-slate-900">VEHICLE_TYPES</span> in <span className="font-mono text-slate-900">src/firebase.js</span> aligned with <span className="font-mono text-slate-900">AppConfig.kt</span> in the Android repository. Both clients must use exactly matching zone and vehicle labels.</p>
          </section>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          {!isLiveFirestore ? (
            <button type="button" onClick={() => { onResetPreview(); onClose(); }} className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap">
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Reset Preview Data
            </button>
          ) : <span className="text-xs text-slate-500">Firebase configuration detected</span>}
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap">Done</button>
        </div>
      </div>
    </div>
  );
}
