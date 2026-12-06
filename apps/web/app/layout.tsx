import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import localFont from 'next/font/local';
import './globals.css';
import { SUPABASE_URL } from '@/lib/config';

// Manrope lastes inn sammen med siden (forhåndslastet, uten at teksten hopper).
const manrope = localFont({
  src: [
    { path: '../public/fonts/manrope-latin-400-normal.woff2', weight: '400' },
    { path: '../public/fonts/manrope-latin-500-normal.woff2', weight: '500' },
    { path: '../public/fonts/manrope-latin-700-normal.woff2', weight: '700' },
  ],
  variable: '--font-manrope',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});
import { getViewer } from '@/lib/auth';
import { NavLinks } from '@/components/NavLinks';
import { Icon } from '@/components/Icon';

export const metadata: Metadata = {
  title: { default: 'Aqua Time – stevner og rangering i livredning', template: '%s · Aqua Time' },
  description: 'Livredningsstevner live i basseng og på strand, og nasjonal rangering for livredning i Norge.',
};
export const viewport: Viewport = { themeColor: '#0a2540' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  const links = [
    { href: '/stevner', label: 'Stevner' },
    { href: '/rangering', label: 'Rangering' },
    { href: '/rekorder', label: 'Rekorder' },
    { href: '/cup', label: 'Cup' },
    { href: '/feed', label: 'Feed' },
  ];
  if (viewer) {
    if (viewer.clubs.length) links.push({ href: '/lagleder', label: 'Lagleder' });
    if (viewer.clubs.some((c) => c.role === 'club_admin') || viewer.meetRoles.length || viewer.isAdmin)
      links.push({ href: '/arrangor', label: 'Arrangør' });
    if (viewer.isAdmin) links.push({ href: '/admin', label: 'NLS' });
  }
  return (
    <html lang="nb" className={manrope.variable}>
      <head><link rel="preconnect" href={SUPABASE_URL} crossOrigin="" /></head>
      <body>
        <header className="topbar">
          <div className="topbar-inner">
            <Link href="/" className="brand">
              <img src="/brand/aquatime-on-dark.svg" alt="Aqua Time" width={96} height={24} />
            </Link>
            <NavLinks links={links} />
            <Link href="/sok" className="search-link" aria-label="Søk"><Icon name="search" /></Link>
            {viewer ? (
              <Link href="/min-side" className="btn small account">{viewer.displayName}</Link>
            ) : (
              <Link href="/logg-inn" className="btn small primary account">Logg inn</Link>
            )}
          </div>
        </header>
        {children}
        <footer className="footer">
          <div className="footer-inner">
            <div>
              <img src="/brand/aquatime-on-dark.svg" alt="Aqua Time" width={96} height={24} />
              <p>Stevner, live resultater og nasjonal rangering for livredning i Norge. Data lagres i EU (Stockholm).</p>
              <p className="small">Klasser til og med 10 år vises urangert etter barneidrettsbestemmelsene.</p>
            </div>
            <div>
              <h4>Følg</h4>
              <Link href="/stevner">Stevner</Link>
              <Link href="/rangering">Rangering</Link>
              <Link href="/rekorder">Rekorder</Link>
              <Link href="/cup">Cup</Link>
            </div>
            <div>
              <h4>Delta</h4>
              <Link href="/feed">Feed</Link>
              <Link href="/lagleder">Lagleder</Link>
              <Link href="/arrangor">Arrangør</Link>
              <Link href={viewer ? '/min-side' : '/logg-inn'}>{viewer ? 'Min side' : 'Logg inn'}</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
