import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { MeetCard } from '@/components/MeetCard';
import { FeedList } from '@/components/feed/FeedList';
import type { Meet } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const sb = await supabaseServer();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: live }, { data: upcoming }, { data: recent }] = await Promise.all([
    sb.from('meets').select('*').eq('status', 'running').order('start_date'),
    sb.from('meets').select('*').gte('start_date', today).neq('status', 'running').order('start_date').limit(6),
    sb.from('meets').select('*').in('status', ['approved', 'locked']).order('start_date', { ascending: false }).limit(6),
  ]);
  return (
    <main className="page">
      <section className="hero">
        <span className="eyebrow">Norsk livredning</span>
        <h1>Stevner live, og én nasjonal rangering</h1>
        <p className="muted">
          Følg heat og resultater i basseng og på strand mens det skjer. Godkjente resultater går rett inn i
          ranglistene.
        </p>
        <div className="row">
          <Link href="/rangering" className="btn primary">Se ranglistene</Link>
          <Link href="/stevner" className="btn">Alle stevner</Link>
        </div>
      </section>

      {!!live?.length && (
        <section className="card">
          <h2 className="row"><span className="live-dot" /> Pågår nå</h2>
          <div className="grid cols-3">{(live as Meet[]).map((m) => <MeetCard key={m.id} meet={m} />)}</div>
        </section>
      )}

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <section className="card">
          <h2>Kommende stevner</h2>
          {upcoming?.length ? <div className="stack">{(upcoming as Meet[]).map((m) => <MeetCard key={m.id} meet={m} />)}</div>
            : <p className="empty">Ingen stevner er satt opp ennå.</p>}
        </section>
        <section className="card">
          <h2>Siste resultater</h2>
          {recent?.length ? <div className="stack">{(recent as Meet[]).map((m) => <MeetCard key={m.id} meet={m} />)}</div>
            : <p className="empty">Ingen resultater ennå.</p>}
        </section>
      </div>

      <section style={{ marginTop: 24 }}>
        <div className="row between"><h2>Fra feeden</h2><Link href="/feed">Hele feeden →</Link></div>
        <FeedList limit={3} compact />
      </section>
    </main>
  );
}
