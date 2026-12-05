import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireViewer } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { statusBadge } from '@/components/MeetCard';
import { OrganizerMeet } from './OrganizerMeet';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Stevneoppsett' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireViewer(`/arrangor/${id}`);
  const sb = await supabaseServer();
  const [{ data: meet }, { data: isOrg }, { data: isOff }] = await Promise.all([
    sb.from('meets').select('*').eq('id', id).maybeSingle(),
    sb.rpc('has_meet_role', { p_meet: id, p_roles: ['organizer'] }),
    sb.rpc('is_meet_official', { p_meet: id }),
  ]);
  if (!meet) notFound();
  if (!isOff) return <main className="page narrow"><p className="alert error">Du er ikke funksjonær på dette stevnet.</p></main>;
  return (
    <main className="page">
      <div className="row between">
        <div><span className="eyebrow">Stevneoppsett</span><h1>{meet.name}</h1><div className="row">{statusBadge(meet.status)}</div></div>
        <div className="row"><Link className="btn" href={`/stevner/${id}`}>Offentlig side</Link><Link className="btn dark" href={`/sekretariat/${id}`}>Sekretariat</Link><Link className="btn" href={`/marshal/${id}`}>Marshal</Link></div>
      </div>
      <hr />
      <OrganizerMeet meetId={id} isOrganizer={!!isOrg} />
    </main>
  );
}
