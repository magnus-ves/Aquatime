// Lenex-eksport fra databaserader (stevne, øvelser, heat, påmeldinger, resultater). Brukes av web og tidtakerbroen.
import { eventToSwimstyle } from './events.js';
import { ROUND_TO_LENEX, codeToLenexStatus, type LenexDoc, type LxClub, type LxEvent } from './lenex.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface MeetRows {
  meet: any; meetEvents: any[]; heats: any[]; entries: any[]; results: any[]; teams: any[];
  lanes: any[]; athletes: any[]; clubs: any[]; members: any[];
}

/** Lenex-eksport: invitasjon, påmeldinger, startlister, resultater med mellomtider. */
export function meetToLenex(d: MeetRows, opts: { entries: boolean; results: boolean }): LenexDoc {
  const m = d.meet;
  const sessions = new Map<number, LxEvent[]>();
  for (const me of d.meetEvents) {
    const ac = me.age_classes;
    const ev: LxEvent = {
      eventId: String(me.number), number: me.number, gender: me.gender, round: ROUND_TO_LENEX[me.round] ?? 'TIM',
      swimstyle: eventToSwimstyle(me.events),
      ageGroups: ac ? [{ ageGroupId: String(me.number) + '1', ageMin: ac.min_age, ageMax: ac.max_age >= 999 ? -1 : ac.max_age, name: ac.name }] : [],
      heats: d.heats.filter((h: any) => h.meet_event_id === me.id).map((h: any) => ({ heatId: `${me.number}${String(h.number).padStart(3, '0')}`, number: h.number })),
    };
    if (!sessions.has(me.session)) sessions.set(me.session, []);
    sessions.get(me.session)!.push(ev);
  }
  const meById = new Map(d.meetEvents.map((me: any) => [me.id, me]));
  const heatById = new Map(d.heats.map((h: any) => [h.id, h]));
  const laneByEntry = new Map(d.lanes.map((l: any) => [l.entry_id, l]));
  const heatKey = (heatId?: string | null) => {
    const h = heatId ? heatById.get(heatId) : undefined;
    return h ? `${meById.get(h.meet_event_id)?.number}${String(h.number).padStart(3, '0')}` : undefined;
  };
  const clubs: LxClub[] = d.clubs.map((c: any) => ({ name: c.name, shortName: c.short_name ?? undefined, code: c.lenex_code ?? undefined, nation: c.nation, athletes: [], relays: [] }));
  const clubIdx = new Map(d.clubs.map((c: any, i: number) => [c.id, i]));
  for (const a of d.athletes) {
    const ci = clubIdx.get(a.club_id);
    if (ci === undefined) continue;
    const en = d.entries.filter((e: any) => e.athlete_id === a.id && !e.scratched);
    const rs = d.results.filter((r: any) => r.athlete_id === a.id);
    clubs[ci].athletes.push({
      athleteId: a.id.slice(0, 8), firstName: a.first_name, lastName: a.last_name,
      birthDate: a.birth_date ?? `${a.birth_year}-01-01`, gender: a.gender, license: a.license ?? undefined,
      entries: opts.entries ? en.map((e: any) => {
        const l = laneByEntry.get(e.id);
        return { eventId: String(meById.get(e.meet_event_id)?.number), entryTimeCs: e.entry_time_cs, heatId: heatKey(l?.heat_id), lane: l?.lane };
      }) : [],
      results: opts.results ? rs.map((r: any) => ({
        resultId: r.id.slice(0, 8), eventId: String(meById.get(r.meet_event_id)?.number), timeCs: r.time_cs,
        status: codeToLenexStatus(r.code), comment: r.dq_code ?? undefined, heatId: heatKey(r.heat_id), lane: r.lane ?? undefined,
        splits: (r.splits ?? []).map((s: any) => ({ distance: s.distance, timeCs: s.time_cs })),
      })) : [],
    });
  }
  for (const t of d.teams) {
    const ci = clubIdx.get(t.club_id);
    if (ci === undefined) continue;
    const en = d.entries.filter((e: any) => e.team_id === t.id);
    const rs = d.results.filter((r: any) => r.team_id === t.id);
    const legs = (meId: string) => d.members.filter((x: any) => x.team_id === t.id && x.meet_event_id === meId).map((x: any) => ({ athleteId: x.athlete_id.slice(0, 8), number: x.leg }));
    clubs[ci].relays.push({
      number: clubs[ci].relays.length + 1, gender: t.gender, name: t.name,
      entries: opts.entries ? en.map((e: any) => ({ eventId: String(meById.get(e.meet_event_id)?.number), entryTimeCs: e.entry_time_cs })) : [],
      results: opts.results ? rs.map((r: any) => ({
        eventId: String(meById.get(r.meet_event_id)?.number), timeCs: r.time_cs, status: codeToLenexStatus(r.code),
        heatId: heatKey(r.heat_id), lane: r.lane ?? undefined, splits: [], positions: legs(r.meet_event_id),
      })) : [],
    });
  }
  return {
    version: '3.0',
    constructor: { name: 'Livredningsappen', version: '0.1.0' },
    meets: [{
      name: m.name, city: m.city ?? undefined, nation: m.nation, course: m.course, startDate: m.start_date, endDate: m.end_date,
      entryDeadline: m.entry_deadline?.slice(0, 10),
      sessions: [...sessions.entries()].sort((a, b) => a[0] - b[0]).map(([n, events]) => ({ number: n, date: m.start_date, events })),
      clubs,
    }],
  };
}

