import { RotateCcw, Search, ShieldBan, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { extractFriendlyFirestoreMessage } from '../../lib/firebase';
import {
  blockLicenseAdmin,
  fetchAllLicensesAdmin,
  resetLicenseDevicesAdmin,
  unblockLicenseAdmin,
  type LicenseDoc,
} from '../../lib/firestoreService';
import { formatDate } from '../../lib/format';
import { PLAN_MAP } from '../../lib/plans';
import { CopyButton } from '../CopyButton';

interface LicensesPanelProps {
  onMutated: () => void;
}

const STATUS_LABEL: Record<LicenseDoc['status'], { text: string; className: string }> = {
  unused: { text: 'Haijawashwa', className: 'text-[#4B5563]' },
  active: { text: 'Inatumika', className: 'text-emerald-800' },
  expired: { text: 'Imeisha', className: 'text-amber-800' },
  blocked: { text: 'Imefungwa', className: 'text-red-800' },
};

export function LicensesPanel({ onMutated }: LicensesPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'unused' | 'blocked' | 'expired'>('all');
  const [licenses, setLicenses] = useState<LicenseDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadLicenses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllLicensesAdmin();
      setLicenses(list);
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLicenses();
  }, [loadLicenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return licenses.filter((lic) => {
      if (statusFilter !== 'all' && lic.status !== statusFilter) return false;
      if (!q) return true;
      return (
        lic.licenseKey.toLowerCase().includes(q) ||
        (lic.customerName ?? '').toLowerCase().includes(q) ||
        (lic.orderCode ?? '').toLowerCase().includes(q) ||
        lic.boundDeviceIds.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [licenses, search, statusFilter]);

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    successMessage: string
  ) => {
    setBusyKey(key);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(successMessage);
      await loadLicenses();
      onMutated();
    } catch (err) {
      setError(extractFriendlyFirestoreMessage(err));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F4F6] rounded-md w-fit">
          {(
            [
              { id: 'all', label: 'Zote' },
              { id: 'active', label: 'Inatumika' },
              { id: 'unused', label: 'Haijawashwa' },
              { id: 'blocked', label: 'Imefungwa' },
              { id: 'expired', label: 'Imeisha' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === tab.id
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
            placeholder="Tafuta key, device, mteja..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
          />
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-sm text-[#065F46]">
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="p-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B]"
        >
          {error}
        </div>
      )}

      <div className="border border-[#E4E6E8] rounded-lg bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E6E8] bg-[#F9F9F7] text-xs font-semibold text-[#4B5563]">
                <th className="py-3 px-4 whitespace-nowrap">License Key</th>
                <th className="py-3 px-4 whitespace-nowrap">Kifurushi</th>
                <th className="py-3 px-4 whitespace-nowrap">Hali</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Vifaa</th>
                <th className="py-3 px-4 whitespace-nowrap">Iliwashwa</th>
                <th className="py-3 px-4 whitespace-nowrap">Mwisho</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Hatua</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F5]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-[#6B7280]">
                    Inapakia leseni...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-[#6B7280]">
                    Hakuna leseni iliyopatikana.
                  </td>
                </tr>
              ) : (
                filtered.map((lic) => {
                  const statusMeta = STATUS_LABEL[lic.status];
                  const planName = PLAN_MAP[lic.plan]?.name ?? lic.plan;
                  return (
                    <tr key={lic.licenseKey} className="hover:bg-[#FAFAF9]">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-[#111827]">
                            {lic.licenseKey}
                          </span>
                          <CopyButton value={lic.licenseKey} label="Copy" />
                        </div>
                        {lic.customerName && (
                          <p className="text-[11px] text-[#6B7280] mt-0.5">
                            {lic.customerName}
                            {lic.orderCode ? ` · ${lic.orderCode}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#111827] whitespace-nowrap">
                        {planName}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${statusMeta.className}`}>
                          {statusMeta.text}
                        </span>
                        {lic.blockReason && (
                          <p className="text-[11px] text-[#6B7280]">
                            {lic.blockReason === 'device_limit_exceeded'
                              ? 'Idadi ya vifaa imevukwa'
                              : lic.blockReason}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right whitespace-nowrap tabular-nums">
                        <span className="text-[#111827]">
                          {lic.boundDeviceIds.length}/{lic.maxDevices}
                        </span>
                        {lic.boundDeviceIds.length > 0 && (
                          <p className="text-[10px] text-[#6B7280] max-w-[140px] truncate ml-auto">
                            {lic.boundDeviceIds.join(', ')}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B5563] whitespace-nowrap tabular-nums">
                        {formatDate(lic.activatedAt)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B5563] whitespace-nowrap tabular-nums">
                        {formatDate(lic.expiresAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyKey === lic.licenseKey}
                            onClick={() =>
                              void runAction(
                                lic.licenseKey,
                                () => resetLicenseDevicesAdmin(lic),
                                `Vifaa vya ${lic.licenseKey} vimefutwa.`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#111827] border border-[#E4E6E8] bg-white rounded hover:bg-[#F3F4F6] disabled:opacity-60 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Reset Vifaa</span>
                          </button>

                          {lic.status === 'blocked' ? (
                            <button
                              type="button"
                              disabled={busyKey === lic.licenseKey}
                              onClick={() =>
                                void runAction(
                                  lic.licenseKey,
                                  () => unblockLicenseAdmin(lic),
                                  `Leseni ${lic.licenseKey} imefunguliwa.`
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 border border-[#A7F3D0] bg-white rounded hover:bg-[#ECFDF5] disabled:opacity-60 whitespace-nowrap"
                            >
                              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                              <span>Fungua</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyKey === lic.licenseKey}
                              onClick={() =>
                                void runAction(
                                  lic.licenseKey,
                                  () => blockLicenseAdmin(lic.licenseKey),
                                  `Leseni ${lic.licenseKey} imefungwa.`
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#991B1B] border border-[#FECACA] bg-white rounded hover:bg-[#FEF2F2] disabled:opacity-60 whitespace-nowrap"
                            >
                              <ShieldBan className="w-3 h-3" aria-hidden="true" />
                              <span>Funga</span>
                            </button>
                          )}
                        </div>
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
