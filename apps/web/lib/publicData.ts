import { unstable_cache } from 'next/cache';
import { supabasePublic } from './supabase/public';
import { fetchSnapshot } from '@/components/live/liveData';

/**
 * Offentlige data mellomlagres på serveren (og i Vercels datacache), så de fleste sidevisninger
 * ikke trenger å spørre databasen i det hele tatt. Live-tall oppdateres uansett i nettleseren via sanntid.
 */
const sb = () => supabasePublic();

export const getCatalog = unstable_cache(async () => {
  const [{ data: events }, { data: classes }, { data: clubs }] = await Promise.all([
    sb().from('events').select('*').eq('active', true).order('sort_order'),
    sb().from('age_classes').select('*').eq('ranked', true).order('sort_order'),
    sb().from('clubs').select('id, name').order('name'),
  ]);
  return { events: events ?? [], classes: classes ?? [], clubs: clubs ?? [] };
}, ['catalog'], { revalidate: 3600, tags: ['catalog'] });

export const getHomeMeets = unstable_cache(async (today: string) => {
  const [{ data: live }, { data: upcoming }, { data: recent }] = await Promise.all([
    sb().from('meets').select('*').eq('status', 'running').order('start_date'),
    sb().from('meets').select('*').gte('start_date', today).neq('status', 'running').neq('status', 'draft').order('start_date').limit(4),
    sb().from('meets').select('*').in('status', ['approved', 'locked']).order('start_date', { ascending: false }).limit(4),
  ]);
  return { live: live ?? [], upcoming: upcoming ?? [], recent: recent ?? [] };
}, ['home-meets'], { revalidate: 20, tags: ['meets'] });

export const getMeetsForYear = unstable_cache(async (year: number, kind: string) => {
  let q = sb().from('meets').select('*').gte('start_date', `${year}-01-01`).lte('start_date', `${year}-12-31`).order('start_date');
  if (kind) q = q.eq('kind', kind);
  const { data } = await q;
  return data ?? [];
}, ['meets-year'], { revalidate: 60, tags: ['meets'] });

/** Stevne med program. Kladder er ikke offentlige og hentes da med brukerens egen tilgang. */
export const getPublicMeet = unstable_cache(async (id: string) => {
  const [{ data: meet }, { data: mes }] = await Promise.all([
    sb().from('meets').select('*, clubs:organizer_club_id(name), cups(name)').eq('id', id).maybeSingle(),
    sb().from('meet_events').select('*, events(*), age_classes(*)').eq('meet_id', id).order('number'),
  ]);
  return { meet, meetEvents: mes ?? [] };
}, ['meet'], { revalidate: 30, tags: ['meets'] });

/** Øyeblikksbilde av heat, startlister og resultater for første visning. Nettleseren holder det ferskt etterpå. */
export const getLiveSnapshot = unstable_cache(
  (meetId: string, meetEventIds: string[]) => fetchSnapshot(sb(), meetId, meetEventIds),
  ['live-snapshot'], { revalidate: 5 });

export const getRanking = unstable_cache(async (fn: string, args: Record<string, unknown>) => {
  const { data, error } = await sb().rpc(fn, args);
  return { data: data ?? [], error: error?.message ?? null };
}, ['ranking'], { revalidate: 120, tags: ['rankings'] });
