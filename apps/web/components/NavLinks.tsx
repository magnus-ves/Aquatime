'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './Icon';

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);
  if (path?.includes('/storskjerm') || path?.includes('/grafikk')) return <div className="spacer" />;
  const active = (href: string) => (path?.startsWith(href) ? 'active' : '');
  return (
    <>
      <nav className="nav" aria-label="Hovedmeny">
        {links.map((l) => <Link key={l.href} href={l.href} className={active(l.href)}>{l.label}</Link>)}
      </nav>
      <button className="menu-btn" aria-expanded={open} aria-controls="drawer" onClick={() => setOpen(!open)}>
        <Icon name={open ? 'close' : 'menu'} />
        <span className="sr-only">{open ? 'Lukk meny' : 'Meny'}</span>
      </button>
      <nav id="drawer" className={`drawer ${open ? 'open' : ''}`} aria-label="Meny">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={active(l.href)}>{l.label}<Icon name="arrow" /></Link>
        ))}
      </nav>
    </>
  );
}
