import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { useState } from 'react';
import { CopyButton } from '../CopyButton';
import { auth, googleProvider } from '../../lib/firebase';

interface AdminAuthScreenProps {
  unauthorizedEmail?: string | null;
}

export function AdminAuthScreen({ unauthorizedEmail }: AdminAuthScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDomainHelp, setShowDomainHelp] = useState(false);

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : '';

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setShowDomainHelp(false);
    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Email/Password sign-in haijawashwa kwenye Firebase Console (Authentication → Sign-in method → Email/Password).'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setShowDomainHelp(true);
        setError(
          `Domain hii (${currentHost}) haijaruhusiwa kwenye Firebase Authentication → Settings → Authorized domains.`
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Barua pepe au nenosiri si sahihi.');
      } else {
        setError(
          `Imeshindikana kuingia (${code || 'unknown'}). Hakikisha umewasha Email/Password kwenye Firebase Console.`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setShowDomainHelp(false);
    setSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      const message = (err as { message?: string }).message ?? '';

      if (code === 'auth/unauthorized-domain') {
        setShowDomainHelp(true);
        setError(
          `Domain hii (${currentHost}) haijaongezwa kwenye Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setError(
          'Google Sign-In haijawashwa kwenye Firebase Console. Nenda Authentication → Sign-in method → Google → Enable.'
        );
      } else if (code === 'auth/popup-blocked') {
        setError(
          'Kivinjari kimezuia dirisha (popup) la Google. Ruhusu popups kwenye browser yako au ingia kwa Email & Password hapa chini.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setError('Dirisha la kuchagua akaunti ya Google lilifungwa kabla ya kumaliza.');
      } else if (code === 'auth/cancelled-popup-request') {
        setError('Ombi la kuingia lilighairiwa. Bofya tena kujaribu.');
      } else {
        setError(
          `Hitilafu ya Google Sign-In (${code || 'error'}): ${message || 'Jaribu tena au tumia Email & Password.'}`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-5 py-16">
      <div className="w-full max-w-md p-8 rounded-lg border border-[#E4E6E8] bg-white space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#4B5563]">
            Biblia Takatifu Desktop · Firebase Admin
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
            Ingia Kwenye Usimamizi
          </h1>
          <p className="text-sm text-[#4B5563]">
            Akaunti za msimamizi pekee zinazoruhusiwa zinaweza kudhibiti oda,
            matoleo, leseni, na mipangilio ya malipo.
          </p>
        </div>

        {unauthorizedEmail && (
          <div
            role="alert"
            className="p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B] space-y-2"
          >
            <p>
              Akaunti <span className="font-mono">{unauthorizedEmail}</span> haina
              ruhusa ya msimamizi.
            </p>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="text-xs font-medium underline"
            >
              Toka na ujaribu akaunti nyingine
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B] space-y-2"
          >
            <p>{error}</p>
            {showDomainHelp && currentHost && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#FECACA]">
                <span className="font-mono text-xs truncate text-[#7F1D1D]">
                  {currentHost}
                </span>
                <CopyButton value={currentHost} label="Nakili Domain" />
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGoogleLogin()}
          className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] disabled:opacity-60 transition-colors"
        >
          {submitting ? 'Inafungua Google...' : 'Ingia na Google'}
        </button>

        <div className="flex items-center gap-3 text-xs text-[#6B7280]">
          <span className="flex-1 h-px bg-[#E4E6E8]" />
          <span>au Email &amp; Password</span>
          <span className="flex-1 h-px bg-[#E4E6E8]" />
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Barua Pepe</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tsengerema03@gmail.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Nenosiri</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] rounded-md hover:bg-[#F3F4F6] disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Inaingia...' : 'Ingia kwa Barua Pepe'}
          </button>
        </form>
      </div>
    </main>
  );
}
