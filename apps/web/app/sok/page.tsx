import Link from 'next/link';
import { supabasePublic } from '@/lib/supabase/public';
import { MeetCard } from '@/components/MeetCard';
import { Icon } from '@/components/Icon';
import { initials } from '@/lib/format';
import type { Meet } from '@/lib/types';

export const metadata = { title: 'Søk' };

/** Ett søk for utøvere, klubber og stevner, slik SwimRankings og Swimify har. */
export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const term = q.trim().replace(/[%,()]/g, ' ').slice(0, 60);
  const sb = supabasePublic();
  const [athletes, clubs, meets] = term.length >= 2 ? await Promise.all([
    sb.from('athletes_public').select('id, display_name, birth_year, club_name').ilike('display_name', `%${term}%`).limit(20),
    sb.from('clubs').select('id, name').ilike('name', `%${term}%`).limit(10),
    sb.from('meets').select('*').neq('status', 'draft').or(`name.ilike.%${term}%,city.ilike.%${term}%`).order('start_date', { ascending: false }).limit(9),
  ]).then((r) => r.map((x) => x.data ?? [])) : [[], [], []];
  const none = term.length >= 2 && !athletes.length && !clubs.length && !meets.length;
  return (
    <main className="page">
      <div className="page-head"><div><span className="eyebrow">Søk</span><h1>Finn utøver, klubb eller stevne</h1></div></div>
      <form className="search-big" role="search">
        <Icon name="search" />
        <input name="q" type="search" defaultValue={q} placeholder="Navn, klubb, stevne eller sted" autoFocus aria-label="Søk" />
        <button className="btn primary">Søk</button>
      </form>
      {term.length === 1 && <p className="tiny" style={{ marginTop: 12 }}>Skriv minst to tegn.</p>}
      {none && <p className="empty" style={{ marginTop: 24 }}>Ingen treff på «{term}».</p>}
      {athletes.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Utøvere</h2><span className="tiny">{athletes.length}</span></div>
          <div className="grid cols-3">
            {athletes.map((a: any) => (
              <Link key={a.id} href={`/utover/${a.id}`} className="hit">
                <span className="avatar">{initials(a.display_name)}</span>
                <span><b>{a.display_name}</b><span>{[a.club_name, a.birth_year].filter(Boolean).join(' · ')}</span></span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {clubs.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Klubber</h2></div>
          <div className="grid cols-3">
            {clubs.map((c: any) => (
              <Link key={c.id} href={`/klubb/${c.id}`} className="hit"><span className="avatar">{initials(c.name)}</span><span><b>{c.name}</b><span>Klubb</span></span></Link>
            ))}
          </div>
        </section>
      )}
      {meets.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Stevner</h2></div>
          <div className="grid cols-3">{(meets as Meet[]).map((m) => <MeetCard key={m.id} meet={m} />)}</div>
        </section>
      )}
    </main>
  );
}
