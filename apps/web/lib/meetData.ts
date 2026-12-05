// Henter alt om et stevne for funksjonærer (sekretariat, eksport, seeding).
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildLenex, meetToLenex } from '@livredning/core';

export async function loadMeetFull(sb: SupabaseClient, meetId: string) {
  const [{ data: meet }, { data: mes }] = await Promise.all([
    sb.from('meets').select('*').eq('id', meetId).single(),
    sb.from('meet_events').select('*, events(*), age_classes(*)').eq('meet_id', meetId).order('number'),
  ]);
  const meIds = (mes ?? []).map((m: any) => m.id);
  const none = ['00000000-0000-0000-0000-000000000000'];
  const [{ data: heats }, { data: entries }, { data: results }, { data: teams }] = await Promise.all([
    sb.from('heats').select('*').in('meet_event_id', meIds.length ? meIds : none).order('number'),
    sb.from('entries').select('*').in('meet_event_id', meIds.length ? meIds : none),
    sb.from('results').select('*').eq('meet_id', meetId),
    sb.from('teams').select('*').eq('meet_id', meetId),
  ]);
  const heatIds = (heats ?? []).map((h: any) => h.id);
  const athleteIds = [...new Set([...(entries ?? []), ...(results ?? [])].map((e: any) => e.athlete_id).filter(Boolean))];
  const teamIds = (teams ?? []).map((t: any) => t.id);
  const clubIds = [...new Set([...(entries ?? []).map((e: any) => e.club_id), ...(teams ?? []).map((t: any) => t.club_id)].filter(Boolean))];
  const [{ data: lanes }, { data: athletes }, { data: clubs }, { data: members }] = await Promise.all([
    sb.from('heat_lanes').select('*').in('heat_id', heatIds.length ? heatIds : none),
    sb.from('athletes').select('*').in('id', athleteIds.length ? athleteIds : none),
    sb.from('clubs').select('*').in('id', clubIds.length ? clubIds : none),
    sb.from('team_members').select('*').in('team_id', teamIds.length ? teamIds : none),
  ]);
  return {
    meet: meet as any, meetEvents: (mes ?? []) as any[], heats: (heats ?? []) as any[], entries: (entries ?? []) as any[],
    results: (results ?? []) as any[], teams: (teams ?? []) as any[], lanes: (lanes ?? []) as any[],
    athletes: (athletes ?? []) as any[], clubs: (clubs ?? []) as any[], members: (members ?? []) as any[],
  };
}
export type MeetFull = Awaited<ReturnType<typeof loadMeetFull>>;

export function download(name: string, data: BlobPart, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export { buildLenex, meetToLenex };
