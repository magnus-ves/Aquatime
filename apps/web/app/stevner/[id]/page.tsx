import Link from 'next/link';
import { notFound } from 'next/navigation';
import { COURSE, MEET_KIND, formatOre } from '@livredning/core';
import { supabaseServer } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { dateNo, dateRange } from '@/lib/format';
import { statusBadge } from '@/components/MeetCard';
import { LiveMeet } from '@/components/live/LiveMeet';
import { FeedList } from '@/components/feed/FeedList';
import { Icon } from '@/components/Icon';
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

  const header = (
    <>
      <div className="top">
        <div style={{ minWidth: 0, flex: '1 1 420px' }}>
          <span className="eyebrow">{MEET_KIND[m.kind]} · {COURSE[m.course] ?? m.course}</span>
          <h1>{m.name}</h1>
          <div className="meta">
            <span><Icon name="calendar" />{dateRange(m.start_date, m.end_date)}</span>
            {(m.venue || m.city) && <span><Icon name="pin" />{[m.venue, m.city].filter(Boolean).join(', ')}</span>}
            {m.clubs?.name && <span><Icon name="users" />{m.clubs.name}</span>}
            {m.cups?.name && <span><Icon name="trophy" />{m.cups.name}</span>}
          </div>
          <div className="row">
            {statusBadge(m.status)}
            {m.status === 'entries_open' && m.entry_deadline && <span className="badge">Frist {dateNo(m.entry_deadline, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
            {m.entry_fee_ore > 0 && <span className="badge">Startkontingent {formatOre(m.entry_fee_ore)}</span>}
            {m.is_demo && <span className="badge yellow">Demo</span>}
          </div>
        </div>
        <div className="actions no-print">
          <Link className="btn outline-light" href={`/stevner/${id}/storskjerm`} target="_blank"><Icon name="screen" />Storskjerm</Link>
          <Link className="btn outline-light" href={`/stevner/${id}/grafikk`} target="_blank"><Icon name="broadcast" />Grafikk</Link>
          {m.status === 'entries_open' && viewer?.clubs.length ? <Link className="btn foam" href={`/lagleder/pamelding/${id}`}>Meld på</Link> : null}
          {(isOrganizer || roles.length > 0) && <Link className="btn foam" href={`/arrangor/${id}`}><Icon name="settings" />Administrer</Link>}
        </div>
      </div>
    </>
  );
  const feed = (
    <section className="section">
      <div className="section-head"><h2>Stevnefeed</h2></div>
      <FeedList meetId={id} limit={10} />
    </section>
  );

  if (meetEvents.length === 0) {
    return (
      <>
        <div className="meet-hero"><div className="meet-hero-inner" style={{ paddingBottom: 40 }}>{header}</div></div>
        <main className="page"><p className="empty">Programmet er ikke satt opp ennå.</p>{feed}</main>
      </>
    );
  }
  return (
    <LiveMeet meet={m} meetEvents={meetEvents} initialHeats={(hs ?? []) as Heat[]} follows={follows} loggedIn={!!viewer} header={header}>
      {feed}
    </LiveMeet>
  );
}
