import { describe, expect, it } from 'vitest';
import {
  parseTime, formatTime, toLenexTime, laneOrder, heatSizes, seedTimedFinal, seedPrelims, beachAdvance,
  knockoutPlaces, roundRobin, parseLenex, buildLenex, buildLxf, lenexBytesToXml, validateLenex,
  parseResultsCsv, matchEvent, matchLenexSwimstyle, eventToSwimstyle, resultCardLine, displayName,
  canBeTagged, bestN, placesFromTimes, seedBeachHeats,
} from '../src/index.js';

describe('tid', () => {
  it('tolker og formaterer', () => {
    expect(parseTime('1:02.34')).toBe(6234);
    expect(parseTime('62,34')).toBe(6234);
    expect(parseTime('34.1')).toBe(3410);
    expect(parseTime('00:01:02.34')).toBe(6234);
    expect(parseTime('NT')).toBeNull();
    expect(parseTime('1:75.00')).toBeNull();
    expect(formatTime(6234)).toBe('1:02,34');
    expect(parseTime('1:02,34')).toBe(6234);
    expect(formatTime(3412)).toBe('34,12');
    expect(formatTime(360000 + 6234)).toBe('1:01:02,34');
    expect(toLenexTime(6234)).toBe('00:01:02.34');
  });
});

describe('barneidrett og personvern', () => {
  it('viser aldri plassering til og med 10 år', () => {
    expect(resultCardLine({ age: 10, place: 1, timeText: '40.00' })).toBe('40.00');
    expect(resultCardLine({ age: 9, place: 1 })).toBe('Fullført');
    expect(resultCardLine({ age: 11, place: 1, timeText: '40.00' })).toBe('1. plass · 40.00');
  });
  it('navnevalg', () => {
    expect(displayName('Kari', 'Nordmann', 'short')).toBe('Kari N.');
    expect(displayName('Kari', 'Nordmann', 'initials')).toBe('K.N.');
  });
  it('tagging krever samtykke fra barn under 15', () => {
    const now = new Date('2026-06-01');
    expect(canBeTagged({ birthYear: 2014, photoConsent: true, photoConsentChild: false }, now)).toBe(false);
    expect(canBeTagged({ birthYear: 2014, photoConsent: true, photoConsentChild: true }, now)).toBe(true);
    expect(canBeTagged({ birthYear: 2000, photoConsent: true, photoConsentChild: false }, now)).toBe(true);
    expect(canBeTagged({ birthYear: 2000, photoConsent: false, photoConsentChild: true }, now)).toBe(false);
  });
});

describe('seeding', () => {
  it('baneorden fra midten', () => {
    expect(laneOrder(8)).toEqual([4, 5, 3, 6, 2, 7, 1, 8]);
    expect(laneOrder(6)).toEqual([3, 4, 2, 5, 1, 6]);
  });
  it('første heat har minst tre', () => {
    expect(heatSizes(17, 8)).toEqual([3, 6, 8]);
    expect(heatSizes(16, 8)).toEqual([8, 8]);
    expect(heatSizes(5, 8)).toEqual([5]);
  });
  it('raskeste i siste heat, bane 4', () => {
    const entries = Array.from({ length: 10 }, (_, i) => ({ id: `e${i}`, entryTimeCs: 3000 + i * 10 }));
    const heats = seedTimedFinal(entries);
    expect(heats).toHaveLength(2);
    const last = heats[1];
    expect(last.lanes.find((l) => l.lane === 4)?.entryId).toBe('e0');
    expect(last.lanes.find((l) => l.lane === 5)?.entryId).toBe('e1');
    expect(heats[0].lanes).toHaveLength(3);
    const all = heats.flatMap((h) => h.lanes.map((l) => l.entryId)).sort();
    expect(all).toHaveLength(10);
  });
  it('utøvere uten tid seedes sist', () => {
    const heats = seedTimedFinal([{ id: 'nt', entryTimeCs: null }, { id: 'a', entryTimeCs: 3000 }, { id: 'b', entryTimeCs: 3100 }]);
    expect(heats[0].lanes.find((l) => l.lane === 4)?.entryId).toBe('a');
  });
  it('sirkelseeding i forsøk', () => {
    const entries = Array.from({ length: 24 }, (_, i) => ({ id: `e${i}`, entryTimeCs: 3000 + i }));
    const heats = seedPrelims(entries);
    expect(heats).toHaveLength(3);
    expect(heats[2].lanes.find((l) => l.lane === 4)?.entryId).toBe('e0');
    expect(heats[1].lanes.find((l) => l.lane === 4)?.entryId).toBe('e1');
    expect(heats[0].lanes.find((l) => l.lane === 4)?.entryId).toBe('e2');
    expect(heats[2].lanes.find((l) => l.lane === 5)?.entryId).toBe('e3');
  });
  it('strandheat fordeler alle', () => {
    const entries = Array.from({ length: 23 }, (_, i) => ({ id: `e${i}`, entryTimeCs: i }));
    const heats = seedBeachHeats(entries, 8, true);
    expect(heats).toHaveLength(3);
    expect(heats.flatMap((h) => h.lanes)).toHaveLength(23);
  });
  it('videre fra strandheat', () => {
    const q = [
      { id: 'a', heatPlace: 1, heatNumber: 1 }, { id: 'b', heatPlace: 2, heatNumber: 1 }, { id: 'c', heatPlace: 3, heatNumber: 1 },
      { id: 'd', heatPlace: 1, heatNumber: 2 }, { id: 'e', heatPlace: 2, heatNumber: 2 }, { id: 'f', heatPlace: 3, heatNumber: 2 },
    ];
    expect(beachAdvance(q, 5).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('utslag og round robin', () => {
    expect(knockoutPlaces(['x', 'y', 'z'], 'w')).toEqual([
      { id: 'w', place: 1 }, { id: 'z', place: 2 }, { id: 'y', place: 3 }, { id: 'x', place: 4 },
    ]);
    const rr = roundRobin(['a', 'b', 'c', 'd']);
    expect(rr).toHaveLength(3);
    const pairs = rr.flat().map((p) => [...p].sort().join(''));
    expect(new Set(pairs).size).toBe(6);
  });
});

describe('poeng', () => {
  it('beste N og plass fra tid', () => {
    expect(bestN([5, 20, 10], 2)).toBe(30);
    const p = placesFromTimes([{ timeCs: 3000 }, { timeCs: 2900 }, { timeCs: 3000 }, { timeCs: null }]);
    expect(p.map((x) => x.place)).toEqual([2, 1, 2, null]);
  });
});

const EVENTS = [
  { code: 'MC50', ils_name: '50m Manikin Carry', name_nb: '50 m dukkebæring', name_en: '50m Manikin Carry', discipline: 'pool' as const, is_team: false, measure: 'time' as const, distance: 50 },
  { code: 'OBS200', ils_name: '200m Obstacle Swim', name_nb: '200 m hinderløp', name_en: '200m Obstacle Swim', discipline: 'pool' as const, is_team: false, measure: 'time' as const, distance: 200 },
  { code: 'MR4X25', ils_name: '4x25m Manikin Relay', name_nb: '4 × 25 m dukkestafett', name_en: '4x25m Manikin Relay', discipline: 'pool' as const, is_team: true, team_size: 4, measure: 'time' as const, distance: 100 },
];

describe('øvelser', () => {
  it('finner øvelse fra fritekst', () => {
    expect(matchEvent(EVENTS, '50 m dukkebæring')?.code).toBe('MC50');
    expect(matchEvent(EVENTS, '200m obstacle swim')?.code).toBe('OBS200');
    expect(matchEvent(EVENTS, 'mc50')?.code).toBe('MC50');
  });
  it('Lenex swimstyle tur-retur', () => {
    const s = eventToSwimstyle(EVENTS[2]);
    expect(s).toMatchObject({ distance: 25, relayCount: 4, code: 'MR4X25' });
    expect(matchLenexSwimstyle(EVENTS, s)?.code).toBe('MR4X25');
    expect(matchLenexSwimstyle(EVENTS, { distance: 200, relayCount: 1, stroke: 'UNKNOWN' })?.code).toBe('OBS200');
  });
});

describe('Lenex', () => {
  const doc = {
    version: '3.0',
    constructor: { name: 'Livredningsappen', version: '0.1' },
    meets: [{
      name: 'Test & Co', city: 'Oslo', nation: 'NOR', course: 'LCM', startDate: '2026-03-01', endDate: '2026-03-01',
      sessions: [{ number: 1, date: '2026-03-01', events: [
        { eventId: '1', number: 1, gender: 'F' as const, round: 'TIM' as const, swimstyle: eventToSwimstyle(EVENTS[0]), ageGroups: [], heats: [{ heatId: '101', number: 1 }] },
        { eventId: '2', number: 2, gender: 'X' as const, round: 'TIM' as const, swimstyle: eventToSwimstyle(EVENTS[2]), ageGroups: [], heats: [] },
      ] }],
      clubs: [{ name: 'Oslo Livredningsklubb', code: 'OLK', athletes: [{
        athleteId: '11', firstName: 'Kari', lastName: 'Nordmann', birthDate: '2000-01-01', gender: 'F' as const,
        entries: [{ eventId: '1', entryTimeCs: 3500 }],
        results: [{ eventId: '1', timeCs: 3450, heatId: '101', lane: 4, splits: [{ distance: 25, timeCs: 1500 }] }],
      }], relays: [{ number: 1, gender: 'X' as const, entries: [], results: [{ eventId: '2', timeCs: 8000, splits: [], positions: [{ athleteId: '11', number: 1 }] }] }] }],
    }],
  };
  it('skriver og leser tilbake', () => {
    const xml = buildLenex(doc);
    expect(xml).toContain('Test &amp; Co');
    const back = parseLenex(xml);
    expect(back.meets[0].name).toBe('Test & Co');
    const a = back.meets[0].clubs[0].athletes[0];
    expect(a.results[0].timeCs).toBe(3450);
    expect(a.results[0].splits[0].timeCs).toBe(1500);
    expect(a.entries[0].entryTimeCs).toBe(3500);
    expect(back.meets[0].sessions[0].events[1].swimstyle.code).toBe('MR4X25');
    expect(back.meets[0].clubs[0].relays[0].results[0].positions?.[0].athleteId).toBe('11');
    expect(validateLenex(back).filter((i) => i.level === 'error')).toEqual([]);
  });
  it('lxf er zip', () => {
    const xml = buildLenex(doc);
    const lxf = buildLxf(xml);
    expect(lenexBytesToXml(lxf)).toBe(xml);
  });
  it('validering finner feil', () => {
    const bad = parseLenex(buildLenex(doc));
    bad.meets[0].clubs[0].athletes[0].results[0].eventId = '99';
    expect(validateLenex(bad).some((i) => i.message.includes('ukjent eventid 99'))).toBe(true);
  });
});

describe('CSV', () => {
  it('leser norsk CSV', () => {
    const csv = 'Fornavn;Etternavn;Fødselsår;Kjønn;Klubb;Øvelse;Tid;Dato;Stevne\n' +
      'Kari;Nordmann;2000;K;Oslo LK;50 m dukkebæring;34,50;01.03.2026;NM\n' +
      'Ola;Hansen;2001;M;Oslo LK;MC50;DSQ;01.03.2026;NM\n' +
      'Per;;2001;M;Oslo LK;MC50;31.00;01.03.2026;NM\n';
    const { rows, errors } = parseResultsCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ firstName: 'Kari', gender: 'F', timeCs: 3450, date: '2026-03-01', code: 'OK' });
    expect(rows[1].code).toBe('DQ');
    expect(errors[0].line).toBe(4);
  });
});

import { lenexDocToPayload, csvToPayload, groupCsvByMeet } from '../src/index.js';
describe('importnyttelast', () => {
  it('fra Lenex', () => {
    const xml = buildLenex({ version: '3.0', constructor: { name: 'X' }, meets: [{ name: 'M', sessions: [{ number: 1, date: '2026-01-01', events: [
      { eventId: '7', number: 1, gender: 'F', round: 'TIM', swimstyle: eventToSwimstyle(EVENTS[0]), ageGroups: [], heats: [] },
      { eventId: '8', number: 2, gender: 'F', round: 'TIM', swimstyle: { distance: 400, relayCount: 1, stroke: 'FREE' }, ageGroups: [], heats: [] },
    ] }], clubs: [{ name: 'K', athletes: [{ athleteId: '1', firstName: 'A', lastName: 'B', birthDate: '2001-02-03', gender: 'F', entries: [{ eventId: '7', entryTimeCs: 4000 }], results: [{ eventId: '7', timeCs: 3900, splits: [] }, { eventId: '8', timeCs: 30000, splits: [] }] }], relays: [] }] }] });
    const p = lenexDocToPayload(parseLenex(xml), EVENTS);
    expect(p.events).toHaveLength(1);
    expect(p.unmatched).toHaveLength(1);
    expect(p.results).toEqual([expect.objectContaining({ event_key: '7', time_cs: 3900, code: 'OK' })]);
    expect(p.athletes[0].birth_year).toBe(2001);
  });
  it('fra CSV', () => {
    const { rows } = parseResultsCsv('navn;født;kjønn;klubb;øvelse;tid;stevne;dato\nKari Nordmann;2000;K;OLK;MC50;34.00;A;2026-01-01\nKari Nordmann;2000;K;OLK;OBS200;2:10.00;B;2026-02-01\n');
    const groups = groupCsvByMeet(rows);
    expect(groups).toHaveLength(2);
    const p = csvToPayload(groups[0].rows, EVENTS);
    expect(p.results[0]).toMatchObject({ time_cs: 3400 });
    expect(p.athletes[0]).toMatchObject({ first_name: 'Kari', last_name: 'Nordmann' });
  });
});

import { estimateStarts, delayMinutes, heatsAhead, seedDelta, formatDelta } from '../src/live.js';
describe('live', () => {
  const h = (id: string, status: string, at: string | null) => ({ id, meet_event_id: 'e', number: 1, status, scheduled_at: at });
  const heats = [h('a', 'official', '2026-12-05T10:00:00Z'), h('b', 'running', '2026-12-05T10:05:00Z'), h('c', 'scheduled', '2026-12-05T10:10:00Z'), h('d', 'scheduled', null)];
  const now = new Date('2026-12-05T10:08:00Z');
  it('beregner starttid med forsinkelse', () => {
    const est = estimateStarts(heats, now);
    expect(est.get('c')?.toISOString()).toBe('2026-12-05T10:13:00.000Z');
    expect(est.has('a')).toBe(false);
    expect(est.has('d')).toBe(false);
    expect(delayMinutes(heats, now)).toBe(3);
  });
  it('teller heat før start', () => {
    expect(heatsAhead(heats, 'b')).toBe(0);
    expect(heatsAhead(heats, 'd')).toBe(2);
  });
  it('differanse mot påmeldt tid', () => {
    expect(seedDelta(5800, 5885)).toBe(-85);
    expect(formatDelta(-85)).toBe('−0,85');
    expect(formatDelta(6120)).toBe('+1:01,20');
    expect(seedDelta(null, 5000)).toBeNull();
  });
});
