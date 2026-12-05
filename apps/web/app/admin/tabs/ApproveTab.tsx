'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MEET_STATUS } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { dateRange } from '@/lib/format';

export function ApproveTab() {
  const sb = supabaseBrowser();
  const [meets, setMeets] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  const load = () => sb.from('meets').select('id, name, start_date, end_date, city, status, locked_at, approved_at, is_external')
    .in('status', ['locked', 'approved', 'running']).order('start_date', { ascending: false }).limit(100).then(({ data }) => setMeets(data ?? []));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function approve(id: string) {
    if (!confirm('Godkjenne resultatene? De går da inn i rangeringen, og mulige rekorder flagges.')) return;
    const { data, error } = await sb.rpc('approve_meet', { p_meet: id });
    setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: `Stevnet er godkjent. ${data ?? 0} mulige rekorder flagget for vurdering.` });
    load();
  }
  async function reopen(id: string) {
    if (!confirm('Åpne stevnet igjen for arrangøren? Resultatene tas ut av rangeringen til det er godkjent på nytt.')) return;
    const { error: e1 } = await sb.from('results').update({ status: 'locked' }).eq('meet_id', id);
    const { error } = e1 ? { error: e1 } : await sb.from('meets').update({ status: 'locked', approved_at: null, approved_by: null }).eq('id', id);
    setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: 'Godkjenningen er trukket tilbake.' });
    load();
  }
  const waiting = meets.filter((m) => m.status === 'locked');
  return (
    <div className="stack">
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
      <section className="card table-wrap">
        <h2>Venter på godkjenning ({waiting.length})</h2>
        {!waiting.length ? <p className="empty">Ingen låste resultatlister venter.</p> : (
          <table className="table"><tbody>{waiting.map((m) => (
            <tr key={m.id}><td><Link href={`/stevner/${m.id}`}>{m.name}</Link>{m.is_external && <span className="badge blue" style={{ marginLeft: 6 }}>Importert</span>}</td>
              <td>{dateRange(m.start_date, m.end_date)}</td><td>{m.city}</td>
              <td className="row" style={{ justifyContent: 'flex-end' }}><Link className="btn small" href={`/arrangor/${m.id}/utskrift?type=resultater`} target="_blank">Resultatliste</Link><button className="btn small primary" onClick={() => approve(m.id)}>Godkjenn</button></td></tr>
          ))}</tbody></table>
        )}
      </section>
      <section className="card table-wrap">
        <h2>Nylig behandlet</h2>
        <table className="table"><tbody>{meets.filter((m) => m.status !== 'locked').map((m) => (
          <tr key={m.id}><td><Link href={`/stevner/${m.id}`}>{m.name}</Link></td><td>{dateRange(m.start_date, m.end_date)}</td><td>{MEET_STATUS[m.status]}</td>
            <td className="num">{m.status === 'approved' && <button className="btn small ghost" onClick={() => reopen(m.id)}>Trekk tilbake</button>}</td></tr>
        ))}</tbody></table>
      </section>
    </div>
  );
}
