'use client';
import { useEffect, useState } from 'react';
import { PAYMENT_STATUS, formatOre, formatTime, lenexBytesToXml, parseLenex, lenexDocToPayload } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { eventTitle } from '@/lib/format';
import type { TabProps } from '../OrganizerMeet';

export function EntriesTab({ data, reload, notify }: TabProps) {
  const sb = supabaseBrowser();
  const [payments, setPayments] = useState<any[]>([]);
  const [importing, setImporting] = useState(false);
  useEffect(() => { sb.from('payments').select('*, clubs(name)').eq('meet_id', data.meet.id).order('created_at', { ascending: false }).then(({ data }) => setPayments(data ?? [])); }, [sb, data]);
  const clubName = new Map(data.clubs.map((c) => [c.id, c.name]));
  const athName = new Map(data.athletes.map((a) => [a.id, `${a.first_name} ${a.last_name}`]));
  const teamName = new Map(data.teams.map((t) => [t.id, t.name]));
  const byClub = new Map<string, any[]>();
  for (const e of data.entries) { const k = e.club_id ?? ''; if (!byClub.has(k)) byClub.set(k, []); byClub.get(k)!.push(e); }

  async function importLenex(file: File, what: 'entries' | 'results') {
    setImporting(true);
    try {
      const xml = lenexBytesToXml(new Uint8Array(await file.arrayBuffer()));
      const { data: events } = await sb.from('events').select('*');
      const payload = lenexDocToPayload(parseLenex(xml), (events ?? []) as any, { entries: what === 'entries', results: what === 'results' });
      const { data: res, error } = await sb.rpc('import_meet_data', { p_meet: data.meet.id, p_data: payload });
      if (error) throw error;
      const r: any = res;
      notify(r.warnings.length || payload.unmatched.length ? 'warn' : 'ok',
        `Importert: ${r.entries} påmeldinger, ${r.results} resultater, ${r.athletes} nye utøvere, ${r.clubs} nye klubber, ${r.events} nye øvelser.` +
        (payload.unmatched.length ? ` Ukjente øvelser: ${payload.unmatched.join(', ')}.` : '') + (r.warnings.length ? ` Advarsler: ${r.warnings.slice(0, 5).join(' · ')}` : ''));
      reload();
    } catch (e: any) { notify('error', e.message ?? String(e)); }
    setImporting(false);
  }
  async function scratch(e: any) {
    const { error } = await sb.from('entries').update({ scratched: !e.scratched }).eq('id', e.id);
    if (error) notify('error', error.message); else reload();
  }
  async function setPayment(e: any, status: string) {
    const { error } = await sb.from('entries').update({ payment_status: status }).eq('id', e.id);
    if (error) notify('error', error.message); else reload();
  }
  async function invoicePaid(ref: string) {
    const { error } = await sb.rpc('mark_invoice_paid', { p_reference: ref });
    if (error) notify('error', error.message); else reload();
  }
  const total = data.entries.reduce((a, e) => a + e.fee_ore, 0);
  const paid = data.entries.filter((e) => ['paid', 'free'].includes(e.payment_status)).reduce((a, e) => a + e.fee_ore, 0);

  return (
    <div className="stack">
      <section className="card">
        <div className="row between"><h2>Påmeldinger ({data.entries.length})</h2><span>Betalt {formatOre(paid)} av {formatOre(total)}</span></div>
        <div className="row">
          <label className="btn">Importer påmeldinger (Lenex)<input type="file" accept=".lef,.lxf,.xml" hidden disabled={importing} onChange={(e) => e.target.files?.[0] && importLenex(e.target.files[0], 'entries')} /></label>
          <label className="btn">Importer resultater (Lenex)<input type="file" accept=".lef,.lxf,.xml" hidden disabled={importing} onChange={(e) => e.target.files?.[0] && importLenex(e.target.files[0], 'results')} /></label>
          {importing && <span className="tiny">Importerer …</span>}
        </div>
        <p className="tiny">Påmeldinger fra klubber som bruker andre programmer, og resultater fra stevner kjørt i Splash Meet Manager. Utøvere og klubber matches på navn, fødselsår og lisens.</p>
      </section>
      {[...byClub.entries()].map(([cid, list]) => (
        <details key={cid} className="card">
          <summary className="row"><b>{clubName.get(cid) ?? 'Uten klubb'}</b><span className="spacer" /><span className="tiny">{list.length} starter · {formatOre(list.reduce((a, e) => a + e.fee_ore, 0))}</span></summary>
          <table className="table" style={{ marginTop: 8 }}><tbody>{list.map((e) => {
            const me = data.meetEvents.find((m) => m.id === e.meet_event_id);
            return (
              <tr key={e.id} style={{ opacity: e.scratched ? 0.5 : 1 }}>
                <td>{me?.number}. {me && eventTitle(me)}</td>
                <td>{e.athlete_id ? athName.get(e.athlete_id) : teamName.get(e.team_id)}</td>
                <td className="mono">{e.entry_time_cs ? formatTime(e.entry_time_cs) : 'NT'}</td>
                <td><select value={e.payment_status} onChange={(x) => setPayment(e, x.target.value)}>{Object.entries(PAYMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                <td><button className="btn small ghost" onClick={() => scratch(e)}>{e.scratched ? 'Angre strykning' : 'Stryk'}</button></td>
              </tr>
            );
          })}</tbody></table>
        </details>
      ))}
      <section className="card">
        <h2>Betalinger</h2>
        <table className="table"><thead><tr><th>Referanse</th><th>Klubb</th><th>Måte</th><th className="num">Beløp</th><th>Status</th><th /></tr></thead>
          <tbody>{payments.map((p) => (
            <tr key={p.id}><td className="mono small">{p.reference}</td><td>{p.clubs?.name}</td><td>{p.method === 'vipps' ? 'Vipps' : 'Faktura'}</td>
              <td className="num">{formatOre(p.amount_ore)}</td><td><span className={`badge ${p.status === 'paid' ? 'green' : ''}`}>{p.status}</span></td>
              <td>{p.method === 'invoice' && p.status !== 'paid' && <button className="btn small" onClick={() => invoicePaid(p.reference)}>Marker betalt</button>}</td></tr>
          ))}{!payments.length && <tr><td colSpan={6} className="tiny">Ingen betalinger ennå.</td></tr>}</tbody></table>
      </section>
    </div>
  );
}
