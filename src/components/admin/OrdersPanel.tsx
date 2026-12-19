import { CheckCircle2, Clock, Search, XCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFirebase } from '../../context/FirebaseContext';
import { extractFriendlyFirestoreMessage } from '../../lib/firebase';
import {
  approveOrderAdmin,
  fetchAllOrdersAdmin,
  rejectOrderAdmin,
  type OrderDoc,
} from '../../lib/firestoreService';
import { buildWhatsappMessage, formatDateTime, formatTzs } from '../../lib/format';
import { normalizeWhatsappNumber } from '../../lib/licenseKeys';
import { PLAN_MAP } from '../../lib/plans';
import { CopyButton } from '../CopyButton';

interface OrdersPanelProps {
  onMutated: () => void;
}

export function OrdersPanel({ onMutated }: OrdersPanelProps) {
  const { settings } = useFirebase();
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [search, setSearch] = useState('');
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionCode, setActionCode] = useState<string | null>(null);
  const [rejectingCode, setRejectingCode] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [banner, setBanner] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllOrdersAdmin();
      setOrders(list);
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (filter !== 'all' && order.status !== filter) return false;
      if (!q) return true;
      return (
        order.orderCode.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.phone.toLowerCase().includes(q) ||
        order.transactionRef.toLowerCase().includes(q) ||
        order.deviceId.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, search]);

  const handleApprove = async (order: OrderDoc) => {
    setActionCode(order.orderCode);
    setError(null);
    setBanner(null);
    try {
      const { licenseKey } = await approveOrderAdmin(order);
      setBanner(`Oda ${order.orderCode} imethibitishwa. Key: ${licenseKey}`);
      await loadOrders();
      onMutated();
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setActionCode(null);
    }
  };

  const handleRejectSubmit = async (orderCode: string) => {
    if (rejectReason.trim().length < 3) {
      setError('Weka sababu fupi ya kukataa oda (angalau herufi 3).');
      return;
    }
    setActionCode(orderCode);
    setError(null);
    try {
      await rejectOrderAdmin(orderCode, rejectReason.trim());
      setRejectingCode(null);
      setRejectReason('');
      await loadOrders();
      onMutated();
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setActionCode(null);
    }
  };

  const tabs: Array<{ id: 'pending' | 'approved' | 'rejected' | 'all'; label: string }> = [
    { id: 'pending', label: 'Zinazosubiri' },
    { id: 'approved', label: 'Zilizothibitishwa' },
    { id: 'rejected', label: 'Zilizokataliwa' },
    { id: 'all', label: 'Zote' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F4F6] rounded-md w-fit">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tafuta code, jina, simu..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
          />
        </div>
      </div>

      {banner && (
        <div className="p-3.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-sm text-[#065F46]">
          {banner}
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

      <div className="border border-[#E4E6E8] rounded-lg bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E6E8] bg-[#F9F9F7] text-xs font-semibold text-[#4B5563]">
                <th className="py-3 px-4 whitespace-nowrap">Oda</th>
                <th className="py-3 px-4 whitespace-nowrap">Mteja</th>
                <th className="py-3 px-4 whitespace-nowrap">Kifurushi</th>
                <th className="py-3 px-4 whitespace-nowrap">Muamala</th>
                <th className="py-3 px-4 whitespace-nowrap">Device ID</th>
                <th className="py-3 px-4 whitespace-nowrap">Tarehe</th>
                <th className="py-3 px-4 whitespace-nowrap">Hali</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Hatua</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F5]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-[#6B7280]">
                    Inapakia oda...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-[#6B7280]">
                    Hakuna oda kwenye kundi hili kwa sasa.
                  </td>
                </tr>
              ) : (
                filtered.map((order) => {
                  const plan = PLAN_MAP[order.plan];
                  const waMessage = order.licenseKey
                    ? buildWhatsappMessage({
                        customerName: order.customerName,
                        orderCode: order.orderCode,
                        planName: plan?.name ?? order.plan,
                        licenseKey: order.licenseKey,
                        maxDevices: plan?.max_devices ?? 1,
                      })
                    : '';
                  const customerWa = normalizeWhatsappNumber(
                    order.phone || settings.supportWhatsapp || ''
                  );

                  return (
                    <tr key={order.orderCode} className="hover:bg-[#FAFAF9]">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-[#111827] whitespace-nowrap">
                        {order.orderCode}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-medium text-[#111827]">
                          {order.customerName}
                        </p>
                        <p className="font-mono text-xs text-[#4B5563] tabular-nums">
                          {order.phone}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-[#111827]">{plan?.name ?? order.plan}</p>
                        <p className="font-mono text-xs text-[#4B5563] tabular-nums">
                          {formatTzs(order.amountTzs)}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#111827] whitespace-nowrap">
                        {order.transactionRef}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#4B5563] whitespace-nowrap">
                        {order.deviceId || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B5563] whitespace-nowrap tabular-nums">
                        {formatDateTime(order.createdAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {order.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Inasubiri</span>
                          </span>
                        )}
                        {order.status === 'approved' && (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Imethibitishwa</span>
                            </span>
                            {order.licenseKey && (
                              <p className="font-mono text-[11px] text-[#374151]">
                                {order.licenseKey}
                              </p>
                            )}
                          </div>
                        )}
                        {order.status === 'rejected' && (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-red-800">
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Imekataliwa</span>
                            </span>
                            {order.rejectReason && (
                              <p className="text-[11px] text-[#6B7280] max-w-[160px] truncate">
                                {order.rejectReason}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {order.status === 'pending' &&
                          rejectingCode !== order.orderCode && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={actionCode === order.orderCode}
                                onClick={() => void handleApprove(order)}
                                className="px-3 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded hover:bg-[#142A49] disabled:opacity-60 whitespace-nowrap"
                              >
                                {actionCode === order.orderCode
                                  ? 'Subiri...'
                                  : 'Thibitisha & Key'}
                              </button>
                              <button
                                type="button"
                                disabled={actionCode === order.orderCode}
                                onClick={() => {
                                  setRejectingCode(order.orderCode);
                                  setRejectReason('');
                                }}
                                className="px-3 py-1.5 text-xs font-medium text-[#991B1B] border border-[#FECACA] bg-white rounded hover:bg-[#FEF2F2] whitespace-nowrap"
                              >
                                Kataa
                              </button>
                            </div>
                          )}

                        {order.status === 'pending' &&
                          rejectingCode === order.orderCode && (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="text"
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                                placeholder="Sababu (mf. Muamala haujapatikana)"
                                className="w-48 px-2 py-1 text-xs rounded border border-[#D1D5DB] text-[#111827] focus:border-[#1B365D] focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={actionCode === order.orderCode}
                                onClick={() => void handleRejectSubmit(order.orderCode)}
                                className="px-2.5 py-1 text-xs font-medium text-white bg-[#991B1B] rounded hover:bg-[#7F1D1D]"
                              >
                                Tuma
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingCode(null)}
                                className="px-2 py-1 text-xs text-[#4B5563] hover:text-[#111827]"
                              >
                                Ghairi
                              </button>
                            </div>
                          )}

                        {order.status === 'approved' && order.licenseKey && (
                          <div className="inline-flex items-center gap-2">
                            <CopyButton
                              value={waMessage}
                              label="Nakili WhatsApp"
                              copiedLabel="Imenakiliwa"
                            />
                            {customerWa && (
                              <a
                                href={`https://wa.me/${customerWa}?text=${encodeURIComponent(
                                  waMessage
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1.5 text-xs font-medium text-[#1B365D] border border-[#E4E6E8] bg-white rounded hover:bg-[#F3F4F6] whitespace-nowrap"
                              >
                                Tuma
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
