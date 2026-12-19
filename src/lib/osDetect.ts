export type DetectedOs = 'windows' | 'linux' | 'macos' | 'unknown';

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    platform?: string;
    mobile?: boolean;
  };
}

export const OS_DISPLAY_NAME: Record<Exclude<DetectedOs, 'unknown'>, string> = {
  windows: 'Windows',
  linux: 'Linux',
  macos: 'macOS',
};

export function detectClientOs(): DetectedOs {
  if (typeof navigator === 'undefined') return 'unknown';

  const nav = navigator as NavigatorWithUAData;
  const ua = (nav.userAgent || '').toLowerCase();
  const platform = (
    nav.userAgentData?.platform ||
    nav.platform ||
    ''
  ).toLowerCase();

  // Exclude mobile and ChromeOS browsers so phones/tablets aren't labeled as desktop OSes
  if (
    nav.userAgentData?.mobile ||
    /android|iphone|ipad|ipod|windows phone|cros/.test(ua) ||
    (platform === 'macintel' && (nav.maxTouchPoints || 0) > 1)
  ) {
    return 'unknown';
  }

  if (platform.includes('win') || ua.includes('windows')) {
    return 'windows';
  }

  if (
    platform.includes('mac') ||
    ua.includes('macintosh') ||
    ua.includes('mac os x')
  ) {
    return 'macos';
  }

  if (
    platform.includes('linux') ||
    platform.includes('x11') ||
    /linux|x11|ubuntu|debian|fedora|mint/.test(ua)
  ) {
    return 'linux';
  }

  return 'unknown';
}
