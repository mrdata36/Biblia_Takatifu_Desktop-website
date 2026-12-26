import { ArrowRight, Check, MessageCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CopyButton } from '../components/CopyButton';
import { MaintenanceActivationNotice } from '../components/MaintenanceActivationNotice';
import { useFirebase } from '../context/FirebaseContext';
import { extractFriendlyFirestoreMessage, isFirebaseConfigured } from '../lib/firebase';
import { createPublicOrder } from '../lib/firestoreService';
import { parseCheckoutParams } from '../lib/checkoutParams';
import { formatTzs } from '../lib/format';
import { normalizeWhatsappNumber } from '../lib/licenseKeys';
import { PLAN_LIST, PLAN_MAP, type PlanId } from '../lib/plans';

interface BuyPageProps {
  queryString: string;
  onNavigate: (path: string) => void;
}

export function BuyPage({ queryString, onNavigate }: BuyPageProps) {
  const { settings, settingsLoaded } = useFirebase();
  const initialCheckoutParams = parseCheckoutParams(queryString);
  const [selectedPlan, setSelectedPlan] = useState<PlanId>(
    initialCheckoutParams.plan ?? '1_year',
  );
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [deviceId, setDeviceId] = useState(
    initialCheckoutParams.deviceId ?? '',
  );
  const [isDeviceIdLocked, setIsDeviceIdLocked] = useState(
    initialCheckoutParams.deviceId !== null,
  );
  const [transactionRef, setTransactionRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const checkoutParams = parseCheckoutParams(queryString);
    setSelectedPlan(checkoutParams.plan ?? '1_year');
    setDeviceId(checkoutParams.deviceId ?? '');
    setIsDeviceIdLocked(checkoutParams.deviceId !== null);
  }, [queryString]);

  const plan = PLAN_MAP[selectedPlan];

  const paymentMethods = [
    {
      label: 'Lipa Namba',
      number: settings.lipaNamba.trim(),
      name: (settings.mpesaName || settings.businessName).trim(),
    },
  ].filter((m) => m.number.length > 0);

  const waDigits = normalizeWhatsappNumber(settings.supportWhatsapp || '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isFirebaseConfigured) {
      setError('Firebase haijaunganishwa bado. Weka firebase-applet-config.json au .env kwanza.');
      return;
    }

    if (customerName.trim().length < 2) {
      setError('Tafadhali weka jina lako kamili.');
      return;
    }
    if (phone.trim().length < 7) {
      setError('Tafadhali weka namba sahihi ya simu (WhatsApp/SMS).');
      return;
    }
    if (transactionRef.trim().length < 4) {
      setError('Tafadhali weka namba ya kumbukumbu ya muamala (mf. SJL49K2M1X).');
      return;
    }

    setSubmitting(true);
    try {
      const order = await createPublicOrder({
        plan: selectedPlan,
        customerName,
        phone,
        email,
        deviceId,
        transactionRef,
      });
      onNavigate(`/order/${encodeURIComponent(order.orderCode)}`);
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-5 sm:px-8 py-12 lg:py-16 space-y-12">
      <div className="space-y-3 max-w-2xl">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#111827]">
          Nunua Leseni ya Biblia Takatifu
        </h1>
        <p className="text-base text-[#4B5563]">
          Chagua kifurushi chako, tuma malipo kupitia Lipa Namba, kisha jaza
          kumbukumbu ya muamala ili uhakikiwe na kupokea License Key yako.
        </p>
      </div>

      <MaintenanceActivationNotice compact />

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {PLAN_LIST.map((item) => {
          const isSelected = item.id === selectedPlan;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedPlan(item.id)}
              className={`text-left p-6 rounded-lg border transition-colors flex flex-col justify-between space-y-5 ${
                isSelected
                  ? 'border-[#1B365D] bg-white ring-1 ring-[#1B365D]'
                  : 'border-[#E4E6E8] bg-white hover:border-[#9CA3AF]'
              }`}
            >
              <div className="space-y-3 w-full">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-sans text-lg font-semibold text-[#111827]">
                      {item.name}
                    </h2>
                    <p className="text-xs text-[#4B5563] mt-0.5">
                      {item.duration_days} siku ·{' '}
                      {item.max_devices === 1
                        ? 'Kifaa 1'
                        : `Hadi vifaa ${item.max_devices}`}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#1B365D] text-white shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <p className="font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                  {formatTzs(item.amount_tzs)}
                </p>
                <p className="text-sm text-[#4B5563]">{item.audience}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Checkout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Live Payment Instructions from Firestore settings/payment_and_contact */}
        <div className="lg:col-span-5 p-6 rounded-lg border border-[#E4E6E8] bg-white space-y-5">
          <div className="space-y-1">
            <h2 className="font-sans text-lg font-semibold text-[#111827]">
              Maelekezo ya Malipo
            </h2>
            <p className="text-sm text-[#4B5563]">
              Kiasi cha kulipa:{' '}
              <span className="font-mono font-semibold text-[#111827] tabular-nums">
                {formatTzs(plan.amount_tzs)}
              </span>{' '}
              ({plan.name})
            </p>
          </div>

          <div className="border-t border-[#E4E6E8] pt-4 space-y-3 text-sm">
            {!settingsLoaded ? (
              <div className="h-24 rounded bg-[#F3F4F6] animate-pulse" />
            ) : paymentMethods.length > 0 ? (
              <div className="space-y-3">
                {paymentMethods.map((method) => (
                  <div
                    key={method.label}
                    className="flex items-center justify-between gap-3 py-2.5 border-b border-[#F3F4F6] last:border-b-0"
                  >
                    <div>
                      <p className="text-xs text-[#4B5563]">
                        {method.label}
                        {method.name ? ` · ${method.name}` : ''}
                      </p>
                      <p className="font-mono font-medium text-[#111827] tabular-nums">
                        {method.number}
                      </p>
                    </div>
                    <CopyButton value={method.number} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-md bg-[#F9F9F7] border border-[#E4E6E8] text-sm text-[#374151] space-y-2">
                <p>
                  Taarifa za malipo hazijawekwa bado. Tafadhali wasiliana na
                  msimamizi.
                </p>
                {settings.supportEmail && (
                  <p className="text-xs text-[#4B5563]">
                    Barua pepe:{' '}
                    <a
                      href={`mailto:${settings.supportEmail}`}
                      className="underline text-[#1B365D]"
                    >
                      {settings.supportEmail}
                    </a>
                  </p>
                )}
              </div>
            )}

            {settings.paymentInstructionsNote && (
              <p className="text-xs leading-relaxed text-[#374151] pt-3 border-t border-[#E4E6E8]">
                {settings.paymentInstructionsNote}
              </p>
            )}
          </div>

          {waDigits && (
            <a
              href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                `Habari ${settings.businessName || 'Mr. Data Tech'}, nahitaji msaada kuhusu malipo ya Biblia Takatifu Desktop (${plan.name}).`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-[#111827] border border-[#E4E6E8] bg-[#F9F9F7] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Wasiliana kwa WhatsApp</span>
            </a>
          )}
        </div>

        {/* Manual Payment Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 p-6 sm:p-8 rounded-lg border border-[#E4E6E8] bg-white space-y-5"
        >
          <div className="space-y-1">
            <h2 className="font-sans text-lg font-semibold text-[#111827]">
              Taarifa za Oda Yako
            </h2>
            <p className="text-sm text-[#4B5563]">
              Kifurushi kilichochaguliwa: {plan.name} ·{' '}
              <span className="font-mono tabular-nums font-medium text-[#111827]">
                {formatTzs(plan.amount_tzs)}
              </span>
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B]"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-sm font-medium text-[#111827]">
                Jina Kamili
              </span>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Mfano: Baraka Mwakipesile"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">
                Namba ya Simu (WhatsApp / SMS)
              </span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="07XX XXX XXX"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1B365D] focus:outline-none font-mono tabular-nums"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">
                Barua Pepe (Si lazima)
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jina@mfano.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <div className="block space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="device-id"
                  className="text-sm font-medium text-[#111827]"
                >
                  Device ID (Si lazima)
                </label>
                {isDeviceIdLocked && (
                  <button
                    type="button"
                    onClick={() => setIsDeviceIdLocked(false)}
                    className="text-xs font-medium text-[#1B365D] hover:underline"
                  >
                    Badilisha
                  </button>
                )}
              </div>
              <input
                id="device-id"
                type="text"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value.toUpperCase())}
                placeholder="DEV-XXXX-XXXX"
                readOnly={isDeviceIdLocked}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1B365D] focus:outline-none font-mono"
              />
              {isDeviceIdLocked && (
                <p
                  role="status"
                  className="flex items-center gap-1 text-xs text-green-700"
                >
                  <span aria-hidden="true">✓</span>
                  Imetambuliwa kiotomatiki kutoka kwenye app
                </p>
              )}
            </div>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#111827]">
                Kumbukumbu ya Muamala (Code ya Malipo)
              </span>
              <input
                type="text"
                required
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value.toUpperCase())}
                placeholder="SJL49K2M1X"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1B365D] focus:outline-none font-mono"
              />
            </label>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-[#4B5563]">
              Kifurushi: {plan.name} ·{' '}
              {plan.max_devices === 1
                ? 'Kompyuta 1 pekee'
                : `Hadi kompyuta ${plan.max_devices}`}
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <span>{submitting ? 'Inatuma...' : 'Tuma Uthibitisho wa Malipo'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
