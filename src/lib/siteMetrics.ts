export const VISIT_SESSION_KEY = 'mrdata_visit_logged';
export const LOCAL_VISITOR_KEY = 'mrdata_visitor_metrics_v1';
export const LOCAL_ACTIVE_USERS_KEY = 'mrdata_active_users_v1';
export const LOCAL_METRICS_BASELINE_KEY = 'mrdata_metrics_baseline_v1';

export type ActivationSource = 'online_license' | 'temp_master_key' | 'trial';
export type ActiveUserStatus = 'active' | 'expired';

export interface VisitorMetrics {
  totalVisitors: number;
  todayVisitors: number;
  todayDate: string;
  updatedAt: string | null;
}

export interface MetricsBaseline {
  baseVisitors: number;
  baseActiveUsers: number;
  updatedAt: string | null;
}

export interface SiteMetricsSummary {
  totalVisitors: number;
  todayVisitors: number;
  todayDate: string;
  activeUsersCount: number;
  baseVisitors: number;
  baseActiveUsers: number;
  source: 'api' | 'firestore' | 'local';
  updatedAt: string | null;
}

export interface ActiveUserRecord {
  id: string;
  deviceId: string;
  label?: string;
  source: ActivationSource;
  status: ActiveUserStatus;
  lastSeenAt: string;
  createdAt: string;
  storageOrigin?: 'firestore' | 'local' | 'license';
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const SOURCE_LABELS: Record<ActivationSource, string> = {
  online_license: 'Online License',
  temp_master_key: 'Temp Master Key',
  trial: 'Trial',
};

export function getLocalDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * UTC date key (YYYY-MM-DD) matching the server API (`api/index.ts`)
 * so `todayVisitors` does not reset to 0 across client timezones.
 */
export function getUtcDateKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function safeNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function hasSessionVisitLogged(
  session: StorageLike | null = typeof window !== 'undefined' ? window.sessionStorage : null
): boolean {
  if (!session) return false;
  try {
    return session.getItem(VISIT_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function markSessionVisitLogged(
  session: StorageLike | null = typeof window !== 'undefined' ? window.sessionStorage : null
): void {
  if (!session) return;
  try {
    session.setItem(VISIT_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Prevents stale reads or local fallbacks from overwriting newer live metrics
 * and causing numbers to flicker/drop after initial load.
 */
export function shouldAcceptMetricsUpdate(
  prev: SiteMetricsSummary | null,
  next: SiteMetricsSummary,
  visitInFlight: boolean
): boolean {
  // Wait for an in-flight POST /api/metrics/visit rather than flashing a pre-increment snapshot
  if (visitInFlight && next.source !== 'api') {
    return false;
  }
  if (!prev) {
    return true;
  }
  // Never downgrade a live API/Firestore summary to localStorage fallback
  if (next.source === 'local' && prev.source !== 'local') {
    return false;
  }
  // Reject strictly older live snapshots by timestamp
  if (prev.updatedAt && next.updatedAt) {
    const prevMs = Date.parse(prev.updatedAt);
    const nextMs = Date.parse(next.updatedAt);
    if (Number.isFinite(prevMs) && Number.isFinite(nextMs) && nextMs < prevMs) {
      return false;
    }
  }
  // Guard against stale same-session reads reverting totalVisitors or todayVisitors downward
  if (prev.source === 'api' && next.source === 'firestore') {
    if (next.totalVisitors < prev.totalVisitors) {
      return false;
    }
    if (
      next.todayDate === prev.todayDate &&
      next.todayVisitors < prev.todayVisitors
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Masks a device/user ID for privacy while keeping it recognizable to admins.
 * Examples:
 *  - "DEV-9F8A-1234-2B4C" -> "DEV-9F•••2B4C"
 *  - "64-char-hex-hash"   -> "a1b2c3•••9f0e"
 *  - "SHORT"              -> "SH•••T"
 */
export function maskDeviceId(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '—';
  if (cleaned.length <= 4) {
    return `${cleaned.slice(0, 1)}•••${cleaned.slice(-1)}`;
  }
  if (cleaned.length <= 10) {
    return `${cleaned.slice(0, 2)}•••${cleaned.slice(-2)}`;
  }
  return `${cleaned.slice(0, 6)}•••${cleaned.slice(-4)}`;
}

export function createEmptyVisitorMetrics(now: Date = new Date()): VisitorMetrics {
  return {
    totalVisitors: 0,
    todayVisitors: 0,
    todayDate: getUtcDateKey(now),
    updatedAt: null,
  };
}

export function createEmptyBaseline(): MetricsBaseline {
  return {
    baseVisitors: 0,
    baseActiveUsers: 0,
    updatedAt: null,
  };
}

export function readLocalVisitorMetrics(
  storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null,
  now: Date = new Date()
): VisitorMetrics {
  const todayKey = getUtcDateKey(now);
  if (!storage) return createEmptyVisitorMetrics(now);
  try {
    const raw = storage.getItem(LOCAL_VISITOR_KEY);
    if (!raw) return createEmptyVisitorMetrics(now);
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const savedDate = typeof parsed.todayDate === 'string' ? parsed.todayDate : todayKey;
    const totalVisitors = safeNonNegativeInt(parsed.totalVisitors);
    const todayVisitors = savedDate === todayKey ? safeNonNegativeInt(parsed.todayVisitors) : 0;
    return {
      totalVisitors,
      todayVisitors,
      todayDate: todayKey,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return createEmptyVisitorMetrics(now);
  }
}

export function writeLocalVisitorMetrics(
  metrics: VisitorMetrics,
  storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(LOCAL_VISITOR_KEY, JSON.stringify(metrics));
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

/**
 * Logs a site visit once per browser session using sessionStorage flag
 * `mrdata_visit_logged` and persists counts into localStorage (offline fallback only).
 */
export function recordVisitLocal(
  session: StorageLike | null = typeof window !== 'undefined' ? window.sessionStorage : null,
  local: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null,
  now: Date = new Date()
): { metrics: VisitorMetrics; isNewSessionVisit: boolean } {
  const current = readLocalVisitorMetrics(local, now);

  if (hasSessionVisitLogged(session)) {
    return { metrics: current, isNewSessionVisit: false };
  }

  const next: VisitorMetrics = {
    totalVisitors: current.totalVisitors + 1,
    todayVisitors: current.todayVisitors + 1,
    todayDate: getUtcDateKey(now),
    updatedAt: now.toISOString(),
  };

  writeLocalVisitorMetrics(next, local);
  markSessionVisitLogged(session);
  return { metrics: next, isNewSessionVisit: true };
}

export function readLocalBaseline(
  storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null
): MetricsBaseline {
  if (!storage) return createEmptyBaseline();
  try {
    const raw = storage.getItem(LOCAL_METRICS_BASELINE_KEY);
    if (!raw) return createEmptyBaseline();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      baseVisitors: safeNonNegativeInt(parsed.baseVisitors),
      baseActiveUsers: safeNonNegativeInt(parsed.baseActiveUsers),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return createEmptyBaseline();
  }
}

export function writeLocalBaseline(
  baseline: MetricsBaseline,
  storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(LOCAL_METRICS_BASELINE_KEY, JSON.stringify(baseline));
  } catch {
    // Ignore storage errors
  }
}

export function readLocalActiveUsers(
  storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null
): ActiveUserRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LOCAL_ACTIVE_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => {
        const source: ActivationSource =
          item.source === 'online_license' ||
          item.source === 'temp_master_key' ||
          item.source === 'trial'
            ? item.source
            : 'temp_master_key';
        const status: ActiveUserStatus = item.status === 'expired' ? 'expired' : 'active';
        return {
          id: typeof item.id === 'string' ? item.id : `local_${Date.now()}`,
          deviceId: typeof item.deviceId === 'string' ? item.deviceId : '',
          label: typeof item.label === 'string' ? item.label : undefined,
          source,
          status,
          lastSeenAt:
            typeof item.lastSeenAt === 'string' ? item.lastSeenAt : new Date().toISOString(),
          createdAt:
            typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
          storageOrigin: 'local' as const,
        };
      })
      .filter((item) => item.deviceId.trim().length > 0);
  } catch {
    return [];
  }
}

export function writeLocalActiveUsers(
  records: ActiveUserRecord[],
  storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(LOCAL_ACTIVE_USERS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage errors
  }
}

export interface LicenseLikeForActiveUsers {
  licenseKey: string;
  customerName?: string;
  status: 'unused' | 'active' | 'expired' | 'blocked';
  boundDeviceIds: string[];
  activatedAt?: string | null;
  createdAt: string | null;
}

/**
 * Merges real online license activations with manual/temporary active user records.
 * Deduplicates by normalized deviceId (preferring online license if active or newest).
 */
export function mergeActiveUsers(
  licenses: LicenseLikeForActiveUsers[],
  manualRecords: ActiveUserRecord[]
): ActiveUserRecord[] {
  const fromLicenses: ActiveUserRecord[] = [];
  for (const lic of licenses) {
    if (lic.status !== 'active' && lic.status !== 'expired') continue;
    const seenAt = lic.activatedAt || lic.createdAt || new Date(0).toISOString();
    const deviceIds = lic.boundDeviceIds.length > 0 ? lic.boundDeviceIds : [lic.licenseKey];
    for (let i = 0; i < deviceIds.length; i++) {
      fromLicenses.push({
        id: `lic_${lic.licenseKey}_${i}`,
        deviceId: deviceIds[i],
        label: lic.customerName || undefined,
        source: 'online_license',
        status: lic.status === 'active' ? 'active' : 'expired',
        lastSeenAt: seenAt,
        createdAt: lic.createdAt || seenAt,
        storageOrigin: 'license',
      });
    }
  }

  const byKey = new Map<string, ActiveUserRecord>();
  for (const rec of [...manualRecords, ...fromLicenses]) {
    const key = `${rec.source}:${rec.deviceId.trim().toUpperCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, rec);
      continue;
    }
    if (rec.lastSeenAt.localeCompare(existing.lastSeenAt) > 0) {
      byKey.set(key, rec);
    }
  }

  return Array.from(byKey.values()).sort((a, b) =>
    b.lastSeenAt.localeCompare(a.lastSeenAt)
  );
}
