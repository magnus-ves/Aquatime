'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { Heat, PublicResult } from '@/lib/types';

export interface LaneRow {
  heat_id: string; lane: number; entry_id: string; athlete_id: string | null; team_id: string | null;
  club_id: string | null; checked_in_at: string | null; name: string; club: string;
}

/** Henter heat, startlister og resultater for et stevne, og oppdaterer når sekretariatet registrerer noe. */
export function useMeetLive(meetId: string, initialHeats: Heat[], meetEventIds: string[]) {
  const sb = supabaseBrowser();
  const [heats, setHeats] = useState<Heat[]>(initialHeats);
  const [results, setResults] = useState<PublicResult[]>([]);
  const [lanes, setLanes] = useState<LaneRow[]>([]);
  const [version, setVersion] = useState(0);
  const [connected, setConnected] = useState(false);

  const load = useCallback(async () => {
    const { data: hs } = await sb.from('heats').select('*').in('meet_event_id', meetEventIds.length ? meetEventIds : ['00000000-0000-0000-0000-000000000000']).order('number');
    const heatList = (hs ?? []) as Heat[];
    setHeats(heatList);
    const [{ data: rs }, { data: ls }] = await Promise.all([
      sb.from('results_public').select('*').eq('meet_id', meetId),
      heatList.length
        ? sb.from('heat_lanes').select('heat_id, lane, entry_id, entries(athlete_id, team_id, club_id, checked_in_at)').in('heat_id', heatList.map((h) => h.id))
        : Promise.resolve({ data: [] as any[] }),
    ]);
    setResults((rs ?? []) as PublicResult[]);
    const raw = (ls ?? []) as any[];
    const athleteIds = [...new Set(raw.map((l) => l.entries?.athlete_id).filter(Boolean))];
    const teamIds = [...new Set(raw.map((l) => l.entries?.team_id).filter(Boolean))];
    const [{ data: aps }, { data: tms }] = await Promise.all([
      athleteIds.length ? sb.from('athletes_public').select('id, display_name, club_name').in('id', athleteIds) : Promise.resolve({ data: [] as any[] }),
      teamIds.length ? sb.from('teams').select('id, name, clubs(name)').in('id', teamIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    const an = new Map((aps ?? []).map((a: any) => [a.id, a]));
    const tn = new Map((tms ?? []).map((t: any) => [t.id, t]));
    setLanes(raw.map((l) => {
      const e = l.entries ?? {};
      const a: any = e.athlete_id ? an.get(e.athlete_id) : null;
      const t: any = e.team_id ? tn.get(e.team_id) : null;
      return {
        heat_id: l.heat_id, lane: l.lane, entry_id: l.entry_id, athlete_id: e.athlete_id, team_id: e.team_id,
        club_id: e.club_id, checked_in_at: e.checked_in_at,
        name: a?.display_name ?? t?.name ?? '—', club: a?.club_name ?? t?.clubs?.name ?? '',
      };
    }));
  }, [sb, meetId, meetEventIds.join(',')]);

  useEffect(() => { load(); }, [load, version]);

  useEffect(() => {
    const ch = sb
      .channel(`meet-${meetId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_updates', filter: `meet_id=eq.${meetId}` }, () => setVersion((v) => v + 1))
      .subscribe((s) => setConnected(s === 'SUBSCRIBED'));
    // Reserve: hent på nytt hvert 20. sekund i tilfelle sanntid faller ut
    const t = setInterval(() => setVersion((v) => v + 1), 20000);
    return () => { sb.removeChannel(ch); clearInterval(t); };
  }, [sb, meetId]);

  const byHeat = useMemo(() => {
    const m = new Map<string, LaneRow[]>();
    for (const l of lanes) { if (!m.has(l.heat_id)) m.set(l.heat_id, []); m.get(l.heat_id)!.push(l); }
    for (const v of m.values()) v.sort((a, b) => a.lane - b.lane);
    return m;
  }, [lanes]);
  const resultByEntry = useMemo(() => new Map(results.filter((r) => r.entry_id).map((r) => [r.entry_id!, r])), [results]);

  return { heats, results, lanes, byHeat, resultByEntry, connected, reload: load };
}

export function currentHeat(heats: Heat[], order: (h: Heat) => number): Heat | undefined {
  const sorted = [...heats].sort((a, b) => order(a) - order(b));
  return (
    sorted.find((h) => h.status === 'running') ??
    sorted.find((h) => h.status === 'marshalling') ??
    [...sorted].reverse().find((h) => h.status === 'finished' || h.status === 'official') ??
    sorted.find((h) => h.status === 'scheduled')
  );
}
