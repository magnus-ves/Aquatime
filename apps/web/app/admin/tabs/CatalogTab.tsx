'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

/** Øvelser, aldersklasser, poengtabeller og DSQ-koder. */
export function CatalogTab() {
  const sb = supabaseBrowser();
  const [events, setEvents] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [tables, setTables] = useState<any[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  const load = async () => {
    const [a, b, c, d] = await Promise.all([
      sb.from('events').select('*').order('sort_order'), sb.from('age_classes').select('*').order('sort_order'),
      sb.from('points_tables').select('*').order('name'), sb.from('points_table_rows').select('*').order('place'),
    ]);
    setEvents(a.data ?? []); setClasses(b.data ?? []); setTables(c.data ?? []); setRows(d.data ?? []);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (error: any, ok: string) => { setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: ok }); load(); };

  async function saveEvent(e: any, patch: any) { const { error } = await sb.from('events').update(patch).eq('id', e.id); done(error, 'Øvelse oppdatert.'); }
  async function addEvent(f: FormData) {
    const { error } = await sb.from('events').insert({
      code: String(f.get('code')).toUpperCase(), name_nb: f.get('name_nb'), name_en: f.get('name_en') || f.get('name_nb'), ils_name: f.get('name_en') || f.get('name_nb'),
      discipline: f.get('discipline'), measure: f.get('measure'), distance: Number(f.get('distance')) || null,
      is_team: f.get('is_team') === 'on', team_size: f.get('is_team') === 'on' ? 4 : null, sort_order: 500,
    });
    done(error, 'Øvelse lagt til.');
  }
  async function addClass(f: FormData) {
    const min = Number(f.get('min')), max = Number(f.get('max'));
    const { error } = await sb.from('age_classes').insert({ code: String(f.get('code')).toUpperCase(), name: f.get('name'), min_age: min, max_age: max, ranked: max > 10, sort_order: 500 });
    done(error, max <= 10 ? 'Klassen er lagt til. Klasser til og med 10 år blir aldri rangert.' : 'Klasse lagt til.');
  }
  async function savePoints(tableId: string, text: string) {
    const pts = text.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (pts.some((p) => Number.isNaN(p))) return setMsg({ t: 'error', m: 'Bare tall, skilt med mellomrom eller komma.' });
    await sb.from('points_table_rows').delete().eq('points_table_id', tableId);
    const { error } = await sb.from('points_table_rows').insert(pts.map((p, i) => ({ points_table_id: tableId, place: i + 1, points: p })));
    done(error, 'Poengtabellen er lagret.');
  }
  async function newTable() {
    const name = prompt('Navn på poengtabellen'); if (!name) return;
    const { error } = await sb.from('points_tables').insert({ name }); done(error, 'Tabell opprettet.');
  }
  async function makeDefault(id: string) {
    await sb.from('points_tables').update({ is_default: false }).neq('id', id);
    const { error } = await sb.from('points_tables').update({ is_default: true }).eq('id', id); done(error, 'Standardtabell endret.');
  }

  return (
    <div className="stack">
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
      <section className="card table-wrap">
        <h2>Øvelser</h2>
        <table className="table">
          <thead><tr><th>Kode</th><th>Navn</th><th>Type</th><th>Måles</th><th className="num">Sortering</th><th>Aktiv</th></tr></thead>
          <tbody>{events.map((e) => (
            <tr key={e.id}>
              <td className="mono">{e.code}</td>
              <td><input defaultValue={e.name_nb} onBlur={(x) => x.target.value !== e.name_nb && saveEvent(e, { name_nb: x.target.value })} /></td>
              <td>{e.discipline === 'beach' ? 'Strand' : 'Basseng'}{e.is_team ? ' · lag' : ''}</td><td>{e.measure}</td>
              <td className="num"><input type="number" style={{ width: 70 }} defaultValue={e.sort_order} onBlur={(x) => Number(x.target.value) !== e.sort_order && saveEvent(e, { sort_order: Number(x.target.value) })} /></td>
              <td><input type="checkbox" checked={e.active} onChange={(x) => saveEvent(e, { active: x.target.checked })} /></td>
            </tr>
          ))}</tbody>
        </table>
        <form className="row" style={{ flexWrap: 'wrap', marginTop: 12 }} action={addEvent}>
          <input name="code" placeholder="Kode" required style={{ width: 90 }} /><input name="name_nb" placeholder="Norsk navn" required /><input name="name_en" placeholder="Engelsk/ILS-navn" />
          <select name="discipline"><option value="pool">Basseng</option><option value="beach">Strand</option></select>
          <select name="measure"><option value="time">Tid</option><option value="place">Plass</option><option value="points">Poeng</option></select>
          <input name="distance" type="number" placeholder="Meter" style={{ width: 80 }} />
          <label className="row small"><input type="checkbox" name="is_team" /> Lag</label>
          <button className="btn small primary">Legg til</button>
        </form>
      </section>
      <section className="card table-wrap">
        <h2>Aldersklasser</h2>
        <table className="table"><tbody>{classes.map((c) => (
          <tr key={c.id}><td className="mono">{c.code}</td><td>{c.name}</td><td>{c.min_age}–{c.max_age >= 999 ? '' : c.max_age} år</td><td>{c.ranked ? 'Rangeres' : <span className="badge yellow">Rangeres ikke</span>}</td></tr>
        ))}</tbody></table>
        <form className="row" style={{ flexWrap: 'wrap', marginTop: 12 }} action={addClass}>
          <input name="code" placeholder="Kode" required style={{ width: 90 }} /><input name="name" placeholder="Navn" required />
          <input name="min" type="number" placeholder="Fra alder" required style={{ width: 100 }} /><input name="max" type="number" placeholder="Til alder (999 = åpen)" required style={{ width: 170 }} />
          <button className="btn small primary">Legg til</button>
        </form>
      </section>
      <section className="card">
        <div className="row between"><h2>Poengtabeller (strand og cup)</h2><button className="btn small" onClick={newTable}>Ny tabell</button></div>
        {tables.map((t) => (
          <div key={t.id} style={{ borderTop: '1px solid var(--line)', padding: '12px 0' }}>
            <div className="row between"><b>{t.name}</b>{t.is_default ? <span className="badge green">Standard</span> : <button className="btn small ghost" onClick={() => makeDefault(t.id)}>Gjør til standard</button>}</div>
            <p className="tiny">Poeng for 1., 2., 3. plass osv.</p>
            <form className="row" action={(f) => savePoints(t.id, String(f.get('pts')))}>
              <input name="pts" className="mono" style={{ flex: 1 }} defaultValue={rows.filter((r) => r.points_table_id === t.id).map((r) => r.points).join(' ')} />
              <button className="btn small">Lagre</button>
            </form>
          </div>
        ))}
      </section>
    </div>
  );
}
