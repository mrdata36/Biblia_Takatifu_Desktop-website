import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFirebase } from '../../context/FirebaseContext';
import { extractFriendlyFirestoreMessage } from '../../lib/firebase';
import {
  savePaymentSettings,
  type PaymentAndContactSettings,
} from '../../lib/firestoreService';
import { formatDateTime } from '../../lib/format';

export function SettingsPanel() {
  const { settings } = useFirebase();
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
      await savePaymentSettings(form);
      setSavedNotice(
        'Mipangilio imehifadhiwa. Kurasa za /buy, /order, na Footer zimesasishwa moja kwa moja.'
      );
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8 max-w-4xl">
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

      {/* Payment Details */}
      <section className="p-6 rounded-lg border border-[#E4E6E8] bg-white space-y-5">
        <div className="space-y-1 border-b border-[#E4E6E8] pb-3">
          <h2 className="font-sans text-base font-semibold text-[#111827]">
            Taarifa za Malipo
          </h2>
          <p className="text-sm text-[#4B5563]">
            Namba hizi zinaonekana papo hapo kwenye ukurasa wa malipo (`/buy`).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Namba ya M-Pesa</span>
            <input
              type="text"
              value={form.mpesaNumber}
              onChange={(e) => update('mpesaNumber', e.target.value)}
              placeholder="075X XXX XXX"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Jina la Akaunti (M-Pesa)</span>
            <input
              type="text"
              value={form.mpesaName}
              onChange={(e) => update('mpesaName', e.target.value)}
              placeholder="Mr. Data Tech"
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Namba ya Mixx by Yas</span>
            <input
              type="text"
              value={form.mixxByYasNumber}
              onChange={(e) => update('mixxByYasNumber', e.target.value)}
              placeholder="071X XXX XXX"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Jina la Akaunti (Mixx by Yas)</span>
            <input
              type="text"
              value={form.mixxByYasName}
              onChange={(e) => update('mixxByYasName', e.target.value)}
              placeholder="Mr. Data Tech"
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Namba ya Airtel Money</span>
            <input
              type="text"
              value={form.airtelMoneyNumber}
              onChange={(e) => update('airtelMoneyNumber', e.target.value)}
              placeholder="078X XXX XXX"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Jina la Akaunti (Airtel Money)</span>
            <input
              type="text"
              value={form.airtelMoneyName}
              onChange={(e) => update('airtelMoneyName', e.target.value)}
              placeholder="Mr. Data Tech"
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-[#111827]">Lipa Namba (Si lazima)</span>
            <input
              type="text"
              value={form.lipaNamba}
              onChange={(e) => update('lipaNamba', e.target.value)}
              placeholder="Mfano: 5432109"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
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
              placeholder="Tuma kiasi kamili kisha weka namba ya muamala hapa chini."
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
            Zinatumika kwenye Footer, ukurasa wa `/buy`, `/order`, na viungo vya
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
  );
}
