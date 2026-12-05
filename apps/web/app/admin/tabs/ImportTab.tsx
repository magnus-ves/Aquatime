'use client';
import { useState } from 'react';
import Link from 'next/link';
import { csvToPayload, groupCsvByMeet, lenexBytesToXml, lenexDocToPayload, parseLenex, parseResultsCsv, type ImportPayload } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';

interface Plan { name: string; date: string; city?: string; course: string; nation: string; kind: 'pool' | 'beach'; payload: ImportPayload }

/** Eksterne resultater (utlandet, eldre stevner) fra Lenex eller CSV, inn som egne stevner. */
export function ImportTab() {
  const sb = supabaseBrowser();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [approve, setApprove] = useState(true);
  const [log, setLog] = useState<{ t: string; m: string; id?: string }[]>([]);
  const [busy, setBusy] = useState(false);

  async function read(file: File) {
    setPlans([]); setErrors([]); setLog([]);
    const { data: events } = await sb.from('events').select('*');
    const evs = (events ?? []) as any[];
    try {
      if (/\.(lef|lxf|xml)$/i.test(file.name)) {
        const doc = parseLenex(lenexBytesToXml(new Uint8Array(await file.arrayBuffer())));
        const m = doc.meets[0];
        if (!m) throw new Error('Fant ingen stevner i filen');
        const payload = lenexDocToPayload(doc, evs, { entries: false, results: true });
        const beach = payload.events.some((e) => evs.find((x) => x.code === e.event_code)?.discipline === 'beach');
        setPlans([{ name: m.name, date: m.startDate ?? m.sessions[0]?.date ?? '', city: m.city, course: m.course ?? 'LCM', nation: m.nation ?? 'NOR', kind: beach ? 'beach' : 'pool', payload }]);
      } else {
        const { rows, errors } = parseResultsCsv(await file.text());
        setErrors(errors.map((e) => `Linje ${e.line}: ${e.message}`));
        setPlans(groupCsvByMeet(rows).map((g) => {
          const payload = csvToPayload(g.rows, evs);
          const beach = payload.events.some((e) => evs.find((x) => x.code === e.event_code)?.discipline === 'beach');
          return { name: g.meet, date: g.date, city: g.city, course: g.course ?? (beach ? 'OPEN' : 'LCM'), nation: 'NOR', kind: beach ? 'beach' : 'pool', payload };
        }));
      }
    } catch (e: any) { setErrors([e.message ?? String(e)]); }
  }

  async function run() {
    setBusy(true);
    const out: typeof log = [];
    for (const p of plans) {
      if (!p.date) { out.push({ t: 'error', m: `${p.name}: mangler dato` }); continue; }
      const { data: id, error } = await sb.rpc('create_external_meet', { p_name: p.name, p_date: p.date, p_city: p.city ?? null, p_course: p.course, p_nation: p.nation, p_kind: p.kind });
      if (error || !id) { out.push({ t: 'error', m: `${p.name}: ${error?.message}` }); continue; }
      const { data: r, error: e2 } = await sb.rpc('import_meet_data', { p_meet: id, p_data: p.payload });
      if (e2) { out.push({ t: 'error', m: `${p.name}: ${e2.message}`, id }); continue; }
      let extra = '';
      if (approve) { const { data: n } = await sb.rpc('approve_meet', { p_meet: id }); extra = ` Godkjent, ${n ?? 0} mulige rekorder.`; }
      out.push({ t: r.warnings?.length ? 'warn' : 'ok', id, m: `${p.name}: ${r.results} resultater, ${r.athletes} nye utøvere, ${r.clubs} nye klubber.${extra}${r.warnings?.length ? ' Advarsler: ' + r.warnings.slice(0, 5).join('; ') : ''}` });
    }
    setLog(out); setPlans([]); setBusy(false);
  }

  return (
    <div className="stack">
      <section className="card">
        <h2>Importer eksterne resultater</h2>
        <p className="small muted">Lenex (.lef/.lxf) fra andre systemer, eller CSV med kolonnene <span className="mono">stevne; dato; sted; øvelse; kjønn; fornavn; etternavn; fødselsår; klubb; tid; plass; status</span>. Utøvere matches på lisens eller navn + fødselsår + klubb, ellers opprettes de.</p>
        <input type="file" accept=".lef,.lxf,.xml,.csv,.txt" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
        {errors.length > 0 && <ul className="alert warn small" style={{ marginTop: 12 }}>{errors.slice(0, 20).map((e, i) => <li key={i}>{e}</li>)}</ul>}
      </section>
      {plans.length > 0 && (
        <section className="card table-wrap">
          <h2>Forhåndsvisning</h2>
          <table className="table">
            <thead><tr><th>Stevne</th><th>Dato</th><th>Bane</th><th className="num">Resultater</th><th className="num">Utøvere</th><th>Ukjente øvelser</th></tr></thead>
            <tbody>{plans.map((p, i) => (
              <tr key={i}>
                <td><input value={p.name} onChange={(e) => setPlans(plans.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></td>
                <td><input type="date" value={p.date} onChange={(e) => setPlans(plans.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} /></td>
                <td><select value={p.course} onChange={(e) => setPlans(plans.map((x, j) => (j === i ? { ...x, course: e.target.value } : x)))}><option>LCM</option><option>SCM</option><option>OPEN</option></select></td>
                <td className="num">{p.payload.results.length}</td><td className="num">{p.payload.athletes.length}</td>
                <td className="small">{p.payload.unmatched.join(', ') || '–'}</td>
              </tr>
            ))}</tbody>
          </table>
          <label className="row" style={{ marginTop: 12 }}><input type="checkbox" checked={approve} onChange={(e) => setApprove(e.target.checked)} /> Godkjenn med en gang (tas med i rangeringen)</label>
          <button className="btn primary" style={{ marginTop: 12 }} disabled={busy} onClick={run}>{busy ? 'Importerer …' : `Importer ${plans.length} stevne(r)`}</button>
        </section>
      )}
      {log.map((l, i) => <p key={i} className={`alert ${l.t}`}>{l.m} {l.id && <Link href={`/stevner/${l.id}`}>Åpne</Link>}</p>)}
    </div>
  );
}
