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
  buildLocalSiteMetricsSummary,
  checkIsAdminUser,
  fetchSiteMetricsSummary,
  recordSiteVisitOnce,
  subscribeLicenseStatus,
  subscribePaymentSettings,
  subscribeSiteMetrics,
  type LicenseStatusSettings,
  type PaymentAndContactSettings,
} from '../lib/firestoreService';
import type { SiteMetricsSummary } from '../lib/siteMetrics';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminCheckLoading: boolean;
  settings: PaymentAndContactSettings;
  settingsLoaded: boolean;
  licenseStatus: LicenseStatusSettings;
  siteMetrics: SiteMetricsSummary;
  refreshSiteMetrics: () => Promise<void>;
  recordVisitOnMount: () => Promise<void>;
}

const DEFAULT_SITE_METRICS: SiteMetricsSummary = buildLocalSiteMetricsSummary();

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  isAdmin: false,
  adminCheckLoading: true,
  settings: EMPTY_SETTINGS,
  settingsLoaded: false,
  licenseStatus: DEFAULT_LICENSE_STATUS,
  siteMetrics: DEFAULT_SITE_METRICS,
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
  const [siteMetrics, setSiteMetrics] = useState<SiteMetricsSummary>(
    () => buildLocalSiteMetricsSummary()
  );
  const visitLoggedRef = useRef(false);

  const refreshSiteMetrics = useCallback(async () => {
    const next = await fetchSiteMetricsSummary();
    setSiteMetrics(next);
  }, []);

  const recordVisitOnMount = useCallback(async () => {
    if (visitLoggedRef.current) return;
    visitLoggedRef.current = true;
    const next = await recordSiteVisitOnce();
    setSiteMetrics(next);
  }, []);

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
      setSiteMetrics((prev) => {
        if (next.source === 'local' && prev.source !== 'local') {
          return prev;
        }
        return next;
      });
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
  }, []);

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
