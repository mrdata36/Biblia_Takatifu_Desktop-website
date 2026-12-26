import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

export function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function parseServiceAccountWithStatus(): {
  account: Record<string, string> | null;
  status: 'ok' | 'missing' | 'invalid_json' | 'missing_fields';
} {
  const rawEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawEnv) {
    const cleaned = stripOuterQuotes(rawEnv);
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      try {
        const decoded = Buffer.from(cleaned, 'base64').toString('utf8');
        parsed = JSON.parse(decoded) as Record<string, unknown>;
      } catch {
        return { account: null, status: 'invalid_json' };
      }
    }

    if (
      parsed &&
      typeof parsed.project_id === 'string' &&
      typeof parsed.client_email === 'string' &&
      typeof parsed.private_key === 'string'
    ) {
      return {
        account: {
          project_id: parsed.project_id,
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, '\n'),
        },
        status: 'ok',
      };
    }
    return { account: null, status: 'missing_fields' };
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
  if (projectId && clientEmail && privateKey) {
    return {
      account: {
        project_id: projectId,
        client_email: clientEmail,
        private_key: stripOuterQuotes(privateKey).replace(/\\n/g, '\n'),
      },
      status: 'ok',
    };
  }

  return { account: null, status: 'missing' };
}

export function getDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  const serviceAccount = parseServiceAccountWithStatus().account;
  if (!serviceAccount) return null;

  cachedApp = getApps().length > 0
    ? getApp()
    : initializeApp({
        credential: cert(serviceAccount as Parameters<typeof cert>[0]),
      });

  const databaseId = process.env.FIRESTORE_DATABASE_ID?.trim() || '(default)';
  cachedDb =
    databaseId !== '(default)'
      ? getFirestore(cachedApp, databaseId)
      : getFirestore(cachedApp);
  return cachedDb;
}
