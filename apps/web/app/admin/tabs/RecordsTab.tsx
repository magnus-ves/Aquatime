'use client';
import { useEffect, useState } from 'react';
import { formatTime } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { dateNo } from '@/lib/format';

export function RecordsTab() {
  const sb = supabaseBrowser();
  const [rows, setRows] = useState<any[]>([]);
  const [prev, setPrev] = useState<Map<string, any>>(new Map());
  const load = async () => {
    const { data } = await sb.from('records').select('*, events(name_nb), age_classes(name), athletes(first_name, last_name), clubs(name)')
      .eq('status', 'pending').order('created_at');
    setRows(data ?? []);
    const { data: cur } = await sb.from('records').select('event_id, age_class_id, gender, course, time_cs, athletes(first_name, last_name)').eq('status', 'approved');
    setPrev(new Map((cur ?? []).map((r: any) => [`${r.event_id}|${r.age_class_id}|${r.gender}|${r.course}`, r])));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function decide(id: string, ok: boolean) {
    const { error } = await sb.rpc('decide_record', { p_record: id, p_approve: ok });
    if (error) alert(error.message);
    load();
  }
  return (
    <section className="card table-wrap">
      <h2>Mulige norske rekorder</h2>
      <p className="small muted">Flagges automatisk når et stevne godkjennes. Sjekk resultatlisten, banelengde og tidtaking før godkjenning.</p>
      {!rows.length ? <p className="empty">Ingen rekorder venter.</p> : (
        <table className="table">
          <thead><tr><th>Øvelse</th><th>Klasse</th><th>Utøver</th><th className="num">Tid</th><th className="num">Gjeldende</th><th>Dato</th><th /></tr></thead>
          <tbody>{rows.map((r) => {
            const p = prev.get(`${r.event_id}|${r.age_class_id}|${r.gender}|${r.course}`);
            return (
              <tr key={r.id}>
                <td>{r.events?.name_nb} ({r.course})</td><td>{r.age_classes?.name} {r.gender}</td>
                <td>{r.athletes ? `${r.athletes.first_name} ${r.athletes.last_name}` : '–'}<div className="tiny">{r.clubs?.name}</div></td>
                <td className="num mono"><b>{formatTime(r.time_cs)}</b></td>
                <td className="num mono">{p ? formatTime(p.time_cs) : '–'}</td>
                <td>{dateNo(r.set_on)}</td>
                <td className="row" style={{ justifyContent: 'flex-end' }}><button className="btn small" onClick={() => decide(r.id, false)}>Avvis</button><button className="btn small primary" onClick={() => decide(r.id, true)}>Godkjenn</button></td>
              </tr>
            );
          })}</tbody>
        </table>
      )}
    </section>
  );
}
