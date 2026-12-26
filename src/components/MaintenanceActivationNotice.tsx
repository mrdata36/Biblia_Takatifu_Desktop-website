import { Info, KeyRound, MessageCircle } from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { normalizeWhatsappNumber } from '../lib/licenseKeys';

const WHATSAPP_TEMP_KEY_MESSAGE =
  'Habari, nimepakua Biblia Takatifu Desktop, naomba Temporary Master Key ya kuwezesha software.';

interface MaintenanceActivationNoticeProps {
  compact?: boolean;
}

export function MaintenanceActivationNotice({
  compact = false,
}: MaintenanceActivationNoticeProps) {
  const { settings, licenseStatus } = useFirebase();

  if (!licenseStatus.maintenanceEnabled) {
    return null;
  }

  const waDigits = normalizeWhatsappNumber(settings.supportWhatsapp || '');
  const supportEmail = settings.supportEmail?.trim();
  const whatsappUrl = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        WHATSAPP_TEMP_KEY_MESSAGE
      )}`
    : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#78350F] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex items-start gap-2.5">
            <Info
              className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#78350F]">
                Uwezeshaji wa Leseni Mtandaoni Upo Kwenye Matengenezo ya Muda
              </p>
              <p className="text-sm leading-relaxed text-[#92400E]">
                Upakuaji na usakinishaji wa{' '}
                <strong className="font-medium text-[#78350F]">
                  Biblia Takatifu Desktop
                </strong>{' '}
                unafanya kazi kawaida. Baada ya kuinstall programu, weka{' '}
                <strong className="font-medium text-[#78350F]">
                  Temporary Master Key
                </strong>{' '}
                (inayotolewa kupitia WhatsApp/Admin baada ya malipo au ombi la
                majaribio) kwenye kisanduku hichohicho cha kuwezesha leseni
                ndani ya programu.
              </p>
            </div>
          </div>

          {!compact && (
            <div className="flex items-center gap-2 pl-6.5 text-xs text-[#92400E]">
              <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Tumia kisanduku cha kuwezesha leseni ndani ya app — hakuna hatua
                za ziada zinazohitajika.
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0 pl-6.5 lg:pl-0">
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#15803D] rounded-md hover:bg-[#166534] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Request Temporary Key on WhatsApp</span>
            </a>
          ) : supportEmail ? (
            <a
              href={`mailto:${supportEmail}?subject=${encodeURIComponent(
                'Temporary Master Key - Biblia Takatifu Desktop'
              )}&body=${encodeURIComponent(WHATSAPP_TEMP_KEY_MESSAGE)}`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#78350F] bg-white border border-[#FCD34D] rounded-md hover:bg-[#FEF3C7] transition-colors whitespace-nowrap"
            >
              <span>Omba Key kwa Barua Pepe</span>
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
