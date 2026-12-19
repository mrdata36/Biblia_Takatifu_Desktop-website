import { useFirebase } from '../context/FirebaseContext';
import { normalizeWhatsappNumber } from '../lib/licenseKeys';

interface SiteFooterProps {
  onNavigate: (path: string) => void;
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const { settings } = useFirebase();
  const businessName = settings.businessName?.trim() || 'Mr. Data Tech';
  const email = settings.supportEmail?.trim();
  const phone = settings.supportPhone?.trim();
  const waDigits = normalizeWhatsappNumber(settings.supportWhatsapp || '');

  const go = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="border-t border-[#E4E6E8] bg-white mt-20">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-8">
        <div className="space-y-1.5">
          <p className="font-display text-base font-semibold text-[#111827]">
            Biblia Takatifu Desktop
          </p>
          <p className="text-sm text-[#4B5563] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{businessName}</span>
            {email && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={`mailto:${email}`}
                  className="hover:text-[#111827] underline underline-offset-2"
                >
                  {email}
                </a>
              </>
            )}
            {phone &&
              phone
                .split(',')
                .map((p) => p.trim())
                .filter(Boolean)
                .map((num) => (
                  <span key={num} className="inline-flex items-center gap-x-2">
                    <span aria-hidden="true">·</span>
                    <a
                      href={`tel:${num.replace(/\s+/g, '')}`}
                      className="font-mono hover:text-[#111827] tabular-nums"
                    >
                      {num}
                    </a>
                  </span>
                ))}
            {waDigits && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#111827] underline underline-offset-2"
                >
                  WhatsApp
                </a>
              </>
            )}
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#4B5563]">
          <a href="/" onClick={(e) => go(e, '/')} className="hover:text-[#111827] whitespace-nowrap">
            Nyumbani
          </a>
          <a href="/buy" onClick={(e) => go(e, '/buy')} className="hover:text-[#111827] whitespace-nowrap">
            Bei &amp; Malipo
          </a>
          <a href="/order" onClick={(e) => go(e, '/order')} className="hover:text-[#111827] whitespace-nowrap">
            Angalia Oda
          </a>
          <a href="/admin" onClick={(e) => go(e, '/admin')} className="hover:text-[#111827] whitespace-nowrap">
            Usimamizi
          </a>
        </nav>
      </div>
    </footer>
  );
}
