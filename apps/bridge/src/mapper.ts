import type { MeetRows } from '@livredning/core';
import type { TimedRow } from './results.js';

export interface ResultUpsert {
  meet_event_id: string; heat_id: string; entry_id: string; lane: number; time_cs: number | null;
  place: number | null; code: string; splits: { distance: number; time_cs: number | null }[]; source: 'quantum';
}

/** Kobler øvelse/heat/bane fra tidtakingen til påmeldingene i stevnet. */
export function mapRows(meet: MeetRows, rows: TimedRow[]): { mapped: ResultUpsert[]; unknown: string[] } {
  const meByNumber = new Map(meet.meetEvents.map((m) => [m.number as number, m]));
  const heatByKey = new Map(meet.heats.map((h) => [`${h.meet_event_id}|${h.number}`, h]));
  const entryByLane = new Map(meet.lanes.map((l) => [`${l.heat_id}|${l.lane}`, l.entry_id as string]));
  const mapped: ResultUpsert[] = [];
  const unknown: string[] = [];
  for (const r of rows) {
    const me = meByNumber.get(r.eventNumber);
    const heat = me && heatByKey.get(`${me.id}|${r.heatNumber}`);
    const entryId = heat && entryByLane.get(`${heat.id}|${r.lane}`);
    if (!me || !heat || !entryId) { unknown.push(`øvelse ${r.eventNumber} heat ${r.heatNumber} bane ${r.lane}`); continue; }
    mapped.push({
      meet_event_id: me.id, heat_id: heat.id, entry_id: entryId, lane: r.lane, time_cs: r.code === 'DNS' ? null : r.timeCs,
      place: r.place ?? null, code: r.code, splits: r.splits, source: 'quantum',
    });
  }
  return { mapped, unknown };
}
