'use client';
import { useState } from 'react';
import { MEET_STATUS } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { TabProps } from '../OrganizerMeet';

const FLOW: [string, string][] = [['draft', 'Utkast'], ['entries_open', 'Åpne påmelding'], ['entries_closed', 'Steng påmelding'], ['running', 'Start stevnet']];
const local = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function SettingsTab({ data, reload, isOrganizer, notify }: TabProps) {
  const sb = supabaseBrowser();
  const m = data.meet;
  const [f, setF] = useState({
    name: m.name, venue: m.venue ?? '', city: m.city ?? '', start_date: m.start_date, end_date: m.end_date, course: m.course,
    entry_deadline: local(m.entry_deadline), relay_change_deadline: local(m.relay_change_deadline),
    fee: String(m.entry_fee_ore / 100), team_fee: String(m.team_entry_fee_ore / 100),
  });
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await sb.from('meets').update({
      name: f.name, venue: f.venue || null, city: f.city || null, start_date: f.start_date, end_date: f.end_date, course: f.course,
      entry_deadline: f.entry_deadline ? new Date(f.entry_deadline).toISOString() : null,
      relay_change_deadline: f.relay_change_deadline ? new Date(f.relay_change_deadline).toISOString() : null,
      entry_fee_ore: Math.round(Number(f.fee) * 100), team_entry_fee_ore: Math.round(Number(f.team_fee) * 100),
    }).eq('id', m.id);
    if (error) notify('error', error.message); else { notify('ok', 'Lagret'); reload(); }
  }
  async function status(s: string) {
    const { error } = await sb.from('meets').update({ status: s }).eq('id', m.id);
    if (error) notify('error', error.message); else reload();
  }
  async function rpc(name: string) {
    if (name === 'lock_meet' && !confirm('Låse resultatlisten? Etter låsing sendes den til NLS for godkjenning.')) return;
    const { error } = await sb.rpc(name, { p_meet: m.id });
    if (error) notify('error', error.message); else { notify('ok', name === 'lock_meet' ? 'Resultatlisten er låst og venter på NLS.' : 'Låst opp.'); reload(); }
  }
  async function del() {
    if (!confirm('Slette stevnet? Dette kan ikke angres.')) return;
    const { error } = await sb.from('meets').delete().eq('id', m.id);
    if (error) notify('error', error.message); else window.location.href = '/arrangor';
  }
  const counts = { events: data.meetEvents.length, entries: data.entries.length, heats: data.heats.length, results: data.results.length };
  return (
    <div className="grid cols-2">
      <section className="card">
        <h2>Status</h2>
        <p><b>{MEET_STATUS[m.status]}</b></p>
        <div className="row">
          {['draft', 'entries_open', 'entries_closed', 'running'].includes(m.status) && FLOW.filter(([s]) => s !== m.status).map(([s, l]) =>
            <button key={s} className={`btn ${s === 'running' ? 'primary' : ''}`} disabled={!isOrganizer} onClick={() => status(s)}>{l}</button>)}
          {m.status === 'running' && <button className="btn dark" disabled={!isOrganizer} onClick={() => rpc('lock_meet')}>Lås resultatlisten</button>}
          {m.status === 'locked' && <button className="btn" disabled={!isOrganizer} onClick={() => rpc('unlock_meet')}>Lås opp</button>}
        </div>
        <ol className="small muted" style={{ marginTop: 16 }}>
          <li>Opprett stevnet og sett opp programmet</li><li>Åpne påmelding – lagledere melder på og betaler</li><li>Steng påmelding og seed heat</li>
          <li>Start stevnet – sekretariatet registrerer tider</li><li>Lås resultatlisten</li><li>NLS godkjenner, og resultatene går inn i ranglistene</li>
        </ol>
        <div className="grid cols-2" style={{ marginTop: 12 }}>
          {Object.entries({ Øvelser: counts.events, Påmeldinger: counts.entries, Heat: counts.heats, Resultater: counts.results }).map(([k, v]) =>
            <div key={k} className="stat"><span className="tiny">{k}</span><b>{v}</b></div>)}
        </div>
        {m.status === 'draft' && isOrganizer && <button className="btn ghost small" onClick={del} style={{ marginTop: 12 }}>Slett stevnet</button>}
      </section>
      <section className="card">
        <h2>Detaljer</h2>
        <form className="form" onSubmit={save}>
          <label>Navn<input value={f.name} onChange={set('name')} /></label>
          <div className="form-row"><label>Anlegg<input value={f.venue} onChange={set('venue')} /></label><label>Sted<input value={f.city} onChange={set('city')} /></label></div>
          <div className="form-row"><label>Fra<input type="date" value={f.start_date} onChange={set('start_date')} /></label><label>Til<input type="date" value={f.end_date} onChange={set('end_date')} /></label>
            <label>Basseng<select value={f.course} onChange={set('course')}><option value="LCM">50 m</option><option value="SCM">25 m</option><option value="OPEN">Strand</option></select></label></div>
          <div className="form-row"><label>Påmeldingsfrist<input type="datetime-local" value={f.entry_deadline} onChange={set('entry_deadline')} /></label>
            <label>Frist stafettrekkefølge<input type="datetime-local" value={f.relay_change_deadline} onChange={set('relay_change_deadline')} /></label></div>
          <div className="form-row"><label>Startkontingent (kr)<input type="number" value={f.fee} onChange={set('fee')} /></label><label>Lagstart (kr)<input type="number" value={f.team_fee} onChange={set('team_fee')} /></label></div>
          <button className="btn primary" disabled={!isOrganizer}>Lagre</button>
        </form>
      </section>
    </div>
  );
}
