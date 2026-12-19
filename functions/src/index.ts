import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';

const DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID?.trim() || '(default)';

const appInstance = getApps().length ? getApp() : initializeApp();
const db =
  DATABASE_ID && DATABASE_ID !== '(default)'
    ? getFirestore(appInstance, DATABASE_ID)
    : getFirestore(appInstance);

function getSigningKeys() {
  const privEnv = process.env.ED25519_PRIVATE_KEY?.trim();
  if (privEnv) {
    const normalized = privEnv.replace(/\\n/g, '\n');
    const privateKey = normalized.includes('BEGIN')
      ? crypto.createPrivateKey(normalized)
      : crypto.createPrivateKey({
          key: Buffer.from(normalized, 'base64'),
          format: 'der',
          type: 'pkcs8',
        });
    const publicKey = crypto.createPublicKey(privateKey);
    return {
      privateKey,
      publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    };
  }
  const generated = crypto.generateKeyPairSync('ed25519');
  return {
    privateKey: generated.privateKey,
    publicKeyPem: generated.publicKey
      .export({ type: 'spki', format: 'pem' })
      .toString(),
  };
}

const signingKeys = getSigningKeys();

function normalizeToken(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body =
    cleaned.startsWith('BTK') && cleaned.length === 15
      ? cleaned.slice(3)
      : cleaned;
  if (body.length !== 12) return null;
  return `BTK-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

function normalizeDeviceId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  return cleaned.length >= 4 && cleaned.length <= 120 ? cleaned : null;
}

function toIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return null;
}

function signPayload(payload: {
  license_key: string;
  plan: string;
  device_id: string;
  max_devices: number;
  activated_at: string;
  expires_at: string;
  issued_at: string;
  status: string;
}) {
  const message = Buffer.from(JSON.stringify(payload), 'utf8');
  const signature = crypto
    .sign(null, message, signingKeys.privateKey)
    .toString('base64');
  return { payload, signature, algorithm: 'Ed25519' as const };
}

async function getSupportEmail(): Promise<string> {
  try {
    const snap = await db.collection('settings').doc('payment_and_contact').get();
    const email = snap.data()?.supportEmail;
    if (typeof email === 'string' && email.trim()) return email.trim();
  } catch {
    // Fallback below
  }
  return 'tzdatascientist36@gmail.com';
}

const expressApp = express();
expressApp.disable('x-powered-by');
expressApp.use(express.json({ limit: '256kb' }));

expressApp.get('/api/license/public-key', (_req: Request, res: Response) => {
  res.json({ algorithm: 'Ed25519', public_key: signingKeys.publicKeyPem });
});

// 1. POST /api/license/trial/check
expressApp.post('/api/license/trial/check', async (req: Request, res: Response) => {
  const deviceId = normalizeDeviceId(req.body?.device_id);
  if (!deviceId) {
    res.status(400).json({ error: 'Device ID si sahihi.' });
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
    const remainingSeconds = Math.max(0, Math.floor((expiresMs - now.getTime()) / 1000));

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
});

// 2. POST /api/license/activate
expressApp.post('/api/license/activate', async (req: Request, res: Response) => {
  const token = normalizeToken(req.body?.token);
  const deviceId = normalizeDeviceId(req.body?.device_id);
  if (!token) {
    res
      .status(400)
      .json({ error: 'Muundo wa License Key si sahihi. Tumia BTK-XXXX-XXXX-XXXX.' });
    return;
  }
  if (!deviceId) {
    res.status(400).json({ error: 'Device ID si sahihi.' });
    return;
  }

  const supportEmail = await getSupportEmail();
  const blockLimitMessage = `Token hii imefungwa kwa sababu imetumiwa kwenye vifaa zaidi ya idadi inayoruhusiwa. Wasiliana na Mr. Data Tech (${supportEmail}).`;

  const licRef = db.collection('licenses').doc(token);
  const now = new Date();

  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(licRef);
    if (!snap.exists) {
      return { status: 404, body: { error: 'License Key haijapatikana.', code: 'not_found' } };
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
      const signed = signPayload({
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
      // AUTO-BLOCK when exceeding device limit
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

    const signed = signPayload({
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
});

// 3. POST /api/license/verify
expressApp.post('/api/license/verify', async (req: Request, res: Response) => {
  const token = normalizeToken(req.body?.token);
  const deviceId = normalizeDeviceId(req.body?.device_id);
  if (!token || !deviceId) {
    res.status(400).json({ error: 'Token na Device ID vinahitajika.' });
    return;
  }

  const supportEmail = await getSupportEmail();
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

  const signed = signPayload({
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
});

// Public tracked release download redirect
expressApp.get('/api/releases/latest', async (_req: Request, res: Response) => {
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
});

expressApp.get('/api/releases/download/:id', async (req: Request, res: Response) => {
  const docRef = db.collection('releases').doc(String(req.params.id));
  const snap = await docRef.get();
  if (!snap.exists) {
    res.status(404).json({ error: 'Faili halijapatikana.' });
    return;
  }
  const downloadUrl = snap.data()?.downloadUrl;
  if (typeof downloadUrl !== 'string' || !/^https?:\/\//.test(downloadUrl)) {
    res.status(400).json({ error: 'Kiungo cha faili si sahihi.' });
    return;
  }
  await docRef.update({ downloadCount: FieldValue.increment(1) });
  res.redirect(302, downloadUrl);
});

export const api = onRequest({ cors: true, maxInstances: 10 }, expressApp);
