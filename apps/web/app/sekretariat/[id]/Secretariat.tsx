'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HEAT_STATUS, formatTime, parseTime, placesFromTimes } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { loadMeetFull, type MeetFull } from '@/lib/meetData';
import { entryNamer } from '@/lib/names';
import { eventTitle } from '@/lib/format';
import { SUPABASE_URL } from '@/lib/config';

interface Row { entryId: string; lane: number; time: string; place: string; code: string; dq: string; points: string; splits: string }
interface QueuedResult {
  meet_event_id: string; heat_id: string; entry_id: string; lane: number; time_cs: number | null; place: number | null;
  code: string; dq_code: string | null; judge_points: number | null; splits: { distance: number; time_cs: number | null }[]; source: 'manual';
}

const STATUS_FLOW = ['scheduled', 'marshalling', 'running', 'finished', 'official'] as const;

/** Sekretariatet: tider, plasseringer og DSQ per heat. Lagrer lokalt først og synker når nettet er tilbake. */
export function Secretariat({ meetId, isOrganizer }: { meetId: string; isOrganizer: boolean }) {
  const sb = supabaseBrowser();
  const qKey = `livredning-queue-${meetId}`;
  const [data, setData] = useState<MeetFull | null>(null);
  const [dqCodes, setDqCodes] = useState<{ code: string; description_nb: string; discipline: string | null }[]>([]);
  const [heatId, setHeatId] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [queue, setQueue] = useState<QueuedResult[]>([]);
  const [online, setOnline] = useState(true);
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try { setData(await loadMeetFull(sb, meetId)); } catch { /* frakoblet: behold forrige */ }
  }, [sb, meetId]);

  useEffect(() => {
    reload();
    sb.from('dq_codes').select('*').order('code').then(({ data }) => setDqCodes(data ?? []));
    setQueue(JSON.parse(localStorage.getItem(qKey) ?? '[]'));
    const on = () => setOnline(true), off = () => setOnline(false);
    setOnline(navigator.onLine);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    // Resultater fra tidtakerbroen (Quantum) dukker opp her automatisk.
    const ch = sb.channel(`sek-${meetId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'live_updates', filter: `meet_id=eq.${meetId}` }, () => reload()).subscribe();
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); sb.removeChannel(ch); };
  }, [sb, meetId, qKey, reload]);

  const persistQueue = (q: QueuedResult[]) => { setQueue(q); localStorage.setItem(qKey, JSON.stringify(q)); };

  const name = useMemo(() => (data ? entryNamer(data) : null), [data]);
  const heat = data?.heats.find((h) => h.id === heatId);
  const me = heat ? data!.meetEvents.find((m) => m.id === heat.meet_event_id) : undefined;
  const measure: string = me?.events?.measure ?? 'time';
  const isBeach = me?.events?.discipline === 'beach';
  const distance: number = me?.events?.distance ?? 0;

  // Fyll radene når heat velges eller data endres
  useEffect(() => {
    if (!data || !heat) { setRows([]); return; }
    const lanes = data.lanes.filter((l) => l.heat_id === heat.id).sort((a, b) => a.lane - b.lane);
    setRows(lanes.map((l) => {
      const r = data.results.find((x) => x.entry_id === l.entry_id && x.meet_event_id === heat.meet_event_id);
      const q = queue.find((x) => x.entry_id === l.entry_id && x.meet_event_id === heat.meet_event_id);
      const src = q ?? r;
      return {
        entryId: l.entry_id, lane: l.lane,
        time: src?.time_cs ? formatTime(src.time_cs) : '', place: src?.place ? String(src.place) : '',
        code: src?.code ?? 'OK', dq: src?.dq_code ?? '', points: src?.judge_points != null ? String(src.judge_points) : '',
        splits: (src?.splits ?? []).map((s: any) => formatTime(s.time_cs)).join(' '),
      };
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, heatId]);

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function pushOne(r: QueuedResult) {
    const { data: existing, error: e1 } = await sb.from('results').select('id').eq('meet_event_id', r.meet_event_id).eq('entry_id', r.entry_id).maybeSingle();
    if (e1) throw e1;
    const res = existing ? await sb.from('results').update(r).eq('id', existing.id) : await sb.from('results').insert(r);
    if (res.error) throw res.error;
  }

  async function flush(q = queue) {
    const left: QueuedResult[] = [];
    let firstErr: string | null = null;
    for (const r of q) {
      try { await pushOne(r); } catch (e: any) {
        left.push(r);
        firstErr ??= e?.message ?? 'Nettverksfeil';
      }
    }
    persistQueue(left);
    return { left: left.length, err: firstErr };
  }

  useEffect(() => { if (online && queue.length) flush().then(() => reload()); /* synk når nettet kommer tilbake */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  async function save() {
    if (!heat || !me) return;
    setBusy(true); setMsg(null);
    const parsed = rows.map((r) => {
      const splitParts = r.splits.trim() ? r.splits.trim().split(/[\s;]+/) : [];
      const step = splitParts.length ? Math.round((distance || 50 * (splitParts.length + 1)) / (splitParts.length + 1)) : 0;
      return {
        ...r, timeCs: r.code === 'OK' ? parseTime(r.time) : r.code === 'DQ' ? parseTime(r.time) : null,
        splitsCs: splitParts.map((s, i) => ({ distance: step * (i + 1), time_cs: parseTime(s) })),
      };
    });
    const bad = parsed.find((r) => r.time.trim() && r.timeCs == null);
    if (bad) { setMsg({ t: 'error', m: `Ugyldig tid i bane ${bad.lane}: «${bad.time}». Bruk f.eks. 1:05,32 eller 65,32.` }); setBusy(false); return; }
    // Basseng: plass i heatet regnes fra tidene når den ikke er fylt inn
    const autoPlaces = measure === 'time' && !isBeach
      ? new Map(placesFromTimes(parsed.filter((r) => r.code === 'OK').map((r) => ({ id: r.entryId, timeCs: r.timeCs }))).map((x) => [x.id, x.place]))
      : new Map<string, number | null>();
    const items: QueuedResult[] = parsed
      .filter((r) => r.time.trim() || r.place.trim() || r.code !== 'OK' || r.points.trim())
      .map((r) => ({
        meet_event_id: me.id, heat_id: heat.id, entry_id: r.entryId, lane: r.lane,
        time_cs: r.timeCs, place: r.code === 'DQ' ? null : r.place.trim() ? Number(r.place) : autoPlaces.get(r.entryId) ?? null,
        code: r.code, dq_code: r.code === 'DQ' && r.dq ? r.dq : null,
        judge_points: r.points.trim() ? Number(r.points.replace(',', '.')) : null,
        splits: r.splitsCs, source: 'manual',
      }));
    const merged = [...queue.filter((q) => !items.some((i) => i.entry_id === q.entry_id && i.meet_event_id === q.meet_event_id)), ...items];
    persistQueue(merged);
    const { left, err } = await flush(merged);
    if (left) setMsg({ t: 'warn', m: `${left} resultat(er) er lagret lokalt og sendes når forbindelsen er tilbake. ${err ?? ''}` });
    else {
      setMsg({ t: 'ok', m: `Lagret ${items.length} resultater for heat ${heat.number}.` });
      if (heat.status === 'running' || heat.status === 'scheduled' || heat.status === 'marshalling') await setStatus('finished', true);
    }
    await reload();
    setBusy(false);
  }

  async function setStatus(status: string, quiet = false) {
    if (!heat) return;
    const { error } = await sb.from('heats').update({ status, official_at: status === 'official' ? new Date().toISOString() : null }).eq('id', heat.id);
    if (error) { setMsg({ t: 'error', m: error.message }); return; }
    if (status === 'marshalling') {
      // Varsle følgere (push) om at heatet snart starter
      const { data: { session } } = await sb.auth.getSession();
      fetch(`${SUPABASE_URL}/functions/v1/notify-heat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ heat_id: heat.id }),
      }).then((r) => r.json()).then((j) => !quiet && setMsg({ t: 'ok', m: `Heat til oppstilling. Varsler sendt: ${j.sent ?? 0}.` })).catch(() => {});
    } else if (!quiet) setMsg({ t: 'ok', m: `Heat ${heat.number}: ${HEAT_STATUS[status]}.` });
    reload();
  }

  async function lock(on: boolean) {
    if (on && !confirm('Låse resultatlisten? Den sendes da til NLS for godkjenning.')) return;
    const { error } = await sb.rpc(on ? 'lock_meet' : 'unlock_meet', { p_meet: meetId });
    setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: on ? 'Resultatlisten er låst og sendt til NLS.' : 'Låsen er opphevet.' });
    reload();
  }

  if (!data || !name) return <p className="empty">Laster …</p>;
  const meet = data.meet;
  const codes = dqCodes.filter((c) => !c.discipline || c.discipline === (isBeach ? 'beach' : 'pool'));

  return (
    <div className="sek">
      <div className="row between" style={{ margin: '8px 0 16px' }}>
        <div className="row">
          <span className={`badge ${online ? 'ok' : 'warn'}`}>{online ? 'Tilkoblet' : 'Frakoblet – lagrer lokalt'}</span>
          {queue.length > 0 && <button className="btn small" onClick={async () => { await flush(); reload(); }}>Send {queue.length} ventende</button>}
        </div>
        {isOrganizer && (meet.status === 'locked'
          ? <button className="btn small" onClick={() => lock(false)}>Opphev lås</button>
          : meet.status !== 'approved' && <button className="btn small dark" onClick={() => lock(true)}>Lås resultatliste og send til NLS</button>)}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(220px, 300px) 1fr', alignItems: 'start' }}>
        <aside className="card" style={{ maxHeight: '75vh', overflow: 'auto', padding: 8 }}>
          {data.meetEvents.map((m) => {
            const hs = data.heats.filter((h) => h.meet_event_id === m.id);
            return (
              <div key={m.id} style={{ marginBottom: 8 }}>
                <div className="small"><b>{m.number}.</b> {eventTitle(m)}</div>
                {hs.length === 0 ? <div className="tiny muted">Ikke seedet</div> : (
                  <div className="row" style={{ flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                    {hs.map((h) => (
                      <button key={h.id} className={`btn tiny ${h.id === heatId ? 'primary' : ''}`} title={HEAT_STATUS[h.status]} onClick={() => { setHeatId(h.id); setMsg(null); }}>
                        H{h.number}{h.status === 'official' ? ' ✓' : h.status === 'finished' ? ' •' : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </aside>
        <section className="card">
          {!heat || !me ? <p className="empty">Velg et heat til venstre.</p> : (
            <>
              <div className="row between">
                <h2 style={{ margin: 0 }}>{me.number}. {eventTitle(me)} – heat {heat.number}</h2>
                <span className="badge">{HEAT_STATUS[heat.status]}</span>
              </div>
              <div className="row" style={{ flexWrap: 'wrap', margin: '10px 0' }}>
                {STATUS_FLOW.map((s) => <button key={s} className={`btn small ${heat.status === s ? 'dark' : ''}`} onClick={() => setStatus(s)}>{HEAT_STATUS[s]}</button>)}
              </div>
              {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
              <div className="table-wrap">
                <table className="table sek-table">
                  <thead><tr>
                    <th>{isBeach ? 'Pos.' : 'Bane'}</th><th>Navn</th><th>Klubb</th>
                    {measure !== 'place' && <th>{measure === 'points' ? 'Poeng' : 'Tid'}</th>}
                    <th>Plass</th><th>Status</th><th>DSQ-kode</th>{measure === 'time' && !isBeach && <th>Mellomtider</th>}
                  </tr></thead>
                  <tbody>{rows.map((r, i) => {
                    const en = data.entries.find((e) => e.id === r.entryId);
                    const n = name(en);
                    return (
                      <tr key={r.entryId} className={r.code !== 'OK' ? 'muted' : ''}>
                        <td><b>{r.lane}</b></td>
                        <td>{n.name}{en?.checked_in_at ? '' : <span className="tiny muted"> (ikke sjekket inn)</span>}</td>
                        <td className="small">{n.club}</td>
                        {measure === 'time' && <td><input className="input mono" inputMode="decimal" style={{ width: 110 }} value={r.time} placeholder="1:05,32" onChange={(e) => setRow(i, { time: e.target.value })} /></td>}
                        {measure === 'points' && <td><input className="input" inputMode="decimal" style={{ width: 80 }} value={r.points} onChange={(e) => setRow(i, { points: e.target.value })} /></td>}
                        <td><input className="input" inputMode="numeric" style={{ width: 60 }} value={r.place} placeholder={measure === 'time' && !isBeach ? 'auto' : ''} onChange={(e) => setRow(i, { place: e.target.value.replace(/\D/g, '') })} /></td>
                        <td><select className="input" value={r.code} onChange={(e) => setRow(i, { code: e.target.value })}>
                          <option value="OK">OK</option><option value="DQ">DSQ</option><option value="DNS">DNS</option><option value="DNF">DNF</option>
                        </select></td>
                        <td>{r.code === 'DQ' && <select className="input" value={r.dq} onChange={(e) => setRow(i, { dq: e.target.value })}>
                          <option value="">–</option>{codes.map((c) => <option key={c.code} value={c.code}>{c.code} {c.description_nb}</option>)}
                        </select>}</td>
                        {measure === 'time' && !isBeach && <td><input className="input mono" style={{ width: 160 }} value={r.splits} placeholder="31,20 1:05,32" onChange={(e) => setRow(i, { splits: e.target.value })} /></td>}
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
              <div className="row between" style={{ marginTop: 12 }}>
                <span className="tiny muted">{isBeach ? 'Strand: fyll inn plass i heatet. Beach flags: den som slås ut sist får plass 2.' : 'Plass regnes ut fra tidene hvis feltet står tomt. Tider fra Quantum-broen fylles inn automatisk.'}</span>
                <button className="btn primary" disabled={busy} onClick={save}>Lagre heat</button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
