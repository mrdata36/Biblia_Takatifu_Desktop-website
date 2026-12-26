import { Plus, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { formatDateTime } from '../../lib/format';
import {
  SOURCE_LABELS,
  maskDeviceId,
  type ActivationSource,
  type ActiveUserRecord,
  type ActiveUserStatus,
} from '../../lib/siteMetrics';

interface ActiveUsersSectionProps {
  records: ActiveUserRecord[];
  loading: boolean;
  storageNotice: 'firestore' | 'local';
  onAddUser: (input: {
    deviceId: string;
    label?: string;
    source: ActivationSource;
    status: ActiveUserStatus;
    lastSeenAt: string;
  }) => Promise<void>;
  onToggleStatus: (record: ActiveUserRecord) => Promise<void>;
  onDeleteRecord: (record: ActiveUserRecord) => Promise<void>;
}

const SOURCE_BADGE: Record<ActivationSource, string> = {
  online_license: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]',
  temp_master_key: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
  trial: 'border-[#E5E7EB] bg-[#F3F4F6] text-[#374151]',
};

const STATUS_BADGE: Record<ActiveUserStatus, string> = {
  active: 'text-[#15803D]',
  expired: 'text-[#991B1B]',
};

export function ActiveUsersSection({
  records,
  loading,
  storageNotice,
  onAddUser,
  onToggleStatus,
  onDeleteRecord,
}: ActiveUsersSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [label, setLabel] = useState('');
  const [source, setSource] = useState<ActivationSource>('temp_master_key');
  const [status, setStatus] = useState<ActiveUserStatus>('active');
  const [lastSeenDate, setLastSeenDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'expired'>('all');

  const filtered = records.filter((rec) =>
    filterStatus === 'all' ? true : rec.status === filterStatus
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (deviceId.trim().length < 2) {
      setFormError('Weka Device ID au kitambulisho cha mtumiaji (angalau herufi 2).');
      return;
    }
    setSaving(true);
    try {
      const isoDate = lastSeenDate
        ? new Date(`${lastSeenDate}T12:00:00Z`).toISOString()
        : new Date().toISOString();
      await onAddUser({
        deviceId: deviceId.trim(),
        label: label.trim() || undefined,
        source,
        status,
        lastSeenAt: isoDate,
      });
      setDeviceId('');
      setLabel('');
      setSource('temp_master_key');
      setStatus('active');
      setLastSeenDate(new Date().toISOString().slice(0, 10));
      setShowForm(false);
    } catch {
      setFormError('Imeshindikana kuhifadhi rekodi ya mtumiaji.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-lg border border-[#E4E6E8] bg-white overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-[#E4E6E8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1B365D]" aria-hidden="true" />
            <h2 className="font-sans text-base font-semibold text-[#111827]">
              Active Users List
            </h2>
          </div>
          <p className="text-xs text-[#4B5563]">
            Watumiaji wa Biblia Takatifu Desktop waliowezeshwa (Online License, Temp
            Master Key, au Trial). Device ID zimefichwa sehemu kwa faragha.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-md">
            {(['all', 'active', 'expired'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterStatus(tab)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  filterStatus === tab
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {tab === 'all' ? 'Zote' : tab === 'active' ? 'Active' : 'Expired'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setFormError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showForm ? 'Funga Fomu' : 'Ongeza Mtumiaji'}</span>
          </button>
        </div>
      </div>

      {storageNotice === 'local' && (
        <div className="px-5 sm:px-6 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] text-xs text-[#92400E]">
          Hali ya muda ya kivinjari (localStorage): rekodi za ziada zinahifadhiwa kwa
          usalama hapa wakati Firestore API inarekebishwa.
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="p-5 sm:p-6 bg-[#F9F9F7] border-b border-[#E4E6E8] space-y-4"
        >
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B]"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#111827]">
                User / Device ID
              </span>
              <input
                type="text"
                required
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder="DEV-9F8A-1234"
                className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#111827]">
                Jina / Maelezo (Si lazima)
              </span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Mfano: Kanisa la Neema"
                className="w-full px-3 py-2 text-xs rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#111827]">
                Activation Source
              </span>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as ActivationSource)}
                className="w-full px-3 py-2 text-xs rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              >
                <option value="temp_master_key">Temp Master Key</option>
                <option value="online_license">Online License</option>
                <option value="trial">Trial</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#111827]">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ActiveUserStatus)}
                className="w-full px-3 py-2 text-xs rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="expired">Expired</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#111827]">
                Activated / Last Seen
              </span>
              <input
                type="date"
                value={lastSeenDate}
                onChange={(e) => setLastSeenDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-[#D1D5DB] bg-white text-[#111827] focus:border-[#1B365D] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-1.5 text-xs font-medium text-[#4B5563] border border-[#E4E6E8] bg-white rounded-md hover:bg-[#F3F4F6]"
            >
              Ghairi
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs font-medium text-white bg-[#15803D] rounded-md hover:bg-[#166534] disabled:opacity-60"
            >
              {saving ? 'Inahifadhi...' : 'Hifadhi Mtumiaji'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E4E6E8] bg-[#F9F9F7] text-xs font-semibold text-[#4B5563]">
              <th className="py-3 px-4 whitespace-nowrap">User / Device ID</th>
              <th className="py-3 px-4 whitespace-nowrap">Activation Source</th>
              <th className="py-3 px-4 whitespace-nowrap">Status</th>
              <th className="py-3 px-4 whitespace-nowrap">Last Seen / Activated</th>
              <th className="py-3 px-4 whitespace-nowrap text-right">Hatua</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F3F5]">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-10 px-4 text-center text-xs text-[#6B7280]">
                  Inapakia orodha ya watumiaji hai...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 px-4 text-center text-xs text-[#6B7280]">
                  Hakuna rekodi ya mtumiaji hai bado. Bonyeza{' '}
                  <strong className="text-[#111827]">Ongeza Mtumiaji</strong> kuongeza
                  aliyewezeshwa kwa Temporary Master Key au Trial.
                </td>
              </tr>
            ) : (
              filtered.map((rec) => {
                const isManual = rec.storageOrigin !== 'license';
                return (
                  <tr key={rec.id} className="hover:bg-[#FAFAF9]">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono text-xs font-medium text-[#111827]">
                        {maskDeviceId(rec.deviceId)}
                      </p>
                      {rec.label && (
                        <p className="text-[11px] text-[#6B7280] mt-0.5">{rec.label}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${SOURCE_BADGE[rec.source]}`}
                      >
                        {SOURCE_LABELS[rec.source]}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${STATUS_BADGE[rec.status]}`}>
                        {rec.status === 'active' ? 'Active' : 'Expired'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4B5563] whitespace-nowrap tabular-nums">
                      {formatDateTime(rec.lastSeenAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isManual ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === rec.id}
                            onClick={async () => {
                              setBusyId(rec.id);
                              try {
                                await onToggleStatus(rec);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-[#111827] border border-[#E4E6E8] bg-white rounded hover:bg-[#F3F4F6] disabled:opacity-60"
                          >
                            {rec.status === 'active' ? 'Weka Expired' : 'Weka Active'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === rec.id}
                            aria-label="Futa rekodi"
                            onClick={async () => {
                              setBusyId(rec.id);
                              try {
                                await onDeleteRecord(rec);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="p-1.5 text-[#991B1B] border border-[#FECACA] bg-white rounded hover:bg-[#FEF2F2] disabled:opacity-60"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#6B7280]">Leseni</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
