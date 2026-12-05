import Link from 'next/link';
import { requireViewer } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { MeetCard } from '@/components/MeetCard';
import { NewMeetForm } from './NewMeetForm';
import type { Meet } from '@/lib/types';

export const metadata = { title: 'Arrangør' };
export const dynamic = 'force-dynamic';

export default async function Organizer() {
  const viewer = await requireViewer('/arrangor');
  const sb = await supabaseServer();
  const ids = [...new Set(viewer.meetRoles.map((r) => r.meet_id))];
  const adminClubs = viewer.clubs.filter((c) => c.role === 'club_admin').map((c) => c.club_id);
  const ors = [ids.length && `id.in.(${ids.join(',')})`, adminClubs.length && `organizer_club_id.in.(${adminClubs.join(',')})`].filter(Boolean);
  const { data } = viewer.isAdmin ? await sb.from('meets').select('*').order('start_date', { ascending: false }).limit(50)
    : ors.length ? await sb.from('meets').select('*').or(ors.join(',')).order('start_date', { ascending: false }) : { data: [] };
  let clubs = viewer.clubs.filter((c) => c.role === 'club_admin').map((c) => ({ id: c.club_id, name: c.name }));
  if (viewer.isAdmin) clubs = ((await sb.from('clubs').select('id, name').order('name')).data ?? []) as any;
  const { data: cups } = await sb.from('cups').select('id, name, season').order('season', { ascending: false });
  return (
    <main className="page">
      <span className="eyebrow">Arrangør og funksjonær</span>
      <h1>Mine stevner</h1>
      <div className="grid cols-3">{((data ?? []) as Meet[]).map((m) => (
        <div key={m.id} className="stack"><MeetCard meet={m} />
          <div className="row"><Link className="btn small" href={`/arrangor/${m.id}`}>Oppsett</Link><Link className="btn small" href={`/sekretariat/${m.id}`}>Sekretariat</Link><Link className="btn small" href={`/marshal/${m.id}`}>Marshal</Link></div>
        </div>))}</div>
      {!data?.length && <p className="empty">Du er ikke funksjonær på noen stevner ennå.</p>}
      {clubs.length > 0 && <section className="card" style={{ marginTop: 24 }}><h2>Opprett stevne</h2><NewMeetForm clubs={clubs} cups={cups ?? []} /></section>}
    </main>
  );
}
