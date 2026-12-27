import { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';

interface SetupModalProps {
  open: boolean;
  onClose: () => void;
  isLiveFirestore: boolean;
  onResetPreview: () => void;
}

export function SetupModal({
  open,
  onClose,
  isLiveFirestore,
  onResetPreview,
}: SetupModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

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
        aria-labelledby="setup-modal-title"
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="setup-modal-title" className="text-base font-semibold text-slate-900">
              Firebase Firestore Setup
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Status:{' '}
              <span
                className={`font-medium ${
                  isLiveFirestore ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isLiveFirestore
                  ? 'Connected to Cloud Firestore'
                  : 'Local Preview Mode (paste credentials to go live)'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup guide"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto text-sm text-slate-700">
          <div>
            <h3 className="font-semibold text-slate-900 mb-1.5">
              1. Paste your Firebase Web App credentials
            </h3>
            <p className="text-slate-600 mb-3">
              Open <span className="font-mono text-slate-900">src/firebase.js</span> and replace the placeholder strings inside <span className="font-mono text-slate-900">firebaseConfig</span> with the credentials from your Firebase Console (Project Settings → Web app).
            </p>
            <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed">
{`export const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "your-app.firebaseapp.com",
  projectId: "your-app",
  storageBucket: "your-app.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef",
};`}
            </pre>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-2">
              2. Exact Firestore schema synced with your Android Driver App
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <p className="font-semibold text-slate-900 font-mono mb-1">
                  drivers/&#123;10-digit-mobile&#125;
                </p>
                <p className="text-slate-600 font-mono leading-relaxed">
                  name, mobile, vehicleType ("Sedan" | "SUV" | "Hatchback" | "Auto"), vehicleNumber, status ("pending" | "approved" | "suspended"), activationCode (6-digit), isActivated, isOnline, lat, lng, approxLocation, lastLocationUpdate
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 font-mono mb-1">
                  trips/&#123;auto-id&#125;
                </p>
                <p className="text-slate-600 font-mono leading-relaxed">
                  customerName, customerPhone, pickupAddress, dropAddress, approxLocation, vehicleType, fare (number), status ("searching" | "accepted" | "arrived" | "started" | "completed" | "cancelled"), assignedDriverMobile ("" for broadcast), assignedDriverName, rejectedBy (string[]), createdAt
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-1">
              3. Quick customization in src/firebase.js
            </h3>
            <p className="text-slate-600">
              Update <span className="font-mono text-slate-900">ADMIN_PIN</span> (default <span className="font-mono">1234</span>), <span className="font-mono text-slate-900">ZONES</span>, and <span className="font-mono text-slate-900">VEHICLE_TYPES</span> in the same file.
            </p>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          {!isLiveFirestore ? (
            <button
              type="button"
              onClick={() => {
                onResetPreview();
                onClose();
              }}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Preview Data
            </button>
          ) : (
            <span className="text-xs text-slate-500">Live Firestore listeners active</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
