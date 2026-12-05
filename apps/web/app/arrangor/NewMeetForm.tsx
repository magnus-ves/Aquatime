'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

/** Steg 1: velg mal (basseng, strand eller begge), dato, sted og startkontingent. */
export function NewMeetForm({ clubs, cups }: { clubs: { id: string; name: string }[]; cups: any[] }) {
  const router = useRouter();
  const [f, setF] = useState({ name: '', venue: '', city: '', start_date: '', end_date: '', kind: 'pool', course: 'LCM', organizer_club_id: clubs[0]?.id ?? '', fee: '150', team_fee: '200', cup_id: '', template: 'standard' });
  const [err, setErr] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const sb = supabaseBrowser();
    const { data: meet, error } = await sb.from('meets').insert({
      name: f.name, venue: f.venue || null, city: f.city || null, start_date: f.start_date, end_date: f.end_date || f.start_date,
      kind: f.kind, course: f.kind === 'beach' ? 'OPEN' : f.course, organizer_club_id: f.organizer_club_id,
      entry_fee_ore: Math.round(Number(f.fee) * 100), team_entry_fee_ore: Math.round(Number(f.team_fee) * 100), cup_id: f.cup_id || null,
    }).select('id').single();
    if (error || !meet) { setErr(error?.message ?? 'Feil'); return; }
    if (f.template !== 'empty') {
      const { data: events } = await sb.from('events').select('*').eq('active', true).order('sort_order');
      const want = (events ?? []).filter((e: any) =>
        (f.kind === 'combined' || e.discipline === f.kind) && (f.template === 'standard' || !e.is_team));
      const rows: any[] = [];
      let n = 1;
      for (const ev of want) for (const g of ev.is_team ? ['X'] : ['F', 'M'])
        rows.push({ meet_id: meet.id, event_id: ev.id, gender: g, number: n++, round: 'timed_final', lanes: ev.discipline === 'beach' ? 16 : 8 });
      if (rows.length) await sb.from('meet_events').insert(rows);
    }
    router.push(`/arrangor/${meet.id}`);
  }
  return (
    <form className="form" onSubmit={submit}>
      <div className="form-row">
        <label>Navn<input required value={f.name} onChange={set('name')} placeholder="Kretsstevne Oslo 2027" /></label>
        <label>Arrangørklubb<select value={f.organizer_club_id} onChange={set('organizer_club_id')}>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      </div>
      <div className="form-row">
        <label>Mal<select value={f.kind} onChange={set('kind')}><option value="pool">Basseng</option><option value="beach">Strand</option><option value="combined">Basseng og strand</option></select></label>
        {f.kind !== 'beach' && <label>Basseng<select value={f.course} onChange={set('course')}><option value="LCM">50 m</option><option value="SCM">25 m</option></select></label>}
        <label>Øvelser<select value={f.template} onChange={set('template')}><option value="standard">Alle ILS-øvelser</option><option value="individual">Bare individuelle</option><option value="empty">Tomt program</option></select></label>
      </div>
      <div className="form-row">
        <label>Fra dato<input type="date" required value={f.start_date} onChange={set('start_date')} /></label>
        <label>Til dato<input type="date" value={f.end_date} onChange={set('end_date')} /></label>
        <label>Anlegg<input value={f.venue} onChange={set('venue')} /></label>
        <label>Sted<input value={f.city} onChange={set('city')} /></label>
      </div>
      <div className="form-row">
        <label>Startkontingent (kr per start)<input type="number" min={0} value={f.fee} onChange={set('fee')} /></label>
        <label>Lagstart (kr)<input type="number" min={0} value={f.team_fee} onChange={set('team_fee')} /></label>
        <label>Cup<select value={f.cup_id} onChange={set('cup_id')}><option value="">Ingen</option>{cups.map((c) => <option key={c.id} value={c.id}>{c.name} {c.season}</option>)}</select></label>
      </div>
      {err && <p className="alert error">{err}</p>}
      <button className="btn primary">Opprett stevne</button>
    </form>
  );
}
