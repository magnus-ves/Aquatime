import { createHash } from 'node:crypto';
import { renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLenex, formatTime, meetToLenex, type MeetRows } from '@livredning/core';

const safe = (s: string) => s.replace(/[^\wæøåÆØÅ-]+/g, '_').slice(0, 60);

function writeAtomic(file: string, data: string) {
  writeFileSync(file + '.tmp', data);
  renameSync(file + '.tmp', file); // Quantum skal aldri lese en halvskrevet fil
}

/** Startliste som Lenex (Quantum importerer dette) og som lesbar CSV. Returnerer en hash så vi bare skriver ved endring. */
export function writeStartlists(dir: string, meet: MeetRows, lastHash?: string): { hash: string; written: boolean; files: string[] } {
  const lenex = buildLenex(meetToLenex(meet, { entries: true, results: false }));
  const ath = new Map(meet.athletes.map((a) => [a.id, a]));
  const team = new Map(meet.teams.map((t) => [t.id, t]));
  const club = new Map(meet.clubs.map((c) => [c.id, c]));
  const entry = new Map(meet.entries.map((e) => [e.id, e]));
  const lines = ['ovelse;heat;bane;navn;klubb;pameldingstid'];
  for (const me of meet.meetEvents) {
    for (const h of meet.heats.filter((x) => x.meet_event_id === me.id)) {
      for (const l of meet.lanes.filter((x) => x.heat_id === h.id).sort((a, b) => a.lane - b.lane)) {
        const e = entry.get(l.entry_id);
        if (!e || e.scratched) continue;
        const a = e.athlete_id ? ath.get(e.athlete_id) : undefined;
        const name = a ? `${a.first_name} ${a.last_name}` : team.get(e.team_id)?.name ?? '';
        const c = club.get(e.club_id ?? a?.club_id);
        lines.push([me.number, h.number, l.lane, name, c?.short_name || c?.name || '', formatTime(e.entry_time_cs)].join(';'));
      }
    }
  }
  const csv = lines.join('\r\n') + '\r\n';
  const hash = createHash('sha1').update(lenex).update(csv).digest('hex');
  if (hash === lastHash) return { hash, written: false, files: [] };
  const base = safe(meet.meet.name);
  const f1 = join(dir, `${base}_startliste.lef`), f2 = join(dir, `${base}_startliste.csv`);
  writeAtomic(f1, lenex);
  writeAtomic(f2, '﻿' + csv);
  return { hash, written: true, files: [f1, f2] };
}
