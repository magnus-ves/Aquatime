import type { SupabaseClient } from '@supabase/supabase-js';
import type { MeetRows } from '@livredning/core';

const NONE = ['00000000-0000-0000-0000-000000000000'];
const ids = (xs: string[]) => (xs.length ? xs : NONE);

/** Henter alt broen trenger om stevnet (samme form som web-appens loadMeetFull). */
export async function loadMeet(sb: SupabaseClient, meetId: string): Promise<MeetRows> {
  const { data: meet, error } = await sb.from('meets').select('*').eq('id', meetId).single();
  if (error || !meet) throw new Error(`Fant ikke stevnet ${meetId}: ${error?.message ?? ''}`);
  const { data: mes } = await sb.from('meet_events').select('*, events(*), age_classes(*)').eq('meet_id', meetId).order('number');
  const meIds = (mes ?? []).map((m) => m.id);
  const [{ data: heats }, { data: entries }, { data: results }, { data: teams }] = await Promise.all([
    sb.from('heats').select('*').in('meet_event_id', ids(meIds)).order('number'),
    sb.from('entries').select('*').in('meet_event_id', ids(meIds)),
    sb.from('results').select('*').eq('meet_id', meetId),
    sb.from('teams').select('*').eq('meet_id', meetId),
  ]);
  const athleteIds = [...new Set((entries ?? []).map((e) => e.athlete_id).filter(Boolean))];
  const clubIds = [...new Set([...(entries ?? []), ...(teams ?? [])].map((e) => e.club_id).filter(Boolean))];
  const [{ data: lanes }, { data: athletes }, { data: clubs }, { data: members }] = await Promise.all([
    sb.from('heat_lanes').select('*').in('heat_id', ids((heats ?? []).map((h) => h.id))),
    sb.from('athletes').select('*').in('id', ids(athleteIds)),
    sb.from('clubs').select('*').in('id', ids(clubIds)),
    sb.from('team_members').select('*').in('team_id', ids((teams ?? []).map((t) => t.id))),
  ]);
  return {
    meet, meetEvents: mes ?? [], heats: heats ?? [], entries: entries ?? [], results: results ?? [], teams: teams ?? [],
    lanes: lanes ?? [], athletes: athletes ?? [], clubs: clubs ?? [], members: members ?? [],
  };
}
