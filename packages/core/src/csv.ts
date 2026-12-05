// CSV-import av resultater (for stevner som ikke kjøres i appen).
// Kolonner (overskrift, norsk eller engelsk, rekkefølge valgfri):
// fornavn;etternavn;fødselsår;kjønn;klubb;øvelse;tid;plass;status;dato;stevne;sted;bane

import { parseTime } from './time.js';

export interface CsvResultRow {
  line: number;
  firstName: string;
  lastName: string;
  birthYear: number | null;
  gender: 'F' | 'M' | null;
  club: string;
  event: string;
  timeCs: number | null;
  place: number | null;
  code: 'OK' | 'DQ' | 'DNS' | 'DNF';
  date?: string;
  meet?: string;
  city?: string;
  course?: string;
}

export interface CsvParseResult { rows: CsvResultRow[]; errors: { line: number; message: string }[] }

const ALIASES: Record<string, string[]> = {
  firstName: ['fornavn', 'firstname', 'first name', 'first_name'],
  lastName: ['etternavn', 'lastname', 'last name', 'last_name'],
  name: ['navn', 'name'],
  birthYear: ['fødselsår', 'fodselsar', 'født', 'birthyear', 'birth year', 'yob', 'år'],
  gender: ['kjønn', 'kjonn', 'gender', 'sex'],
  club: ['klubb', 'club', 'team', 'lag'],
  event: ['øvelse', 'ovelse', 'event', 'kode', 'code'],
  time: ['tid', 'time', 'swimtime', 'resultat'],
  place: ['plass', 'place', 'rank', 'plassering'],
  status: ['status', 'code_status', 'dq'],
  date: ['dato', 'date'],
  meet: ['stevne', 'meet', 'competition'],
  city: ['sted', 'city', 'venue'],
  course: ['bane', 'course', 'basseng'],
};

/** Enkel CSV-tolker som tåler ; , og tab, og felter i anførselstegn. */
export function splitCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delim = [';', '\t', ','].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function parseResultsCsv(text: string): CsvParseResult {
  const rows = splitCsv(text.replace(/^﻿/, ''));
  const errors: CsvParseResult['errors'] = [];
  if (rows.length < 2) return { rows: [], errors: [{ line: 1, message: 'Filen har ingen rader' }] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col: Record<string, number> = {};
  for (const [key, names] of Object.entries(ALIASES)) {
    const idx = header.findIndex((h) => names.includes(h));
    if (idx >= 0) col[key] = idx;
  }
  if (col.event === undefined) errors.push({ line: 1, message: 'Mangler kolonnen «øvelse»' });
  if (col.firstName === undefined && col.name === undefined) errors.push({ line: 1, message: 'Mangler «fornavn»/«etternavn» eller «navn»' });
  if (errors.length) return { rows: [], errors };
  const out: CsvResultRow[] = [];
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const get = (k: string) => (col[k] !== undefined ? (r[col[k]] ?? '').trim() : '');
    let first = get('firstName');
    let last = get('lastName');
    if (!first && get('name')) {
      const n = get('name');
      if (n.includes(',')) { [last, first] = n.split(',').map((x) => x.trim()); }
      else { const parts = n.split(/\s+/); last = parts.pop() ?? ''; first = parts.join(' '); }
    }
    const statusRaw = get('status').toUpperCase();
    const timeRaw = get('time');
    let code: CsvResultRow['code'] = 'OK';
    if (['DQ', 'DSQ', 'DISK'].includes(statusRaw) || /^dq|dsq$/i.test(timeRaw)) code = 'DQ';
    else if (['DNS', 'IS'].includes(statusRaw) || /^dns$/i.test(timeRaw)) code = 'DNS';
    else if (['DNF', 'BR'].includes(statusRaw) || /^dnf$/i.test(timeRaw)) code = 'DNF';
    const timeCs = code === 'OK' ? parseTime(timeRaw) : null;
    if (code === 'OK' && timeRaw && timeCs == null) errors.push({ line, message: `Ugyldig tid «${timeRaw}»` });
    const g = get('gender').toUpperCase();
    const gender = ['F', 'K', 'J', 'W', 'D'].includes(g[0]) ? 'F' : ['M', 'G', 'H'].includes(g[0]) ? 'M' : null;
    const by = Number(get('birthYear'));
    if (!first || !last) { errors.push({ line, message: 'Mangler navn' }); return; }
    if (!get('event')) { errors.push({ line, message: 'Mangler øvelse' }); return; }
    out.push({
      line, firstName: first, lastName: last,
      birthYear: by > 1900 && by < 2100 ? by : null,
      gender, club: get('club'), event: get('event'), timeCs,
      place: get('place') ? Number(get('place').replace('.', '')) || null : null,
      code, date: normalizeDate(get('date')), meet: get('meet') || undefined, city: get('city') || undefined,
      course: get('course') ? (/(25|kort|scm)/i.test(get('course')) ? 'SCM' : 'LCM') : undefined,
    });
  });
  return { rows: out, errors };
}

/** «01.03.2026» eller «2026-03-01» → «2026-03-01». */
export function normalizeDate(s: string): string | undefined {
  if (!s) return undefined;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return undefined;
}
