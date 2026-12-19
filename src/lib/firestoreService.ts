import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  OperationType,
  db,
  handleFirestoreError,
  storage,
} from './firebase';
import {
  formatTimestamp,
  generateLicenseKey,
  generateOrderCode,
  isValidHttpUrl,
  isValidOrderCode,
} from './licenseKeys';
import { PLAN_MAP, type PlanId, type PlatformId } from './plans';

export interface PaymentAndContactSettings {
  mpesaNumber: string;
  mpesaName: string;
  mixxByYasNumber: string;
  mixxByYasName: string;
  airtelMoneyNumber: string;
  airtelMoneyName: string;
  lipaNamba: string;
  paymentInstructionsNote: string;
  supportWhatsapp: string;
  supportPhone: string;
  supportEmail: string;
  businessName: string;
  updatedAt?: string | null;
}

const DEFAULT_SUPPORT_WHATSAPP = '255622359874';
const DEFAULT_SUPPORT_PHONE = '0622359874, 0618408568';
const DEFAULT_SUPPORT_EMAIL = 'tzdatascientist36@gmail.com';
const DEFAULT_BUSINESS_NAME = 'Mr. Data Tech';

export const EMPTY_SETTINGS: PaymentAndContactSettings = {
  mpesaNumber: '',
  mpesaName: '',
  mixxByYasNumber: '',
  mixxByYasName: '',
  airtelMoneyNumber: '',
  airtelMoneyName: '',
  lipaNamba: '',
  paymentInstructionsNote: '',
  supportWhatsapp: DEFAULT_SUPPORT_WHATSAPP,
  supportPhone: DEFAULT_SUPPORT_PHONE,
  supportEmail: DEFAULT_SUPPORT_EMAIL,
  businessName: DEFAULT_BUSINESS_NAME,
  updatedAt: null,
};

export interface ReleaseDoc {
  id: string;
  platform: PlatformId;
  version: string;
  fileName: string;
  downloadUrl: string;
  storagePath?: string;
  fileSize: number;
  releaseNotes: string;
  isLatest: boolean;
  downloadCount: number;
  createdAt: string | null;
}

export interface OrderDoc {
  orderCode: string;
  customerName: string;
  phone: string;
  email: string;
  deviceId: string;
  plan: PlanId;
  amountTzs: number;
  transactionRef: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectReason?: string;
  licenseId?: string;
  licenseKey?: string;
  createdAt: string | null;
  approvedAt?: string | null;
}

export interface LicenseDoc {
  licenseKey: string;
  plan: PlanId;
  durationDays: number;
  maxDevices: number;
  status: 'unused' | 'active' | 'expired' | 'blocked';
  blockReason?: string;
  boundDeviceIds: string[];
  orderCode?: string;
  customerName?: string;
  activatedAt?: string | null;
  expiresAt?: string | null;
  createdAt: string | null;
}

// ---------------------------------------------------------------------------
// Payment & Contact Settings (live sync via onSnapshot)
// ---------------------------------------------------------------------------
const SETTINGS_PATH = 'settings/payment_and_contact';

function parseSettings(data: Record<string, unknown> | undefined): PaymentAndContactSettings {
  if (!data) return { ...EMPTY_SETTINGS };
  return {
    mpesaNumber: typeof data.mpesaNumber === 'string' ? data.mpesaNumber : '',
    mpesaName: typeof data.mpesaName === 'string' ? data.mpesaName : '',
    mixxByYasNumber: typeof data.mixxByYasNumber === 'string' ? data.mixxByYasNumber : '',
    mixxByYasName: typeof data.mixxByYasName === 'string' ? data.mixxByYasName : '',
    airtelMoneyNumber: typeof data.airtelMoneyNumber === 'string' ? data.airtelMoneyNumber : '',
    airtelMoneyName: typeof data.airtelMoneyName === 'string' ? data.airtelMoneyName : '',
    lipaNamba: typeof data.lipaNamba === 'string' ? data.lipaNamba : '',
    paymentInstructionsNote:
      typeof data.paymentInstructionsNote === 'string' ? data.paymentInstructionsNote : '',
    supportWhatsapp:
      typeof data.supportWhatsapp === 'string' && data.supportWhatsapp.trim()
        ? data.supportWhatsapp
        : DEFAULT_SUPPORT_WHATSAPP,
    supportPhone:
      typeof data.supportPhone === 'string' && data.supportPhone.trim()
        ? data.supportPhone
        : DEFAULT_SUPPORT_PHONE,
    supportEmail:
      typeof data.supportEmail === 'string' && data.supportEmail.trim()
        ? data.supportEmail
        : DEFAULT_SUPPORT_EMAIL,
    businessName:
      typeof data.businessName === 'string' && data.businessName.trim()
        ? data.businessName
        : DEFAULT_BUSINESS_NAME,
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export function subscribePaymentSettings(
  onData: (settings: PaymentAndContactSettings) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const refDoc = doc(db, 'settings', 'payment_and_contact');
  return onSnapshot(
    refDoc,
    (snap) => {
      onData(parseSettings(snap.exists() ? (snap.data() as Record<string, unknown>) : undefined));
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        console.error('Settings listener error:', error);
      }
      onData({ ...EMPTY_SETTINGS });
    }
  );
}

export async function savePaymentSettings(
  input: Omit<PaymentAndContactSettings, 'updatedAt'>
): Promise<void> {
  try {
    const cleanPayload = {
      mpesaNumber: input.mpesaNumber.trim().slice(0, 40),
      mpesaName: input.mpesaName.trim().slice(0, 100),
      mixxByYasNumber: input.mixxByYasNumber.trim().slice(0, 40),
      mixxByYasName: input.mixxByYasName.trim().slice(0, 100),
      airtelMoneyNumber: input.airtelMoneyNumber.trim().slice(0, 40),
      airtelMoneyName: input.airtelMoneyName.trim().slice(0, 100),
      lipaNamba: input.lipaNamba.trim().slice(0, 40),
      paymentInstructionsNote: input.paymentInstructionsNote.trim().slice(0, 1000),
      supportWhatsapp: input.supportWhatsapp.trim().slice(0, 40),
      supportPhone: input.supportPhone.trim().slice(0, 40),
      supportEmail: input.supportEmail.trim().slice(0, 160),
      businessName: (input.businessName.trim() || 'Mr. Data Tech').slice(0, 100),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'settings', 'payment_and_contact'), cleanPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SETTINGS_PATH);
  }
}

// ---------------------------------------------------------------------------
// Releases
// ---------------------------------------------------------------------------
function mapRelease(id: string, data: Record<string, unknown>): ReleaseDoc {
  return {
    id,
    platform: data.platform as PlatformId,
    version: String(data.version ?? ''),
    fileName: String(data.fileName ?? ''),
    downloadUrl: String(data.downloadUrl ?? ''),
    storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
    fileSize: typeof data.fileSize === 'number' ? data.fileSize : 0,
    releaseNotes: String(data.releaseNotes ?? ''),
    isLatest: Boolean(data.isLatest),
    downloadCount: typeof data.downloadCount === 'number' ? data.downloadCount : 0,
    createdAt: formatTimestamp(data.createdAt),
  };
}

export async function fetchLatestReleases(): Promise<{
  releases: ReleaseDoc[];
  byPlatform: Record<PlatformId, ReleaseDoc | null>;
  totalDownloads: number;
}> {
  const path = 'releases';
  try {
    const q = query(
      collection(db, path),
      where('isLatest', '==', true),
      limit(20)
    );
    const snap = await getDocs(q);
    const releases = snap.docs
      .map((d) => mapRelease(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

    const byPlatform: Record<PlatformId, ReleaseDoc | null> = {
      windows: null,
      linux_appimage: null,
      linux_deb: null,
      macos: null,
    };

    let totalDownloads = 0;
    for (const rel of releases) {
      totalDownloads += rel.downloadCount;
      if (!byPlatform[rel.platform]) {
        byPlatform[rel.platform] = rel;
      }
    }

    return { releases, byPlatform, totalDownloads };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllReleasesAdmin(): Promise<ReleaseDoc[]> {
  const path = 'releases';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapRelease(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createReleaseFromUpload(params: {
  platform: PlatformId;
  version: string;
  releaseNotes: string;
  isLatest: boolean;
  file: File;
  onProgress: (percent: number) => void;
}): Promise<ReleaseDoc> {
  const cleanVersion = params.version.trim().replace(/[^0-9A-Za-z._-]/g, '');
  const cleanFileName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `installers/${params.platform}/${cleanVersion}/${cleanFileName}`;
  const storageRef = ref(storage, storagePath);

  const downloadUrl = await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, params.file);
    task.on(
      'state_changed',
      (snapshot) => {
        const pct = Math.round(
          (snapshot.bytesTransferred / Math.max(1, snapshot.totalBytes)) * 100
        );
        params.onProgress(pct);
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });

  return saveReleaseDocument({
    platform: params.platform,
    version: cleanVersion,
    fileName: cleanFileName,
    downloadUrl,
    storagePath,
    fileSize: params.file.size,
    releaseNotes: params.releaseNotes,
    isLatest: params.isLatest,
  });
}

export async function saveReleaseDocument(params: {
  platform: PlatformId;
  version: string;
  fileName: string;
  downloadUrl: string;
  storagePath?: string;
  fileSize: number;
  releaseNotes: string;
  isLatest: boolean;
}): Promise<ReleaseDoc> {
  if (!isValidHttpUrl(params.downloadUrl)) {
    throw new Error('Kiungo cha kupakua lazima kianze na https:// au http://');
  }

  const releaseId = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `releases/${releaseId}`;

  try {
    const batch = writeBatch(db);
    if (params.isLatest) {
      const existingLatest = await getDocs(
        query(
          collection(db, 'releases'),
          where('platform', '==', params.platform),
          where('isLatest', '==', true),
          limit(20)
        )
      );
      for (const existingDoc of existingLatest.docs) {
        batch.update(existingDoc.ref, { isLatest: false });
      }
    }

    const payload: Record<string, unknown> = {
      platform: params.platform,
      version: params.version.trim().slice(0, 40),
      fileName: params.fileName.trim().slice(0, 200),
      downloadUrl: params.downloadUrl.trim().slice(0, 1000),
      fileSize: Math.max(0, Math.round(params.fileSize)),
      releaseNotes: params.releaseNotes.trim().slice(0, 2000),
      isLatest: params.isLatest,
      downloadCount: 0,
      createdAt: serverTimestamp(),
    };
    if (params.storagePath) {
      payload.storagePath = params.storagePath.slice(0, 300);
    }

    batch.set(doc(db, 'releases', releaseId), payload);
    await batch.commit();

    return {
      id: releaseId,
      platform: params.platform,
      version: params.version.trim(),
      fileName: params.fileName.trim(),
      downloadUrl: params.downloadUrl.trim(),
      storagePath: params.storagePath,
      fileSize: Math.max(0, Math.round(params.fileSize)),
      releaseNotes: params.releaseNotes.trim(),
      isLatest: params.isLatest,
      downloadCount: 0,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setReleaseAsLatest(release: ReleaseDoc): Promise<void> {
  const path = `releases/${release.id}`;
  try {
    const batch = writeBatch(db);
    const existingLatest = await getDocs(
      query(
        collection(db, 'releases'),
        where('platform', '==', release.platform),
        where('isLatest', '==', true),
        limit(20)
      )
    );
    for (const existingDoc of existingLatest.docs) {
      batch.update(existingDoc.ref, { isLatest: false });
    }
    batch.update(doc(db, 'releases', release.id), { isLatest: true });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRelease(release: ReleaseDoc): Promise<void> {
  if (release.storagePath) {
    try {
      await deleteObject(ref(storage, release.storagePath));
    } catch {
      // Storage object may already be removed; continue removing Firestore metadata
    }
  }
  const path = `releases/${release.id}`;
  try {
    await deleteDoc(doc(db, 'releases', release.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
function mapOrder(id: string, data: Record<string, unknown>): OrderDoc {
  return {
    orderCode: String(data.orderCode ?? id),
    customerName: String(data.customerName ?? ''),
    phone: String(data.phone ?? ''),
    email: String(data.email ?? ''),
    deviceId: String(data.deviceId ?? ''),
    plan: data.plan as PlanId,
    amountTzs: typeof data.amountTzs === 'number' ? data.amountTzs : 0,
    transactionRef: String(data.transactionRef ?? ''),
    status: (data.status as OrderDoc['status']) ?? 'pending',
    rejectReason: typeof data.rejectReason === 'string' ? data.rejectReason : undefined,
    licenseId: typeof data.licenseId === 'string' ? data.licenseId : undefined,
    licenseKey: typeof data.licenseKey === 'string' ? data.licenseKey : undefined,
    createdAt: formatTimestamp(data.createdAt),
    approvedAt: formatTimestamp(data.approvedAt),
  };
}

export async function createPublicOrder(input: {
  plan: PlanId;
  customerName: string;
  phone: string;
  email: string;
  deviceId: string;
  transactionRef: string;
}): Promise<OrderDoc> {
  const plan = PLAN_MAP[input.plan];
  const orderCode = generateOrderCode();
  const path = `orders/${orderCode}`;

  try {
    const payload = {
      orderCode,
      customerName: input.customerName.trim().slice(0, 120),
      phone: input.phone.trim().slice(0, 30),
      email: input.email.trim().slice(0, 160),
      deviceId: input.deviceId.trim().toUpperCase().slice(0, 80),
      plan: input.plan,
      amountTzs: plan.amount_tzs,
      transactionRef: input.transactionRef.trim().toUpperCase().slice(0, 60),
      status: 'pending' as const,
      createdAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'orders', orderCode), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getOrderByCode(rawCode: string): Promise<OrderDoc | null> {
  const code = rawCode.trim().toUpperCase();
  if (!isValidOrderCode(code)) {
    return null;
  }
  const path = `orders/${code}`;
  try {
    const snap = await getDoc(doc(db, 'orders', code));
    if (!snap.exists()) return null;
    return mapOrder(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<OrderDoc[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapOrder(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveOrderAdmin(order: OrderDoc): Promise<{ licenseKey: string }> {
  const plan = PLAN_MAP[order.plan];
  const licenseKey = generateLicenseKey();
  const orderRef = doc(db, 'orders', order.orderCode);
  const licenseRef = doc(db, 'licenses', licenseKey);

  try {
    const batch = writeBatch(db);
    batch.set(licenseRef, {
      licenseKey,
      plan: order.plan,
      durationDays: plan.duration_days,
      maxDevices: plan.max_devices,
      status: 'unused',
      boundDeviceIds: [],
      orderCode: order.orderCode,
      customerName: order.customerName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    batch.update(orderRef, {
      status: 'approved',
      licenseId: licenseKey,
      licenseKey,
      approvedAt: serverTimestamp(),
    });
    await batch.commit();
    return { licenseKey };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.orderCode}`);
  }
}

export async function rejectOrderAdmin(
  orderCode: string,
  reason: string
): Promise<void> {
  const path = `orders/${orderCode}`;
  try {
    await updateDoc(doc(db, 'orders', orderCode), {
      status: 'rejected',
      rejectReason: reason.trim().slice(0, 300),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Licenses (Admin)
// ---------------------------------------------------------------------------
function mapLicense(id: string, data: Record<string, unknown>): LicenseDoc {
  return {
    licenseKey: String(data.licenseKey ?? id),
    plan: data.plan as PlanId,
    durationDays: typeof data.durationDays === 'number' ? data.durationDays : 365,
    maxDevices: typeof data.maxDevices === 'number' ? data.maxDevices : 1,
    status: (data.status as LicenseDoc['status']) ?? 'unused',
    blockReason: typeof data.blockReason === 'string' ? data.blockReason : undefined,
    boundDeviceIds: Array.isArray(data.boundDeviceIds)
      ? data.boundDeviceIds.filter((v): v is string => typeof v === 'string')
      : [],
    orderCode: typeof data.orderCode === 'string' ? data.orderCode : undefined,
    customerName: typeof data.customerName === 'string' ? data.customerName : undefined,
    activatedAt: formatTimestamp(data.activatedAt),
    expiresAt: formatTimestamp(data.expiresAt),
    createdAt: formatTimestamp(data.createdAt),
  };
}

export async function fetchAllLicensesAdmin(): Promise<LicenseDoc[]> {
  const path = 'licenses';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapLicense(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function blockLicenseAdmin(
  licenseKey: string,
  reason = 'manual_admin_block'
): Promise<void> {
  const path = `licenses/${licenseKey}`;
  try {
    await updateDoc(doc(db, 'licenses', licenseKey), {
      status: 'blocked',
      blockReason: reason.slice(0, 200),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function unblockLicenseAdmin(license: LicenseDoc): Promise<void> {
  const isExpired =
    license.expiresAt && new Date().getTime() >= new Date(license.expiresAt).getTime();
  const nextStatus = isExpired
    ? 'expired'
    : license.activatedAt
    ? 'active'
    : 'unused';
  const path = `licenses/${license.licenseKey}`;
  try {
    await updateDoc(doc(db, 'licenses', license.licenseKey), {
      status: nextStatus,
      blockReason: '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetLicenseDevicesAdmin(license: LicenseDoc): Promise<void> {
  const path = `licenses/${license.licenseKey}`;
  const isExpired =
    license.expiresAt && new Date().getTime() >= new Date(license.expiresAt).getTime();
  const nextStatus =
    license.status === 'blocked'
      ? isExpired
        ? 'expired'
        : license.activatedAt
        ? 'active'
        : 'unused'
      : license.status;

  try {
    await updateDoc(doc(db, 'licenses', license.licenseKey), {
      boundDeviceIds: [],
      status: nextStatus,
      blockReason: '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Admin Check helper
// ---------------------------------------------------------------------------
const ADMIN_EMAIL_ALLOWLIST = new Set([
  'tsengerema03@gmail.com',
  'rudovickruben@gmail.com',
]);

export async function checkIsAdminUser(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (emailVerified && email && ADMIN_EMAIL_ALLOWLIST.has(email.toLowerCase())) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}
