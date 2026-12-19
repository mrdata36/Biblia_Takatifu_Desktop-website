import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import {
  FieldValue,
  Timestamp,
  getFirestore,
  type Firestore,
} from 'firebase-admin/firestore';

const DEFAULT_SUPPORT_EMAIL = 'tzdatascientist36@gmail.com';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;
let cachedKeys: { privateKey: crypto.KeyObject; publicKeyPem: string } | null = null;

function stripOuterQuotes(value: string): string {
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

function parseServiceAccountWithStatus(): {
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
      // Try base64-decoded JSON as a fallback for single-line Vercel env vars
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

function parseServiceAccount(): Record<string, string> | null {
  return parseServiceAccountWithStatus().account;
}

function getDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  const serviceAccount = parseServiceAccount();
  if (!serviceAccount) return null;

  if (getApps().length > 0) {
    cachedApp = getApp();
  } else {
    cachedApp = initializeApp({
      credential: cert(serviceAccount as Parameters<typeof cert>[0]),
    });
  }

  const databaseId = process.env.FIRESTORE_DATABASE_ID?.trim() || '(default)';
  cachedDb =
    databaseId && databaseId !== '(default)'
      ? getFirestore(cachedApp, databaseId)
      : getFirestore(cachedApp);
  return cachedDb;
}

function getSigningKeysWithStatus(): {
  keys: { privateKey: crypto.KeyObject; publicKeyPem: string } | null;
  status: 'ok' | 'missing' | 'invalid_format' | 'wrong_key_type';
} {
  if (cachedKeys) return { keys: cachedKeys, status: 'ok' };
  const rawEnv = process.env.ED25519_PRIVATE_KEY?.trim();
  if (!rawEnv) return { keys: null, status: 'missing' };

  try {
    const normalized = stripOuterQuotes(rawEnv).replace(/\\n/g, '\n');
    const privateKey = normalized.includes('BEGIN')
      ? crypto.createPrivateKey(normalized)
      : crypto.createPrivateKey({
          key: Buffer.from(normalized, 'base64'),
          format: 'der',
          type: 'pkcs8',
        });
    if (privateKey.asymmetricKeyType !== 'ed25519') {
      return { keys: null, status: 'wrong_key_type' };
    }
    const publicKey = crypto.createPublicKey(privateKey);
    const publicKeyPem = publicKey
      .export({ type: 'spki', format: 'pem' })
      .toString();
    cachedKeys = { privateKey, publicKeyPem };
    return { keys: cachedKeys, status: 'ok' };
  } catch {
    return { keys: null, status: 'invalid_format' };
  }
}

function getSigningKeys(): { privateKey: crypto.KeyObject; publicKeyPem: string } | null {
  return getSigningKeysWithStatus().keys;
}

function normalizeToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body =
    cleaned.startsWith('BTK') && cleaned.length === 15
      ? cleaned.slice(3)
      : cleaned;
  if (body.length !== 12) return null;
  if (!/^[A-HJ-NP-Z2-9]{12}$/.test(body)) return null;
  return `BTK-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

function normalizeDeviceId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  if (cleaned.length < 4 || cleaned.length > 120) return null;
  if (!/^[A-Z0-9_.:-]+$/.test(cleaned)) return null;
  return cleaned;
}

function toIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return null;
}

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function signPayload(
  privateKey: crypto.KeyObject,
  payload: {
    license_key: string;
    plan: string;
    device_id: string;
    max_devices: number;
    activated_at: string;
    expires_at: string;
    issued_at: string;
    status: string;
  }
) {
  const message = Buffer.from(JSON.stringify(payload), 'utf8');
  const signature = crypto.sign(null, message, privateKey).toString('base64');
  return { payload, signature, algorithm: 'Ed25519' as const };
}

async function getSupportEmail(db: Firestore): Promise<string> {
  try {
    const snap = await db.collection('settings').doc('payment_and_contact').get();
    const email = snap.data()?.supportEmail;
    if (typeof email === 'string' && email.trim()) return email.trim();
  } catch {
    // Fallback to default below
  }
  return DEFAULT_SUPPORT_EMAIL;
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// Explicit CORS and safe headers for desktop client API endpoints
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Health endpoint (booleans & safe status codes only, zero secrets exposed)
app.get('/api/health', (_req: Request, res: Response) => {
  const fb = parseServiceAccountWithStatus();
  const sk = getSigningKeysWithStatus();
  res.json({
    ok: true,
    configured: {
      firebase: Boolean(fb.account),
      signingKey: Boolean(sk.keys),
    },
    status: {
      firebase: fb.status,
      signingKey: sk.status,
    },
  });
});

// Public Ed25519 verification key
app.get('/api/license/public-key', (_req: Request, res: Response) => {
  const keys = getSigningKeys();
  if (!keys) {
    res.status(503).json({
      error: 'ED25519_PRIVATE_KEY haijawekwa kwenye Vercel Environment Variables.',
      code: 'not_configured',
    });
    return;
  }
  res.json({ algorithm: 'Ed25519', public_key: keys.publicKeyPem });
});

// 1. POST /api/license/trial/check
app.post(
  '/api/license/trial/check',
  asyncHandler(async (req: Request, res: Response) => {
    const db = getDb();
    if (!db) {
      res.status(503).json({
        error:
          'FIREBASE_SERVICE_ACCOUNT_JSON haijawekwa kwenye Vercel Environment Variables.',
        code: 'not_configured',
      });
      return;
    }

    const deviceId = normalizeDeviceId(req.body?.device_id);
    if (!deviceId) {
      res.status(400).json({ error: 'Device ID si sahihi.', code: 'invalid_device_id' });
      return;
    }

    const trialRef = db.collection('trials').doc(deviceId);
    const now = new Date();

    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(trialRef);
      if (!snap.exists) {
        const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        tx.set(trialRef, {
          deviceId,
          trialStartedAt: Timestamp.fromDate(now),
          expiresAt: Timestamp.fromDate(expiresAt),
        });
        return {
          device_id: deviceId,
          trial_started_at: now.toISOString(),
          expires_at: expiresAt.toISOString(),
          expired: false,
          remaining_seconds: 86400,
          is_new_trial: true,
        };
      }

      const data = snap.data()!;
      const startedIso = toIso(data.trialStartedAt) ?? now.toISOString();
      const expiresIso = toIso(data.expiresAt) ?? now.toISOString();
      const expiresMs = new Date(expiresIso).getTime();
      const expired = now.getTime() >= expiresMs;
      const remainingSeconds = Math.max(
        0,
        Math.floor((expiresMs - now.getTime()) / 1000)
      );

      return {
        device_id: deviceId,
        trial_started_at: startedIso,
        expires_at: expiresIso,
        expired,
        remaining_seconds: remainingSeconds,
        is_new_trial: false,
      };
    });

    res.json(result);
  })
);

// 2. POST /api/license/activate (binds device atomically & auto-blocks on limit exceed)
app.post(
  '/api/license/activate',
  asyncHandler(async (req: Request, res: Response) => {
    const db = getDb();
    const keys = getSigningKeys();
    if (!db || !keys) {
      res.status(503).json({
        error:
          'Server haijakamilika: weka FIREBASE_SERVICE_ACCOUNT_JSON na ED25519_PRIVATE_KEY kwenye Vercel Environment Variables.',
        code: 'not_configured',
      });
      return;
    }

    const token = normalizeToken(req.body?.token);
    const deviceId = normalizeDeviceId(req.body?.device_id);
    if (!token) {
      res.status(400).json({
        error: 'Muundo wa License Key si sahihi. Tumia BTK-XXXX-XXXX-XXXX.',
        code: 'invalid_token',
      });
      return;
    }
    if (!deviceId) {
      res.status(400).json({ error: 'Device ID si sahihi.', code: 'invalid_device_id' });
      return;
    }

    const supportEmail = await getSupportEmail(db);
    const blockLimitMessage = `Token hii imefungwa kwa sababu imetumiwa kwenye vifaa zaidi ya idadi inayoruhusiwa. Wasiliana na Mr. Data Tech (${supportEmail}).`;

    const licRef = db.collection('licenses').doc(token);
    const now = new Date();

    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(licRef);
      if (!snap.exists) {
        return {
          status: 404,
          body: { error: 'License Key haijapatikana.', code: 'not_found' },
        };
      }

      const data = snap.data()!;
      const currentStatus = String(data.status ?? 'unused');
      const maxDevices = Number(data.maxDevices ?? 1);
      const durationDays = Number(data.durationDays ?? 365);
      const bound: string[] = Array.isArray(data.boundDeviceIds)
        ? data.boundDeviceIds.filter((x: unknown): x is string => typeof x === 'string')
        : [];
      const existingExpiresIso = toIso(data.expiresAt);

      if (
        currentStatus === 'active' &&
        existingExpiresIso &&
        now.getTime() >= new Date(existingExpiresIso).getTime()
      ) {
        tx.update(licRef, { status: 'expired' });
        return {
          status: 403,
          body: { error: 'Muda wa License Key hii umeisha.', code: 'expired' },
        };
      }

      if (currentStatus === 'blocked') {
        return {
          status: 403,
          body: {
            error:
              data.blockReason === 'device_limit_exceeded'
                ? blockLimitMessage
                : `Token hii imefungwa. Wasiliana na Mr. Data Tech (${supportEmail}).`,
            code: 'blocked',
          },
        };
      }

      if (currentStatus === 'expired') {
        return {
          status: 403,
          body: { error: 'Muda wa License Key hii umeisha.', code: 'expired' },
        };
      }

      const activatedAtDate =
        data.activatedAt instanceof Timestamp ? data.activatedAt.toDate() : now;
      const expiresAtDate =
        data.expiresAt instanceof Timestamp
          ? data.expiresAt.toDate()
          : new Date(now.getTime() + durationDays * 86400_000);

      if (bound.includes(deviceId)) {
        const signed = signPayload(keys.privateKey, {
          license_key: token,
          plan: String(data.plan),
          device_id: deviceId,
          max_devices: maxDevices,
          activated_at: activatedAtDate.toISOString(),
          expires_at: expiresAtDate.toISOString(),
          issued_at: now.toISOString(),
          status: currentStatus,
        });
        return {
          status: 200,
          body: {
            valid: true,
            already_bound: true,
            license: {
              license_key: token,
              plan: data.plan,
              status: currentStatus,
              max_devices: maxDevices,
              bound_devices: bound.length,
              activated_at: activatedAtDate.toISOString(),
              expires_at: expiresAtDate.toISOString(),
            },
            offline_token: signed,
          },
        };
      }

      if (bound.length >= maxDevices) {
        tx.update(licRef, {
          status: 'blocked',
          blockReason: 'device_limit_exceeded',
        });
        return {
          status: 403,
          body: { error: blockLimitMessage, code: 'device_limit_exceeded' },
        };
      }

      const nextBound = [...bound, deviceId];
      tx.update(licRef, {
        status: 'active',
        boundDeviceIds: nextBound,
        activatedAt: Timestamp.fromDate(activatedAtDate),
        expiresAt: Timestamp.fromDate(expiresAtDate),
      });

      const signed = signPayload(keys.privateKey, {
        license_key: token,
        plan: String(data.plan),
        device_id: deviceId,
        max_devices: maxDevices,
        activated_at: activatedAtDate.toISOString(),
        expires_at: expiresAtDate.toISOString(),
        issued_at: now.toISOString(),
        status: 'active',
      });

      return {
        status: 200,
        body: {
          valid: true,
          already_bound: false,
          license: {
            license_key: token,
            plan: data.plan,
            status: 'active',
            max_devices: maxDevices,
            bound_devices: nextBound.length,
            activated_at: activatedAtDate.toISOString(),
            expires_at: expiresAtDate.toISOString(),
          },
          offline_token: signed,
        },
      };
    });

    res.status(outcome.status).json(outcome.body);
  })
);

// 3. POST /api/license/verify
app.post(
  '/api/license/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const db = getDb();
    const keys = getSigningKeys();
    if (!db || !keys) {
      res.status(503).json({
        error:
          'Server haijakamilika: weka FIREBASE_SERVICE_ACCOUNT_JSON na ED25519_PRIVATE_KEY kwenye Vercel Environment Variables.',
        code: 'not_configured',
      });
      return;
    }

    const token = normalizeToken(req.body?.token);
    const deviceId = normalizeDeviceId(req.body?.device_id);
    if (!token || !deviceId) {
      res.status(400).json({
        error: 'Token na Device ID vinahitajika.',
        code: 'invalid_input',
      });
      return;
    }

    const supportEmail = await getSupportEmail(db);
    const blockLimitMessage = `Token hii imefungwa kwa sababu imetumiwa kwenye vifaa zaidi ya idadi inayoruhusiwa. Wasiliana na Mr. Data Tech (${supportEmail}).`;

    const snap = await db.collection('licenses').doc(token).get();
    if (!snap.exists) {
      res.status(404).json({ error: 'License Key haijapatikana.', code: 'not_found' });
      return;
    }

    const data = snap.data()!;
    const now = new Date();
    const currentStatus = String(data.status ?? 'unused');
    const expiresIso = toIso(data.expiresAt);
    const activatedIso = toIso(data.activatedAt);
    const bound: string[] = Array.isArray(data.boundDeviceIds)
      ? data.boundDeviceIds.filter((x: unknown): x is string => typeof x === 'string')
      : [];

    if (
      currentStatus === 'active' &&
      expiresIso &&
      now.getTime() >= new Date(expiresIso).getTime()
    ) {
      await snap.ref.update({ status: 'expired' });
      res.status(403).json({ error: 'Muda wa License Key hii umeisha.', code: 'expired' });
      return;
    }

    if (currentStatus === 'blocked') {
      res.status(403).json({
        error:
          data.blockReason === 'device_limit_exceeded'
            ? blockLimitMessage
            : `Token hii imefungwa. Wasiliana na Mr. Data Tech (${supportEmail}).`,
        code: 'blocked',
      });
      return;
    }

    if (currentStatus === 'unused') {
      res.status(403).json({
        error: 'License Key hii haijaanzishwa bado. Tumia /api/license/activate kwanza.',
        code: 'not_activated',
      });
      return;
    }

    if (currentStatus !== 'active') {
      res.status(403).json({
        error: 'License Key hii haipo katika hali ya kutumika.',
        code: currentStatus,
      });
      return;
    }

    if (!bound.includes(deviceId)) {
      res.status(403).json({
        error: 'Kifaa hiki hakijasajiliwa na License Key hii.',
        code: 'device_not_bound',
      });
      return;
    }

    const signed = signPayload(keys.privateKey, {
      license_key: token,
      plan: String(data.plan),
      device_id: deviceId,
      max_devices: Number(data.maxDevices ?? 1),
      activated_at: activatedIso ?? now.toISOString(),
      expires_at: expiresIso ?? now.toISOString(),
      issued_at: now.toISOString(),
      status: 'active',
    });

    res.json({
      valid: true,
      license: {
        license_key: token,
        plan: data.plan,
        status: 'active',
        max_devices: Number(data.maxDevices ?? 1),
        bound_devices: bound.length,
        activated_at: activatedIso,
        expires_at: expiresIso,
      },
      offline_token: signed,
    });
  })
);

// Public latest releases list
app.get(
  '/api/releases/latest',
  asyncHandler(async (_req: Request, res: Response) => {
    const db = getDb();
    if (!db) {
      res.status(503).json({
        error:
          'FIREBASE_SERVICE_ACCOUNT_JSON haijawekwa kwenye Vercel Environment Variables.',
        code: 'not_configured',
      });
      return;
    }

    const snap = await db
      .collection('releases')
      .where('isLatest', '==', true)
      .limit(20)
      .get();
    const releases = snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
      createdAt: toIso(d.data().createdAt),
    }));
    res.json({ releases });
  })
);

// Public tracked download redirect
app.get(
  '/api/releases/download/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const db = getDb();
    if (!db) {
      res.status(503).json({
        error:
          'FIREBASE_SERVICE_ACCOUNT_JSON haijawekwa kwenye Vercel Environment Variables.',
        code: 'not_configured',
      });
      return;
    }

    const releaseId = String(req.params.id ?? '');
    if (!SAFE_ID_REGEX.test(releaseId)) {
      res.status(400).json({ error: 'Kitambulisho cha toleo si sahihi.' });
      return;
    }

    const docRef = db.collection('releases').doc(releaseId);
    const snap = await docRef.get();
    if (!snap.exists) {
      res.status(404).json({ error: 'Faili halijapatikana.' });
      return;
    }
    const downloadUrl = snap.data()?.downloadUrl;
    if (!isSafeHttpUrl(downloadUrl)) {
      res.status(400).json({ error: 'Kiungo cha faili si sahihi.' });
      return;
    }
    await docRef.update({ downloadCount: FieldValue.increment(1) });
    res.redirect(302, downloadUrl.trim());
  })
);

// Clean JSON 404 for unknown API paths
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint haijapatikana.', code: 'not_found' });
});

// Safe error handler (never leaks stack traces or env vars)
app.use((_err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({
    error: 'Hitilafu ya server imetokea. Jaribu tena baadaye.',
    code: 'internal_error',
  });
});

export default app;
