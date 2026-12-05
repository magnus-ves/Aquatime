'use client';
import { useEffect, useState } from 'react';
import { GENDER, ROUND } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { TabProps } from '../OrganizerMeet';

export function ProgramTab({ data, reload, notify }: TabProps) {
  const sb = supabaseBrowser();
  const [events, setEvents] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [f, setF] = useState({ event_id: '', gender: 'F', age_class_id: '', round: 'timed_final', lanes: '8', session: '1', scheduled_at: '' });
  useEffect(() => {
    sb.from('events').select('*').eq('active', true).order('sort_order').then(({ data }) => { setEvents(data ?? []); if (data?.[0]) setF((x) => ({ ...x, event_id: data[0].id })); });
    sb.from('age_classes').select('*').order('sort_order').then(({ data }) => setClasses(data ?? []));
  }, [sb]);
  const nextNumber = Math.max(0, ...data.meetEvents.map((m) => m.number)) + 1;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await sb.from('meet_events').insert({
      meet_id: data.meet.id, event_id: f.event_id, gender: f.gender, age_class_id: f.age_class_id || null, round: f.round,
      lanes: Number(f.lanes), session: Number(f.session), number: nextNumber, scheduled_at: f.scheduled_at ? new Date(f.scheduled_at).toISOString() : null,
    });
    if (error) notify('error', error.message); else reload();
  }
  async function update(id: string, patch: any) {
    const { error } = await sb.from('meet_events').update(patch).eq('id', id);
    if (error) notify('error', error.message); else reload();
  }
  async function remove(id: string) {
    if (!confirm('Fjerne øvelsen fra programmet? Påmeldinger og resultater i øvelsen slettes.')) return;
    const { error } = await sb.from('meet_events').delete().eq('id', id);
    if (error) notify('error', error.message); else reload();
  }
  async function renumber() {
    const sorted = [...data.meetEvents].sort((a, b) => a.session - b.session || a.number - b.number);
    // Midlertidig høye nummer for å unngå kollisjon på (meet_id, number)
    for (const [i, me] of sorted.entries()) await sb.from('meet_events').update({ number: 10000 + i }).eq('id', me.id);
    for (const [i, me] of sorted.entries()) await sb.from('meet_events').update({ number: i + 1 }).eq('id', me.id);
    reload();
  }
  const entriesBy = (id: string) => data.entries.filter((e) => e.meet_event_id === id).length;

  return (
    <div className="stack">
      <section className="card table-wrap">
        <div className="row between"><h2>Program ({data.meetEvents.length} øvelser)</h2><button className="btn small" onClick={renumber}>Nummerer på nytt</button></div>
        <table className="table">
          <thead><tr><th>Nr.</th><th>Øvelse</th><th>Kjønn</th><th>Klasse</th><th>Runde</th><th>Økt</th><th>Baner/plasser</th><th>Videre</th><th>Påm.</th><th /></tr></thead>
          <tbody>{data.meetEvents.map((me) => (
            <tr key={me.id}>
              <td><b>{me.number}</b></td>
              <td>{me.events?.name_nb}{me.parent_id && <span className="tiny"> (fra forsøk)</span>}</td>
              <td><select value={me.gender} onChange={(e) => update(me.id, { gender: e.target.value })}>{Object.entries(GENDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
              <td><select value={me.age_class_id ?? ''} onChange={(e) => update(me.id, { age_class_id: e.target.value || null })}><option value="">Åpen</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></td>
              <td><select value={me.round} onChange={(e) => update(me.id, { round: e.target.value })}>{Object.entries(ROUND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
              <td><input type="number" min={1} style={{ width: 56 }} defaultValue={me.session} onBlur={(e) => Number(e.target.value) !== me.session && update(me.id, { session: Number(e.target.value) })} /></td>
              <td><input type="number" min={1} max={40} style={{ width: 64 }} defaultValue={me.lanes} onBlur={(e) => Number(e.target.value) !== me.lanes && update(me.id, { lanes: Number(e.target.value) })} /></td>
              <td><input type="number" min={0} style={{ width: 64 }} placeholder="–" defaultValue={me.advance_count ?? ''} onBlur={(e) => update(me.id, { advance_count: e.target.value ? Number(e.target.value) : null })} /></td>
              <td>{entriesBy(me.id)}</td>
              <td><button className="btn ghost small" onClick={() => remove(me.id)}>Fjern</button></td>
            </tr>
          ))}</tbody>
        </table>
        <p className="tiny">«Videre» er antall som går videre fra forsøk til semi/finale. Baner gjelder basseng; på strand er det antall startplasser per heat.</p>
      </section>
      <section className="card">
        <h2>Legg til øvelse</h2>
        <form className="form-row" onSubmit={add}>
          <label>Øvelse<select value={f.event_id} onChange={(e) => setF({ ...f, event_id: e.target.value })}>
            {['pool', 'beach'].map((d) => <optgroup key={d} label={d === 'pool' ? 'Basseng' : 'Strand'}>{events.filter((x) => x.discipline === d).map((x) => <option key={x.id} value={x.id}>{x.name_nb}</option>)}</optgroup>)}
          </select></label>
          <label>Kjønn<select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}>{Object.entries(GENDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Klasse<select value={f.age_class_id} onChange={(e) => setF({ ...f, age_class_id: e.target.value })}><option value="">Åpen</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Runde<select value={f.round} onChange={(e) => setF({ ...f, round: e.target.value })}>{Object.entries(ROUND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Baner<input type="number" value={f.lanes} onChange={(e) => setF({ ...f, lanes: e.target.value })} /></label>
          <label>Økt<input type="number" value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })} /></label>
          <label>Start<input type="datetime-local" value={f.scheduled_at} onChange={(e) => setF({ ...f, scheduled_at: e.target.value })} /></label>
          <label>&nbsp;<button className="btn primary">Legg til som nr. {nextNumber}</button></label>
        </form>
      </section>
    </div>
  );
}
