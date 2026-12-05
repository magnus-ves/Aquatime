import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildLenex, meetToLenex, parseLenex, type MeetRows } from '@livredning/core';
import { rowsFromCsv, rowsFromLenex } from '../src/results.js';
import { mapRows } from '../src/mapper.js';
import { writeStartlists } from '../src/startlists.js';
import { FolderWatcher } from '../src/watcher.js';
import { parseSerialLine } from '../src/osm6.js';

const meet: MeetRows = {
  meet: { id: 'm1', name: 'Testcup Bergen', start_date: '2026-12-05', end_date: '2026-12-05', course: 'LCM', nation: 'NOR', city: 'Bergen' },
  meetEvents: [{ id: 'me1', number: 3, gender: 'F', round: 'timed_final', session: 1, events: { code: 'MC50', name_nb: '50 m redning', name_en: '50m Manikin Carry', ils_name: '50m Manikin Carry', discipline: 'pool', is_team: false, measure: 'time', distance: 50 }, age_classes: null }],
  heats: [{ id: 'h1', meet_event_id: 'me1', number: 1, status: 'running' }, { id: 'h2', meet_event_id: 'me1', number: 2, status: 'scheduled' }],
  entries: [
    { id: 'e1', meet_event_id: 'me1', athlete_id: 'a1', club_id: 'c1', entry_time_cs: 4012, scratched: false },
    { id: 'e2', meet_event_id: 'me1', athlete_id: 'a2', club_id: 'c1', entry_time_cs: 3890, scratched: false },
  ],
  results: [], teams: [],
  lanes: [{ heat_id: 'h1', entry_id: 'e1', lane: 4 }, { heat_id: 'h2', entry_id: 'e2', lane: 5 }],
  athletes: [
    { id: 'a1aaaaaa-0000', first_name: 'Ida', last_name: 'Berg', birth_year: 2008, gender: 'F', club_id: 'c1' },
    { id: 'a2aaaaaa-0000', first_name: 'Sara', last_name: 'Lie', birth_year: 2007, gender: 'F', club_id: 'c1' },
  ].map((a, i) => ({ ...a, id: `a${i + 1}` })),
  clubs: [{ id: 'c1', name: 'Bergen Livredningsklubb', short_name: 'BLK', nation: 'NOR' }],
  members: [],
};

describe('resultatfiler', () => {
  it('leser enkel CSV med status og mellomtider', () => {
    const rows = rowsFromCsv('ovelse;heat;bane;tid;status;m1\n3;1;4;38,52;;18,10\n3;2;5;;DSQ\n');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ eventNumber: 3, heatNumber: 1, lane: 4, timeCs: 3852, code: 'OK' });
    expect(rows[0].splits[0]).toEqual({ distance: 50, time_cs: 1810 });
    expect(rows[1].code).toBe('DQ');
  });

  it('leser Lenex-resultater og finner heat via heat-id', () => {
    const doc = meetToLenex({ ...meet, results: [{ id: 'r1aaaaaaaa', meet_event_id: 'me1', heat_id: 'h1', athlete_id: 'a1', time_cs: 3999, code: 'OK', lane: 4, splits: [] }] }, { entries: true, results: true });
    const rows = rowsFromLenex(parseLenex(buildLenex(doc)));
    expect(rows).toEqual([expect.objectContaining({ eventNumber: 3, heatNumber: 1, lane: 4, timeCs: 3999, code: 'OK' })]);
  });
});

describe('kobling til påmeldinger', () => {
  it('finner påmelding fra øvelse, heat og bane', () => {
    const { mapped, unknown } = mapRows(meet, [
      { eventNumber: 3, heatNumber: 2, lane: 5, timeCs: 3801, code: 'OK', splits: [] },
      { eventNumber: 3, heatNumber: 2, lane: 6, timeCs: 3900, code: 'OK', splits: [] },
    ]);
    expect(mapped).toEqual([expect.objectContaining({ entry_id: 'e2', heat_id: 'h2', meet_event_id: 'me1', time_cs: 3801, source: 'quantum' })]);
    expect(unknown).toEqual(['øvelse 3 heat 2 bane 6']);
  });
});

describe('startlister og mappevakt', () => {
  it('skriver Lenex og CSV bare når noe er endret', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sl-'));
    const a = writeStartlists(dir, meet);
    expect(a.written).toBe(true);
    expect(readFileSync(a.files[1], 'utf8')).toContain('3;1;4;Ida Berg;BLK;40.12');
    expect(writeStartlists(dir, meet, a.hash).written).toBe(false);
    expect(parseLenex(readFileSync(a.files[0], 'utf8')).meets[0].sessions[0].events[0].heats).toHaveLength(2);
  });

  it('melder nye og endrede filer én gang', () => {
    const dir = mkdtempSync(join(tmpdir(), 'res-')), data = mkdtempSync(join(tmpdir(), 'data-'));
    const f = join(dir, 'heat1.csv');
    writeFileSync(f, '3;1;4;38.52');
    const old = new Date(Date.now() - 5000);
    utimesSync(f, old, old);
    const w = new FolderWatcher(dir, data);
    expect(w.changed()).toEqual(['heat1.csv']);
    w.markDone('heat1.csv');
    expect(w.changed()).toEqual([]);
    expect(new FolderWatcher(dir, data).changed()).toEqual([]); // husker mellom omstarter
  });
});

it('tolker seriell-linjer med konfigurert mønster', () => {
  const re = /^\s*(?<lane>\d{1,2})\s+(?<place>\d{1,2})?\s+(?<time>[\d:.]+)\s*$/;
  expect(parseSerialLine(' 4  1  38.52', re)).toEqual({ lane: 4, place: 1, timeCs: 3852 });
  expect(parseSerialLine('støy', re)).toBeNull();
});
