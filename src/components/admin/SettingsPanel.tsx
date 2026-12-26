import { BarChart3, Eye, EyeOff, KeyRound, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CopyButton } from '../CopyButton';
import { useFirebase } from '../../context/FirebaseContext';
import { extractFriendlyFirestoreMessage } from '../../lib/firebase';
import {
  fetchTempMasterKeyConfigAdmin,
  saveLicenseStatus,
  savePaymentSettings,
  saveSiteMetricsBaselineAdmin,
  saveTempMasterKeyConfigAdmin,
  type PaymentAndContactSettings,
} from '../../lib/firestoreService';
import { formatDateTime } from '../../lib/format';

export function SettingsPanel() {
  const { settings, licenseStatus, siteMetrics, refreshSiteMetrics } = useFirebase();
  const [form, setForm] = useState<Omit<PaymentAndContactSettings, 'updatedAt'>>({
    mpesaNumber: settings.mpesaNumber,
    mpesaName: settings.mpesaName,
    mixxByYasNumber: settings.mixxByYasNumber,
    mixxByYasName: settings.mixxByYasName,
    airtelMoneyNumber: settings.airtelMoneyNumber,
    airtelMoneyName: settings.airtelMoneyName,
    lipaNamba: settings.lipaNamba,
    paymentInstructionsNote: settings.paymentInstructionsNote,
    supportWhatsapp: settings.supportWhatsapp,
    supportPhone: settings.supportPhone,
    supportEmail: settings.supportEmail,
    businessName: settings.businessName || 'Mr. Data Tech',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Temporary Master Key (Admin-only) & Maintenance Notice Toggle
  const [maintenanceEnabled, setMaintenanceEnabled] = useState<boolean>(
    licenseStatus.maintenanceEnabled
  );
  const [tempKeyLabel, setTempKeyLabel] = useState('');
  const [tempKeyNote, setTempKeyNote] = useState('');
  const [tempKeyUpdatedAt, setTempKeyUpdatedAt] = useState<string | null>(null);
  const [showTempKeyNote, setShowTempKeyNote] = useState(false);
  const [tempKeyLoading, setTempKeyLoading] = useState(true);
  const [tempKeySaving, setTempKeySaving] = useState(false);
  const [tempKeyError, setTempKeyError] = useState<string | null>(null);
  const [tempKeyNotice, setTempKeyNotice] = useState<string | null>(null);

  // Editable Starting Numbers for Visitor Counter & Active Users (defaults to 0)
  const [baseVisitorsInput, setBaseVisitorsInput] = useState(
    String(siteMetrics.baseVisitors)
  );
  const [baseActiveUsersInput, setBaseActiveUsersInput] = useState(
    String(siteMetrics.baseActiveUsers)
  );
  const [baselineSaving, setBaselineSaving] = useState(false);
  const [baselineNotice, setBaselineNotice] = useState<string | null>(null);

  useEffect(() => {
    setForm({
      mpesaNumber: settings.mpesaNumber,
      mpesaName: settings.mpesaName,
      mixxByYasNumber: settings.mixxByYasNumber,
      mixxByYasName: settings.mixxByYasName,
      airtelMoneyNumber: settings.airtelMoneyNumber,
      airtelMoneyName: settings.airtelMoneyName,
      lipaNamba: settings.lipaNamba,
      paymentInstructionsNote: settings.paymentInstructionsNote,
      supportWhatsapp: settings.supportWhatsapp,
      supportPhone: settings.supportPhone,
      supportEmail: settings.supportEmail,
      businessName: settings.businessName || 'Mr. Data Tech',
    });
  }, [settings]);

  useEffect(() => {
    setMaintenanceEnabled(licenseStatus.maintenanceEnabled);
  }, [licenseStatus.maintenanceEnabled]);

  useEffect(() => {
    setBaseVisitorsInput(String(siteMetrics.baseVisitors));
    setBaseActiveUsersInput(String(siteMetrics.baseActiveUsers));
  }, [siteMetrics.baseVisitors, siteMetrics.baseActiveUsers]);

  useEffect(() => {
    let active = true;
    setTempKeyLoading(true);
    fetchTempMasterKeyConfigAdmin()
      .then((cfg) => {
        if (!active) return;
        setTempKeyLabel(cfg.label);
        setTempKeyNote(cfg.keyNote);
        setTempKeyUpdatedAt(cfg.updatedAt ?? null);
        setTempKeyError(null);
      })
      .catch(() => {
        // Silent on initial load if rules aren't deployed yet
      })
      .finally(() => {
        if (active) setTempKeyLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const update = (field: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setSavedNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    setSaving(true);
    try {
      await savePaymentSettings({
        ...form,
        mpesaNumber: '',
        mixxByYasNumber: '',
        mixxByYasName: '',
        airtelMoneyNumber: '',
        airtelMoneyName: '',
      });
      setSavedNotice(
        'Mipangilio imehifadhiwa. Kurasa za /buy, /order, na Footer zimesasishwa moja kwa moja.'
      );
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTempKeySettings = async () => {
    setTempKeyError(null);
    setTempKeyNotice(null);
    setTempKeySaving(true);
    try {
      await Promise.all([
        saveLicenseStatus(maintenanceEnabled),
        saveTempMasterKeyConfigAdmin({
          label: tempKeyLabel,
          keyNote: tempKeyNote,
        }),
      ]);
      setTempKeyUpdatedAt(new Date().toISOString());
      setTempKeyNotice(
        'Mipangilio ya matengenezo na Temporary Master Key imehifadhiwa kwa usalama (admin pekee).'
      );
    } catch (err) {
      const msg = extractFriendlyFirestoreMessage(err);
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
        setTempKeyError(
          'Huna ruhusa ya kuhifadhi sehemu hii bado. Hakikisha umetuma sheria mpya za Firestore: firebase deploy --only firestore:rules'
        );
      } else {
        setTempKeyError(msg);
      }
    } finally {
      setTempKeySaving(false);
    }
  };

  const handleSaveBaseline = async () => {
    setBaselineNotice(null);
    setBaselineSaving(true);
    try {
      const parsedVisitors = Math.max(0, Math.floor(Number(baseVisitorsInput) || 0));
      const parsedActive = Math.max(0, Math.floor(Number(baseActiveUsersInput) || 0));
      const res = await saveSiteMetricsBaselineAdmin({
        baseVisitors: parsedVisitors,
        baseActiveUsers: parsedActive,
      });
      await refreshSiteMetrics();
      setBaselineNotice(
        res.origin === 'firestore'
          ? 'Namba za kuanzia zimehifadhiwa kwenye Firestore.'
          : 'Namba za kuanzia zimehifadhiwa kwenye kivinjari (localStorage) wakati Firestore API inarekebishwa.'
      );
    } finally {
      setBaselineSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Temporary Master Key & Maintenance Mode Section */}
      <section className="p-6 rounded-lg border border-[#E4E6E8] bg-white space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E4E6E8] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
              <h2 className="font-sans text-base font-semibold text-[#111827]">
                Temporary Master Key &amp; Ujumbe wa Matengenezo
              </h2>
            </div>
            <p className="text-sm text-[#4B5563]">
              Washa au zima ujumbe wa matengenezo ya uwezeshaji leseni kwenye
              ukurasa wa kupakua. Taarifa ya Key hapa chini ni siri ya msimamizi
              pekee (haionekani kwa umma).
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={maintenanceEnabled}
            onClick={() => {
              setMaintenanceEnabled((prev) => !prev);
              setTempKeyNotice(null);
            }}
            className={`inline-flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              maintenanceEnabled
                ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                : 'border-[#E4E6E8] bg-[#F9F9F7] text-[#4B5563]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                maintenanceEnabled ? 'bg-[#D97706]' : 'bg-[#9CA3AF]'
              }`}
              aria-hidden="true"
            />
            <span>
              {maintenanceEnabled
                ? 'Matengenezo: IMEWASHWA'
                : 'Matengenezo: IMEZIMWA'}
            </span>
          </button>
        </div>

        {tempKeyNotice && (
          <div className="p-3.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-sm text-[#065F46]">
            {tempKeyNotice}
          </div>
        )}
        {tempKeyError && (
          <div
            role="alert"
            className="p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B]"
          >
            {tempKeyError}
          </div>
        )}

        {tempKeyLoading ? (
          <div className="h-24 rounded bg-[#F3F4F6] animate-pulse" />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">
                Lebo ya Temporary Master Key (Admin pekee)
              </span>
              <input
                type="text"
                value={tempKeyLabel}
                onChange={(e) => {
                  setTempKeyLabel(e.target.value);
                  setTempKeyNotice(null);
                }}
                placeholder="Mfano: Toleo la Muda — Desemba 2026"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <div className="space-y-1.5">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-[#111827]">
                  Temporary Master Key / Maelezo ya Siri (Admin pekee)
                </span>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showTempKeyNote ? 'text' : 'password'}
                      value={tempKeyNote}
                      onChange={(e) => {
                        setTempKeyNote(e.target.value);
                        setTempKeyNotice(null);
                      }}
                      placeholder="Hifadhi key ya muda hapa ili uinakili haraka unapojibu WhatsApp"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTempKeyNote((prev) => !prev)}
                      aria-label={showTempKeyNote ? 'Ficha key' : 'Onyesha key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111827]"
                    >
                      {showTempKeyNote ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {tempKeyNote.trim() && (
                    <CopyButton
                      value={tempKeyNote.trim()}
                      label="Nakili Key"
                      copiedLabel="Imenakiliwa"
                      className="py-2.5 px-4"
                    />
                  )}
                </div>
              </label>
              <p className="text-xs text-[#6B7280]">
                Inahifadhiwa kwenye document ya siri (
                <span className="font-mono">admin_config/temporary_master_key</span>
                ) inayosomwa na wasimamizi pekee — haiwezi kuonekana kwenye website ya umma.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#E4E6E8]">
          <p className="text-xs text-[#4B5563] tabular-nums">
            {tempKeyUpdatedAt
              ? `Ilisasishwa mwisho: ${formatDateTime(tempKeyUpdatedAt)}`
              : 'Haijahifadhiwa bado.'}
          </p>
          <button
            type="button"
            disabled={tempKeySaving}
            onClick={() => void handleSaveTempKeySettings()}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>
              {tempKeySaving ? 'Inahifadhi...' : 'Hifadhi Hali ya Matengenezo'}
            </span>
          </button>
        </div>
      </section>

      {/* Editable Starting Numbers for Visitor Counter & Active Users */}
      <section className="p-6 rounded-lg border border-[#E4E6E8] bg-white space-y-5">
        <div className="space-y-1 border-b border-[#E4E6E8] pb-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#1B365D]" aria-hidden="true" />
            <h2 className="font-sans text-base font-semibold text-[#111827]">
              Takwimu za Kuanzia (Visitors &amp; Active Users)
            </h2>
          </div>
          <p className="text-sm text-[#4B5563]">
            Weka namba za kuanzia pekee (default ni <span className="font-mono">0</span>)
            kama una takwimu za awali za kweli. Zinajumlishwa na watembeleaji na
            watumiaji hai waliorekodiwa moja kwa moja.
          </p>
        </div>

        {baselineNotice && (
          <div className="p-3.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-sm text-[#065F46]">
            {baselineNotice}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">
              Starting Total Visitors
            </span>
            <input
              type="number"
              min={0}
              step={1}
              value={baseVisitorsInput}
              onChange={(e) => {
                setBaseVisitorsInput(e.target.value);
                setBaselineNotice(null);
              }}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
            <span className="text-xs text-[#6B7280] block tabular-nums">
              Waliorekodiwa sasa: {siteMetrics.totalVisitors.toLocaleString('en-US')}
            </span>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">
              Starting Active Users
            </span>
            <input
              type="number"
              min={0}
              step={1}
              value={baseActiveUsersInput}
              onChange={(e) => {
                setBaseActiveUsersInput(e.target.value);
                setBaselineNotice(null);
              }}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
            <span className="text-xs text-[#6B7280] block tabular-nums">
              Waliorekodiwa sasa: {siteMetrics.activeUsersCount.toLocaleString('en-US')}
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#E4E6E8]">
          <p className="text-xs text-[#4B5563] tabular-nums">
            Chanzo cha sasa:{' '}
            {siteMetrics.source === 'api'
              ? 'Backend API'
              : siteMetrics.source === 'firestore'
                ? 'Firestore'
                : 'localStorage'}
          </p>
          <button
            type="button"
            disabled={baselineSaving}
            onClick={() => void handleSaveBaseline()}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>
              {baselineSaving ? 'Inahifadhi...' : 'Hifadhi Namba za Kuanzia'}
            </span>
          </button>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="space-y-8">
        {savedNotice && (
          <div className="p-3.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-sm text-[#065F46]">
            {savedNotice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B]"
          >
            {error}
          </div>
        )}

        {/* Payment Details (Lipa Namba Only) */}
        <section className="p-6 rounded-lg border border-[#E4E6E8] bg-white space-y-5">
          <div className="space-y-1 border-b border-[#E4E6E8] pb-3">
            <h2 className="font-sans text-base font-semibold text-[#111827]">
              Taarifa za Malipo (Lipa Namba)
            </h2>
            <p className="text-sm text-[#4B5563]">
              Lipa Namba hii inaonekana papo hapo kwenye ukurasa wa malipo (/buy).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">Lipa Namba</span>
              <input
                type="text"
                required
                value={form.lipaNamba}
                onChange={(e) => update('lipaNamba', e.target.value)}
                placeholder="Mfano: 5432109"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">
                Jina la Lipa Namba / Mtandao
              </span>
              <input
                type="text"
                value={form.mpesaName}
                onChange={(e) => update('mpesaName', e.target.value)}
                placeholder="Mfano: Mr. Data Tech (M-Pesa / Mixx / Airtel)"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-sm font-medium text-[#111827]">
                Maelekezo ya Ziada ya Malipo
              </span>
              <textarea
                rows={3}
                value={form.paymentInstructionsNote}
                onChange={(e) => update('paymentInstructionsNote', e.target.value)}
                placeholder="Tuma kiasi kamili kupitia Lipa Namba kisha weka kumbukumbu ya muamala hapa chini."
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>
          </div>
        </section>

        {/* Support & Contact Details */}
        <section className="p-6 rounded-lg border border-[#E4E6E8] bg-white space-y-5">
          <div className="space-y-1 border-b border-[#E4E6E8] pb-3">
            <h2 className="font-sans text-base font-semibold text-[#111827]">
              Taarifa za Mawasiliano
            </h2>
            <p className="text-sm text-[#4B5563]">
              Zinatumika kwenye Footer, ukurasa wa /buy, /order, na viungo vya
              msaada wa WhatsApp.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">Jina la Biashara</span>
              <input
                type="text"
                required
                value={form.businessName}
                onChange={(e) => update('businessName', e.target.value)}
                placeholder="Mr. Data Tech"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">Namba ya WhatsApp</span>
              <input
                type="text"
                value={form.supportWhatsapp}
                onChange={(e) => update('supportWhatsapp', e.target.value)}
                placeholder="2557XXXXXXXX"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">Simu ya Msaada</span>
              <input
                type="text"
                value={form.supportPhone}
                onChange={(e) => update('supportPhone', e.target.value)}
                placeholder="+255 7XX XXX XXX"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">Barua Pepe ya Msaada</span>
              <input
                type="email"
                value={form.supportEmail}
                onChange={(e) => update('supportEmail', e.target.value)}
                placeholder="tzdatascientist36@gmail.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[#4B5563] tabular-nums">
            {settings.updatedAt
              ? `Ilisasishwa mwisho: ${formatDateTime(settings.updatedAt)}`
              : 'Haijahifadhiwa bado kwenye Firestore.'}
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? 'Inahifadhi...' : 'Hifadhi Mipangilio'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
