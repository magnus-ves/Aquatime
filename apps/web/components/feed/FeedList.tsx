import { supabaseServer } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { unstable_cache } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabasePublic } from '@/lib/supabase/public';
import { PostCard, type PostData } from './PostCard';

type FeedOpts = { limit: number; meetId?: string; clubId?: string; clubIds?: string[]; following?: string };
type FeedResult = { posts: PostData[] } | { error: string } | { empty: string };

async function loadFeed(sb: SupabaseClient, { limit, meetId, clubId, clubIds, following }: FeedOpts): Promise<FeedResult> {
  let q = sb.from('posts')
    .select('*, post_images(id, storage_path, sort_order, photo_tags(athlete_id)), reactions(kind, user_id), comments(count)')
    .order('created_at', { ascending: false }).limit(limit);
  if (meetId) q = q.eq('meet_id', meetId);
  if (clubId) q = q.eq('as_club_id', clubId);
  if (clubIds?.length) {
    const { data: ath } = await sb.from('athletes_public').select('id').in('club_id', clubIds);
    const ids = (ath ?? []).map((a) => a.id);
    q = q.or([`as_club_id.in.(${clubIds.join(',')})`, ids.length ? `athlete_id.in.(${ids.join(',')})` : ''].filter(Boolean).join(','));
  }
  if (following) {
    const { data: f } = await sb.from('follows').select('target_type, target_id').eq('user_id', following);
    const by = (t: string) => (f ?? []).filter((x) => x.target_type === t).map((x) => x.target_id);
    const parts = [
      by('athlete').length && `athlete_id.in.(${by('athlete').join(',')})`,
      by('club').length && `as_club_id.in.(${by('club').join(',')})`,
      by('meet').length && `meet_id.in.(${by('meet').join(',')})`,
    ].filter(Boolean);
    if (!parts.length) return { empty: 'Du følger ingen ennå. Følg utøvere, klubber og stevner for å se innleggene deres her.' };
    q = q.or(parts.join(','));
  }
  const { data: posts, error } = await q;
  if (error) return { error: error.message };
  if (!posts?.length) return { empty: 'Ingen innlegg ennå.' };

  const authorIds = [...new Set(posts.map((p) => p.author_id))];
  const resultIds = posts.map((p) => p.result_id).filter(Boolean);
  const athleteIds = [...new Set(posts.flatMap((p) => [p.athlete_id, ...(p.post_images ?? []).flatMap((i: any) => i.photo_tags.map((t: any) => t.athlete_id))]).filter(Boolean))];
  const clubIdsAll = [...new Set(posts.map((p) => p.as_club_id).filter(Boolean))];
  const [{ data: profiles }, { data: results }, { data: athletes }, { data: clubs }] = await Promise.all([
    sb.from('profiles').select('id, display_name').in('id', authorIds),
    resultIds.length ? sb.from('results_public').select('*, meets(name, start_date), meet_events(events(name_nb, measure))').in('id', resultIds) : Promise.resolve({ data: [] as any[] }),
    athleteIds.length ? sb.from('athletes_public').select('id, display_name, birth_year').in('id', athleteIds) : Promise.resolve({ data: [] as any[] }),
    clubIdsAll.length ? sb.from('clubs').select('id, name').in('id', clubIdsAll) : Promise.resolve({ data: [] as any[] }),
  ]);
  const pm = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));
  const rm = new Map((results ?? []).map((r: any) => [r.id, r]));
  const am = new Map((athletes ?? []).map((a: any) => [a.id, a]));
  const cm = new Map((clubs ?? []).map((c: any) => [c.id, c.name]));
  const data: PostData[] = posts.map((p: any) => ({
    id: p.id, body: p.body, created_at: p.created_at, author_id: p.author_id,
    author: p.as_club_id ? cm.get(p.as_club_id) ?? 'Klubb' : pm.get(p.author_id) ?? 'Bruker',
    athlete: p.athlete_id ? am.get(p.athlete_id) ?? null : null,
    result: p.result_id ? rm.get(p.result_id) ?? null : null,
    images: (p.post_images ?? []).sort((a: any, b: any) => a.sort_order - b.sort_order).map((i: any) => ({
      id: i.id, path: i.storage_path, tags: i.photo_tags.map((t: any) => am.get(t.athlete_id)?.display_name).filter(Boolean),
    })),
    reactions: p.reactions ?? [], commentCount: p.comments?.[0]?.count ?? 0,
    comments_enabled: p.comments_enabled, hidden_reason: p.hidden_reason, visibility: p.visibility,
  }));
  return { posts: data };
}

/** Offentlig feed er lik for alle som ikke er logget inn, og mellomlagres i 30 sekunder. */
const publicFeed = unstable_cache((limit: number, meetId?: string, clubId?: string) =>
  loadFeed(supabasePublic(), { limit, meetId, clubId }), ['public-feed'], { revalidate: 30, tags: ['feed'] });

export async function FeedList({ limit = 20, meetId, clubId, clubIds, following, compact }: {
  limit?: number; meetId?: string; clubId?: string; clubIds?: string[]; following?: string; compact?: boolean;
}) {
  const viewer = await getViewer();
  const res = viewer ? await loadFeed(await supabaseServer(), { limit, meetId, clubId, clubIds, following })
    : await publicFeed(limit, meetId, clubId);
  if ('error' in res) return <p className="alert error">{res.error}</p>;
  if ('empty' in res) return <p className="empty">{res.empty}</p>;
  const data = res.posts;
  return <div className={compact ? 'grid cols-3 feed-grid' : ''}>{data.map((p) => <PostCard key={p.id} post={p} viewerId={viewer?.id ?? null} isAdmin={!!viewer?.isAdmin} compact={compact} />)}</div>;
}
