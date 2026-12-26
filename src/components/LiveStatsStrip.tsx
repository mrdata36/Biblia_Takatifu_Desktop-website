import { Activity, CalendarDays, Users } from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';

export function LiveStatsStrip() {
  const { siteMetrics, siteMetricsLoaded } = useFirebase();

  const totalVisitors = siteMetrics.baseVisitors + siteMetrics.totalVisitors;
  const todayVisitors = siteMetrics.todayVisitors;
  const activeUsers = siteMetrics.baseActiveUsers + siteMetrics.activeUsersCount;

  const stats = [
    {
      id: 'total-visitors',
      label: 'Total Visitors',
      sublabel: 'Watembeleaji wote',
      value: totalVisitors,
      icon: Users,
      accent: 'text-[#1B365D]',
    },
    {
      id: 'today-visitors',
      label: "Today's Visitors",
      sublabel: 'Watembeleaji leo',
      value: todayVisitors,
      icon: CalendarDays,
      accent: 'text-[#1B365D]',
    },
    {
      id: 'active-users',
      label: 'Active Users',
      sublabel: 'Leseni zinazotumika',
      value: activeUsers,
      icon: Activity,
      accent: 'text-[#15803D]',
    },
  ];

  return (
    <div
      aria-label="Takwimu za Tovuti na Watumiaji Hai"
      aria-busy={!siteMetricsLoaded}
      className="grid grid-cols-1 sm:grid-cols-3 gap-4"
    >
      {stats.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.id}
            className="flex items-center justify-between gap-4 p-4 sm:p-5 rounded-lg border border-[#E4E6E8] bg-[#F9F9F7] transition-colors hover:border-[#CBD5E1]"
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-medium text-[#111827]">{item.label}</p>
              <p className="text-[11px] text-[#6B7280]">{item.sublabel}</p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Icon className={`w-4 h-4 ${item.accent}`} aria-hidden="true" />
              <span
                className={`font-mono text-2xl font-semibold tabular-nums ${
                  siteMetricsLoaded
                    ? 'text-[#111827]'
                    : 'text-[#9CA3AF] animate-pulse'
                }`}
              >
                {siteMetricsLoaded ? item.value.toLocaleString('en-US') : '—'}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
