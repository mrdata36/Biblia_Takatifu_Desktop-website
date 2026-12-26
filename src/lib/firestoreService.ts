import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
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
import {
  getUtcDateKey,
  hasSessionVisitLogged,
  markSessionVisitLogged,
  readLocalActiveUsers,
  readLocalBaseline,
  readLocalVisitorMetrics,
  recordVisitLocal,
  safeNonNegativeInt,
  writeLocalActiveUsers,
  writeLocalBaseline,
  writeLocalVisitorMetrics,
  type ActivationSource,
  type ActiveUserRecord,
  type ActiveUserStatus,
  type MetricsBaseline,
  type SiteMetricsSummary,
} from './siteMetrics';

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
// License Activation Maintenance Status (public boolean only — no secrets)
// ---------------------------------------------------------------------------
export interface LicenseStatusSettings {
  maintenanceEnabled: boolean;
  updatedAt?: string | null;
}

export const DEFAULT_LICENSE_STATUS: LicenseStatusSettings = {
  maintenanceEnabled: true,
  updatedAt: null,
};

const LICENSE_STATUS_PATH = 'settings/license_status';

export function subscribeLicenseStatus(
  onData: (status: LicenseStatusSettings) => void
): Unsubscribe {
  const refDoc = doc(db, 'settings', 'license_status');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_LICENSE_STATUS });
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      onData({
        maintenanceEnabled:
          typeof data.maintenanceEnabled === 'boolean'
            ? data.maintenanceEnabled
            : DEFAULT_LICENSE_STATUS.maintenanceEnabled,
        updatedAt: formatTimestamp(data.updatedAt),
      });
    },
    () => {
      // Fail gracefully to default maintenance banner if rules aren't redeployed yet
      onData({ ...DEFAULT_LICENSE_STATUS });
    }
  );
}

export async function saveLicenseStatus(maintenanceEnabled: boolean): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'license_status'), {
      maintenanceEnabled: Boolean(maintenanceEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, LICENSE_STATUS_PATH);
  }
}

// ---------------------------------------------------------------------------
// Temporary Master Key Label / Note (strictly Admin-only — never public)
// ---------------------------------------------------------------------------
export interface TemporaryMasterKeyConfig {
  label: string;
  keyNote: string;
  updatedAt?: string | null;
}

export const EMPTY_TEMP_KEY_CONFIG: TemporaryMasterKeyConfig = {
  label: '',
  keyNote: '',
  updatedAt: null,
};

const TEMP_KEY_CONFIG_PATH = 'admin_config/temporary_master_key';

export async function fetchTempMasterKeyConfigAdmin(): Promise<TemporaryMasterKeyConfig> {
  try {
    const snap = await getDoc(doc(db, 'admin_config', 'temporary_master_key'));
    if (!snap.exists()) return { ...EMPTY_TEMP_KEY_CONFIG };
    const data = snap.data() as Record<string, unknown>;
    return {
      label: typeof data.label === 'string' ? data.label : '',
      keyNote: typeof data.keyNote === 'string' ? data.keyNote : '',
      updatedAt: formatTimestamp(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, TEMP_KEY_CONFIG_PATH);
  }
}

export async function saveTempMasterKeyConfigAdmin(input: {
  label: string;
  keyNote: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'admin_config', 'temporary_master_key'), {
      label: input.label.trim().slice(0, 120),
      keyNote: input.keyNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, TEMP_KEY_CONFIG_PATH);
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
      linux_rpm: null,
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

/**
 * Safely increments a release's `downloadCount` by 1 in Firestore.
 * Permitted for unauthenticated visitors by firestore.rules (only +1 on `downloadCount`).
 */
export async function incrementReleaseDownloadCount(releaseId: string): Promise<boolean> {
  const cleanId = releaseId.trim();
  if (!cleanId) return false;
  try {
    await updateDoc(doc(db, 'releases', cleanId), {
      downloadCount: increment(1),
    });
    return true;
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    console.error(
      `Failed to increment downloadCount for releases/${cleanId}:`,
      code ?? err,
      code === 'permission-denied'
        ? '— Deploy updated rules: npx firebase-tools deploy --only firestore:rules --project biblia-takatifu-desktop'
        : err
    );
    return false;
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

// ---------------------------------------------------------------------------
// Site Visitor Counter & Active Users (API + Firestore + localStorage fallback)
// ---------------------------------------------------------------------------
const SITE_METRICS_PATH = 'settings/site_metrics';

export function buildLocalSiteMetricsSummary(): SiteMetricsSummary {
  const localVisitors = readLocalVisitorMetrics();
  const baseline = readLocalBaseline();
  const manualActive = readLocalActiveUsers().filter((u) => u.status === 'active').length;
  return {
    totalVisitors: localVisitors.totalVisitors,
    todayVisitors: localVisitors.todayVisitors,
    todayDate: localVisitors.todayDate,
    activeUsersCount: manualActive,
    baseVisitors: baseline.baseVisitors,
    baseActiveUsers: baseline.baseActiveUsers,
    source: 'local',
    updatedAt: localVisitors.updatedAt ?? baseline.updatedAt,
  };
}

function parseSiteMetricsDoc(
  data: Record<string, unknown>,
  source: 'api' | 'firestore'
): SiteMetricsSummary {
  const todayDate = getUtcDateKey();
  const savedDate = typeof data.todayDate === 'string' ? data.todayDate : todayDate;
  const totalVisitors = safeNonNegativeInt(data.totalVisitors);
  const todayVisitors =
    savedDate === todayDate ? safeNonNegativeInt(data.todayVisitors) : 0;

  return {
    totalVisitors,
    todayVisitors,
    todayDate,
    activeUsersCount: safeNonNegativeInt(data.activeUsersCount),
    baseVisitors: safeNonNegativeInt(data.baseVisitors),
    baseActiveUsers: safeNonNegativeInt(data.baseActiveUsers),
    source,
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export async function fetchSiteMetricsSummary(): Promise<SiteMetricsSummary> {
  // 1. Try live Vercel serverless API first
  try {
    const res = await fetch('/api/metrics/summary', {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      const parsed = parseSiteMetricsDoc(data, 'api');
      writeLocalVisitorMetrics({
        totalVisitors: parsed.totalVisitors,
        todayVisitors: parsed.todayVisitors,
        todayDate: parsed.todayDate,
        updatedAt: parsed.updatedAt,
      });
      writeLocalBaseline({
        baseVisitors: parsed.baseVisitors,
        baseActiveUsers: parsed.baseActiveUsers,
        updatedAt: parsed.updatedAt,
      });
      return parsed;
    }
    const errBody = await res.json().catch(() => null);
    console.warn(
      `GET /api/metrics/summary returned ${res.status}:`,
      errBody?.error ?? errBody?.code ?? res.statusText
    );
  } catch (err) {
    console.warn('GET /api/metrics/summary network error:', err);
  }

  // 2. Try Firestore public aggregate doc (`settings/site_metrics`)
  try {
    const snap = await getDoc(doc(db, 'settings', 'site_metrics'));
    if (snap.exists()) {
      return parseSiteMetricsDoc(snap.data() as Record<string, unknown>, 'firestore');
    }
  } catch (err) {
    console.warn('Firestore settings/site_metrics read failed:', err);
  }

  // 3. Honest localStorage fallback only when both API and Firestore are unavailable
  return buildLocalSiteMetricsSummary();
}

export function subscribeSiteMetrics(
  onData: (summary: SiteMetricsSummary | null) => void
): Unsubscribe {
  const refDoc = doc(db, 'settings', 'site_metrics');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(parseSiteMetricsDoc(snap.data() as Record<string, unknown>, 'firestore'));
    },
    () => {
      // Do not overwrite live state with stale localStorage on listener errors
      onData(null);
    }
  );
}

async function incrementSiteVisitDirectFirestore(): Promise<SiteMetricsSummary> {
  const todayDate = getUtcDateKey();
  const metricsRef = doc(db, 'settings', 'site_metrics');

  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(metricsRef);
    if (!snap.exists()) {
      tx.set(metricsRef, {
        totalVisitors: 1,
        todayVisitors: 1,
        todayDate,
        baseVisitors: 0,
        baseActiveUsers: 0,
        activeUsersCount: 0,
        updatedAt: serverTimestamp(),
      });
      return {
        totalVisitors: 1,
        todayVisitors: 1,
        todayDate,
        baseVisitors: 0,
        baseActiveUsers: 0,
        activeUsersCount: 0,
      };
    }

    const data = snap.data() as Record<string, unknown>;
    const prevTotal = safeNonNegativeInt(data.totalVisitors);
    const savedDate = typeof data.todayDate === 'string' ? data.todayDate : '';
    const prevToday = savedDate === todayDate ? safeNonNegativeInt(data.todayVisitors) : 0;
    const nextTotal = prevTotal + 1;
    const nextToday = prevToday + 1;

    tx.update(metricsRef, {
      totalVisitors: nextTotal,
      todayVisitors: nextToday,
      todayDate,
      updatedAt: serverTimestamp(),
    });

    return {
      totalVisitors: nextTotal,
      todayVisitors: nextToday,
      todayDate,
      baseVisitors: safeNonNegativeInt(data.baseVisitors),
      baseActiveUsers: safeNonNegativeInt(data.baseActiveUsers),
      activeUsersCount: safeNonNegativeInt(data.activeUsersCount),
    };
  });

  return {
    ...result,
    source: 'firestore',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Records one visit per browser session (`mrdata_visit_logged` in sessionStorage).
 * Tries atomic backend API first, then direct Firestore transaction (+1 under strict rules),
 * and only falls back to localStorage when both API and Firestore are unreachable.
 */
export async function recordSiteVisitOnce(): Promise<SiteMetricsSummary> {
  if (hasSessionVisitLogged()) {
    return fetchSiteMetricsSummary();
  }

  try {
    const res = await fetch('/api/metrics/visit', {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      const parsed = parseSiteMetricsDoc(data, 'api');
      const nowIso = parsed.updatedAt ?? new Date().toISOString();
      markSessionVisitLogged();
      writeLocalVisitorMetrics({
        totalVisitors: parsed.totalVisitors,
        todayVisitors: parsed.todayVisitors,
        todayDate: parsed.todayDate,
        updatedAt: nowIso,
      });
      writeLocalBaseline({
        baseVisitors: parsed.baseVisitors,
        baseActiveUsers: parsed.baseActiveUsers,
        updatedAt: nowIso,
      });
      return { ...parsed, updatedAt: nowIso };
    }
    const errBody = await res.json().catch(() => null);
    console.warn(
      `POST /api/metrics/visit returned ${res.status}:`,
      errBody?.error ?? errBody?.code ?? res.statusText
    );
  } catch (err) {
    console.warn('POST /api/metrics/visit network error:', err);
  }

  // Fallback: direct atomic Firestore increment (+1 only on counter fields)
  try {
    const next = await incrementSiteVisitDirectFirestore();
    markSessionVisitLogged();
    writeLocalVisitorMetrics({
      totalVisitors: next.totalVisitors,
      todayVisitors: next.todayVisitors,
      todayDate: next.todayDate,
      updatedAt: next.updatedAt,
    });
    writeLocalBaseline({
      baseVisitors: next.baseVisitors,
      baseActiveUsers: next.baseActiveUsers,
      updatedAt: next.updatedAt,
    });
    return next;
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    console.error(
      'Direct Firestore visitor increment failed (settings/site_metrics):',
      code ?? err,
      code === 'permission-denied'
        ? '— Deploy updated rules: npx firebase-tools deploy --only firestore:rules --project biblia-takatifu-desktop'
        : err
    );
  }

  // Read-only fallback so we still show real Firestore counts if write rules aren't deployed yet
  try {
    const snap = await getDoc(doc(db, 'settings', 'site_metrics'));
    if (snap.exists()) {
      return parseSiteMetricsDoc(snap.data() as Record<string, unknown>, 'firestore');
    }
  } catch (err) {
    console.error('Fallback Firestore read failed (settings/site_metrics):', err);
  }

  // Offline/preview-only fallback when neither API nor Firestore is reachable
  recordVisitLocal();
  return buildLocalSiteMetricsSummary();
}

export async function saveSiteMetricsBaselineAdmin(input: {
  baseVisitors: number;
  baseActiveUsers: number;
  activeUsersCount?: number;
}): Promise<{ origin: 'firestore' | 'local'; baseline: MetricsBaseline }> {
  const cleanVisitors = safeNonNegativeInt(input.baseVisitors);
  const cleanActive = safeNonNegativeInt(input.baseActiveUsers);
  const nowIso = new Date().toISOString();
  const baseline: MetricsBaseline = {
    baseVisitors: cleanVisitors,
    baseActiveUsers: cleanActive,
    updatedAt: nowIso,
  };
  writeLocalBaseline(baseline);

  try {
    const existingSnap = await getDoc(doc(db, 'settings', 'site_metrics'));
    const existing = existingSnap.exists() ? (existingSnap.data() as Record<string, unknown>) : {};
    const localVisitors = readLocalVisitorMetrics();
    const todayDate = getUtcDateKey();

    await setDoc(doc(db, 'settings', 'site_metrics'), {
      totalVisitors:
        existing.totalVisitors !== undefined
          ? safeNonNegativeInt(existing.totalVisitors)
          : localVisitors.totalVisitors,
      todayVisitors:
        existing.todayDate === todayDate && existing.todayVisitors !== undefined
          ? safeNonNegativeInt(existing.todayVisitors)
          : localVisitors.todayVisitors,
      todayDate,
      baseVisitors: cleanVisitors,
      baseActiveUsers: cleanActive,
      activeUsersCount:
        input.activeUsersCount !== undefined
          ? safeNonNegativeInt(input.activeUsersCount)
          : safeNonNegativeInt(existing.activeUsersCount),
      updatedAt: serverTimestamp(),
    });
    return { origin: 'firestore', baseline };
  } catch {
    // Save locally so admin can continue seamlessly while Firestore API is being repaired
    return { origin: 'local', baseline };
  }
}

export async function syncActiveUsersCountAdmin(activeUsersCount: number): Promise<void> {
  const cleanCount = safeNonNegativeInt(activeUsersCount);
  try {
    const refDoc = doc(db, 'settings', 'site_metrics');
    const existingSnap = await getDoc(refDoc);
    const existing = existingSnap.exists() ? (existingSnap.data() as Record<string, unknown>) : {};
    const localVisitors = readLocalVisitorMetrics();
    const localBaseline = readLocalBaseline();
    const todayDate = getUtcDateKey();

    await setDoc(refDoc, {
      totalVisitors:
        existing.totalVisitors !== undefined
          ? safeNonNegativeInt(existing.totalVisitors)
          : localVisitors.totalVisitors,
      todayVisitors:
        existing.todayDate === todayDate && existing.todayVisitors !== undefined
          ? safeNonNegativeInt(existing.todayVisitors)
          : localVisitors.todayVisitors,
      todayDate,
      baseVisitors:
        existing.baseVisitors !== undefined
          ? safeNonNegativeInt(existing.baseVisitors)
          : localBaseline.baseVisitors,
      baseActiveUsers:
        existing.baseActiveUsers !== undefined
          ? safeNonNegativeInt(existing.baseActiveUsers)
          : localBaseline.baseActiveUsers,
      activeUsersCount: cleanCount,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Silent fallback — local state still reflects active users
  }
  void SITE_METRICS_PATH;
}

export async function fetchManualActiveUsersAdmin(): Promise<{
  records: ActiveUserRecord[];
  origin: 'firestore' | 'local';
}> {
  const localRecords = readLocalActiveUsers();
  try {
    const q = query(
      collection(db, 'active_users'),
      orderBy('lastSeenAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    const remoteRecords: ActiveUserRecord[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const source: ActivationSource =
        data.source === 'online_license' ||
        data.source === 'temp_master_key' ||
        data.source === 'trial'
          ? data.source
          : 'temp_master_key';
      const status: ActiveUserStatus = data.status === 'expired' ? 'expired' : 'active';
      return {
        id: d.id,
        deviceId: String(data.deviceId ?? ''),
        label: typeof data.label === 'string' && data.label.trim() ? data.label : undefined,
        source,
        status,
        lastSeenAt: formatTimestamp(data.lastSeenAt) ?? new Date().toISOString(),
        createdAt: formatTimestamp(data.createdAt) ?? new Date().toISOString(),
        storageOrigin: 'firestore',
      };
    });
    // Merge any unsynced local-only records cleanly
    const remoteIds = new Set(remoteRecords.map((r) => r.id));
    const unsynced = localRecords.filter((r) => !remoteIds.has(r.id));
    return { records: [...remoteRecords, ...unsynced], origin: 'firestore' };
  } catch {
    return { records: localRecords, origin: 'local' };
  }
}

export async function saveManualActiveUserAdmin(input: {
  id?: string;
  deviceId: string;
  label?: string;
  source: ActivationSource;
  status: ActiveUserStatus;
  lastSeenAt: string;
}): Promise<{ record: ActiveUserRecord; origin: 'firestore' | 'local' }> {
  const cleanId =
    input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)
      ? input.id
      : `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanDeviceId = input.deviceId.trim().toUpperCase().slice(0, 120);
  const cleanLabel = (input.label ?? '').trim().slice(0, 100);
  const lastSeenDate = Number.isFinite(new Date(input.lastSeenAt).getTime())
    ? new Date(input.lastSeenAt)
    : new Date();
  const nowIso = new Date().toISOString();

  const localRecord: ActiveUserRecord = {
    id: cleanId,
    deviceId: cleanDeviceId,
    label: cleanLabel || undefined,
    source: input.source,
    status: input.status,
    lastSeenAt: lastSeenDate.toISOString(),
    createdAt: nowIso,
    storageOrigin: 'local',
  };

  try {
    const docRef = doc(db, 'active_users', cleanId);
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, {
        deviceId: cleanDeviceId,
        label: cleanLabel,
        source: input.source,
        status: input.status,
        lastSeenAt: Timestamp.fromDate(lastSeenDate),
      });
    } else {
      await setDoc(docRef, {
        deviceId: cleanDeviceId,
        label: cleanLabel,
        source: input.source,
        status: input.status,
        lastSeenAt: Timestamp.fromDate(lastSeenDate),
        createdAt: serverTimestamp(),
      });
    }
    return {
      record: { ...localRecord, storageOrigin: 'firestore' },
      origin: 'firestore',
    };
  } catch {
    const current = readLocalActiveUsers();
    const filtered = current.filter((r) => r.id !== cleanId);
    writeLocalActiveUsers([localRecord, ...filtered]);
    return { record: localRecord, origin: 'local' };
  }
}

export async function deleteManualActiveUserAdmin(
  record: ActiveUserRecord
): Promise<'firestore' | 'local'> {
  const currentLocal = readLocalActiveUsers();
  if (currentLocal.some((r) => r.id === record.id)) {
    writeLocalActiveUsers(currentLocal.filter((r) => r.id !== record.id));
  }
  if (record.storageOrigin === 'local') {
    return 'local';
  }
  try {
    await deleteDoc(doc(db, 'active_users', record.id));
    return 'firestore';
  } catch {
    return 'local';
  }
}
