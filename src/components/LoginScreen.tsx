import { useState, type FormEvent } from 'react';
import { ArrowRight, LockKeyhole, ShieldCheck } from 'lucide-react';
import { getIdTokenResult, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../firebase.js';

interface LoginScreenProps {
  onAuthenticated: () => void;
  isLiveFirestore: boolean;
}

export function LoginScreen({ onAuthenticated, isLiveFirestore }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!auth || !isFirebaseConfigured) return;
    setLoading(true);
    setError('');
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const token = await getIdTokenResult(credential.user, true);
      if (token.claims.role !== 'admin') {
        await signOut(auth);
        throw new Error('This Firebase account is not authorized as a Get Taxi administrator.');
      }
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col justify-center items-center px-6 py-12">
      <div className="w-full max-w-[440px]">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-10 h-10 rounded-lg bg-[#0f172a] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-amber-400" aria-hidden="true" />
          </div>
          <div className="text-left">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">Get Taxi Dispatch</h1>
            <p className="text-xs text-slate-500">Administrator Operations Desk · {isLiveFirestore ? 'Secure Firebase' : 'Local Preview'}</p>
          </div>
        </div>
        <main className="bg-white border border-slate-200 rounded-xl p-8">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
              {isLiveFirestore ? 'Administrator sign in' : 'Preview workspace'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {isLiveFirestore
                ? 'Sign in with the Firebase account provisioned for Get Taxi administrators.'
                : 'Preview data is stored only in this browser and is not connected to Firebase.'}
            </p>
          </div>
          {isLiveFirestore ? (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-slate-700 mb-2">Admin email</label>
                <input id="admin-email" type="email" autoComplete="username" required value={email}
                  onChange={e => setEmail(e.target.value)} placeholder="admin@example.com"
                  className="w-full h-11 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700 mb-2">Password</label>
                <div className="relative">
                  <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input id="admin-password" type="password" autoComplete="current-password" required value={password}
                    onChange={e => setPassword(e.target.value)} placeholder="Firebase account password"
                    className="w-full h-11 pl-10 pr-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
                </div>
              </div>
              {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}
              <button type="submit" disabled={loading}
                className="w-full h-11 px-4 rounded-lg bg-[#0f172a] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2">
                {loading ? 'Signing in…' : 'Sign in securely'} <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <button type="button" onClick={onAuthenticated}
              className="w-full h-11 px-4 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-sm font-semibold">
              Open local preview
            </button>
          )}
        </main>
      </div>
    </div>
  );
}
