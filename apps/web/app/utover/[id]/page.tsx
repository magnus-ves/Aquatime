import Link from 'next/link';
import { notFound } from 'next/navigation';
import { COURSE, formatTime, isUnrankedAge } from '@livredning/core';
import { supabaseServer } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { dateNo, currentSeason, initials } from '@/lib/format';
import { FollowButton } from '@/components/FollowButton';
import { ProgressChart } from '@/components/ProgressChart';

export const dynamic = 'force-dynamic';

export default async function Athlete({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await supabaseServer();
  const viewer = await getViewer();
  const { data: a } = await sb.from('athletes_public').select('*').eq('id', id).maybeSingle();
  if (!a) notFound();
  const [{ data: bests }, { data: positions }, { data: results }, follow] = await Promise.all([
    sb.rpc('athlete_bests', { p_athlete: id }),
    sb.rpc('athlete_rank_positions', { p_athlete: id, p_season: currentSeason() }),
    sb.from('results_public').select('*, meets(name, start_date, status), meet_events(number, round, events(name_nb, measure, code))').eq('athlete_id', id),
    viewer ? sb.from('follows').select('target_id').eq('target_type', 'athlete').eq('target_id', id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const age = currentSeason() - a.birth_year;
  const rows = ((results ?? []) as any[]).sort((x, y) => (y.meets?.start_date ?? '').localeCompare(x.meets?.start_date ?? ''));
  // Utvikling over tid per øvelse (tid)
  const series = new Map<string, { date: string; cs: number }[]>();
  for (const r of rows) {
    if (r.code !== 'OK' || !r.time_cs || r.meet_events?.events?.measure !== 'time') continue;
    const k = r.meet_events.events.name_nb;
    if (!series.has(k)) series.set(k, []);
    series.get(k)!.push({ date: r.meets.start_date, cs: r.time_cs });
  }
  return (
    <main className="page">
      <div className="page-head" style={{ alignItems: 'center' }}>
        <div className="row" style={{ gap: 20, flexWrap: 'nowrap', minWidth: 0 }}>
          <span className="avatar" style={{ width: 72, height: 72, fontSize: 24 }}>{initials(a.display_name)}</span>
          <div style={{ minWidth: 0 }}>
            <span className="eyebrow">Utøver</span>
            <h1>{a.display_name}</h1>
            <p>Født {a.birth_year}{a.club_id ? <> · <Link href={`/klubb/${a.club_id}`}>{a.club_name}</Link></> : null}</p>
          </div>
        </div>
        <FollowButton type="athlete" id={id} initial={!!follow.data} loggedIn={!!viewer} />
      </div>
      {isUnrankedAge(age) && <p className="alert">Utøveren er {age} år eller yngre i år. Resultatene vises uten plassering og er ikke med i ranglistene.</p>}
      <div className="grid cols-2">
        <section className="card">
          <h2>Personlige rekorder</h2>
          <table className="table">
            <thead><tr><th>Øvelse</th><th>Basseng</th><th className="num">Tid</th><th className="hide-sm">Stevne</th></tr></thead>
            <tbody>{(bests ?? []).map((b: any) => (
              <tr key={b.event_id + b.course}><td>{b.event_name}</td><td className="small">{COURSE[b.course] ?? b.course}</td><td className="num time">{formatTime(b.time_cs)}</td>
                <td className="hide-sm small"><Link href={`/stevner/${b.meet_id}`}>{b.meet_name}</Link> <span className="tiny">{dateNo(b.date)}</span></td></tr>
            ))}{!bests?.length && <tr><td colSpan={4} className="empty">Ingen tider ennå.</td></tr>}</tbody>
          </table>
        </section>
        <section className="card">
          <h2>Plass på ranglistene {currentSeason()}</h2>
          <ul className="list">{(positions ?? []).map((p: any) => (
            <li key={p.event_id} className="row between"><span className="row" style={{ gap: 10 }}><span className={`rank-chip ${p.rank <= 3 ? `p${p.rank}` : ''}`}>{p.rank}</span>{p.event_name}</span><span className="time">{formatTime(p.time_cs)}</span></li>
          ))}{!positions?.length && <li className="tiny">Ikke rangert denne sesongen.</li>}</ul>
        </section>
      </div>
      {series.size > 0 && (
        <section className="card" style={{ marginTop: 16 }}>
          <h2>Utvikling</h2>
          <ProgressChart series={[...series.entries()].map(([name, pts]) => ({ name, points: pts.sort((x, y) => x.date.localeCompare(y.date)) }))} />
        </section>
      )}
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Alle resultater</h2>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Dato</th><th>Stevne</th><th>Øvelse</th><th className="num">Pl.</th><th className="num">Resultat</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="small">{dateNo(r.meets?.start_date)}</td>
              <td><Link href={`/stevner/${r.meet_id}`}>{r.meets?.name}</Link></td>
              <td>{r.meet_events?.events?.name_nb}</td>
              <td className="num">{r.unranked ? '' : r.place ?? ''}</td>
              <td className="num">{r.code !== 'OK' ? <span className="badge red">{r.code === 'DQ' ? 'DSQ' : r.code}</span> : r.time_cs ? <span className="time">{formatTime(r.time_cs)}</span> : r.unranked ? 'Fullført' : r.heat_place ? `${r.heat_place}.` : ''}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </section>
    </main>
  );
}
