import Link from 'next/link';
import { notFound } from 'next/navigation';
import { GENDER } from '@livredning/core';
import { supabaseServer } from '@/lib/supabase/server';
import { dateNo } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Cup({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kjonn?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const gender = sp.kjonn === 'M' ? 'M' : 'F';
  const sb = await supabaseServer();
  const [{ data: cup }, { data: meets }, { data: rows }] = await Promise.all([
    sb.from('cups').select('*').eq('id', id).maybeSingle(),
    sb.from('meets').select('id, name, start_date, status').eq('cup_id', id).order('start_date'),
    sb.rpc('cup_standings', { p_cup: id, p_gender: gender }),
  ]);
  if (!cup) notFound();
  return (
    <main className="page">
      <span className="eyebrow">Cup · sesong {cup.season}</span>
      <h1>{cup.name}</h1>
      <p className="muted">{cup.best_n ? `De beste ${cup.best_n} stevnene teller.` : 'Alle stevner teller.'} Stillingen oppdateres når NLS godkjenner hvert stevne.</p>
      <div className="tabs">{(['F', 'M'] as const).map((g) => <Link key={g} href={`/cup/${id}?kjonn=${g}`} className={gender === g ? 'active' : ''}>{GENDER[g]}</Link>)}</div>
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th className="rank">#</th><th>Navn</th><th className="hide-sm">Klubb</th>
            {(meets ?? []).map((m: any) => <th key={m.id} className="num hide-sm" title={m.name}>{dateNo(m.start_date, { day: 'numeric', month: 'short' })}</th>)}
            <th className="num">Sum</th></tr></thead>
          <tbody>
            {(rows ?? []).map((r: any) => {
              const pm = new Map((r.per_meet ?? []).map((x: any) => [x.meet_id, x]));
              return (
                <tr key={r.athlete_id}>
                  <td className="rank">{r.rank}</td><td><Link href={`/utover/${r.athlete_id}`}>{r.name}</Link></td><td className="hide-sm">{r.club_name}</td>
                  {(meets ?? []).map((m: any) => { const x: any = pm.get(m.id); return <td key={m.id} className="num hide-sm" style={{ opacity: x && !x.counted ? 0.4 : 1 }}>{x ? Number(x.points) : ''}</td>; })}
                  <td className="num"><b>{Number(r.points)}</b></td>
                </tr>
              );
            })}
            {!rows?.length && <tr><td colSpan={4 + (meets?.length ?? 0)} className="empty">Ingen godkjente resultater ennå.</td></tr>}
          </tbody>
        </table>
      </div>
      <h2 style={{ marginTop: 24 }}>Stevner i cupen</h2>
      <ul className="list">{(meets ?? []).map((m: any) => <li key={m.id}><Link href={`/stevner/${m.id}`}>{m.name}</Link> <span className="tiny">{dateNo(m.start_date)}</span></li>)}</ul>
    </main>
  );
}
