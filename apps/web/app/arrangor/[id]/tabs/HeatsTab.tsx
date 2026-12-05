'use client';
import { useState } from 'react';
import {
  ROUND, beachAdvance, beachFlagsRounds, seedBeachHeats, seedFromPrelims, seedPrelims, seedTimedFinal, type SeededHeat,
} from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { eventTitle } from '@/lib/format';
import type { TabProps } from '../OrganizerMeet';

export function HeatsTab({ data, reload, notify }: TabProps) {
  const sb = supabaseBrowser();
  const [busy, setBusy] = useState<string | null>(null);

  async function writeHeats(meId: string, heats: SeededHeat[]) {
    await sb.from('heats').delete().eq('meet_event_id', meId);
    for (const h of heats) {
      const { data: row, error } = await sb.from('heats').insert({ meet_event_id: meId, number: h.number }).select('id').single();
      if (error || !row) throw error ?? new Error('Kunne ikke lage heat');
      if (h.lanes.length) {
        const { error: le } = await sb.from('heat_lanes').insert(h.lanes.map((l) => ({ heat_id: row.id, entry_id: l.entryId, lane: l.lane })));
        if (le) throw le;
      }
    }
  }

  function qualifiersFrom(parentId: string) {
    const rs = data.results.filter((r) => r.meet_event_id === parentId && r.code === 'OK' && r.entry_id);
    const heatNo = new Map(data.heats.map((h) => [h.id, h.number]));
    return rs.map((r) => ({ id: r.entry_id, timeCs: r.time_cs, heatPlace: r.place, heatNumber: heatNo.get(r.heat_id) ?? 1 }));
  }

  async function seed(me: any) {
    if (data.results.some((r) => r.meet_event_id === me.id) && !confirm('Øvelsen har resultater. Seede på nytt likevel? Heat-koblingene på resultatene mistes.')) return;
    setBusy(me.id);
    try {
      const entries = data.entries.filter((e) => e.meet_event_id === me.id && !e.scratched);
      if (!entries.length) throw new Error('Ingen påmeldte i øvelsen');
      const list = entries.map((e) => ({ id: e.id, entryTimeCs: e.entry_time_cs }));
      let heats: SeededHeat[];
      if (me.events.discipline === 'beach') {
        heats = seedBeachHeats(list, me.lanes, list.some((e) => e.entryTimeCs != null));
      } else if (me.parent_id) {
        const semis = me.round === 'semi' ? 2 : 1;
        heats = seedFromPrelims(list.map((e) => ({ id: e.id, timeCs: e.entryTimeCs })), list.length, me.lanes, semis);
      } else if (me.round === 'heat') heats = seedPrelims(list, me.lanes);
      else heats = seedTimedFinal(list, me.lanes);
      await writeHeats(me.id, heats);
      notify('ok', `${me.number}. ${eventTitle(me)}: ${heats.length} heat seedet.`);
      reload();
    } catch (e: any) { notify('error', e.message); }
    setBusy(null);
  }

  async function nextRound(me: any) {
    setBusy(me.id);
    try {
      const q = qualifiersFrom(me.id);
      if (!q.length) throw new Error('Ingen resultater fra denne runden ennå');
      const target = me.advance_count ?? me.lanes;
      let ids: string[];
      if (me.events.discipline === 'beach') ids = beachAdvance(q, target);
      else ids = q.filter((x) => x.timeCs != null).sort((a, b) => a.timeCs - b.timeCs).slice(0, target).map((x) => x.id);
      const nextRoundKind = me.round === 'heat' && target > me.lanes ? 'semi' : 'final';
      const number = Math.max(...data.meetEvents.map((m) => m.number)) + 1;
      const { data: child, error } = await sb.from('meet_events').insert({
        meet_id: data.meet.id, event_id: me.event_id, gender: me.gender, age_class_id: me.age_class_id, round: nextRoundKind,
        lanes: me.lanes, session: me.session, number, parent_id: me.id, advance_count: nextRoundKind === 'semi' ? me.lanes : null,
      }).select('id').single();
      if (error || !child) throw error;
      const timeByEntry = new Map(q.map((x) => [x.id, x.timeCs]));
      const src = data.entries.filter((e) => ids.includes(e.id));
      const { data: newEntries, error: ee } = await sb.from('entries').insert(src.map((e) => ({
        meet_event_id: child.id, athlete_id: e.athlete_id, team_id: e.team_id, entry_time_cs: timeByEntry.get(e.id) ?? e.entry_time_cs,
      }))).select('id, entry_time_cs');
      if (ee) throw ee;
      const list = (newEntries ?? []).map((e: any) => ({ id: e.id, entryTimeCs: e.entry_time_cs, timeCs: e.entry_time_cs }));
      const heats = me.events.discipline === 'beach'
        ? seedBeachHeats(list, me.lanes, false)
        : seedFromPrelims(list, list.length, me.lanes, nextRoundKind === 'semi' ? 2 : 1);
      await writeHeats(child.id, heats);
      notify('ok', `${ROUND[nextRoundKind]} laget som øvelse ${number} med ${list.length} utøvere.`);
      reload();
    } catch (e: any) { notify('error', e.message ?? String(e)); }
    setBusy(null);
  }

  return (
    <section className="card table-wrap">
      <h2>Heat og seeding</h2>
      <p className="small muted">Basseng: seeding på påmeldingstid, raskeste i siste heat og baner fra midten (ILS). Forsøk sirkelseedes. Strand: heat fordeles i slange, startposisjoner trekkes.</p>
      <table className="table">
        <thead><tr><th>Nr.</th><th>Øvelse</th><th>Runde</th><th className="num">Påmeldt</th><th className="num">Heat</th><th className="num">Resultater</th><th /></tr></thead>
        <tbody>{data.meetEvents.map((me) => {
          const n = data.entries.filter((e) => e.meet_event_id === me.id && !e.scratched).length;
          const h = data.heats.filter((x) => x.meet_event_id === me.id).length;
          const r = data.results.filter((x) => x.meet_event_id === me.id).length;
          const hasChild = data.meetEvents.some((x) => x.parent_id === me.id);
          return (
            <tr key={me.id}>
              <td><b>{me.number}</b></td><td>{eventTitle(me)}</td><td>{ROUND[me.round]}</td>
              <td className="num">{n}</td><td className="num">{h}</td><td className="num">{r}</td>
              <td className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn small" disabled={!n || busy === me.id} onClick={() => seed(me)}>{h ? 'Seed på nytt' : 'Seed heat'}</button>
                {['heat', 'semi'].includes(me.round) && !hasChild && <button className="btn small primary" disabled={!r || busy === me.id} onClick={() => nextRound(me)}>Lag {me.round === 'semi' ? 'finale' : 'neste runde'}</button>}
                {me.events?.code === 'FLAGS' && <span className="tiny" title="Antall i hver runde">Runder: {beachFlagsRounds(n).join(' → ')}</span>}
              </td>
            </tr>
          );
        })}</tbody>
      </table>
      <p className="tiny">Beach flags: registrer utslagsrekkefølgen i sekretariatet; plasseringene regnes ut fra hvem som ble slått ut sist.</p>
    </section>
  );
}
