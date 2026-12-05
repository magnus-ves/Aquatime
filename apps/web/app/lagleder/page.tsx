import Link from 'next/link';
import { requireViewer } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dateNo } from '@/lib/format';
import { ClubAthletes } from './ClubAthletes';
import { ClubMembers } from './ClubMembers';

export const metadata = { title: 'Lagleder' };
export const dynamic = 'force-dynamic';

export default async function TeamLeader({ searchParams }: { searchParams: Promise<{ klubb?: string }> }) {
  const viewer = await requireViewer('/lagleder');
  const sp = await searchParams;
  const sb = await supabaseServer();
  let clubs = viewer.clubs;
  if (viewer.isAdmin && !clubs.length) {
    const { data } = await sb.from('clubs').select('id, name').order('name');
    clubs = (data ?? []).map((c) => ({ club_id: c.id, name: c.name, role: 'club_admin' as const }));
  }
  if (!clubs.length) return <main className="page narrow"><h1>Lagleder</h1><p className="empty">Du er ikke lagleder i noen klubb. Klubbadmin eller NLS kan legge deg til.</p></main>;
  const club = clubs.find((c) => c.club_id === sp.klubb) ?? clubs[0];
  const [{ data: athletes }, { data: openMeets }, { data: members }] = await Promise.all([
    sb.from('athletes').select('*').eq('club_id', club.club_id).order('last_name'),
    sb.from('meets').select('id, name, start_date, entry_deadline, status').eq('status', 'entries_open').order('start_date'),
    sb.rpc('club_member_list', { p_club: club.club_id }),
  ]);
  return (
    <main className="page">
      <span className="eyebrow">Lagleder</span>
      <h1>{club.name}</h1>
      {clubs.length > 1 && <div className="tabs">{clubs.map((c) => <Link key={c.club_id} href={`/lagleder?klubb=${c.club_id}`} className={c.club_id === club.club_id ? 'active' : ''}>{c.name}</Link>)}</div>}
      <section className="card">
        <h2>Åpen påmelding</h2>
        {openMeets?.length ? <ul className="list">{openMeets.map((m) => (
          <li key={m.id} className="row between">
            <span><b>{m.name}</b> <span className="tiny">{dateNo(m.start_date)}{m.entry_deadline ? ` · frist ${dateNo(m.entry_deadline, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</span></span>
            <Link className="btn primary small" href={`/lagleder/pamelding/${m.id}?klubb=${club.club_id}`}>Meld på</Link>
          </li>))}</ul> : <p className="tiny">Ingen stevner har åpen påmelding nå.</p>}
      </section>
      <ClubAthletes clubId={club.club_id} athletes={athletes ?? []} />
      <ClubMembers clubId={club.club_id} members={(members ?? []) as any[]} canEdit={club.role === 'club_admin' || viewer.isAdmin} />
    </main>
  );
}
