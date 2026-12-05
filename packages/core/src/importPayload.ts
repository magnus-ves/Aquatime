// Gjør Lenex- og CSV-data om til nyttelasten import_meet_data i databasen forventer.

import type { LenexDoc, LxMeet } from './lenex.js';
import { LENEX_TO_ROUND, lenexStatusToCode } from './lenex.js';
import type { CsvResultRow } from './csv.js';
import { matchEvent, matchLenexSwimstyle, type EventDef } from './events.js';

export interface ImportPayload {
  source: 'lenex' | 'csv';
  clubs: { key: string; name: string; code?: string }[];
  athletes: { key: string; club_key?: string; first_name: string; last_name: string; birth_year: number | null; gender: 'F' | 'M' | null; license?: string }[];
  events: { key: string; event_code: string; gender: 'F' | 'M' | 'X'; round: string; number?: number; age_min?: number; age_max?: number }[];
  teams: { key: string; club_key: string; name: string; gender: 'F' | 'M' | 'X' }[];
  entries: { event_key: string; athlete_key?: string; team_key?: string; entry_time_cs: number | null }[];
  results: { event_key: string; athlete_key?: string; team_key?: string; time_cs: number | null; code: string; place?: number | null; judge_points?: number | null; lane?: number; splits?: { distance: number; time_cs: number | null }[] }[];
  unmatched: string[];
}

export function lenexToPayload(meet: LxMeet, events: EventDef[], opts: { entries?: boolean; results?: boolean } = { entries: true, results: true }): ImportPayload {
  const p: ImportPayload = { source: 'lenex', clubs: [], athletes: [], events: [], teams: [], entries: [], results: [], unmatched: [] };
  for (const s of meet.sessions) {
    for (const e of s.events) {
      const ev = matchLenexSwimstyle(events, e.swimstyle);
      if (!ev) { p.unmatched.push(`Øvelse ${e.number}: ${e.swimstyle.name ?? e.swimstyle.code ?? `${e.swimstyle.relayCount}x${e.swimstyle.distance}`}`); continue; }
      const ag = e.ageGroups.length === 1 ? e.ageGroups[0] : undefined;
      p.events.push({
        key: e.eventId, event_code: ev.code, gender: e.gender === 'F' || e.gender === 'M' ? e.gender : 'X',
        round: LENEX_TO_ROUND[e.round] ?? 'timed_final', number: e.number,
        age_min: ag && ag.ageMin >= 0 ? ag.ageMin : undefined, age_max: ag ? ag.ageMax : undefined,
      });
    }
  }
  const known = new Set(p.events.map((e) => e.key));
  meet.clubs.forEach((c, ci) => {
    const ck = `c${ci}`;
    p.clubs.push({ key: ck, name: c.name, code: c.code });
    for (const a of c.athletes) {
      const ak = `a${ci}_${a.athleteId}`;
      p.athletes.push({
        key: ak, club_key: ck, first_name: a.firstName, last_name: a.lastName,
        birth_year: a.birthDate ? Number(a.birthDate.slice(0, 4)) : null, gender: a.gender, license: a.license,
      });
      if (opts.entries) for (const en of a.entries) if (known.has(en.eventId)) p.entries.push({ event_key: en.eventId, athlete_key: ak, entry_time_cs: en.entryTimeCs });
      if (opts.results) for (const r of a.results) if (known.has(r.eventId)) p.results.push({
        event_key: r.eventId, athlete_key: ak, time_cs: r.timeCs, code: lenexStatusToCode(r.status), lane: r.lane, place: r.place ?? null,
        splits: r.splits.map((s) => ({ distance: s.distance, time_cs: s.timeCs })),
      });
    }
    c.relays.forEach((r, ri) => {
      const tk = `t${ci}_${ri}`;
      p.teams.push({ key: tk, club_key: ck, name: r.name ?? `${c.shortName ?? c.name} ${r.number}`, gender: r.gender });
      if (opts.entries) for (const en of r.entries) if (known.has(en.eventId)) p.entries.push({ event_key: en.eventId, team_key: tk, entry_time_cs: en.entryTimeCs });
      if (opts.results) for (const res of r.results) if (known.has(res.eventId)) p.results.push({
        event_key: res.eventId, team_key: tk, time_cs: res.timeCs, code: lenexStatusToCode(res.status), lane: res.lane, place: res.place ?? null,
        splits: res.splits.map((s) => ({ distance: s.distance, time_cs: s.timeCs })),
      });
    });
  });
  return p;
}

export function lenexDocToPayload(doc: LenexDoc, events: EventDef[], opts?: { entries?: boolean; results?: boolean }): ImportPayload {
  if (!doc.meets.length) throw new Error('Filen har ingen stevner');
  return lenexToPayload(doc.meets[0], events, opts);
}

/** CSV-rader (ett stevne) → nyttelast. */
export function csvToPayload(rows: CsvResultRow[], events: EventDef[]): ImportPayload {
  const p: ImportPayload = { source: 'csv', clubs: [], athletes: [], events: [], teams: [], entries: [], results: [], unmatched: [] };
  const clubKeys = new Map<string, string>();
  const athKeys = new Map<string, string>();
  const evKeys = new Map<string, string>();
  for (const r of rows) {
    const ev = matchEvent(events, r.event);
    if (!ev) { if (!p.unmatched.includes(r.event)) p.unmatched.push(r.event); continue; }
    let ck: string | undefined;
    if (r.club) {
      ck = clubKeys.get(r.club.toLowerCase());
      if (!ck) { ck = `c${clubKeys.size}`; clubKeys.set(r.club.toLowerCase(), ck); p.clubs.push({ key: ck, name: r.club }); }
    }
    const aid = `${r.firstName}|${r.lastName}|${r.birthYear}|${r.club}`.toLowerCase();
    let ak = athKeys.get(aid);
    if (!ak) {
      ak = `a${athKeys.size}`; athKeys.set(aid, ak);
      p.athletes.push({ key: ak, club_key: ck, first_name: r.firstName, last_name: r.lastName, birth_year: r.birthYear, gender: r.gender });
    }
    const g = r.gender ?? 'X';
    const eid = `${ev.code}|${g}`;
    let ek = evKeys.get(eid);
    if (!ek) { ek = `e${evKeys.size}`; evKeys.set(eid, ek); p.events.push({ key: ek, event_code: ev.code, gender: g, round: 'timed_final' }); }
    p.results.push({ event_key: ek, athlete_key: ak, time_cs: r.timeCs, code: r.code, place: r.place });
  }
  return p;
}

/** Del CSV-rader per stevne (stevne + dato). */
export function groupCsvByMeet(rows: CsvResultRow[]): { meet: string; date: string; city?: string; course?: string; rows: CsvResultRow[] }[] {
  const m = new Map<string, { meet: string; date: string; city?: string; course?: string; rows: CsvResultRow[] }>();
  for (const r of rows) {
    const k = `${r.meet ?? 'Ukjent stevne'}|${r.date ?? ''}`;
    if (!m.has(k)) m.set(k, { meet: r.meet ?? 'Ukjent stevne', date: r.date ?? '', city: r.city, course: r.course, rows: [] });
    m.get(k)!.rows.push(r);
  }
  return [...m.values()];
}
