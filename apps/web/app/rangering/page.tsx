import Link from 'next/link';
import { GENDER, formatTime } from '@livredning/core';
import { supabaseServer } from '@/lib/supabase/server';
import { currentSeason, dateNo } from '@/lib/format';
import type { AgeClass, EventRow } from '@/lib/types';

export const metadata = { title: 'Rangering' };
export const dynamic = 'force-dynamic';

type SP = { type?: string; ovelse?: string; kjonn?: string; sesong?: string; klasse?: string; klubb?: string; bane?: string; fra?: string; til?: string; beste?: string };

export default async function Rankings({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const type = sp.type ?? 'basseng';
  const sb = await supabaseServer();
  const [{ data: evs }, { data: acs }, { data: clubs }] = await Promise.all([
    sb.from('events').select('*').eq('active', true).order('sort_order'),
    sb.from('age_classes').select('*').eq('ranked', true).order('sort_order'),
    sb.from('clubs').select('id, name').order('name'),
  ]);
  const events = (evs ?? []) as EventRow[];
  const classes = (acs ?? []) as AgeClass[];
  const gender = (sp.kjonn === 'M' ? 'M' : 'F') as 'F' | 'M';
  const season = sp.sesong === 'alle' ? null : Number(sp.sesong) || currentSeason();
  const pool = events.filter((e) => e.discipline === 'pool' && !e.is_team && e.measure === 'time');
  const poolTeam = events.filter((e) => e.discipline === 'pool' && e.is_team && e.measure === 'time');
  const beach = events.filter((e) => e.discipline === 'beach' && !e.is_team);
  const tabs = [
    { k: 'basseng', l: 'Basseng' }, { k: 'lag', l: 'Basseng lag' }, { k: 'strand', l: 'Strand' }, { k: 'klubb', l: 'Klubber' },
  ];
  const seasons = Array.from({ length: 6 }, (_, i) => currentSeason() - i);

  let body: React.ReactNode = null;
  if (type === 'basseng') {
    const ev = pool.find((e) => e.id === sp.ovelse) ?? pool[0];
    const { data, error } = ev ? await sb.rpc('pool_ranking', {
      p_event: ev.id, p_gender: gender, p_season: season, p_age_class: sp.klasse || null,
      p_club: sp.klubb || null, p_course: sp.bane || null, p_limit: 200,
    }) : { data: [], error: null };
    body = (
      <>
        <form className="filters">
          <input type="hidden" name="type" value="basseng" />
          <label>Øvelse<select name="ovelse" defaultValue={ev?.id}>{pool.map((e) => <option key={e.id} value={e.id}>{e.name_nb}</option>)}</select></label>
          <GenderSelect v={gender} />
          <SeasonSelect v={season} seasons={seasons} />
          <label>Klasse<select name="klasse" defaultValue={sp.klasse ?? ''}><option value="">Alle</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Klubb<select name="klubb" defaultValue={sp.klubb ?? ''}><option value="">Alle</option>{(clubs ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Basseng<select name="bane" defaultValue={sp.bane ?? ''}><option value="">Begge</option><option value="LCM">50 m</option><option value="SCM">25 m</option></select></label>
          <button className="btn">Vis</button>
        </form>
        {error && <p className="alert error">{error.message}</p>}
        <RankTable rows={(data ?? []) as any[]} cols={['Tid', 'Stevne']} podium={(r) => <span className="time">{formatTime(r.time_cs)}</span>} render={(r) => [
          <span className="time" key="t">{formatTime(r.time_cs)}</span>,
          <span key="m" className="sub"><Link href={`/stevner/${r.meet_id}`}>{r.meet_name}</Link> · {dateNo(r.date)}</span>,
        ]} />
      </>
    );
  } else if (type === 'lag') {
    const ev = poolTeam.find((e) => e.id === sp.ovelse) ?? poolTeam[0];
    const g = (sp.kjonn as any) || 'X';
    const { data } = ev ? await sb.rpc('pool_team_ranking', { p_event: ev.id, p_gender: ['F', 'M', 'X'].includes(g) ? g : 'X', p_season: season }) : { data: [] };
    body = (
      <>
        <form className="filters">
          <input type="hidden" name="type" value="lag" />
          <label>Øvelse<select name="ovelse" defaultValue={ev?.id}>{poolTeam.map((e) => <option key={e.id} value={e.id}>{e.name_nb}</option>)}</select></label>
          <label>Kjønn<select name="kjonn" defaultValue={g}><option value="F">Kvinner</option><option value="M">Menn</option><option value="X">Mix</option></select></label>
          <SeasonSelect v={season} seasons={seasons} />
          <button className="btn">Vis</button>
        </form>
        <div className="card table-wrap"><table className="table">
          <thead><tr><th className="rank">#</th><th>Klubb</th><th>Lag</th><th className="num">Tid</th><th>Stevne</th></tr></thead>
          <tbody>{(data ?? []).map((r: any) => (
            <tr key={r.club_id}><td className="rank"><span className={`rank-chip ${r.rank <= 3 ? `p${r.rank}` : ''}`}>{r.rank}</span></td><td><Link href={`/klubb/${r.club_id}`}>{r.club_name}</Link></td><td>{r.team_name}</td>
              <td className="num time">{formatTime(r.time_cs)}</td><td className="small"><Link href={`/stevner/${r.meet_id}`}>{r.meet_name}</Link></td></tr>
          ))}{!data?.length && <tr><td colSpan={5} className="empty">Ingen godkjente resultater.</td></tr>}</tbody>
        </table></div>
      </>
    );
  } else if (type === 'strand') {
    const rolling = !sp.fra && !sp.til && sp.sesong === 'rullerende';
    const from = rolling ? null : sp.fra || (season ? `${season}-01-01` : '2000-01-01');
    const to = rolling ? null : sp.til || (season ? `${season}-12-31` : null);
    const { data, error } = await sb.rpc('beach_ranking', {
      p_gender: gender, p_event: sp.ovelse || null, p_from: from, p_to: to,
      p_best_n: Number(sp.beste) || null, p_age_class: sp.klasse || null, p_limit: 200,
    });
    body = (
      <>
        <form className="filters">
          <input type="hidden" name="type" value="strand" />
          <label>Øvelse<select name="ovelse" defaultValue={sp.ovelse ?? ''}><option value="">Alle strandøvelser</option>{beach.map((e) => <option key={e.id} value={e.id}>{e.name_nb}</option>)}</select></label>
          <GenderSelect v={gender} />
          <label>Periode<select name="sesong" defaultValue={sp.sesong ?? String(currentSeason())}>
            <option value="rullerende">Siste 12 måneder</option>{seasons.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Beste N stevner<select name="beste" defaultValue={sp.beste ?? ''}><option value="">Alle teller</option>{[2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select></label>
          <label>Klasse<select name="klasse" defaultValue={sp.klasse ?? ''}><option value="">Alle</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <button className="btn">Vis</button>
        </form>
        {error && <p className="alert error">{error.message}</p>}
        <RankTable rows={(data ?? []) as any[]} cols={['Poeng', 'Stevner']} podium={(r) => <span className="time">{Number(r.points)} p</span>} render={(r) => [
          <b key="p">{Number(r.points)}</b>, <span key="s" className="small">{r.meets_counted}{r.meets_total > r.meets_counted ? ` av ${r.meets_total}` : ''}</span>,
        ]} />
        <p className="tiny">Poeng for plassering i finaler etter poengtabellen NLS har fastsatt for stevnet.</p>
      </>
    );
  } else {
    const { data } = await sb.rpc('club_ranking', { p_season: season, p_meet: null });
    body = (
      <>
        <form className="filters"><input type="hidden" name="type" value="klubb" /><SeasonSelect v={season} seasons={seasons} /><button className="btn">Vis</button></form>
        <div className="card table-wrap"><table className="table">
          <thead><tr><th className="rank">#</th><th>Klubb</th><th className="num">Poeng</th><th className="num">Resultater</th></tr></thead>
          <tbody>{(data ?? []).map((r: any) => (
            <tr key={r.club_id}><td className="rank"><span className={`rank-chip ${r.rank <= 3 ? `p${r.rank}` : ''}`}>{r.rank}</span></td><td><Link href={`/klubb/${r.club_id}`}>{r.club_name}</Link></td><td className="num"><b>{Number(r.points)}</b></td><td className="num">{r.results_count}</td></tr>
          ))}{!data?.length && <tr><td colSpan={4} className="empty">Ingen poeng ennå.</td></tr>}</tbody>
        </table></div>
        <p className="tiny">Poeng for plassering i finaler etter stevnets poengtabell. Lagøvelser teller dobbelt.</p>
      </>
    );
  }

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Nasjonal rangering</span>
          <h1>Rangering</h1>
          <p>Bygges automatisk fra resultater NLS har godkjent. Klasser til og med 10 år er aldri med.</p>
        </div>
        <nav className="segmented">{tabs.map((t) => <Link key={t.k} href={`/rangering?type=${t.k}`} className={type === t.k ? 'active' : ''}>{t.l}</Link>)}</nav>
      </div>
      {body}
    </main>
  );
}

function GenderSelect({ v }: { v: string }) {
  return <label>Kjønn<select name="kjonn" defaultValue={v}><option value="F">{GENDER.F}</option><option value="M">{GENDER.M}</option></select></label>;
}
function SeasonSelect({ v, seasons }: { v: number | null; seasons: number[] }) {
  return <label>Sesong<select name="sesong" defaultValue={v ?? 'alle'}>{seasons.map((s) => <option key={s}>{s}</option>)}<option value="alle">Alle år</option></select></label>;
}
function RankTable({ rows, cols, render, podium }: { rows: any[]; cols: string[]; render: (r: any) => React.ReactNode[]; podium?: (r: any) => React.ReactNode }) {
  const top = podium && rows.length >= 3 ? rows.slice(0, 3) : [];
  return (
    <>
      {top.length > 0 && (
        <div className="podium">
          {top.map((r, i) => (
            <Link key={r.athlete_id} href={`/utover/${r.athlete_id}`} className={`podium-card ${i === 0 ? 'first' : ''}`}>
              <span className="pos">{['Nummer 1', 'Nummer 2', 'Nummer 3'][i]}</span>
              <b>{r.name}</b>
              <span className="club">{[r.club_name, r.birth_year].filter(Boolean).join(' · ')}</span>
              {podium!(r)}
            </Link>
          ))}
        </div>
      )}
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th className="rank">#</th><th>Navn</th><th className="hide-sm">Født</th><th className="hide-sm">Klubb</th>{cols.map((c, i) => <th key={c} className={i === 0 ? 'num' : 'hide-sm'}>{c}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.athlete_id}>
                <td className="rank"><span className={`rank-chip ${r.rank <= 3 ? `p${r.rank}` : ''}`}>{r.rank}</span></td>
                <td><Link href={`/utover/${r.athlete_id}`}>{r.name}</Link><span className="sub show-sm">{r.club_name}</span></td>
                <td className="hide-sm muted">{r.birth_year}</td>
                <td className="hide-sm">{r.club_id ? <span className="sub"><Link href={`/klubb/${r.club_id}`}>{r.club_name}</Link></span> : r.club_name}</td>
                {render(r).map((n, i) => <td key={i} className={i === 0 ? 'num' : 'hide-sm'}>{n}</td>)}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={4 + cols.length} className="empty">Ingen godkjente resultater for dette utvalget.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
