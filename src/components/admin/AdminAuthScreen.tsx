import {
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { CopyButton } from '../CopyButton';
import { auth, FIREBASE_PROJECT_ID } from '../../lib/firebase';

interface AdminAuthScreenProps {
  unauthorizedUser?: User | null;
}

export function AdminAuthScreen({ unauthorizedUser }: AdminAuthScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showDomainHelp, setShowDomainHelp] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [sendingVerification, setSendingVerification] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : '';

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setShowDomainHelp(false);
    setVerificationSent(false);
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
        setError(
          `Barua pepe au nenosiri si sahihi (${code}). Hakikisha mtumiaji huyu yupo kwenye Firebase project "${FIREBASE_PROJECT_ID}" → Authentication → Users na hana nafasi (space) ya ziada.`
        );
      } else if (code === 'auth/too-many-requests') {
        setError('Majaribio mengi sana ya kuingia. Subiri kidogo kisha ujaribu tena.');
      } else {
        setError(
          `Imeshindikana kuingia (${code || 'unknown'}). Hakikisha umeunda akaunti hii na kuwasha Email/Password kwenye Firebase Console.`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Weka barua pepe yako kwanza juu kisha bofya kubadili nenosiri.');
      return;
    }
    setError(null);
    setNotice(null);
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setNotice(
        `Link ya kubadili nenosiri imetumwa kwenda ${trimmedEmail} (kama akaunti ipo kwenye Firebase Authentication). Angalia inbox au spam.`
      );
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      setError(
        `Imeshindikana kutuma link ya kubadili nenosiri (${code || 'error'}).`
      );
    } finally {
      setSendingReset(false);
    }
  };

  const handleSendVerification = async () => {
    if (!unauthorizedUser) return;
    setError(null);
    setSendingVerification(true);
    try {
      await sendEmailVerification(unauthorizedUser);
      setVerificationSent(true);
    } catch {
      setError('Imeshindikana kutuma link ya uthibitisho. Jaribu tena baadaye.');
    } finally {
      setSendingVerification(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-5 py-16">
      <div className="w-full max-w-md p-8 rounded-lg border border-[#E4E6E8] bg-white space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#4B5563]">
            Biblia Takatifu Desktop · {FIREBASE_PROJECT_ID || 'Firebase Admin'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
            Ingia Kwenye Usimamizi
          </h1>
          <p className="text-sm text-[#4B5563]">
            Tumia barua pepe na nenosiri la msimamizi lililosajiliwa kwenye
            Firebase Authentication.
          </p>
        </div>

        {unauthorizedUser && (
          <div
            role="alert"
            className="p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B] space-y-2.5"
          >
            <p>
              Akaunti <span className="font-mono">{unauthorizedUser.email}</span>{' '}
              haina ruhusa ya msimamizi bado.
            </p>

            {!unauthorizedUser.emailVerified && (
              <div className="pt-2 border-t border-[#FECACA] space-y-2 text-xs text-[#7F1D1D]">
                <p>
                  Email hii haijathibitishwa bado. Thibitisha email yako au ongeza
                  UID hii kwenye Firestore collection{' '}
                  <span className="font-mono font-semibold">admins</span>:
                </p>
                <div className="flex items-center justify-between gap-2 bg-white/70 border border-[#FCA5A5] rounded px-2.5 py-1.5">
                  <span className="font-mono truncate">{unauthorizedUser.uid}</span>
                  <CopyButton value={unauthorizedUser.uid} label="Nakili UID" />
                </div>
                {verificationSent ? (
                  <p className="text-[#166534] font-medium">
                    Link ya uthibitisho imetumwa kwenye email yako. Ifungue kisha
                    ingia upya.
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={sendingVerification}
                    onClick={() => void handleSendVerification()}
                    className="w-full py-2 px-3 text-xs font-medium text-[#7F1D1D] bg-white border border-[#FCA5A5] rounded-md hover:bg-[#FEE2E2] disabled:opacity-60 transition-colors"
                  >
                    {sendingVerification
                      ? 'Inatuma link...'
                      : 'Tuma Link ya Kuthibitisha Email'}
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="text-xs font-medium underline"
            >
              Toka na ujaribu akaunti nyingine
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="p-3.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-sm text-[#166534]"
          >
            {notice}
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

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Barua Pepe</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@mfano.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Nenosiri</span>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ficha nenosiri' : 'Onyesha nenosiri'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111827]"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Inaingia...' : 'Ingia'}
          </button>

          <button
            type="button"
            disabled={sendingReset}
            onClick={() => void handlePasswordReset()}
            className="w-full text-center text-xs font-medium text-[#4B5563] hover:text-[#111827] underline underline-offset-2 disabled:opacity-60"
          >
            {sendingReset
              ? 'Inatuma link...'
              : 'Umesahau nenosiri? Tuma link ya kubadili'}
          </button>
        </form>
      </div>
    </main>
  );
}
