// Øvelser: kobling mellom appens koder, Lenex og fritekst fra CSV.

export interface EventDef {
  id?: string;
  code: string;
  name_nb: string;
  name_en: string;
  ils_name: string;
  discipline: 'pool' | 'beach';
  is_team: boolean;
  team_size?: number | null;
  measure: 'time' | 'place' | 'points';
  distance?: number | null;
}

const norm = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/×/g, 'x').replace(/[^a-z0-9]+/g, '');

/** Finn øvelse fra kode, ILS-navn, norsk eller engelsk navn. */
export function matchEvent<T extends EventDef>(events: T[], query: string): T | undefined {
  const q = norm(query);
  if (!q) return undefined;
  return (
    events.find((e) => norm(e.code) === q) ??
    events.find((e) => norm(e.ils_name) === q || norm(e.name_nb) === q || norm(e.name_en) === q) ??
    events.find((e) => q.includes(norm(e.ils_name)) || q.includes(norm(e.name_nb)))
  );
}

/** Lenex SWIMSTYLE → øvelse. Egendefinerte øvelser har code eller name. */
export function matchLenexSwimstyle<T extends EventDef>(
  events: T[],
  s: { distance: number; relayCount: number; stroke: string; code?: string; name?: string },
): T | undefined {
  if (s.code) {
    const byCode = events.find((e) => norm(e.code) === norm(s.code!));
    if (byCode) return byCode;
  }
  if (s.name) {
    const byName = matchEvent(events, s.name);
    if (byName) return byName;
  }
  const team = s.relayCount > 1;
  const candidates = events.filter((e) => e.discipline === 'pool' && e.is_team === team && e.distance === (team ? s.distance * s.relayCount : s.distance));
  return candidates.length === 1 ? candidates[0] : undefined;
}

/** Øvelse → Lenex SWIMSTYLE. */
export function eventToSwimstyle(e: EventDef): { distance: number; relayCount: number; stroke: string; code: string; name: string } {
  const relayCount = e.is_team ? e.team_size ?? 4 : 1;
  const total = e.distance ?? 0;
  return {
    distance: e.is_team && total ? Math.round(total / relayCount) : total,
    relayCount,
    stroke: 'UNKNOWN',
    code: e.code,
    name: e.ils_name,
  };
}
