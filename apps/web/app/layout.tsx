import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';
import { getViewer } from '@/lib/auth';
import { NavLinks } from '@/components/NavLinks';

export const metadata: Metadata = {
  title: { default: 'Aqua Time – stevner og rangering i livredning', template: '%s · Aqua Time' },
  description: 'Livredningsstevner live i basseng og på strand, og nasjonal rangering for livredning i Norge.',
};
export const viewport: Viewport = { themeColor: '#d7261e' };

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
    <html lang="nb">
      <body>
        <header className="topbar">
          <div className="topbar-inner">
            <Link href="/" className="brand">
              <img className="logo-light" src="/brand/aquatime-primary.svg" alt="Aqua Time" width={88} height={22} />
              <img className="logo-dark" src="/brand/aquatime-on-dark.svg" alt="" width={88} height={22} aria-hidden />
            </Link>
            <NavLinks links={links} />
            {viewer ? (
              <Link href="/min-side" className="btn small">{viewer.displayName}</Link>
            ) : (
              <Link href="/logg-inn" className="btn small primary">Logg inn</Link>
            )}
          </div>
        </header>
        {children}
        <footer className="footer">
          Aqua Time · data lagres i EU (Stockholm) · resultater for klasser til og med 10 år vises urangert
          etter barneidrettsbestemmelsene
        </footer>
      </body>
    </html>
  );
}
