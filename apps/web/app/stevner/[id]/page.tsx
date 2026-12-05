import Link from 'next/link';
import { notFound } from 'next/navigation';
import { COURSE, MEET_KIND, formatOre } from '@livredning/core';
import { supabaseServer } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { dateNo, dateRange } from '@/lib/format';
import { statusBadge } from '@/components/MeetCard';
import { LiveMeet } from '@/components/live/LiveMeet';
import { FeedList } from '@/components/feed/FeedList';
import type { Heat, Meet, MeetEvent } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.from('meets').select('name').eq('id', id).maybeSingle();
  return { title: data?.name ?? 'Stevne' };
}

export default async function MeetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await supabaseServer();
  const [{ data: meet }, { data: mes }, viewer] = await Promise.all([
    sb.from('meets').select('*, clubs:organizer_club_id(name), cups(name)').eq('id', id).maybeSingle(),
    sb.from('meet_events').select('*, events(*), age_classes(*)').eq('meet_id', id).order('number'),
    getViewer(),
  ]);
  if (!meet) notFound();
  const meetEvents = (mes ?? []) as MeetEvent[];
  const { data: hs } = meetEvents.length
    ? await sb.from('heats').select('*').in('meet_event_id', meetEvents.map((m) => m.id)).order('number')
    : { data: [] };
  const m = meet as Meet & { clubs: { name: string } | null; cups: { name: string } | null };
  const roles = viewer?.meetRoles.filter((r) => r.meet_id === id).map((r) => r.role) ?? [];
  const isOrganizer = viewer?.isAdmin || roles.includes('organizer') ||
    !!viewer?.clubs.some((c) => c.club_id === m.organizer_club_id && c.role === 'club_admin');
  let follows: string[] = [];
  if (viewer) {
    const { data } = await sb.from('follows').select('target_id').eq('user_id', viewer.id).eq('target_type', 'athlete');
    follows = (data ?? []).map((f) => f.target_id);
  }

  return (
    <main className="page">
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div>
          <span className="eyebrow">{MEET_KIND[m.kind]} · {COURSE[m.course] ?? m.course}</span>
          <h1>{m.name}</h1>
          <p className="muted">
            {dateRange(m.start_date, m.end_date)} · {[m.venue, m.city].filter(Boolean).join(', ')}
            {m.clubs?.name ? ` · Arrangør: ${m.clubs.name}` : ''}
            {m.cups?.name ? ` · Del av ${m.cups.name}` : ''}
          </p>
          <div className="row">
            {statusBadge(m.status)}
            {m.status === 'entries_open' && m.entry_deadline && <span className="badge">Frist {dateNo(m.entry_deadline, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
            {m.entry_fee_ore > 0 && <span className="badge">Startkontingent {formatOre(m.entry_fee_ore)}</span>}
            {m.is_demo && <span className="badge yellow">Demo</span>}
          </div>
        </div>
        <div className="row no-print">
          <Link className="btn" href={`/stevner/${id}/storskjerm`} target="_blank">Storskjerm</Link>
          <Link className="btn" href={`/stevner/${id}/grafikk`} target="_blank">Strømmegrafikk</Link>
          {m.status === 'entries_open' && viewer?.clubs.length ? <Link className="btn primary" href={`/lagleder/pamelding/${id}`}>Meld på</Link> : null}
          {(isOrganizer || roles.length > 0) && <Link className="btn dark" href={`/arrangor/${id}`}>Administrer</Link>}
        </div>
      </div>
      <hr />
      {meetEvents.length === 0 ? (
        <p className="empty">Programmet er ikke satt opp ennå.</p>
      ) : (
        <LiveMeet meet={m} meetEvents={meetEvents} initialHeats={(hs ?? []) as Heat[]} follows={follows} loggedIn={!!viewer} />
      )}
      <section style={{ marginTop: 24 }}>
        <h2>Stevnefeed</h2>
        <FeedList meetId={id} limit={10} />
      </section>
    </main>
  );
}
