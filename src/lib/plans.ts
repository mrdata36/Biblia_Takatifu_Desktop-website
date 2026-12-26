export type PlanId = '6_months' | '1_year' | 'church_1_year';
export type PlatformId = 'windows' | 'linux_appimage' | 'linux_deb' | 'linux_rpm' | 'macos';

export interface PlanInfo {
  id: PlanId;
  name: string;
  shortName: string;
  amount_tzs: number;
  duration_days: number;
  max_devices: number;
  audience: string;
  features: string[];
  recommended?: boolean;
}

export const PLAN_LIST: PlanInfo[] = [
  {
    id: '6_months',
    name: 'Miezi 6 (Binafsi)',
    shortName: 'Miezi 6',
    amount_tzs: 3000,
    duration_days: 180,
    max_devices: 1,
    audience: 'Kwa msomaji mmoja wa kila siku',
    features: [
      'Kifaa 1 pekee (Device 1)',
      'Siku 180 za matumizi kamili',
      'Tafsiri zote: SUV, Swahili 2024 & KJV',
      'Presentation Mode & Study Notes',
    ],
  },
  {
    id: '1_year',
    name: 'Mwaka 1 (Binafsi)',
    shortName: 'Mwaka 1',
    amount_tzs: 5000,
    duration_days: 365,
    max_devices: 1,
    audience: 'Thamani bora kwa mtumiaji binafsi',
    recommended: true,
    features: [
      'Kifaa 1 pekee (Device 1)',
      'Siku 365 za matumizi kamili',
      'Tafsiri zote: SUV, Swahili 2024 & KJV',
      'Masasisho yote ya mwaka mzima',
    ],
  },
  {
    id: 'church_1_year',
    name: 'Kanisa / Timu (Mwaka 1)',
    shortName: 'Kanisa / Timu',
    amount_tzs: 15000,
    duration_days: 365,
    max_devices: 4,
    audience: 'Kwa makanisa, kwaya na timu za media',
    features: [
      'Hadi vifaa 4 (kompyuta 4 pekee)',
      'Siku 365 za matumizi kamili',
      'Presentation Mode kwa skrini ya kanisa',
      'Msaada wa kipaumbele kutoka Mr. Data Tech',
    ],
  },
];

export const PLAN_MAP: Record<PlanId, PlanInfo> = {
  '6_months': PLAN_LIST[0],
  '1_year': PLAN_LIST[1],
  church_1_year: PLAN_LIST[2],
};

export const PLATFORM_LABELS: Record<PlatformId, { label: string; ext: string; os: string }> = {
  windows: { label: 'Windows', ext: '.exe', os: 'Windows 10 / 11 (64-bit)' },
  linux_appimage: { label: 'Linux AppImage', ext: '.AppImage', os: 'Linux (Universal AppImage)' },
  linux_deb: { label: 'Linux DEB', ext: '.deb', os: 'Ubuntu / Debian / Mint' },
  linux_rpm: { label: 'Linux RPM', ext: '.rpm', os: 'Fedora / Red Hat' },
  macos: { label: 'macOS', ext: '.dmg', os: 'macOS (Apple Silicon / Intel)' },
};

export function getSingleDeviceWarning(): string {
  return 'Leseni hii ni kwa ajili ya kompyuta yako pekee (Device 1). Ukiisambaza au kuiweka kwenye kompyuta nyingine itafungwa (expire) kiotomatiki.';
}

export function getChurchDeviceWarning(): string {
  return 'Leseni hii ni kwa ajili ya hadi kompyuta 4 pekee. Ukiisambaza au kuiweka kwenye kompyuta ya 5 itafungwa (expire) kiotomatiki kwenye vifaa vyote.';
}
