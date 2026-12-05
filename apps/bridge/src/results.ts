// Tolker resultatfiler fra Quantum: Lenex (.lef/.lxf) eller enkel CSV.
import { lenexStatusToCode, parseLenex, parseTime, splitCsv, type LenexDoc } from '@livredning/core';

export type Code = 'OK' | 'DQ' | 'DNS' | 'DNF';
export interface TimedRow {
  eventNumber: number;
  heatNumber: number;
  lane: number;
  timeCs: number | null;
  code: Code;
  place?: number | null;
  splits: { distance: number; time_cs: number | null }[];
}

/** Resultater fra en Lenex-fil. Øvelse og heat finnes via event-/heat-id i filen, banen står på resultatet. */
export function rowsFromLenex(doc: LenexDoc): TimedRow[] {
  const out: TimedRow[] = [];
  for (const meet of doc.meets) {
    const evById = new Map<string, { number: number; heats: Map<string, number> }>();
    for (const s of meet.sessions) for (const e of s.events) evById.set(e.eventId, { number: e.number, heats: new Map(e.heats.map((h) => [h.heatId, h.number])) });
    const all = meet.clubs.flatMap((c) => [...c.athletes.flatMap((a) => a.results), ...c.relays.flatMap((r) => r.results)]);
    for (const r of all) {
      const ev = evById.get(r.eventId);
      if (!ev || r.lane == null) continue;
      const heatNumber = r.heatId ? ev.heats.get(r.heatId) ?? heatFromId(r.heatId, ev.number) : 1;
      if (heatNumber == null) continue;
      out.push({
        eventNumber: ev.number, heatNumber, lane: r.lane, timeCs: r.timeCs, code: lenexStatusToCode(r.status), place: r.place ?? null,
        splits: r.splits.map((s) => ({ distance: s.distance, time_cs: s.timeCs })),
      });
    }
  }
  return out;
}

/** Våre egne heat-id-er er «øvelsesnummer + heatnummer med tre sifre» (f.eks. 12003). */
function heatFromId(heatId: string, eventNumber: number): number | null {
  const p = String(eventNumber);
  return heatId.startsWith(p) && heatId.length === p.length + 3 ? Number(heatId.slice(p.length)) : null;
}

/**
 * Enkel CSV (semikolon eller komma): øvelse;heat;bane;tid;status;mellomtid1;mellomtid2 …
 * Første linje kan være overskrift. Status: tom/OK, DSQ, DNS, DNF.
 */
export function rowsFromCsv(text: string, splitDistance = 50): TimedRow[] {
  const out: TimedRow[] = [];
  for (const cols of splitCsv(text)) {
    const [ev, heat, lane, time, status, ...splits] = cols.map((c) => c.trim());
    if (!/^\d+$/.test(ev ?? '') || !/^\d+$/.test(heat ?? '') || !/^\d+$/.test(lane ?? '')) continue;
    const st = (status ?? '').toUpperCase();
    const code: Code = st === 'DSQ' || st === 'DQ' ? 'DQ' : st === 'DNS' ? 'DNS' : st === 'DNF' ? 'DNF' : 'OK';
    out.push({
      eventNumber: Number(ev), heatNumber: Number(heat), lane: Number(lane), timeCs: parseTime(time), code,
      splits: splits.filter(Boolean).map((s, i) => ({ distance: splitDistance * (i + 1), time_cs: parseTime(s) })),
    });
  }
  return out;
}

export function parseResultFile(name: string, bytes: Uint8Array, toXml: (b: Uint8Array) => string): TimedRow[] {
  if (/\.(lef|lxf|xml)$/i.test(name)) return rowsFromLenex(parseLenex(toXml(bytes)));
  if (/\.(csv|txt)$/i.test(name)) return rowsFromCsv(new TextDecoder('utf-8').decode(bytes));
  return [];
}
