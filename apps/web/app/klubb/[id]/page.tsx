import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { currentSeason } from '@/lib/format';
import { FollowButton } from '@/components/FollowButton';
import { FeedList } from '@/components/feed/FeedList';

export const dynamic = 'force-dynamic';

export default async function Club({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await supabaseServer();
  const viewer = await getViewer();
  const [{ data: club }, { data: athletes }, { data: rank }] = await Promise.all([
    sb.from('clubs').select('*').eq('id', id).maybeSingle(),
    sb.from('athletes_public').select('id, display_name, birth_year, gender').eq('club_id', id).order('display_name'),
    sb.rpc('club_ranking', { p_season: currentSeason(), p_meet: null }),
  ]);
  if (!club) notFound();
  const pos = (rank ?? []).find((r: any) => r.club_id === id);
  const follow = viewer ? (await sb.from('follows').select('target_id').eq('target_type', 'club').eq('target_id', id).maybeSingle()).data : null;
  return (
    <main className="page">
      <div className="row between">
        <div><span className="eyebrow">Klubb{club.krets ? ` · ${club.krets}` : ''}</span><h1>{club.name}</h1>
          {pos && <p className="muted">Nr. {pos.rank} på klubbrangeringen {currentSeason()} med {Number(pos.points)} poeng</p>}</div>
        <FollowButton type="club" id={id} initial={!!follow} loggedIn={!!viewer} />
      </div>
      <div className="grid cols-2">
        <section className="card">
          <h2>Utøvere</h2>
          <ul className="list">{(athletes ?? []).map((a: any) => (
            <li key={a.id} className="row between"><Link href={`/utover/${a.id}`}>{a.display_name}</Link><span className="tiny">{a.birth_year}</span></li>
          ))}</ul>
        </section>
        <section><h2>Feed</h2><FeedList clubId={id} limit={8} /></section>
      </div>
    </main>
  );
}
