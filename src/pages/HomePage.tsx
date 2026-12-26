import { ArrowDownToLine, CheckCircle2, Monitor, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { LiveStatsStrip } from '../components/LiveStatsStrip';
import { MaintenanceActivationNotice } from '../components/MaintenanceActivationNotice';
import { useFirebase } from '../context/FirebaseContext';
import { isFirebaseConfigured } from '../lib/firebase';
import {
  fetchLatestReleases,
  incrementReleaseDownloadCount,
  type ReleaseDoc,
} from '../lib/firestoreService';
import { formatBytes, formatDate, formatTzs } from '../lib/format';
import { detectClientOs, OS_DISPLAY_NAME, type DetectedOs } from '../lib/osDetect';
import { PLAN_LIST, type PlatformId } from '../lib/plans';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_desktop_app_1797703503740.jpg';
const SANCTUARY_IMAGE =
  '/src/assets/images/presentation_mode_sanctuary_1797703503102.jpg';
const DESK_IMAGE = '/src/assets/images/study_desk_editorial_1797703503330.jpg';

export function HomePage({ onNavigate }: HomePageProps) {
  const { settings } = useFirebase();
  const [linuxDownloadMenuOpen, setLinuxDownloadMenuOpen] = useState(false);
  const [byPlatform, setByPlatform] = useState<Record<PlatformId, ReleaseDoc | null>>({
    windows: null,
    linux_appimage: null,
    linux_deb: null,
    linux_rpm: null,
    macos: null,
  });
  const [totalDownloads, setTotalDownloads] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detectedOs, setDetectedOs] = useState<DetectedOs>('unknown');

  useEffect(() => {
    setDetectedOs(detectClientOs());
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }
    let active = true;
    fetchLatestReleases()
      .then((res) => {
        if (active) {
          setByPlatform(res.byPlatform);
          setTotalDownloads(res.totalDownloads);
          setError(null);
        }
      })
      .catch(() => {
        if (active) setError('Imeshindikana kupakia taarifa za matoleo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const windowsRelease = byPlatform.windows;
  const linuxAppImage = byPlatform.linux_appimage;
  const linuxDeb = byPlatform.linux_deb;
  const linuxRpm = byPlatform.linux_rpm;
  const macosRelease = byPlatform.macos;
  const primaryLinux = linuxAppImage ?? linuxDeb ?? linuxRpm;
  const businessName = settings.businessName?.trim() || 'Mr. Data Tech';
  const isWindows = detectedOs === 'windows';
  const isLinux = detectedOs === 'linux';
  const isMacos = detectedOs === 'macos';
  const detectedLabel =
    detectedOs !== 'unknown' ? OS_DISPLAY_NAME[detectedOs] : null;

  const handleDownloadClick = (release: ReleaseDoc) => {
    void incrementReleaseDownloadCount(release.id).then((updated) => {
      if (!updated) return;
      setByPlatform((prev) => {
        const current = prev[release.platform];
        if (!current || current.id !== release.id) return prev;
        return {
          ...prev,
          [release.platform]: {
            ...current,
            downloadCount: current.downloadCount + 1,
          },
        };
      });
      setTotalDownloads((prev) => prev + 1);
    });
  };

  return (
    <main>
      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-[#4B5563]">
              {businessName} · Toleo la Kompyuta
            </p>
            <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] font-semibold tracking-tight text-[#111827]">
              Biblia Takatifu Desktop
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-[#4B5563] max-w-xl">
              Programu tulivu na ya haraka ya kusoma Neno la Mungu kwenye kompyuta
              yako. Inajumuisha Swahili SUV, Swahili 2024, KJV, Presentation Mode
              kwa ibada, utafutaji wa papo hapo, na Study Notes.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <a
                href="#download"
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById('download')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white rounded-md transition-colors whitespace-nowrap ${
                  detectedLabel
                    ? 'bg-[#15803D] hover:bg-[#166534]'
                    : 'bg-[#1B365D] hover:bg-[#142A49]'
                }`}
              >
                <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
                <span>
                  {detectedLabel ? `Pakua kwa ${detectedLabel}` : 'Pakua Programu'}
                </span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/buy')}
                className="inline-flex items-center px-4 py-3 text-sm font-medium text-[#111827] hover:underline underline-offset-4 whitespace-nowrap"
              >
                Nunua Leseni
              </button>
            </div>

            <p className="pt-4 border-t border-[#E4E6E8] text-sm text-[#111827] font-medium">
              Free Trial ya masaa 24 bure baada ya kuinstall.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-lg overflow-hidden border border-[#E4E6E8] bg-white">
              <ImageWithFallback
                src={HERO_IMAGE}
                alt="Kompyuta ikiwa na programu ya Biblia Takatifu Desktop"
                fallbackTitle="Biblia Takatifu Desktop"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Download Section */}
      <section
        id="download"
        className="border-y border-[#E4E6E8] bg-white py-16 lg:py-20"
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 className="text-3xl font-semibold tracking-tight text-[#111827]">
                Pakua toleo la hivi karibuni
              </h2>
              <p className="text-sm sm:text-base text-[#4B5563]">
                {detectedLabel ? (
                  <>
                    Mfumo uliotambuliwa kwenye kompyuta yako:{' '}
                    <span className="font-semibold text-[#15803D]">
                      {detectedLabel}
                    </span>
                    . Jaribu bure kwa masaa 24 baada ya kusakinisha.
                  </>
                ) : (
                  'Chagua mfumo wa kompyuta yako. Jaribu bure kwa masaa 24 baada ya kusakinisha.'
                )}
              </p>
            </div>
            {!loading && totalDownloads > 0 && (
              <p className="text-sm text-[#4B5563] tabular-nums">
                Jumla ya upakuaji: {totalDownloads.toLocaleString('en-US')}
              </p>
            )}
          </div>

          {error && (
            <div className="p-4 rounded-md border border-[#E4E6E8] bg-[#F9F9F7] text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Windows Card */}
            <div
              className={`flex flex-col justify-between p-6 rounded-lg border space-y-6 transition-colors ${
                isWindows
                  ? 'border-[#15803D] bg-[#F0FDF4] ring-1 ring-[#15803D]'
                  : 'border-[#E4E6E8] bg-[#F9F9F7]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="font-sans text-lg font-semibold text-[#111827]">
                      Windows
                    </h3>
                    {isWindows && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>OS yako</span>
                      </span>
                    )}
                  </div>
                  <Monitor
                    className={`w-4 h-4 shrink-0 ${
                      isWindows ? 'text-[#15803D]' : 'text-[#4B5563]'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs text-[#4B5563]">
                  Windows 10 / 11 (64-bit) · .exe
                </p>

                {loading ? (
                  <div className="h-12 rounded bg-[#ECEEF0] animate-pulse" />
                ) : windowsRelease ? (
                  <div className="space-y-1 text-sm text-[#374151] tabular-nums">
                    <p>
                      Toleo {windowsRelease.version}
                      {windowsRelease.fileSize > 0
                        ? ` · ${formatBytes(windowsRelease.fileSize)}`
                        : ''}
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      {formatDate(windowsRelease.createdAt)} ·{' '}
                      {windowsRelease.downloadCount.toLocaleString('en-US')} upakuaji
                    </p>
                    {windowsRelease.releaseNotes && (
                      <p className="pt-2 text-xs text-[#4B5563] line-clamp-2">
                        {windowsRelease.releaseNotes}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-[#4B5563]">
                    Toleo la Windows halijapakiwa bado.
                  </p>
                )}
              </div>

              {windowsRelease ? (
                <a
                  href={windowsRelease.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleDownloadClick(windowsRelease)}
                  onAuxClick={(event) => {
                    if (event.button === 1) handleDownloadClick(windowsRelease);
                  }}
                  className={`inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-white rounded-md transition-colors whitespace-nowrap ${
                    isWindows
                      ? 'bg-[#15803D] hover:bg-[#166534]'
                      : 'bg-[#1B365D] hover:bg-[#142A49]'
                  }`}
                >
                  <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
                  <span>Pakua Windows (.exe)</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full px-4 py-2.5 text-sm font-medium text-[#6B7280] bg-[#ECEEF0] rounded-md cursor-not-allowed whitespace-nowrap"
                >
                  Inakuja hivi karibuni
                </button>
              )}
            </div>

            {/* Linux Card */}
            <div
              className={`flex flex-col justify-between p-6 rounded-lg border space-y-6 transition-colors ${
                isLinux
                  ? 'border-[#15803D] bg-[#F0FDF4] ring-1 ring-[#15803D]'
                  : 'border-[#E4E6E8] bg-[#F9F9F7]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="font-sans text-lg font-semibold text-[#111827]">
                      Linux
                    </h3>
                    {isLinux && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>OS yako</span>
                      </span>
                    )}
                  </div>
                  <Terminal
                    className={`w-4 h-4 shrink-0 ${
                      isLinux ? 'text-[#15803D]' : 'text-[#4B5563]'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs text-[#4B5563]">
                  Fedora / Red Hat · Ubuntu / Debian / Mint · .AppImage / .deb / .rpm
                </p>

                {loading ? (
                  <div className="h-12 rounded bg-[#ECEEF0] animate-pulse" />
                ) : primaryLinux ? (
                  <div className="space-y-1 text-sm text-[#374151] tabular-nums">
                    <p>
                      Toleo {primaryLinux.version}
                      {primaryLinux.fileSize > 0
                        ? ` · ${formatBytes(primaryLinux.fileSize)}`
                        : ''}
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      {formatDate(primaryLinux.createdAt)} ·{' '}
                      {(
                        (linuxAppImage?.downloadCount ?? 0) +
                        (linuxDeb?.downloadCount ?? 0) +
                        (linuxRpm?.downloadCount ?? 0)
                      ).toLocaleString('en-US')}{' '}
                      upakuaji
                    </p>
                    {primaryLinux.releaseNotes && (
                      <p className="pt-2 text-xs text-[#4B5563] line-clamp-2">
                        {primaryLinux.releaseNotes}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-[#4B5563]">
                    Toleo la Linux halijapakiwa bado.
                  </p>
                )}
              </div>

              {primaryLinux ? (
                <div
                  className="relative"
                  onMouseEnter={() => setLinuxDownloadMenuOpen(true)}
                  onMouseLeave={() => setLinuxDownloadMenuOpen(false)}
                  onBlur={(event) => {
                    if (
                      !(event.relatedTarget instanceof Node) ||
                      !event.currentTarget.contains(event.relatedTarget)
                    ) {
                      setLinuxDownloadMenuOpen(false);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      setLinuxDownloadMenuOpen(false);
                    }
                  }}
                >
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={linuxDownloadMenuOpen}
                    onClick={() => setLinuxDownloadMenuOpen(true)}
                    className={`inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-white rounded-md transition-colors whitespace-nowrap ${
                      isLinux
                        ? 'bg-[#15803D] hover:bg-[#166534]'
                        : 'bg-[#1B365D] hover:bg-[#142A49]'
                    }`}
                  >
                    <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
                    <span>Pakua Linux installer · Chagua distro</span>
                  </button>
                  {linuxDownloadMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Chagua Linux distro au installer"
                      className="absolute bottom-full left-0 z-30 mb-2 w-full rounded-md border border-[#D1D5DB] bg-white p-2 shadow-lg"
                    >
                      {linuxAppImage && (
                        <a
                          role="menuitem"
                          href={linuxAppImage.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            setLinuxDownloadMenuOpen(false);
                            handleDownloadClick(linuxAppImage);
                          }}
                          onAuxClick={(event) => {
                            if (event.button === 1) handleDownloadClick(linuxAppImage);
                          }}
                          className="block rounded px-3 py-2.5 text-sm text-[#111827] hover:bg-[#F3F4F6] focus:bg-[#F3F4F6] focus:outline-none"
                        >
                          Linux yoyote · AppImage
                        </a>
                      )}
                      {linuxDeb && (
                        <a
                          role="menuitem"
                          href={linuxDeb.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            setLinuxDownloadMenuOpen(false);
                            handleDownloadClick(linuxDeb);
                          }}
                          onAuxClick={(event) => {
                            if (event.button === 1) handleDownloadClick(linuxDeb);
                          }}
                          className="block rounded px-3 py-2.5 text-sm text-[#111827] hover:bg-[#F3F4F6] focus:bg-[#F3F4F6] focus:outline-none"
                        >
                          Ubuntu / Debian / Mint · .deb
                        </a>
                      )}
                      {linuxRpm && (
                        <a
                          role="menuitem"
                          href={linuxRpm.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            setLinuxDownloadMenuOpen(false);
                            handleDownloadClick(linuxRpm);
                          }}
                          onAuxClick={(event) => {
                            if (event.button === 1) handleDownloadClick(linuxRpm);
                          }}
                          className="block rounded px-3 py-2.5 text-sm text-[#111827] hover:bg-[#F3F4F6] focus:bg-[#F3F4F6] focus:outline-none"
                        >
                          Fedora / Red Hat · .rpm
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full px-4 py-2.5 text-sm font-medium text-[#6B7280] bg-[#ECEEF0] rounded-md cursor-not-allowed whitespace-nowrap"
                >
                  Inakuja hivi karibuni
                </button>
              )}
            </div>

            {/* macOS Card */}
            <div
              className={`flex flex-col justify-between p-6 rounded-lg border space-y-6 transition-colors ${
                isMacos
                  ? 'border-[#15803D] bg-[#F0FDF4] ring-1 ring-[#15803D]'
                  : 'border-[#E4E6E8] bg-[#F9F9F7]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="font-sans text-lg font-semibold text-[#111827]">
                      macOS
                    </h3>
                    {isMacos && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>OS yako</span>
                      </span>
                    )}
                  </div>
                  <Monitor
                    className={`w-4 h-4 shrink-0 ${
                      isMacos ? 'text-[#15803D]' : 'text-[#4B5563]'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs text-[#4B5563]">
                  Apple Silicon &amp; Intel · .dmg
                </p>

                {loading ? (
                  <div className="h-12 rounded bg-[#ECEEF0] animate-pulse" />
                ) : macosRelease ? (
                  <div className="space-y-1 text-sm text-[#374151] tabular-nums">
                    <p>
                      Toleo {macosRelease.version}
                      {macosRelease.fileSize > 0
                        ? ` · ${formatBytes(macosRelease.fileSize)}`
                        : ''}
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      {formatDate(macosRelease.createdAt)} ·{' '}
                      {macosRelease.downloadCount.toLocaleString('en-US')} upakuaji
                    </p>
                    {macosRelease.releaseNotes && (
                      <p className="pt-2 text-xs text-[#4B5563] line-clamp-2">
                        {macosRelease.releaseNotes}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-[#4B5563]">
                    Toleo la macOS halijapakiwa bado.
                  </p>
                )}
              </div>

              {macosRelease ? (
                <a
                  href={macosRelease.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleDownloadClick(macosRelease)}
                  onAuxClick={(event) => {
                    if (event.button === 1) handleDownloadClick(macosRelease);
                  }}
                  className={`inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-white rounded-md transition-colors whitespace-nowrap ${
                    isMacos
                      ? 'bg-[#15803D] hover:bg-[#166534]'
                      : 'bg-[#1B365D] hover:bg-[#142A49]'
                  }`}
                >
                  <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
                  <span>Pakua macOS (.dmg)</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full px-4 py-2.5 text-sm font-medium text-[#6B7280] bg-[#ECEEF0] rounded-md cursor-not-allowed whitespace-nowrap"
                >
                  Inakuja hivi karibuni
                </button>
              )}
            </div>
          </div>

          <LiveStatsStrip />

          <MaintenanceActivationNotice />
        </div>
      </section>

      {/* Capabilities Showcase */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 py-20 space-y-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7">
            <div className="rounded-lg overflow-hidden border border-[#E4E6E8] aspect-[16/9]">
              <ImageWithFallback
                src={SANCTUARY_IMAGE}
                alt="Presentation Mode ndani ya ukumbi wa kanisa"
                fallbackTitle="Presentation Mode kwa Ibada"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <p className="text-sm font-medium text-[#4B5563]">
                01. Presentation Mode
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111827]">
                Onyesha maandiko kwa uwazi kwenye skrini kubwa
              </h2>
            </div>
            <p className="text-base leading-relaxed text-[#4B5563]">
              Tuma mstari mmoja au sura nzima kwenda kwenye projekta au TV ya
              kanisa bila kuvuruga usomaji wako. Fonti safi zenye utofautishaji
              mzuri husomeka kwa urahisi hata kwenye mwanga wa mchana.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 order-2 lg:order-1 space-y-6">
            <div className="space-y-2">
              <p className="text-sm font-medium text-[#4B5563]">
                02. Tafsiri, Utafutaji &amp; Study Notes
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111827]">
                Swahili SUV, Swahili 2024 na KJV mahali pamoja
              </h2>
            </div>
            <p className="text-base leading-relaxed text-[#4B5563]">
              Linganisha tafsiri tatu bila kuhitaji intaneti wakati wa kusoma.
              Tafuta neno au kifungu kwa sekunde moja na uhifadhi dondoo zako za
              mafunzo moja kwa moja kwenye kifaa chako.
            </p>
          </div>
          <div className="lg:col-span-7 order-1 lg:order-2">
            <div className="rounded-lg overflow-hidden border border-[#E4E6E8] aspect-[4/3]">
              <ImageWithFallback
                src={DESK_IMAGE}
                alt="Dawati la kujifunzia Biblia na maelezo"
                fallbackTitle="Study Notes & Utafutaji"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Summary Section */}
      <section className="border-t border-[#E4E6E8] bg-white py-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-3xl font-semibold tracking-tight text-[#111827]">
                Vifurushi vya Leseni
              </h2>
              <p className="text-base text-[#4B5563]">
                Lipa kupitia Lipa Namba. Baada ya uthibitisho unapata License Key
                yako mara moja.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/order')}
              className="text-sm font-medium text-[#1B365D] hover:underline underline-offset-4 whitespace-nowrap self-start sm:self-auto"
            >
              Tayari umelipa? Angalia oda yako
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PLAN_LIST.map((plan) => (
              <div
                key={plan.id}
                className={`flex flex-col justify-between p-6 rounded-lg border bg-[#F9F9F7] space-y-6 ${
                  plan.recommended ? 'border-[#1B365D]' : 'border-[#E4E6E8]'
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h3 className="font-sans text-lg font-semibold text-[#111827]">
                      {plan.name}
                    </h3>
                    <p className="text-sm text-[#4B5563]">{plan.audience}</p>
                  </div>
                  <p className="font-mono text-3xl font-semibold text-[#111827] tabular-nums">
                    {formatTzs(plan.amount_tzs)}
                  </p>
                  <ul className="space-y-2 text-sm text-[#374151] pt-2 border-t border-[#E4E6E8]">
                    {plan.features.map((feat) => (
                      <li key={feat}>{feat}</li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(`/buy?plan=${plan.id}`)}
                  className={`w-full py-2.5 px-4 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    plan.recommended
                      ? 'bg-[#1B365D] text-white hover:bg-[#142A49]'
                      : 'bg-white text-[#111827] border border-[#E4E6E8] hover:bg-[#F3F4F6]'
                  }`}
                >
                  Chagua {plan.shortName}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
