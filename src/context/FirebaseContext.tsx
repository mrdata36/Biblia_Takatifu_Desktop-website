import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { auth, isFirebaseConfigured, testConnection } from '../lib/firebase';
import {
  EMPTY_SETTINGS,
  checkIsAdminUser,
  subscribePaymentSettings,
  type PaymentAndContactSettings,
} from '../lib/firestoreService';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminCheckLoading: boolean;
  settings: PaymentAndContactSettings;
  settingsLoaded: boolean;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  isAdmin: false,
  adminCheckLoading: true,
  settings: EMPTY_SETTINGS,
  settingsLoaded: false,
});

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState(true);
  const [settings, setSettings] = useState<PaymentAndContactSettings>(EMPTY_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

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
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  return useContext(FirebaseContext);
}
