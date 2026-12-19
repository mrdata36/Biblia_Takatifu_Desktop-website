interface SiteHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function SiteHeader({ currentPath, onNavigate }: SiteHeaderProps) {
  const navLinks = [
    { label: 'Pakua', href: '/#download' },
    { label: 'Bei', href: '/buy' },
    { label: 'Angalia Oda', href: '/order' },
    { label: 'Usimamizi', href: '/admin' },
  ];

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    if (href.startsWith('/#')) {
      const hash = href.slice(2);
      if (currentPath !== '/') {
        onNavigate('/');
        window.setTimeout(() => {
          document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } else {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }
    onNavigate(href);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#F9F9F7]/95 backdrop-blur-sm border-b border-[#E4E6E8]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="/"
          onClick={(e) => handleLink(e, '/')}
          className="font-display text-lg font-semibold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
        >
          Biblia Takatifu
        </a>

        <nav
          aria-label="Urambazaji mkuu"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4B5563]"
        >
          {navLinks.map((link) => {
            const isActive =
              link.href !== '/#download' &&
              (currentPath === link.href ||
                (link.href === '/order' && currentPath.startsWith('/order')));
            return (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleLink(e, link.href)}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#111827] hover:underline underline-offset-4 ${
                  isActive ? 'text-[#111827] underline underline-offset-4' : ''
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <a
            href="/buy"
            onClick={(e) => handleLink(e, '/buy')}
            className="inline-flex items-center justify-center px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49] transition-colors whitespace-nowrap shrink-0"
          >
            Nunua Leseni
          </a>
        </div>
      </div>
    </header>
  );
}
