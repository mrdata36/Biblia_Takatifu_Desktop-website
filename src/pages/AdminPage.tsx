import { signOut } from 'firebase/auth';
import {
  BarChart3,
  ClipboardList,
  Download,
  KeyRound,
  LogOut,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ActiveUsersSection } from '../components/admin/ActiveUsersSection';
import { AdminAuthScreen } from '../components/admin/AdminAuthScreen';
import { LicensesPanel } from '../components/admin/LicensesPanel';
import { OrdersPanel } from '../components/admin/OrdersPanel';
import { ReleasesPanel } from '../components/admin/ReleasesPanel';
import { SettingsPanel } from '../components/admin/SettingsPanel';
import { useFirebase } from '../context/FirebaseContext';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import {
  deleteManualActiveUserAdmin,
  fetchAllLicensesAdmin,
  fetchAllOrdersAdmin,
  fetchAllReleasesAdmin,
  fetchManualActiveUsersAdmin,
  saveManualActiveUserAdmin,
  syncActiveUsersCountAdmin,
  type LicenseDoc,
} from '../lib/firestoreService';
import { formatTzs } from '../lib/format';
import {
  mergeActiveUsers,
  type ActivationSource,
  type ActiveUserRecord,
  type ActiveUserStatus,
} from '../lib/siteMetrics';

type AdminSection = 'overview' | 'orders' | 'releases' | 'licenses' | 'settings';

interface OverviewStats {
  totalRevenueTzs: number;
  pendingOrders: number;
  activeLicenses: number;
  blockedLicenses: number;
  totalDownloads: number;
}

export function AdminPage() {
  const {
    user,
    authReady,
    isAdmin,
    adminCheckLoading,
    siteMetrics,
    siteMetricsLoaded,
    refreshSiteMetrics,
  } = useFirebase();
  const [section, setSection] = useState<AdminSection>('overview');
  const [stats, setStats] = useState<OverviewStats>({
    totalRevenueTzs: 0,
    pendingOrders: 0,
    activeLicenses: 0,
    blockedLicenses: 0,
    totalDownloads: 0,
  });
  const [onlineLicenses, setOnlineLicenses] = useState<LicenseDoc[]>([]);
  const [manualActiveUsers, setManualActiveUsers] = useState<ActiveUserRecord[]>([]);
  const [activeUsersLoading, setActiveUsersLoading] = useState(true);
  const [activeUsersOrigin, setActiveUsersOrigin] = useState<'firestore' | 'local'>('firestore');

  const mergedActiveUsers = mergeActiveUsers(onlineLicenses, manualActiveUsers);
  const trackedActiveUsersCount = mergedActiveUsers.filter(
    (u) => u.status === 'active'
  ).length;
  const totalActiveUsersDisplay = siteMetrics.baseActiveUsers + trackedActiveUsersCount;
  const totalVisitorsDisplay = siteMetrics.baseVisitors + siteMetrics.totalVisitors;

  const loadStats = useCallback(async () => {
    if (!isAdmin || !isFirebaseConfigured) return;
    setActiveUsersLoading(true);
    try {
      const [ordersRes, licensesRes, releasesRes, manualRes] = await Promise.allSettled([
        fetchAllOrdersAdmin(),
        fetchAllLicensesAdmin(),
        fetchAllReleasesAdmin(),
        fetchManualActiveUsersAdmin(),
      ]);

      const orders = ordersRes.status === 'fulfilled' ? ordersRes.value : [];
      const licenses = licensesRes.status === 'fulfilled' ? licensesRes.value : [];
      const releases = releasesRes.status === 'fulfilled' ? releasesRes.value : [];
      const manual =
        manualRes.status === 'fulfilled'
          ? manualRes.value
          : { records: [] as ActiveUserRecord[], origin: 'local' as const };

      setOnlineLicenses(licenses);
      setManualActiveUsers(manual.records);
      setActiveUsersOrigin(manual.origin);

      const totalRevenueTzs = orders
        .filter((o) => o.status === 'approved')
        .reduce((sum, o) => sum + o.amountTzs, 0);
      const pendingOrders = orders.filter((o) => o.status === 'pending').length;
      const activeLicenses = licenses.filter((l) => l.status === 'active').length;
      const blockedLicenses = licenses.filter((l) => l.status === 'blocked').length;
      const totalDownloads = releases.reduce((sum, r) => sum + r.downloadCount, 0);

      setStats({
        totalRevenueTzs,
        pendingOrders,
        activeLicenses,
        blockedLicenses,
        totalDownloads,
      });

      const mergedCount = mergeActiveUsers(licenses, manual.records).filter(
        (u) => u.status === 'active'
      ).length;
      await syncActiveUsersCountAdmin(mergedCount);
      await refreshSiteMetrics();
    } finally {
      setActiveUsersLoading(false);
    }
  }, [isAdmin, refreshSiteMetrics]);

  useEffect(() => {
    if (isAdmin && isFirebaseConfigured) {
      void loadStats();
    }
  }, [isAdmin, loadStats]);

  const handleAddActiveUser = async (input: {
    deviceId: string;
    label?: string;
    source: ActivationSource;
    status: ActiveUserStatus;
    lastSeenAt: string;
  }) => {
    const res = await saveManualActiveUserAdmin(input);
    const nextManual = [
      res.record,
      ...manualActiveUsers.filter((r) => r.id !== res.record.id),
    ];
    setManualActiveUsers(nextManual);
    setActiveUsersOrigin(res.origin);
    const nextCount = mergeActiveUsers(onlineLicenses, nextManual).filter(
      (u) => u.status === 'active'
    ).length;
    await syncActiveUsersCountAdmin(nextCount);
    await refreshSiteMetrics();
  };

  const handleToggleActiveUserStatus = async (record: ActiveUserRecord) => {
    const nextStatus: ActiveUserStatus =
      record.status === 'active' ? 'expired' : 'active';
    const res = await saveManualActiveUserAdmin({
      id: record.id,
      deviceId: record.deviceId,
      label: record.label,
      source: record.source,
      status: nextStatus,
      lastSeenAt: record.lastSeenAt,
    });
    const nextManual = manualActiveUsers.map((r) =>
      r.id === res.record.id ? res.record : r
    );
    setManualActiveUsers(nextManual);
    setActiveUsersOrigin(res.origin);
    const nextCount = mergeActiveUsers(onlineLicenses, nextManual).filter(
      (u) => u.status === 'active'
    ).length;
    await syncActiveUsersCountAdmin(nextCount);
    await refreshSiteMetrics();
  };

  const handleDeleteActiveUser = async (record: ActiveUserRecord) => {
    const origin = await deleteManualActiveUserAdmin(record);
    const nextManual = manualActiveUsers.filter((r) => r.id !== record.id);
    setManualActiveUsers(nextManual);
    if (origin === 'local') setActiveUsersOrigin('local');
    const nextCount = mergeActiveUsers(onlineLicenses, nextManual).filter(
      (u) => u.status === 'active'
    ).length;
    await syncActiveUsersCountAdmin(nextCount);
    await refreshSiteMetrics();
  };

  if (!isFirebaseConfigured) {
    return (
      <main className="max-w-xl mx-auto px-5 py-20">
        <div className="p-8 rounded-lg border border-[#E4E6E8] bg-white space-y-3">
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
            Weka Faili Lako la Firebase
          </h1>
          <p className="text-sm leading-relaxed text-[#4B5563]">
            Taarifa za Firebase zimefutwa. Jaza thamani zako kwenye{' '}
            <span className="font-mono text-[#111827]">firebase-applet-config.json</span>{' '}
            (au <span className="font-mono text-[#111827]">.env</span> kwa kutumia{' '}
            <span className="font-mono text-[#111827]">VITE_FIREBASE_*</span>) kisha
            pakia upya ukurasa huu.
          </p>
        </div>
      </main>
    );
  }

  if (!authReady || adminCheckLoading) {
    return (
      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-20 text-center text-sm text-[#4B5563]">
        Inakagua ruhusa...
      </main>
    );
  }

  if (!user || !isAdmin) {
    return <AdminAuthScreen unauthorizedUser={user && !isAdmin ? user : null} />;
  }

  const navItems: Array<{
    id: AdminSection;
    label: string;
    icon: typeof BarChart3;
    count?: number;
  }> = [
    { id: 'overview', label: 'Muhtasari', icon: BarChart3 },
    {
      id: 'orders',
      label: 'Oda & Malipo',
      icon: ClipboardList,
      count: stats.pendingOrders,
    },
    { id: 'releases', label: 'Matoleo', icon: Download },
    { id: 'licenses', label: 'Leseni & Vifaa', icon: KeyRound },
    { id: 'settings', label: 'Mipangilio', icon: Settings },
  ];

  const sectionTitle: Record<AdminSection, string> = {
    overview: 'Muhtasari wa Mfumo',
    orders: 'Oda & Uthibitisho wa Malipo',
    releases: 'Matoleo & Installers',
    licenses: 'Usimamizi wa Leseni & Vifaa',
    settings: 'Mipangilio ya Malipo & Mawasiliano',
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-8 items-start">
        <aside className="rounded-lg border border-[#E4E6E8] bg-white p-3 space-y-4">
          <div className="px-3 pt-2 pb-3 border-b border-[#E4E6E8]">
            <p className="text-xs font-medium text-[#4B5563]">Msimamizi</p>
            <p className="text-sm font-medium text-[#111827] truncate mt-0.5">
              {user.email}
            </p>
          </div>

          <nav aria-label="Menyu ya Admin" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1B365D] text-white'
                      : 'text-[#374151] hover:bg-[#F3F4F6]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-white/90' : 'text-[#4B5563]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-[#E4E6E8]">
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-md transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Toka</span>
            </button>
          </div>
        </aside>

        <section className="space-y-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E6E8] pb-4">
            <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
              {sectionTitle[section]}
            </h1>
            {section !== 'settings' && (
              <button
                type="button"
                onClick={() => void loadStats()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#E4E6E8] rounded-md hover:bg-[#F3F4F6] whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sasisha Takwimu</span>
              </button>
            )}
          </div>

          {section === 'overview' && (
            <div className="space-y-8">
              {/* Live Visitor Counter & Active Users Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-lg border border-[#BFDBFE] bg-[#F8FAFC] space-y-1">
                  <p className="text-xs font-medium text-[#1E3A8A]">Total Visitors</p>
                  <p className={`font-mono text-2xl font-semibold tabular-nums ${siteMetricsLoaded ? 'text-[#111827]' : 'text-[#9CA3AF]'}`}>
                    {siteMetricsLoaded ? totalVisitorsDisplay.toLocaleString('en-US') : '—'}
                  </p>
                  <p className="text-[11px] text-[#6B7280]">
                    {!siteMetricsLoaded
                      ? 'Inapakia takwimu...'
                      : siteMetrics.baseVisitors > 0
                        ? `Kuanzia: ${siteMetrics.baseVisitors.toLocaleString('en-US')} + ${siteMetrics.totalVisitors.toLocaleString('en-US')} waliorekodiwa`
                        : `Chanzo: ${siteMetrics.source === 'api' ? 'Backend API' : siteMetrics.source === 'firestore' ? 'Firestore' : 'localStorage'}`}
                  </p>
                </div>
                <div className="p-5 rounded-lg border border-[#BFDBFE] bg-[#F8FAFC] space-y-1">
                  <p className="text-xs font-medium text-[#1E3A8A]">Today&apos;s Visitors</p>
                  <p className={`font-mono text-2xl font-semibold tabular-nums ${siteMetricsLoaded ? 'text-[#111827]' : 'text-[#9CA3AF]'}`}>
                    {siteMetricsLoaded ? siteMetrics.todayVisitors.toLocaleString('en-US') : '—'}
                  </p>
                  <p className="text-[11px] text-[#6B7280] tabular-nums">
                    {siteMetricsLoaded ? `Tarehe: ${siteMetrics.todayDate}` : 'Inapakia takwimu...'}
                  </p>
                </div>
                <div className="p-5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] space-y-1">
                  <p className="text-xs font-medium text-[#166534]">Active Users</p>
                  <p className={`font-mono text-2xl font-semibold tabular-nums ${siteMetricsLoaded && !activeUsersLoading ? 'text-[#111827]' : 'text-[#9CA3AF]'}`}>
                    {siteMetricsLoaded && !activeUsersLoading
                      ? totalActiveUsersDisplay.toLocaleString('en-US')
                      : '—'}
                  </p>
                  <p className="text-[11px] text-[#4B5563]">
                    {!siteMetricsLoaded || activeUsersLoading
                      ? 'Inapakia watumiaji hai...'
                      : siteMetrics.baseActiveUsers > 0
                        ? `Kuanzia: ${siteMetrics.baseActiveUsers.toLocaleString('en-US')} + ${trackedActiveUsersCount.toLocaleString('en-US')} hai`
                        : 'Leseni hai + Temp Master Key + Trial'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                <div className="p-5 rounded-lg border border-[#E4E6E8] bg-white space-y-1">
                  <p className="text-xs font-medium text-[#4B5563]">Mapato Yote</p>
                  <p className="font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                    {formatTzs(stats.totalRevenueTzs)}
                  </p>
                </div>
                <div className="p-5 rounded-lg border border-[#E4E6E8] bg-white space-y-1">
                  <p className="text-xs font-medium text-[#4B5563]">Oda Zinazosubiri</p>
                  <p className="font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                    {stats.pendingOrders}
                  </p>
                </div>
                <div className="p-5 rounded-lg border border-[#E4E6E8] bg-white space-y-1">
                  <p className="text-xs font-medium text-[#4B5563]">Leseni Zinazotumika</p>
                  <p className="font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                    {stats.activeLicenses}
                  </p>
                </div>
                <div className="p-5 rounded-lg border border-[#E4E6E8] bg-white space-y-1">
                  <p className="text-xs font-medium text-[#4B5563]">Leseni Zilizofungwa</p>
                  <p className="font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                    {stats.blockedLicenses}
                  </p>
                </div>
                <div className="p-5 rounded-lg border border-[#E4E6E8] bg-white space-y-1">
                  <p className="text-xs font-medium text-[#4B5563]">Jumla ya Upakuaji</p>
                  <p className="font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                    {stats.totalDownloads.toLocaleString('en-US')}
                  </p>
                </div>
              </div>

              <ActiveUsersSection
                records={mergedActiveUsers}
                loading={activeUsersLoading}
                storageNotice={activeUsersOrigin}
                onAddUser={handleAddActiveUser}
                onToggleStatus={handleToggleActiveUserStatus}
                onDeleteRecord={handleDeleteActiveUser}
              />

              <div className="p-6 rounded-lg border border-[#E4E6E8] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-sans text-base font-semibold text-[#111827]">
                    Hatua za Haraka
                  </h2>
                  <p className="text-sm text-[#4B5563]">
                    Weka namba za malipo, badili namba za kuanzia za takwimu, thibitisha
                    oda mpya, au ongeza toleo jipya la programu.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSection('settings')}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] whitespace-nowrap"
                  >
                    Weka Taarifa za Malipo
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('orders')}
                    className="px-4 py-2 text-xs font-medium text-[#111827] border border-[#E4E6E8] bg-white rounded-md hover:bg-[#F3F4F6] whitespace-nowrap"
                  >
                    Angalia Oda ({stats.pendingOrders})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('releases')}
                    className="px-4 py-2 text-xs font-medium text-[#111827] border border-[#E4E6E8] bg-white rounded-md hover:bg-[#F3F4F6] whitespace-nowrap"
                  >
                    Ongeza Toleo
                  </button>
                </div>
              </div>
            </div>
          )}

          {section === 'orders' && <OrdersPanel onMutated={() => void loadStats()} />}
          {section === 'releases' && (
            <ReleasesPanel onMutated={() => void loadStats()} />
          )}
          {section === 'licenses' && (
            <LicensesPanel onMutated={() => void loadStats()} />
          )}
          {section === 'settings' && <SettingsPanel />}
        </section>
      </div>
    </div>
  );
}
