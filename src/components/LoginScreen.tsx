import { useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { ADMIN_PIN } from '../firebase.js';

interface LoginScreenProps {
  onAuthenticated: () => void;
  isLiveFirestore: boolean;
}

export function LoginScreen({ onAuthenticated, isLiveFirestore }: LoginScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = pin.trim();
    if (!cleaned) {
      setError('Enter the admin PIN to continue.');
      return;
    }
    if (cleaned !== ADMIN_PIN) {
      setError('Incorrect PIN. Check ADMIN_PIN in src/firebase.js (default: 1234).');
      return;
    }
    setError('');
    onAuthenticated();
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col justify-center items-center px-6 py-12">
      <div className="w-full max-w-[440px]">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-10 h-10 rounded-lg bg-[#0f172a] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-amber-400" aria-hidden="true" />
          </div>
          <div className="text-left">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
              CityCab Dispatch
            </h1>
            <p className="text-xs text-slate-500">
              Admin Operations Desk · {isLiveFirestore ? 'Cloud Firestore' : 'Local Preview'}
            </p>
          </div>
        </div>

        <main className="bg-white border border-slate-200 rounded-xl p-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
              Sign in with Admin PIN
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Manage live zone bookings, trip fares, and driver activation codes.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
              <label
                htmlFor="admin-pin-input"
                className="block text-sm font-medium text-slate-700 mb-2"
              >
                Admin PIN
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="admin-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  autoFocus
                  placeholder="Enter PIN (default 1234)"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value);
                    if (error) setError('');
                  }}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'admin-pin-error' : 'admin-pin-hint'}
                  className="w-full h-11 pl-10 pr-4 bg-white border border-slate-300 rounded-lg text-base font-mono tabular-nums tracking-[0.2em] text-slate-900 placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition-shadow"
                />
              </div>
              {error ? (
                <p id="admin-pin-error" role="alert" className="text-xs font-medium text-red-700 mt-2">
                  {error}
                </p>
              ) : (
                <p id="admin-pin-hint" className="text-xs text-slate-500 mt-2">
                  Default PIN is <span className="font-mono font-medium text-slate-700">1234</span>. Update it anytime in <span className="font-mono">src/firebase.js</span>.
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full h-11 px-4 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-500 whitespace-nowrap"
            >
              Unlock Dispatch Desk
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}
