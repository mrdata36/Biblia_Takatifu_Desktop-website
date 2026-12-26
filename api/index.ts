import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  FieldValue,
  Timestamp,
  type Firestore,
} from 'firebase-admin/firestore';
import { getDb, parseServiceAccountWithStatus, stripOuterQuotes } from './firebaseAdmin.js';
import { apiErrorHandler } from './errorHandler.js';

const DEFAULT_SUPPORT_EMAIL = 'tzdatascientist36@gmail.com';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const PLAN_DEVICE_LIMITS: Record<string, number> = {
  '6_months': 1,
  '1_year': 1,
  church_1_year: 4,
};

let cachedKeys: { privateKey: crypto.KeyObject; publicKeyPem: string } | null = null;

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

function desktopDeviceId(deviceId: string): string {
  return /^[a-f0-9]{64}$/i.test(deviceId) ? deviceId.toLowerCase() : deviceId;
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

function signDesktopLicense(
  privateKey: crypto.KeyObject,
  licenseKey: string,
  plan: string,
  deviceId: string,
  maxDevices: number,
  expiresAt: Date,
  status: 'active' | 'blocked' | 'expired' = 'active'
): {
  status: string;
  signed_payload: string;
  signature: string;
  server_time: number;
} {
  const payload = JSON.stringify({
    license_key: licenseKey,
    device_id: desktopDeviceId(deviceId),
    status,
    plan,
    max_devices: maxDevices,
    expires_at: expiresAt.getTime(),
    token_masked: `${licenseKey.slice(0, 8)}-****-${licenseKey.slice(-4)}`,
  });
  return {
    status,
    signed_payload: payload,
    signature: crypto
      .sign(null, Buffer.from(payload, 'utf8'), privateKey)
      .toString('base64'),
    server_time: Date.now(),
  };
}

function verifyDesktopLicense(
  signedPayload: unknown,
  signature: unknown,
  privateKey: crypto.KeyObject
): Record<string, unknown> | null {
  if (
    typeof signedPayload !== 'string' ||
    signedPayload.length > 16_384 ||
    typeof signature !== 'string' ||
    signature.length > 256
  ) {
    return null;
  }
  const signatureBytes = Buffer.from(signature, 'base64');
  if (
    signatureBytes.length !== 64 ||
    signatureBytes.toString('base64') !== signature ||
    !crypto.verify(
      null,
      Buffer.from(signedPayload, 'utf8'),
      crypto.createPublicKey(privateKey),
      signatureBytes
    )
  ) {
    return null;
  }
  try {
    const payload: unknown = JSON.parse(signedPayload);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return null;
    }
    const record = payload as Record<string, unknown>;
    if (
      !normalizeToken(record.license_key) ||
      typeof record.device_id !== 'string' ||
      !normalizeDeviceId(record.device_id) ||
      record.status !== 'active' ||
      typeof record.plan !== 'string' ||
      !Object.hasOwn(PLAN_DEVICE_LIMITS, record.plan) ||
      record.max_devices !== PLAN_DEVICE_LIMITS[record.plan] ||
      typeof record.expires_at !== 'number' ||
      !Number.isSafeInteger(record.expires_at) ||
      record.expires_at < 0
    ) {
      return null;
    }
    return record;
  } catch {
    return null;
  }
}

function validDate(value: unknown): Date | null {
  const date =
    value instanceof Timestamp
      ? value.toDate()
      : typeof value === 'string'
        ? new Date(value)
        : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}

async function getSupportEmail(db: Firestore): Promise<string> {
  try {
    const snap = await db.collection('settings').doc('payment_and_contact').get();
    const email = snap.data()?.supportEmail;
    if (typeof email === 'string' && email.trim()) return email.trim();
  } catch (error) {
    console.error('Could not read payment contact settings from Firestore:', error);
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
app.get(
  '/api/health',
  asyncHandler(async (_req: Request, res: Response) => {
    const fb = parseServiceAccountWithStatus();
    const sk = getSigningKeysWithStatus();
    let firestore = fb.account ? 'ok' : 'not_configured';
    if (fb.account) {
      try {
        const db = getDb();
        if (!db) {
          firestore = 'not_configured';
        } else {
          await db.collection('licenses').limit(1).get();
        }
      } catch (error) {
        firestore = 'unavailable';
        console.error('Firestore health check failed:', error);
      }
    }
    res.json({
      ok: true,
      configured: {
        firebase: Boolean(fb.account),
        signingKey: Boolean(sk.keys),
      },
      status: {
        firebase: fb.status,
        signingKey: sk.status,
        firestore,
      },
    });
  })
);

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
          status: 'trial',
          server_time: now.getTime(),
          device_id: deviceId,
          trial_started_at: now.getTime(),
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
        status: expired ? 'expired' : 'trial',
        server_time: now.getTime(),
        device_id: deviceId,
        trial_started_at: new Date(startedIso).getTime(),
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
      const plan = typeof data.plan === 'string' ? data.plan : '';
      if (
        !Object.hasOwn(PLAN_DEVICE_LIMITS, plan) ||
        maxDevices !== PLAN_DEVICE_LIMITS[plan] ||
        !Number.isSafeInteger(maxDevices) ||
        !Number.isSafeInteger(durationDays) ||
        durationDays < 1 ||
        durationDays > 3650
      ) {
        console.error('License record has invalid activation fields:', {
          plan,
          maxDevices,
          durationDays,
          hasActivatedAt: data.activatedAt !== undefined,
          hasExpiresAt: data.expiresAt !== undefined,
        });
        return {
          status: 500,
          body: {
            error: 'Taarifa za leseni zimeharibika. Wasiliana na msaada.',
            code: 'invalid_license_record',
          },
        };
      }
      const bound: string[] = Array.isArray(data.boundDeviceIds)
        ? data.boundDeviceIds.filter((x: unknown): x is string => typeof x === 'string')
        : [];
      const existingExpiresIso = toIso(data.expiresAt);
      const existingExpiresAt = validDate(data.expiresAt);

      if (
        currentStatus === 'active' &&
        data.expiresAt !== undefined &&
        (!existingExpiresAt || now.getTime() >= existingExpiresAt.getTime())
      ) {
        tx.update(licRef, { status: 'expired' });
        return {
          status: 403,
          body: {
            status: 'expired',
            reason: 'expired',
            server_time: now.getTime(),
            error: 'Muda wa License Key hii umeisha.',
            code: 'expired',
          },
        };
      }

      if (currentStatus === 'blocked') {
        return {
          status: 403,
          body: {
            status: 'blocked',
            reason:
              data.blockReason === 'device_limit_exceeded'
                ? 'device_limit_exceeded'
                : 'license_blocked',
            server_time: now.getTime(),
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
          body: {
            status: 'expired',
            reason: 'expired',
            server_time: now.getTime(),
            error: 'Muda wa License Key hii umeisha.',
            code: 'expired',
          },
        };
      }

      const activatedAtDate = validDate(data.activatedAt) ?? now;
      if (data.activatedAt !== undefined && !validDate(data.activatedAt)) {
        console.error('License record has an invalid activation timestamp.');
        return {
          status: 500,
          body: {
            error: 'Taarifa za leseni zimeharibika. Wasiliana na msaada.',
            code: 'invalid_license_record',
          },
        };
      }
      const expiresAtDate =
        existingExpiresAt ?? new Date(now.getTime() + durationDays * 86400_000);

      if (bound.includes(deviceId)) {
        const desktopLicense = signDesktopLicense(
          keys.privateKey,
          token,
          plan,
          deviceId,
          maxDevices,
          expiresAtDate,
        );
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
            ...desktopLicense,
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
          body: {
            status: 'blocked',
            reason: 'device_limit_exceeded',
            server_time: now.getTime(),
            error: blockLimitMessage,
            code: 'device_limit_exceeded',
          },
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
      const desktopLicense = signDesktopLicense(
        keys.privateKey,
        token,
        plan,
        deviceId,
        maxDevices,
        expiresAtDate,
      );

      return {
        status: 200,
        body: {
          ...desktopLicense,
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

    if (req.body?.signed_payload !== undefined) {
      const desktopLicense = verifyDesktopLicense(
        req.body.signed_payload,
        req.body.signature,
        keys.privateKey
      );
      const deviceId = normalizeDeviceId(req.body?.device_id);
      if (
        !desktopLicense ||
        typeof desktopLicense.license_key !== 'string' ||
        typeof desktopLicense.device_id !== 'string' ||
        !deviceId ||
        desktopDeviceId(desktopLicense.device_id) !== desktopDeviceId(deviceId)
      ) {
        res.status(400).json({
          error: 'Saini ya leseni au Device ID si sahihi.',
          code: 'invalid_signed_license',
        });
        return;
      }

      const token = normalizeToken(desktopLicense.license_key);
      if (!token) {
        res.status(400).json({
          error: 'License Key si sahihi.',
          code: 'invalid_signed_license',
        });
        return;
      }
      const snap = await db.collection('licenses').doc(token).get();
      if (!snap.exists) {
        res.status(404).json({
          error: 'License Key haijapatikana.',
          code: 'not_found',
        });
        return;
      }

      const data = snap.data()!;
      const serverNow = Date.now();
      const status = String(data.status ?? 'unused');
      const expiresAt = validDate(data.expiresAt);
      const bound: string[] = Array.isArray(data.boundDeviceIds)
        ? data.boundDeviceIds.filter(
            (value: unknown): value is string => typeof value === 'string'
          )
        : [];
      if (status === 'blocked') {
        res.status(403).json({
          status: 'blocked',
          reason: String(data.blockReason ?? 'license_blocked'),
          server_time: serverNow,
          error: 'License hii imefungwa.',
          code: 'blocked',
        });
        return;
      }
      if (status !== 'active' || !bound.includes(deviceId)) {
        res.status(403).json({
          error:
            status !== 'active'
              ? 'License Key hii haijaanzishwa bado.'
              : 'Kifaa hiki hakijasajiliwa na License Key hii.',
          code: status !== 'active' ? 'not_activated' : 'device_not_bound',
        });
        return;
      }
      if (!expiresAt || serverNow >= expiresAt.getTime()) {
        await snap.ref.update({ status: 'expired' });
        res.status(403).json({
          status: 'expired',
          reason: 'expired',
          server_time: serverNow,
          error: 'Muda wa License Key hii umeisha.',
          code: 'expired',
        });
        return;
      }

      const plan = typeof data.plan === 'string' ? data.plan : '';
      const maxDevices = Number(data.maxDevices ?? 1);
      if (
        !Object.hasOwn(PLAN_DEVICE_LIMITS, plan) ||
        maxDevices !== PLAN_DEVICE_LIMITS[plan]
      ) {
        console.error('License record has invalid verification fields:', {
          plan,
          maxDevices,
          hasExpiresAt: data.expiresAt !== undefined,
        });
        res.status(500).json({
          error: 'Taarifa za leseni zimeharibika. Wasiliana na msaada.',
          code: 'invalid_license_record',
        });
        return;
      }
      const activatedAt = validDate(data.activatedAt) ?? new Date(serverNow);
      const desktopResponse = signDesktopLicense(
        keys.privateKey,
        token,
        plan,
        deviceId,
        maxDevices,
        expiresAt
      );
      const offlineToken = signPayload(keys.privateKey, {
        license_key: token,
        plan,
        device_id: deviceId,
        max_devices: maxDevices,
        activated_at: activatedAt.toISOString(),
        expires_at: expiresAt.toISOString(),
        issued_at: new Date(serverNow).toISOString(),
        status: 'active',
      });
      res.json({
        ...desktopResponse,
        valid: true,
        license: {
          license_key: token,
          plan,
          status: 'active',
          max_devices: maxDevices,
          bound_devices: bound.length,
          activated_at: activatedAt.toISOString(),
          expires_at: expiresAt.toISOString(),
        },
        offline_token: offlineToken,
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

function classifyFirestoreMetricsError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const errObj = err as { code?: unknown; message?: unknown } | null;
  const rawCode = errObj?.code;
  const rawMsg = typeof errObj?.message === 'string' ? errObj.message : '';

  if (rawCode === 5 || rawCode === 'NOT_FOUND' || rawMsg.includes('NOT_FOUND')) {
    return {
      status: 503,
      code: 'firestore_not_found',
      message: 'Firestore database au document haijapatikana (NOT_FOUND). Kagua FIRESTORE_DATABASE_ID.',
    };
  }
  if (
    rawCode === 7 ||
    rawCode === 'PERMISSION_DENIED' ||
    rawMsg.includes('PERMISSION_DENIED')
  ) {
    return {
      status: 503,
      code: 'firestore_permission_denied',
      message: 'Service Account haina ruhusa ya kusoma/kuandika Firestore.',
    };
  }
  if (
    rawCode === 14 ||
    rawCode === 'UNAVAILABLE' ||
    rawMsg.includes('UNAVAILABLE')
  ) {
    return {
      status: 503,
      code: 'firestore_unavailable',
      message: 'Firestore haipatikani kwa sasa. Jaribu tena baadaye.',
    };
  }
  return {
    status: 500,
    code: 'firestore_error',
    message: 'Imeshindikana kusoma au kuhifadhi takwimu kwenye Firestore.',
  };
}

async function countActiveUsers(
  db: Firestore,
  fallbackCount: number
): Promise<number> {
  try {
    const [activeLicensesSnap, activeManualSnap] = await Promise.all([
      db.collection('licenses').where('status', '==', 'active').count().get(),
      db.collection('active_users').where('status', '==', 'active').count().get(),
    ]);
    return (
      (activeLicensesSnap.data().count ?? 0) +
      (activeManualSnap.data().count ?? 0)
    );
  } catch (err) {
    console.warn(
      'Could not aggregate active users count from licenses/active_users; falling back to settings/site_metrics.activeUsersCount:',
      err
    );
    return fallbackCount;
  }
}

function readSafeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : 0;
}

// Public aggregate site visitor & active users summary (no PII / no device IDs)
app.get(
  '/api/metrics/summary',
  asyncHandler(async (_req: Request, res: Response) => {
    const db = getDb();
    if (!db) {
      console.error('GET /api/metrics/summary: Firestore is not configured.');
      res.status(503).json({
        error: 'Firestore haijaunganishwa bado (FIREBASE_SERVICE_ACCOUNT_JSON).',
        code: 'not_configured',
      });
      return;
    }

    try {
      const todayDate = new Date().toISOString().slice(0, 10);
      const metricsSnap = await db.collection('settings').doc('site_metrics').get();
      const metricsData = metricsSnap.exists ? (metricsSnap.data() ?? {}) : {};

      const savedDate =
        typeof metricsData.todayDate === 'string' ? metricsData.todayDate : todayDate;
      const totalVisitors = readSafeCount(metricsData.totalVisitors);
      const todayVisitors =
        savedDate === todayDate ? readSafeCount(metricsData.todayVisitors) : 0;
      const baseVisitors = readSafeCount(metricsData.baseVisitors);
      const baseActiveUsers = readSafeCount(metricsData.baseActiveUsers);
      const savedActiveCount = readSafeCount(metricsData.activeUsersCount);

      const trackedActive = await countActiveUsers(db, savedActiveCount);

      res.json({
        totalVisitors,
        todayVisitors,
        todayDate,
        activeUsersCount: trackedActive,
        baseVisitors,
        baseActiveUsers,
        updatedAt: toIso(metricsData.updatedAt),
      });
    } catch (err) {
      console.error('GET /api/metrics/summary failed:', err);
      const classified = classifyFirestoreMetricsError(err);
      res.status(classified.status).json({
        error: classified.message,
        code: classified.code,
      });
    }
  })
);

// Public atomic site visit increment (returns updated aggregate counts only)
app.post(
  '/api/metrics/visit',
  asyncHandler(async (_req: Request, res: Response) => {
    const db = getDb();
    if (!db) {
      console.error('POST /api/metrics/visit: Firestore is not configured.');
      res.status(503).json({
        error: 'Firestore haijaunganishwa bado (FIREBASE_SERVICE_ACCOUNT_JSON).',
        code: 'not_configured',
      });
      return;
    }

    try {
      const todayDate = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();
      const metricsRef = db.collection('settings').doc('site_metrics');

      const liveActiveFallback = await countActiveUsers(db, -1);

      const updated = await db.runTransaction(async (tx) => {
        const snap = await tx.get(metricsRef);
        const data = snap.exists ? (snap.data() ?? {}) : {};
        const prevTotal = readSafeCount(data.totalVisitors);
        const savedDate = typeof data.todayDate === 'string' ? data.todayDate : '';
        const prevToday =
          savedDate === todayDate ? readSafeCount(data.todayVisitors) : 0;
        const baseVisitors = readSafeCount(data.baseVisitors);
        const baseActiveUsers = readSafeCount(data.baseActiveUsers);
        const storedActiveCount = readSafeCount(data.activeUsersCount);
        const activeUsersCount =
          liveActiveFallback >= 0 ? liveActiveFallback : storedActiveCount;

        const nextTotal = prevTotal + 1;
        const nextToday = prevToday + 1;

        tx.set(metricsRef, {
          totalVisitors: nextTotal,
          todayVisitors: nextToday,
          todayDate,
          baseVisitors,
          baseActiveUsers,
          activeUsersCount,
          updatedAt: FieldValue.serverTimestamp(),
        });

        return {
          totalVisitors: nextTotal,
          todayVisitors: nextToday,
          todayDate,
          baseVisitors,
          baseActiveUsers,
          activeUsersCount,
          updatedAt: nowIso,
        };
      });

      res.json(updated);
    } catch (err) {
      console.error('POST /api/metrics/visit failed:', err);
      const classified = classifyFirestoreMetricsError(err);
      res.status(classified.status).json({
        error: classified.message,
        code: classified.code,
      });
    }
  })
);

// Clean JSON 404 for unknown API paths
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint haijapatikana.', code: 'not_found' });
});

// Safe error handler (never leaks stack traces or env vars)
app.use(apiErrorHandler);

export default app;
