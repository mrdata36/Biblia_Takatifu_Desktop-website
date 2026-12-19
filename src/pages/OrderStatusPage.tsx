import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CopyButton } from '../components/CopyButton';
import { useFirebase } from '../context/FirebaseContext';
import { extractFriendlyFirestoreMessage, isFirebaseConfigured } from '../lib/firebase';
import { getOrderByCode, type OrderDoc } from '../lib/firestoreService';
import { formatDateTime, formatTzs } from '../lib/format';
import { isValidOrderCode, normalizeWhatsappNumber } from '../lib/licenseKeys';
import {
  PLAN_MAP,
  getChurchDeviceWarning,
  getSingleDeviceWarning,
} from '../lib/plans';

interface OrderStatusPageProps {
  orderCode?: string;
  onNavigate: (path: string) => void;
}

const ADMIN_CONTACT_NUMBERS = [
  { label: 'Msimamizi 1', display: '0622 359 874', raw: '0622359874' },
  { label: 'Msimamizi 2', display: '0618 408 568', raw: '0618408568' },
];

export function OrderStatusPage({ orderCode, onNavigate }: OrderStatusPageProps) {
  const { settings } = useFirebase();
  const [lookupInput, setLookupInput] = useState(orderCode ?? '');
  const [order, setOrder] = useState<OrderDoc | null>(null);
  const [loading, setLoading] = useState(Boolean(orderCode));
  const [error, setError] = useState<string | null>(null);

  const fetchByCode = useCallback(async (code: string) => {
    if (!isFirebaseConfigured) {
      setOrder(null);
      setError('Firebase haijaunganishwa bado. Weka firebase-applet-config.json au .env kwanza.');
      setLoading(false);
      return;
    }

    const cleaned = code.trim().toUpperCase();
    if (!isValidOrderCode(cleaned)) {
      setOrder(null);
      setError('Muundo wa Order Code si sahihi. Tumia mfano ORD-XXXX-XXXX.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const found = await getOrderByCode(cleaned);
      if (!found) {
        setOrder(null);
        setError('Oda yenye code hiyo haijapatikana.');
      } else {
        setOrder(found);
      }
    } catch (err) {
      setOrder(null);
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (orderCode) {
      setLookupInput(orderCode.toUpperCase());
      void fetchByCode(orderCode);
    } else {
      setLoading(false);
      setOrder(null);
    }
  }, [orderCode, fetchByCode]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase();
    if (!cleaned) {
      setError('Weka Order Code yako (mf. ORD-XXXX-XXXX).');
      return;
    }
    onNavigate(`/order/${encodeURIComponent(cleaned)}`);
  };

  const plan = order ? PLAN_MAP[order.plan] : null;
  const isChurch = (plan?.max_devices ?? 1) > 1;
  const waDigits = normalizeWhatsappNumber(settings.supportWhatsapp || '');
  const supportEmail = settings.supportEmail?.trim();
  const supportPhone = settings.supportPhone?.trim();

  return (
    <main className="max-w-3xl mx-auto px-5 sm:px-8 py-12 lg:py-16 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-[#111827]">
          Hali ya Oda &amp; License Key
        </h1>
        <p className="text-base text-[#4B5563]">
          Weka Order Code yako (mf. <span className="font-mono">ORD-XXXX-XXXX</span>)
          ili kufuatilia uthibitisho wa malipo na kupata License Key yako.
        </p>
      </div>

      {/* Lookup Form */}
      <form
        onSubmit={handleLookup}
        className="p-5 rounded-lg border border-[#E4E6E8] bg-white space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
            placeholder="ORD-XXXX-XXXX"
            className="flex-1 px-3.5 py-2.5 text-sm font-mono rounded-md border border-[#D1D5DB] bg-white text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1B365D] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Tafuta Oda</span>
          </button>
        </div>
        <p className="text-xs text-[#4B5563]">
          Kwa usalama wa taarifa binafsi, kila mteja anaona oda yake kwa Order Code
          yake maalum.
        </p>
      </form>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {loading && (
        <div className="p-8 rounded-lg border border-[#E4E6E8] bg-white space-y-3 animate-pulse">
          <div className="h-5 w-40 bg-[#ECEEF0] rounded" />
          <div className="h-4 w-full bg-[#ECEEF0] rounded" />
          <div className="h-12 w-full bg-[#ECEEF0] rounded" />
        </div>
      )}

      {!loading && order && plan && (
        <section className="p-6 sm:p-8 rounded-lg border border-[#E4E6E8] bg-white space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E6E8] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <h2 className="font-mono text-lg font-semibold text-[#111827]">
                  {order.orderCode}
                </h2>
                <CopyButton value={order.orderCode} label="Nakili Code" />
              </div>
              <p className="text-sm text-[#4B5563]">
                {order.customerName} · {plan.name} ·{' '}
                <span className="font-mono tabular-nums">
                  {formatTzs(order.amountTzs)}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              {order.status === 'pending' && (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-800">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                  <span>Inahakikiwa</span>
                </span>
              )}
              {order.status === 'approved' && (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Imethibitishwa</span>
                </span>
              )}
              {order.status === 'rejected' && (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-red-800">
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Imekataliwa</span>
                </span>
              )}
            </div>
          </div>

          {/* Pending State */}
          {order.status === 'pending' && (
            <div className="space-y-4">
              <p className="text-base leading-relaxed text-[#111827]">
                Malipo yako yanahakikiwa. Utapata License Key yako hapa mara tu
                yatakapothibitishwa.
              </p>
              <div className="text-sm text-[#4B5563] space-y-1">
                <p>
                  Kumbukumbu ya Muamala:{' '}
                  <span className="font-mono text-[#111827]">
                    {order.transactionRef}
                  </span>
                </p>
                <p>Imetumwa: {formatDateTime(order.createdAt)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void fetchByCode(order.orderCode)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#111827] border border-[#E4E6E8] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Angalia Tena</span>
                </button>
                {waDigits &&
                  !ADMIN_CONTACT_NUMBERS.some(
                    (n) => normalizeWhatsappNumber(n.raw) === waDigits
                  ) && (
                    <a
                      href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                        `Habari, naomba msaada kuhakiki oda yangu ${order.orderCode} (Muamala: ${order.transactionRef}).`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1B365D] border border-[#E4E6E8] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ulizia WhatsApp</span>
                    </a>
                  )}
              </div>

              <div className="p-4 sm:p-5 rounded-md border border-[#E4E6E8] bg-[#F9F9F7] space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#111827]">
                    Kuna ucheleweshaji? Wasiliana na Wasimamizi
                  </p>
                  <p className="text-xs text-[#4B5563]">
                    Piga simu au tuma ujumbe wa WhatsApp ukitaja Order Code yako (
                    <span className="font-mono text-[#111827]">
                      {order.orderCode}
                    </span>
                    ).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ADMIN_CONTACT_NUMBERS.map((admin) => {
                    const wa = normalizeWhatsappNumber(admin.raw);
                    const message = encodeURIComponent(
                      `Habari, naomba msaada kuhakiki malipo ya oda yangu ${order.orderCode} (Muamala: ${order.transactionRef}).`
                    );
                    return (
                      <div
                        key={admin.raw}
                        className="p-3 rounded-md border border-[#E4E6E8] bg-white space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs text-[#4B5563]">{admin.label}</p>
                            <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                              {admin.display}
                            </p>
                          </div>
                          <CopyButton value={admin.raw} label="Nakili" />
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={`tel:${admin.raw}`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] border border-[#E4E6E8] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap"
                          >
                            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Piga Simu</span>
                          </a>
                          <a
                            href={`https://wa.me/${wa}?text=${message}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#15803D] rounded-md hover:bg-[#166534] transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Approved State */}
          {order.status === 'approved' && order.licenseKey && (
            <div className="space-y-5">
              <div className="p-5 rounded-md border border-[#D1D5DB] bg-[#F9F9F7] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#4B5563]">
                    License Key Yako
                  </p>
                  <p className="font-mono text-2xl font-semibold tracking-wide text-[#111827] break-all">
                    {order.licenseKey}
                  </p>
                </div>
                <CopyButton
                  value={order.licenseKey}
                  label="Nakili Key"
                  copiedLabel="Imenakiliwa"
                />
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-[#4B5563]">Kifurushi</dt>
                  <dd className="font-medium text-[#111827] mt-0.5">
                    {plan.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#4B5563]">Muda / Vifaa</dt>
                  <dd className="font-medium text-[#111827] mt-0.5 tabular-nums">
                    {plan.duration_days} siku · Hadi vifaa {plan.max_devices}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#4B5563]">Imethibitishwa</dt>
                  <dd className="font-medium text-[#111827] mt-0.5 tabular-nums">
                    {formatDateTime(order.approvedAt)}
                  </dd>
                </div>
              </dl>

              <div className="p-4 rounded-md border border-[#FDE68A] bg-[#FFFBEB] flex items-start gap-3">
                <AlertTriangle
                  className="w-4 h-4 text-amber-800 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-sm leading-relaxed text-[#78350F]">
                  {isChurch
                    ? getChurchDeviceWarning()
                    : getSingleDeviceWarning()}
                </p>
              </div>
            </div>
          )}

          {/* Rejected State */}
          {order.status === 'rejected' && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-[#991B1B]">
                Sababu: {order.rejectReason || 'Muamala haukuweza kuthibitishwa.'}
              </p>
              <p className="text-sm text-[#4B5563]">
                Kama umelipa na unaona kuna makosa, tafadhali wasiliana na{' '}
                {settings.businessName || 'Mr. Data Tech'}
                {supportEmail ? (
                  <>
                    {' '}
                    kupitia{' '}
                    <a
                      href={`mailto:${supportEmail}`}
                      className="underline text-[#1B365D]"
                    >
                      {supportEmail}
                    </a>
                  </>
                ) : null}{' '}
                ukitaja Order Code yako ({order.orderCode}).
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#374151]">
                <span className="font-medium">Namba za wasimamizi:</span>
                {ADMIN_CONTACT_NUMBERS.map((admin) => (
                  <a
                    key={admin.raw}
                    href={`tel:${admin.raw}`}
                    className="font-mono underline text-[#1B365D] tabular-nums"
                  >
                    {admin.display}
                  </a>
                ))}
                {supportPhone &&
                  !ADMIN_CONTACT_NUMBERS.some((a) => supportPhone.includes(a.raw)) && (
                    <a
                      href={`tel:${supportPhone.replace(/\s+/g, '')}`}
                      className="font-mono underline text-[#1B365D] tabular-nums"
                    >
                      {supportPhone}
                    </a>
                  )}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/buy')}
                  className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] transition-colors whitespace-nowrap"
                >
                  Wasilisha Oda Mpya
                </button>
                {waDigits && (
                  <a
                    href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                      `Habari, oda yangu ${order.orderCode} ilikataliwa (${order.rejectReason ?? ''}). Naomba msaada.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#111827] border border-[#E4E6E8] rounded-md hover:bg-[#F3F4F6] whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
