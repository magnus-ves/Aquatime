'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { Heat, PublicResult } from '@/lib/types';
import { fetchHeats, fetchLanes, fetchResults, fetchSnapshot, type LaneRow, type LiveSnapshot } from './liveData';

export type { LaneRow } from './liveData';

/**
 * Live-data for et stevne.
 * - Starter med øyeblikksbildet fra serveren, så siden vises ferdig uten ekstra rundturer.
 * - Ved endring henter den bare øvelsen som ble endret, ikke hele stevnet.
 * - Hendelser som kommer tett, slås sammen (250 ms).
 * - Faller tilbake til jevn henting bare når sanntid er nede, og hviler når fanen er skjult.
 */
export function useMeetLive(meetId: string, initialHeats: Heat[], meetEventIds: string[], initial?: LiveSnapshot) {
  const sb = supabaseBrowser();
  const [heats, setHeats] = useState<Heat[]>(initial?.heats ?? initialHeats);
  const [results, setResults] = useState<PublicResult[]>(initial?.results ?? []);
  const [lanes, setLanes] = useState<LaneRow[]>(initial?.lanes ?? []);
  const [connected, setConnected] = useState(false);
  const idsKey = meetEventIds.join(',');
  const heatIdsRef = useRef<string>('');

  async function loadAll() {
    const s = await fetchSnapshot(sb, meetId, meetEventIds);
    heatIdsRef.current = s.heats.map((h) => h.id).sort().join(',');
    setHeats(s.heats); setResults(s.results); setLanes(s.lanes);
  }

  /** Henter bare det som endret seg for én øvelse. */
  async function loadEvent(meetEventId: string | null) {
    if (!meetEventId) return loadAll();
    const [hs, rs] = await Promise.all([fetchHeats(sb, [meetEventId]), fetchResults(sb, meetId, meetEventId)]);
    setHeats((prev) => {
      const next = [...prev.filter((h) => h.meet_event_id !== meetEventId), ...hs];
      const key = next.map((h) => h.id).sort().join(',');
      if (key !== heatIdsRef.current) {
        // Nye eller slettede heat: startlistene må hentes på nytt for denne øvelsen.
        heatIdsRef.current = key;
        fetchLanes(sb, hs.map((h) => h.id)).then((ls) =>
          setLanes((p) => [...p.filter((l) => !hs.some((h) => h.id === l.heat_id) && next.some((h) => h.id === l.heat_id)), ...ls]));
      }
      return next;
    });
    setResults((prev) => [...prev.filter((r) => r.meet_event_id !== meetEventId), ...rs]);
  }

  useEffect(() => {
    if (!initial) loadAll();
    else heatIdsRef.current = initial.heats.map((h) => h.id).sort().join(',');

    const pending = new Set<string | null>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      const evs = [...pending]; pending.clear();
      if (evs.includes(null) || evs.length > 3) loadAll(); else evs.forEach((e) => loadEvent(e));
    };
    const queue = (meetEventId: string | null) => {
      pending.add(meetEventId);
      if (!timer) timer = setTimeout(flush, 250);
    };

    let isConnected = false;
    const ch = sb
      .channel(`meet-${meetId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_updates', filter: `meet_id=eq.${meetId}` },
        (p: any) => queue(p.new?.meet_event_id ?? null))
      .subscribe((s) => {
        const was = isConnected;
        isConnected = s === 'SUBSCRIBED';
        setConnected(isConnected);
        if (isConnected && !was && initial) queue(null); // fang opp det som skjedde mens vi koblet til
      });

    // Reserve når sanntid er nede: hent hvert 15. sekund, men bare når fanen er synlig.
    const poll = setInterval(() => { if (!isConnected && document.visibilityState === 'visible') queue(null); }, 15000);
    const onVisible = () => { if (document.visibilityState === 'visible') queue(null); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      sb.removeChannel(ch); clearInterval(poll); if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetId, idsKey]);

  const byHeat = useMemo(() => {
    const m = new Map<string, LaneRow[]>();
    for (const l of lanes) { if (!m.has(l.heat_id)) m.set(l.heat_id, []); m.get(l.heat_id)!.push(l); }
    for (const v of m.values()) v.sort((a, b) => a.lane - b.lane);
    return m;
  }, [lanes]);
  const resultByEntry = useMemo(() => new Map(results.filter((r) => r.entry_id).map((r) => [r.entry_id!, r])), [results]);

  return { heats, results, lanes, byHeat, resultByEntry, connected, reload: loadAll };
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
