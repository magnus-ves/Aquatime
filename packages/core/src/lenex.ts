// Lenex 3.0 – lese og skrive .lef (XML) og .lxf (zippet XML).
// Livredningsøvelser beskrives som egendefinerte øvelser: SWIMSTYLE stroke="UNKNOWN" med code og name.

import { XMLParser } from 'fast-xml-parser';
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import { fromLenexTime, toLenexTime } from './time.js';

export type LxGender = 'M' | 'F' | 'X';
export type LxRound = 'TIM' | 'PRE' | 'SEM' | 'FIN' | 'FHT' | 'SOP' | 'SOS' | 'SOQ';
export type LxStatus = 'DSQ' | 'DNS' | 'DNF' | 'WDR' | 'SICK' | undefined;

export interface LxSplit { distance: number; timeCs: number | null }
export interface LxResult {
  resultId?: string;
  eventId: string;
  timeCs: number | null;
  status?: LxStatus;
  comment?: string;
  heatId?: string;
  lane?: number;
  place?: number;
  points?: number;
  splits: LxSplit[];
  /** stafett: utøvere og etappe */
  positions?: { athleteId: string; number: number }[];
}
export interface LxEntry { eventId: string; entryTimeCs: number | null; heatId?: string; lane?: number }
export interface LxAthlete {
  athleteId: string;
  firstName: string;
  lastName: string;
  birthDate?: string; // YYYY-MM-DD
  gender: 'M' | 'F';
  license?: string;
  entries: LxEntry[];
  results: LxResult[];
}
export interface LxRelay {
  number: number;
  gender: LxGender;
  name?: string;
  entries: LxEntry[];
  results: LxResult[];
}
export interface LxClub {
  name: string;
  shortName?: string;
  code?: string;
  nation?: string;
  athletes: LxAthlete[];
  relays: LxRelay[];
}
export interface LxAgeGroup { ageGroupId: string; ageMin: number; ageMax: number; name?: string }
export interface LxHeat { heatId: string; number: number; daytime?: string }
export interface LxEvent {
  eventId: string;
  number: number;
  gender: LxGender;
  round: LxRound;
  daytime?: string;
  swimstyle: { distance: number; relayCount: number; stroke: string; code?: string; name?: string };
  ageGroups: LxAgeGroup[];
  heats: LxHeat[];
}
export interface LxSession { number: number; date: string; daytime?: string; name?: string; events: LxEvent[] }
export interface LxRecord {
  gender: LxGender;
  ageMin: number;
  ageMax: number;
  course: string;
  swimstyle: LxEvent['swimstyle'];
  timeCs: number;
  athlete?: { firstName: string; lastName: string; club?: string };
  date?: string;
}
export interface LxMeet {
  name: string;
  city?: string;
  nation?: string;
  course?: string; // LCM | SCM | OPEN
  startDate?: string;
  endDate?: string;
  organizer?: string;
  entryDeadline?: string;
  sessions: LxSession[];
  clubs: LxClub[];
}
export interface LenexDoc {
  version: string;
  constructor: { name: string; version?: string };
  meets: LxMeet[];
  recordLists?: { name: string; course: string; gender: LxGender; records: LxRecord[] }[];
}

const ARRAYS = new Set([
  'MEET', 'SESSION', 'EVENT', 'AGEGROUP', 'HEAT', 'CLUB', 'ATHLETE', 'ENTRY', 'RESULT', 'SPLIT',
  'RELAY', 'RELAYPOSITION', 'RECORDLIST', 'RECORD',
]);

function arr<T = any>(x: any): T[] {
  if (x == null) return [];
  return Array.isArray(x) ? x : [x];
}
function num(x: any, d = 0): number {
  const n = Number(x);
  return Number.isFinite(n) ? n : d;
}
function str(x: any): string | undefined {
  return x == null || x === '' ? undefined : String(x);
}

/** Pakker ut .lxf (zip) eller leser .lef (tekst). */
export function lenexBytesToXml(bytes: Uint8Array): string {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = unzipSync(bytes);
    const name = Object.keys(files).find((n) => n.toLowerCase().endsWith('.lef')) ?? Object.keys(files)[0];
    if (!name) throw new Error('Tom .lxf-fil');
    return strFromU8(files[name]);
  }
  return strFromU8(bytes);
}

export function parseLenex(xml: string): LenexDoc {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    parseAttributeValue: false,
    isArray: (name) => ARRAYS.has(name),
  });
  const root = parser.parse(xml);
  const lx = root.LENEX;
  if (!lx) throw new Error('Ikke en Lenex-fil (mangler <LENEX>)');
  const meets: LxMeet[] = arr(lx.MEETS?.MEET).map((m: any) => ({
    name: String(m.name ?? ''),
    city: str(m.city),
    nation: str(m.nation),
    course: str(m.course),
    startDate: str(m.startdate),
    endDate: str(m.stopdate),
    organizer: str(m.organizer),
    entryDeadline: str(m.deadline),
    sessions: arr(m.SESSIONS?.SESSION).map((s: any) => ({
      number: num(s.number, 1),
      date: String(s.date ?? m.startdate ?? ''),
      daytime: str(s.daytime),
      name: str(s.name),
      events: arr(s.EVENTS?.EVENT).map((e: any) => ({
        eventId: String(e.eventid),
        number: num(e.number),
        gender: (str(e.gender) ?? 'X') as LxGender,
        round: (str(e.round) ?? 'TIM') as LxRound,
        daytime: str(e.daytime),
        swimstyle: {
          distance: num(e.SWIMSTYLE?.distance),
          relayCount: num(e.SWIMSTYLE?.relaycount, 1),
          stroke: String(e.SWIMSTYLE?.stroke ?? 'UNKNOWN'),
          code: str(e.SWIMSTYLE?.code),
          name: str(e.SWIMSTYLE?.name),
        },
        ageGroups: arr(e.AGEGROUPS?.AGEGROUP).map((a: any) => ({
          ageGroupId: String(a.agegroupid),
          ageMin: num(a.agemin, -1),
          ageMax: num(a.agemax, -1),
          name: str(a.name),
        })),
        heats: arr(e.HEATS?.HEAT).map((h: any) => ({ heatId: String(h.heatid), number: num(h.number), daytime: str(h.daytime) })),
      })),
    })),
    clubs: arr(m.CLUBS?.CLUB).map((c: any) => ({
      name: String(c.name ?? ''),
      shortName: str(c.shortname),
      code: str(c.code),
      nation: str(c.nation),
      athletes: arr(c.ATHLETES?.ATHLETE).map((a: any) => ({
        athleteId: String(a.athleteid),
        firstName: String(a.firstname ?? ''),
        lastName: String(a.lastname ?? ''),
        birthDate: str(a.birthdate),
        gender: (a.gender === 'F' ? 'F' : 'M') as 'M' | 'F',
        license: str(a.license),
        entries: arr(a.ENTRIES?.ENTRY).map(parseEntry),
        results: arr(a.RESULTS?.RESULT).map(parseResult),
      })),
      relays: arr(c.RELAYS?.RELAY).map((r: any) => ({
        number: num(r.number, 1),
        gender: (str(r.gender) ?? 'X') as LxGender,
        name: str(r.name),
        entries: arr(r.ENTRIES?.ENTRY).map(parseEntry),
        results: arr(r.RESULTS?.RESULT).map(parseResult),
      })),
    })),
  }));
  return {
    version: String(lx.version ?? '3.0'),
    constructor: { name: String(lx.CONSTRUCTOR?.name ?? ''), version: str(lx.CONSTRUCTOR?.version) },
    meets,
  };
}

function parseEntry(e: any): LxEntry {
  return { eventId: String(e.eventid), entryTimeCs: fromLenexTime(str(e.entrytime)), heatId: str(e.heatid), lane: e.lane ? num(e.lane) : undefined };
}
function parseResult(r: any): LxResult {
  return {
    resultId: str(r.resultid),
    eventId: String(r.eventid),
    timeCs: fromLenexTime(str(r.swimtime)),
    status: str(r.status) as LxStatus,
    comment: str(r.comment),
    heatId: str(r.heatid),
    lane: r.lane ? num(r.lane) : undefined,
    place: r.place ? num(r.place) : undefined,
    points: r.points ? num(r.points) : undefined,
    splits: arr(r.SPLITS?.SPLIT).map((s: any) => ({ distance: num(s.distance), timeCs: fromLenexTime(str(s.swimtime)) })),
    positions: arr(r.RELAYPOSITIONS?.RELAYPOSITION).map((p: any) => ({ athleteId: String(p.athleteid), number: num(p.number) })),
  };
}

// ---------------------------------------------------------------- skriving

function esc(v: unknown): string {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function attrs(o: Record<string, unknown>): string {
  return Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');
}
function el(name: string, a: Record<string, unknown>, children: string[] = []): string {
  const c = children.filter(Boolean);
  return c.length ? `<${name}${attrs(a)}>${c.join('')}</${name}>` : `<${name}${attrs(a)} />`;
}
function wrap(name: string, children: string[]): string {
  return children.length ? `<${name}>${children.join('')}</${name}>` : '';
}

function resultXml(r: LxResult): string {
  return el('RESULT', {
    resultid: r.resultId, eventid: r.eventId, swimtime: r.timeCs != null ? toLenexTime(r.timeCs) : undefined,
    status: r.status, comment: r.comment, heatid: r.heatId, lane: r.lane, points: r.points,
  }, [
    wrap('SPLITS', r.splits.filter((s) => s.timeCs != null).map((s) => el('SPLIT', { distance: s.distance, swimtime: toLenexTime(s.timeCs) }))),
    wrap('RELAYPOSITIONS', (r.positions ?? []).map((p) => el('RELAYPOSITION', { athleteid: p.athleteId, number: p.number }))),
  ]);
}
function entryXml(e: LxEntry): string {
  return el('ENTRY', { eventid: e.eventId, entrytime: toLenexTime(e.entryTimeCs), heatid: e.heatId, lane: e.lane });
}

export function buildLenex(doc: LenexDoc): string {
  const meets = doc.meets.map((m) =>
    el('MEET', {
      name: m.name, city: m.city, nation: m.nation ?? 'NOR', course: m.course, startdate: m.startDate, stopdate: m.endDate,
      organizer: m.organizer, deadline: m.entryDeadline,
    }, [
      wrap('SESSIONS', m.sessions.map((s) =>
        el('SESSION', { number: s.number, date: s.date, daytime: s.daytime, name: s.name }, [
          wrap('EVENTS', s.events.map((e) =>
            el('EVENT', { eventid: e.eventId, number: e.number, gender: e.gender, round: e.round, daytime: e.daytime }, [
              el('SWIMSTYLE', {
                distance: e.swimstyle.distance, relaycount: e.swimstyle.relayCount, stroke: e.swimstyle.stroke,
                code: e.swimstyle.code, name: e.swimstyle.name,
              }),
              wrap('AGEGROUPS', e.ageGroups.map((a) => el('AGEGROUP', { agegroupid: a.ageGroupId, agemin: a.ageMin, agemax: a.ageMax, name: a.name }))),
              wrap('HEATS', e.heats.map((h) => el('HEAT', { heatid: h.heatId, number: h.number, daytime: h.daytime }))),
            ]))),
        ]))),
      wrap('CLUBS', m.clubs.map((c) =>
        el('CLUB', { name: c.name, shortname: c.shortName, code: c.code, nation: c.nation ?? 'NOR' }, [
          wrap('ATHLETES', c.athletes.map((a) =>
            el('ATHLETE', {
              athleteid: a.athleteId, firstname: a.firstName, lastname: a.lastName, birthdate: a.birthDate,
              gender: a.gender, license: a.license,
            }, [wrap('ENTRIES', a.entries.map(entryXml)), wrap('RESULTS', a.results.map(resultXml))]))),
          wrap('RELAYS', c.relays.map((r) =>
            el('RELAY', { number: r.number, gender: r.gender, name: r.name },
              [wrap('ENTRIES', r.entries.map(entryXml)), wrap('RESULTS', r.results.map(resultXml))]))),
        ]))),
    ]));
  const records = (doc.recordLists ?? []).map((rl) =>
    el('RECORDLIST', { name: rl.name, course: rl.course, gender: rl.gender, nation: 'NOR' }, [
      wrap('RECORDS', rl.records.map((r) =>
        el('RECORD', { swimtime: toLenexTime(r.timeCs) }, [
          el('SWIMSTYLE', { distance: r.swimstyle.distance, relaycount: r.swimstyle.relayCount, stroke: r.swimstyle.stroke, code: r.swimstyle.code, name: r.swimstyle.name }),
          r.athlete ? el('ATHLETE', { firstname: r.athlete.firstName, lastname: r.athlete.lastName }) : '',
          el('MEETINFO', { date: r.date }),
        ]))),
      el('AGEGROUP', { agemin: rl.records[0]?.ageMin ?? -1, agemax: rl.records[0]?.ageMax ?? -1 }),
    ]));
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    el('LENEX', { version: '3.0' }, [
      el('CONSTRUCTOR', { name: doc.constructor.name, version: doc.constructor.version }, [
        el('CONTACT', { name: 'Livredningsappen', email: 'support@livredning.app' }),
      ]),
      wrap('MEETS', meets),
      wrap('RECORDLISTS', records),
    ]);
}

/** .lxf = Lenex-XML zippet. */
export function buildLxf(xml: string, fileName = 'meet.lef'): Uint8Array {
  return zipSync({ [fileName]: strToU8(xml) });
}

// ---------------------------------------------------------------- validering

export interface LenexIssue { level: 'error' | 'warning'; message: string }

/** Sjekker en Lenex-fil mot de viktigste kravene i Lenex 3.0 før nedlasting. */
export function validateLenex(doc: LenexDoc): LenexIssue[] {
  const issues: LenexIssue[] = [];
  const err = (message: string) => issues.push({ level: 'error', message });
  const warn = (message: string) => issues.push({ level: 'warning', message });
  if (!doc.constructor.name) err('CONSTRUCTOR mangler name');
  if (!doc.meets.length) err('Ingen MEET i filen');
  for (const m of doc.meets) {
    if (!m.name) err('MEET mangler name');
    if (!m.city) warn(`MEET «${m.name}» mangler city`);
    if (m.course && !['LCM', 'SCM', 'SCY', 'SCM16', 'SCM20', 'SCM33', 'SCY20', 'SCY27', 'SCY33', 'SCY36', 'OPEN'].includes(m.course)) err(`Ugyldig course «${m.course}»`);
    const eventIds = new Set<string>();
    const numbers = new Set<number>();
    for (const s of m.sessions) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) err(`SESSION ${s.number} har ugyldig dato «${s.date}»`);
      for (const e of s.events) {
        if (eventIds.has(e.eventId)) err(`eventid ${e.eventId} er brukt flere ganger`);
        eventIds.add(e.eventId);
        if (numbers.has(e.number)) warn(`Øvelsesnummer ${e.number} er brukt flere ganger`);
        numbers.add(e.number);
        if (!['M', 'F', 'X', 'A'].includes(e.gender)) err(`EVENT ${e.number}: ugyldig gender «${e.gender}»`);
        if (e.swimstyle.stroke === 'UNKNOWN' && !e.swimstyle.code && !e.swimstyle.name)
          err(`EVENT ${e.number}: egendefinert øvelse må ha code eller name`);
        if (e.swimstyle.relayCount < 1) err(`EVENT ${e.number}: relaycount må være minst 1`);
      }
    }
    const athleteIds = new Set<string>();
    for (const c of m.clubs) {
      if (!c.name) err('CLUB mangler name');
      for (const a of c.athletes) {
        if (athleteIds.has(a.athleteId)) err(`athleteid ${a.athleteId} er brukt flere ganger`);
        athleteIds.add(a.athleteId);
        if (!a.firstName || !a.lastName) err(`ATHLETE ${a.athleteId} mangler navn`);
        if (a.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(a.birthDate)) err(`ATHLETE ${a.athleteId}: ugyldig birthdate`);
        for (const x of [...a.entries, ...a.results])
          if (!eventIds.has(x.eventId)) err(`ATHLETE ${a.athleteId} viser til ukjent eventid ${x.eventId}`);
      }
      for (const r of c.relays)
        for (const x of [...r.entries, ...r.results])
          if (!eventIds.has(x.eventId)) err(`RELAY ${c.name} ${r.number} viser til ukjent eventid ${x.eventId}`);
    }
  }
  return issues;
}

/** Oversetter Lenex-status til appens resultatkode. */
export function lenexStatusToCode(s: LxStatus): 'OK' | 'DQ' | 'DNS' | 'DNF' {
  if (s === 'DSQ') return 'DQ';
  if (s === 'DNS' || s === 'WDR' || s === 'SICK') return 'DNS';
  if (s === 'DNF') return 'DNF';
  return 'OK';
}
export function codeToLenexStatus(c: string): LxStatus {
  return c === 'DQ' ? 'DSQ' : c === 'DNS' ? 'DNS' : c === 'DNF' ? 'DNF' : undefined;
}

export const ROUND_TO_LENEX: Record<string, LxRound> = {
  timed_final: 'TIM', heat: 'PRE', semi: 'SEM', final: 'FIN', knockout: 'FIN', round_robin: 'TIM',
};
export const LENEX_TO_ROUND: Record<string, string> = {
  TIM: 'timed_final', FHT: 'heat', PRE: 'heat', SEM: 'semi', FIN: 'final', SOP: 'heat', SOS: 'semi', SOQ: 'semi',
};
