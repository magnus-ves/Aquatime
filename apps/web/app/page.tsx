import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { MeetCard } from '@/components/MeetCard';
import { FeedList } from '@/components/feed/FeedList';
import { Icon } from '@/components/Icon';
import { LiveSpotlight } from '@/components/live/LiveSpotlight';
import { dateNo } from '@/lib/format';
import type { Heat, Meet, MeetEvent } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Banetau sett ovenfra: rolige linjer i basseng-farge bak heltefeltet. */
function Lanes() {
  const ys = [0.18, 0.36, 0.54, 0.72, 0.9];
  return (
    <div className="hero-lanes" aria-hidden>
      <svg viewBox="0 0 1200 520" preserveAspectRatio="none">
        {ys.map((y, i) => (
          <line key={i} x1="0" x2="1200" y1={y * 520} y2={y * 520} stroke={i === 2 ? '#0891b2' : '#1e4470'} strokeWidth="2" strokeDasharray="14 10" />
        ))}
        <line x1="1060" x2="1060" y1="0" y2="520" stroke="#1e4470" strokeWidth="2" />
      </svg>
    </div>
  );
}

export default async function Home() {
  const sb = await supabaseServer();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: live }, { data: upcoming }, { data: recent }] = await Promise.all([
    sb.from('meets').select('*').eq('status', 'running').order('start_date'),
    sb.from('meets').select('*').gte('start_date', today).neq('status', 'running').order('start_date').limit(4),
    sb.from('meets').select('*').in('status', ['approved', 'locked']).order('start_date', { ascending: false }).limit(4),
  ]);
  const liveMeets = (live ?? []) as Meet[];
  const next = ((upcoming ?? []) as Meet[])[0];

  let spotlight: React.ReactNode = null;
  if (liveMeets[0]) {
    const m = liveMeets[0];
    const { data: mes } = await sb.from('meet_events').select('*, events(*), age_classes(*)').eq('meet_id', m.id).order('number');
    const meetEvents = (mes ?? []) as MeetEvent[];
    const { data: hs } = meetEvents.length
      ? await sb.from('heats').select('*').in('meet_event_id', meetEvents.map((x) => x.id)).order('number')
      : { data: [] };
    spotlight = <LiveSpotlight meet={m} meetEvents={meetEvents} initialHeats={(hs ?? []) as Heat[]} />;
  } else if (next) {
    spotlight = (
      <div className="spotlight idle">
        <span className="eyebrow">Neste stevne</span>
        <span className="big-date">{dateNo(next.start_date, { day: 'numeric', month: 'short' })}</span>
        <Link className="name" href={`/stevner/${next.id}`}>{next.name}</Link>
        <span className="muted" style={{ color: 'rgba(255,255,255,.65)' }}>{[next.venue, next.city].filter(Boolean).join(', ')}</span>
      </div>
    );
  }

  return (
    <main className="page">
      <section className="hero">
        <Lanes />
        <div className="hero-copy">
          <span className="eyebrow">Norsk livredning</span>
          <h1>Hver hundredel, <em>live</em></h1>
          <p className="lead">Følg heat og resultater fra basseng og strand mens det skjer. Godkjente resultater går rett inn i den nasjonale rangeringen.</p>
          <div className="row">
            <Link href="/rangering" className="btn foam lg">Se rangeringen</Link>
            <Link href="/stevner" className="btn outline-light lg">Alle stevner</Link>
          </div>
        </div>
        {spotlight && <div className="hero-side">{spotlight}</div>}
      </section>

      <section className="features">
        <Link href="/stevner" className="feature">
          <span className="ico-box"><Icon name="stopwatch" size="lg" /></span>
          <b>Live fra bassengkanten</b>
          <p>Tider rett fra tidtakeren, bane for bane. Følg utøvere og få varsel før de starter.</p>
          <span className="go">Stevner <Icon name="arrow" /></span>
        </Link>
        <Link href="/rangering" className="feature">
          <span className="ico-box"><Icon name="trophy" size="lg" /></span>
          <b>Én nasjonal rangering</b>
          <p>Bygges automatisk fra resultater NLS har godkjent, for basseng, strand og klubb.</p>
          <span className="go">Rangering <Icon name="arrow" /></span>
        </Link>
        <Link href="/feed" className="feature">
          <span className="ico-box"><Icon name="chat" size="lg" /></span>
          <b>Feed for klubb og familie</b>
          <p>Resultatkort, bilder og heiarop. Trygt for barn, med samtykke og moderering.</p>
          <span className="go">Feed <Icon name="arrow" /></span>
        </Link>
      </section>

      {liveMeets.length > 1 && (
        <section className="section" style={{ marginTop: 0, marginBottom: 48 }}>
          <div className="section-head"><h2>Pågår nå</h2></div>
          <div className="grid cols-3">{liveMeets.map((m) => <MeetCard key={m.id} meet={m} />)}</div>
        </section>
      )}

      <div className="grid cols-2" style={{ gap: 32 }}>
        <section>
          <div className="section-head"><h2>Kommende stevner</h2><Link href="/stevner">Terminliste <Icon name="arrow" /></Link></div>
          {upcoming?.length ? <div className="meet-list">{(upcoming as Meet[]).map((m) => <MeetCard key={m.id} meet={m} />)}</div>
            : <p className="empty">Ingen stevner er satt opp ennå.</p>}
        </section>
        <section>
          <div className="section-head"><h2>Siste resultater</h2><Link href="/rangering">Rangering <Icon name="arrow" /></Link></div>
          {recent?.length ? <div className="meet-list">{(recent as Meet[]).map((m) => <MeetCard key={m.id} meet={m} />)}</div>
            : <p className="empty">Ingen resultater ennå.</p>}
        </section>
      </div>

      <section className="section">
        <div className="section-head"><h2>Fra feeden</h2><Link href="/feed">Hele feeden <Icon name="arrow" /></Link></div>
        <FeedList limit={3} compact />
      </section>
    </main>
  );
}
