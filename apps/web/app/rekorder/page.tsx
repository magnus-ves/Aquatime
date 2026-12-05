import Link from 'next/link';
import { COURSE, GENDER, formatTime } from '@livredning/core';
import { supabaseServer } from '@/lib/supabase/server';
import { dateNo } from '@/lib/format';

export const metadata = { title: 'Norske rekorder' };
export const dynamic = 'force-dynamic';

export default async function Records({ searchParams }: { searchParams: Promise<{ bane?: string }> }) {
  const sp = await searchParams;
  const course = sp.bane === 'SCM' ? 'SCM' : 'LCM';
  const sb = await supabaseServer();
  const { data } = await sb.from('records')
    .select('id, gender, course, time_cs, set_on, status, athlete_id, events(name_nb, sort_order), age_classes(name, sort_order), clubs(name)')
    .eq('course', course).in('status', ['approved', 'pending']).order('time_cs');
  const { data: names } = await sb.from('athletes_public').select('id, display_name').in('id', [...new Set((data ?? []).map((r: any) => r.athlete_id).filter(Boolean))]);
  const nm = new Map((names ?? []).map((n: any) => [n.id, n.display_name]));
  // Beste godkjente per øvelse/klasse/kjønn, og ventende som er raskere
  const groups = new Map<string, any[]>();
  for (const r of data ?? []) {
    const k = `${(r as any).age_classes?.sort_order}|${(r as any).age_classes?.name}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  return (
    <main className="page">
      <h1>Norske rekorder</h1>
      <div className="tabs">
        {['LCM', 'SCM'].map((c) => <Link key={c} href={`/rekorder?bane=${c}`} className={course === c ? 'active' : ''}>{COURSE[c]}</Link>)}
      </div>
      {[...groups.entries()].sort().map(([k, rows]) => {
        const best = new Map<string, any>();
        for (const r of rows) {
          const key = `${r.events?.name_nb}|${r.gender}|${r.status}`;
          if (!best.has(key)) best.set(key, r);
        }
        const list = [...best.values()].sort((a, b) => (a.events?.sort_order - b.events?.sort_order) || a.gender.localeCompare(b.gender));
        return (
          <section className="card" key={k}>
            <h2>{k.split('|')[1]}</h2>
            <table className="table">
              <thead><tr><th>Øvelse</th><th>Kjønn</th><th className="num">Tid</th><th>Navn</th><th className="hide-sm">Klubb</th><th className="hide-sm">Dato</th><th /></tr></thead>
              <tbody>{list.map((r) => (
                <tr key={r.id}>
                  <td>{r.events?.name_nb}</td><td>{GENDER[r.gender]}</td><td className="num time">{formatTime(r.time_cs)}</td>
                  <td>{r.athlete_id ? <Link href={`/utover/${r.athlete_id}`}>{nm.get(r.athlete_id)}</Link> : '—'}</td>
                  <td className="hide-sm">{r.clubs?.name}</td><td className="hide-sm">{dateNo(r.set_on)}</td>
                  <td>{r.status === 'pending' && <span className="badge yellow">Venter på NLS</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </section>
        );
      })}
      {!groups.size && <p className="empty">Ingen rekorder registrert ennå. Nye tider flagges automatisk når NLS godkjenner et stevne.</p>}
    </main>
  );
}
