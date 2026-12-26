import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { auth, isFirebaseConfigured, testConnection } from '../lib/firebase';
import {
  DEFAULT_LICENSE_STATUS,
  EMPTY_SETTINGS,
  checkIsAdminUser,
  fetchSiteMetricsSummary,
  recordSiteVisitOnce,
  subscribeLicenseStatus,
  subscribePaymentSettings,
  subscribeSiteMetrics,
  type LicenseStatusSettings,
  type PaymentAndContactSettings,
} from '../lib/firestoreService';
import {
  getUtcDateKey,
  shouldAcceptMetricsUpdate,
  type SiteMetricsSummary,
} from '../lib/siteMetrics';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminCheckLoading: boolean;
  settings: PaymentAndContactSettings;
  settingsLoaded: boolean;
  licenseStatus: LicenseStatusSettings;
  siteMetrics: SiteMetricsSummary;
  siteMetricsLoaded: boolean;
  refreshSiteMetrics: () => Promise<void>;
  recordVisitOnMount: () => Promise<void>;
}

const EMPTY_SITE_METRICS: SiteMetricsSummary = {
  totalVisitors: 0,
  todayVisitors: 0,
  todayDate: getUtcDateKey(),
  activeUsersCount: 0,
  baseVisitors: 0,
  baseActiveUsers: 0,
  source: 'local',
  updatedAt: null,
};

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  isAdmin: false,
  adminCheckLoading: true,
  settings: EMPTY_SETTINGS,
  settingsLoaded: false,
  licenseStatus: DEFAULT_LICENSE_STATUS,
  siteMetrics: EMPTY_SITE_METRICS,
  siteMetricsLoaded: false,
  refreshSiteMetrics: async () => {},
  recordVisitOnMount: async () => {},
});

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState(true);
  const [settings, setSettings] = useState<PaymentAndContactSettings>(EMPTY_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatusSettings>(
    DEFAULT_LICENSE_STATUS
  );
  const [siteMetrics, setSiteMetrics] = useState<SiteMetricsSummary>(EMPTY_SITE_METRICS);
  const [siteMetricsLoaded, setSiteMetricsLoaded] = useState(false);
  const siteMetricsRef = useRef<SiteMetricsSummary | null>(null);
  const visitLoggedRef = useRef(false);
  const visitInFlightRef = useRef(false);

  const applyMetrics = useCallback((next: SiteMetricsSummary) => {
    if (
      !shouldAcceptMetricsUpdate(
        siteMetricsRef.current,
        next,
        visitInFlightRef.current
      )
    ) {
      return;
    }
    siteMetricsRef.current = next;
    setSiteMetrics(next);
    setSiteMetricsLoaded(true);
  }, []);

  const refreshSiteMetrics = useCallback(async () => {
    const next = await fetchSiteMetricsSummary();
    siteMetricsRef.current = next;
    setSiteMetrics(next);
    setSiteMetricsLoaded(true);
  }, []);

  const recordVisitOnMount = useCallback(async () => {
    if (visitLoggedRef.current) return;
    visitLoggedRef.current = true;
    visitInFlightRef.current = true;
    try {
      const next = await recordSiteVisitOnce();
      visitInFlightRef.current = false;
      applyMetrics(next);
    } finally {
      visitInFlightRef.current = false;
    }
  }, [applyMetrics]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      setAdminCheckLoading(false);
      setSettingsLoaded(true);
      return;
    }

    void testConnection();

    const unsubSettings = subscribePaymentSettings(
      (next) => {
        setSettings(next);
        setSettingsLoaded(true);
      },
      () => {
        setSettingsLoaded(true);
      }
    );

    const unsubLicenseStatus = subscribeLicenseStatus((next) => {
      setLicenseStatus(next);
    });

    const unsubSiteMetrics = subscribeSiteMetrics((next) => {
      if (!next) return;
      applyMetrics(next);
    });

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setIsAdmin(false);
        setAdminCheckLoading(false);
        return;
      }
      setAdminCheckLoading(true);
      void checkIsAdminUser(
        currentUser.uid,
        currentUser.email,
        currentUser.emailVerified
      )
        .then((allowed) => setIsAdmin(allowed))
        .finally(() => setAdminCheckLoading(false));
    });

    return () => {
      unsubSettings();
      unsubLicenseStatus();
      unsubSiteMetrics();
      unsubAuth();
    };
  }, [applyMetrics]);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        adminCheckLoading,
        settings,
        settingsLoaded,
        licenseStatus,
        siteMetrics,
        siteMetricsLoaded,
        refreshSiteMetrics,
        recordVisitOnMount,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  return useContext(FirebaseContext);
}
