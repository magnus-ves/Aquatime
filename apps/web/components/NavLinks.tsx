'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  if (path?.includes('/storskjerm') || path?.includes('/grafikk')) return <div className="spacer" />;
  return (
    <nav className="nav">
      {links.map((l) => (
        <Link key={l.href} href={l.href} className={path?.startsWith(l.href) ? 'active' : ''}>{l.label}</Link>
      ))}
    </nav>
  );
}
