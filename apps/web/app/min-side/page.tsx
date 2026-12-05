import Link from 'next/link';
import { formatTime } from '@livredning/core';
import { requireViewer } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dateNo } from '@/lib/format';
import { AthleteSettings } from './AthleteSettings';
import { ProfileForm } from './ProfileForm';

export const metadata = { title: 'Min side' };
export const dynamic = 'force-dynamic';

export default async function MyPage() {
  const viewer = await requireViewer('/min-side');
  const sb = await supabaseServer();
  const { data: g } = await sb.from('guardians').select('athlete_id').eq('user_id', viewer.id);
  const ors = [`user_id.eq.${viewer.id}`];
  if (g?.length) ors.push(`id.in.(${g.map((x) => x.athlete_id).join(',')})`);
  const [{ data: mine }, { data: follows }] = await Promise.all([
    sb.from('athletes').select('*, clubs(name)').or(ors.join(',')),
    sb.from('follows').select('*').eq('user_id', viewer.id),
  ]);
  const athletes = mine ?? [];

  // Forslag til innlegg: medalje, personlig rekord eller norsk rekord de siste 60 dagene
  const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const ids = athletes.map((a) => a.id);
  let suggestions: any[] = [];
  if (ids.length) {
    const [{ data: rs }, { data: recs }, { data: posted }] = await Promise.all([
      sb.from('results_public').select('*, meets!inner(name, start_date), meet_events(events(name_nb))').in('athlete_id', ids).gte('meets.start_date', since),
      sb.from('records').select('result_id').in('athlete_id', ids),
      sb.from('posts').select('result_id').not('result_id', 'is', null).eq('author_id', viewer.id),
    ]);
    const recSet = new Set((recs ?? []).map((r) => r.result_id));
    const postedSet = new Set((posted ?? []).map((p) => p.result_id));
    const bestByAthleteEvent = new Map<string, number>();
    for (const a of ids) {
      const { data: b } = await sb.rpc('athlete_bests', { p_athlete: a });
      for (const x of b ?? []) bestByAthleteEvent.set(`${a}|${x.event_name}`, Math.min(bestByAthleteEvent.get(`${a}|${x.event_name}`) ?? Infinity, x.time_cs));
    }
    suggestions = (rs ?? []).filter((r: any) => !postedSet.has(r.id) && r.code === 'OK').map((r: any) => {
      const why = recSet.has(r.id) ? 'Norsk rekord' : r.place && r.place <= 3 ? `${r.place}. plass` :
        r.time_cs && bestByAthleteEvent.get(`${r.athlete_id}|${r.meet_events?.events?.name_nb}`) === r.time_cs ? 'Personlig rekord' : null;
      return why ? { ...r, why } : null;
    }).filter(Boolean);
  }

  return (
    <main className="page">
      <div className="row between"><h1>Min side</h1><form action="/logg-ut" method="post"><button className="btn">Logg ut</button></form></div>
      <div className="grid cols-2">
        <section className="card">
          <h2>Profil</h2>
          <ProfileForm name={viewer.displayName} email={viewer.email ?? ''} />
          <p className="tiny">Roller: {[viewer.isAdmin && 'NLS-admin', ...viewer.clubs.map((c) => `${c.role === 'club_admin' ? 'Klubbadmin' : 'Lagleder'} i ${c.name}`), viewer.meetRoles.length && `funksjonær på ${viewer.meetRoles.length} stevne(r)`].filter(Boolean).join(' · ') || 'Publikum'}</p>
        </section>
        <section className="card">
          <h2>Forslag til innlegg</h2>
          {suggestions.length ? <ul className="list">{suggestions.map((s) => (
            <li key={s.id} className="row between">
              <span><span className="badge yellow">{s.why}</span> {s.name} · {s.meet_events?.events?.name_nb} {s.time_cs ? <span className="time">{formatTime(s.time_cs)}</span> : null}
                <div className="tiny">{s.meets?.name} · {dateNo(s.meets?.start_date)}</div></span>
              <Link className="btn small primary" href={`/feed?resultat=${s.id}`}>Lag innlegg</Link>
            </li>))}</ul> : <p className="tiny">Når du eller barna dine tar medalje eller setter rekord, foreslår vi et innlegg her. Ingenting publiseres før du godkjenner.</p>}
        </section>
      </div>
      <section style={{ marginTop: 16 }}>
        <h2>Utøvere jeg forvalter</h2>
        {athletes.length ? athletes.map((a) => <AthleteSettings key={a.id} a={a} isSelf={a.user_id === viewer.id} />) :
          <p className="empty">Ingen utøvere er koblet til kontoen din. Be laglederen i klubben om å koble deg til som utøver eller foresatt.</p>}
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Følger</h2>
        <p className="tiny">Du får push-varsel i mobilappen før heatet til utøvere og klubber du følger.</p>
        <p>{follows?.length ?? 0} utøvere, klubber og stevner.</p>
      </section>
    </main>
  );
}
