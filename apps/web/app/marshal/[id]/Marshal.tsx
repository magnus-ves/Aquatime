'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HEAT_STATUS } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { loadMeetFull, type MeetFull } from '@/lib/meetData';
import { entryNamer } from '@/lib/names';
import { eventTitle } from '@/lib/format';
import { SUPABASE_URL } from '@/lib/config';

/** Mobilvennlig oppstilling: neste heat, sjekk inn utøvere, meld DNS/DSQ. */
export function Marshal({ meetId }: { meetId: string }) {
  const sb = supabaseBrowser();
  const [data, setData] = useState<MeetFull | null>(null);
  const [heatId, setHeatId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const reload = useCallback(async () => setData(await loadMeetFull(sb, meetId)), [sb, meetId]);
  useEffect(() => { reload(); }, [reload]);
  const name = useMemo(() => (data ? entryNamer(data) : null), [data]);
  if (!data || !name) return <p className="empty">Laster …</p>;

  // Heat i programrekkefølge; standard er første som ikke er ferdig
  const order = new Map(data.meetEvents.map((m) => [m.id, m.number]));
  const heats = [...data.heats].sort((a, b) => (order.get(a.meet_event_id)! - order.get(b.meet_event_id)!) || a.number - b.number);
  const current = heats.find((h) => h.id === heatId) ?? heats.find((h) => !['finished', 'official'].includes(h.status));
  const idx = current ? heats.indexOf(current) : -1;
  const me = current ? data.meetEvents.find((m) => m.id === current.meet_event_id) : undefined;
  const lanes = current ? data.lanes.filter((l) => l.heat_id === current.id).sort((a, b) => a.lane - b.lane) : [];

  async function toggle(entryId: string, on: boolean) {
    const { error } = await sb.rpc('check_in', { p_entry: entryId, p_in: on });
    if (error) setMsg(error.message); else reload();
  }
  async function dns(entryId: string) {
    if (!current || !me || !confirm('Registrere DNS (ikke startet)?')) return;
    const { data: ex } = await sb.from('results').select('id').eq('meet_event_id', me.id).eq('entry_id', entryId).maybeSingle();
    const row = { meet_event_id: me.id, heat_id: current.id, entry_id: entryId, code: 'DNS', time_cs: null, place: null, source: 'manual' };
    const { error } = ex ? await sb.from('results').update(row).eq('id', ex.id) : await sb.from('results').insert(row);
    setMsg(error ? error.message : 'DNS registrert.'); reload();
  }
  async function toMarshalling() {
    if (!current) return;
    await sb.from('heats').update({ status: 'marshalling' }).eq('id', current.id);
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(`${SUPABASE_URL}/functions/v1/notify-heat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ heat_id: current.id }),
    }).then((x) => x.json()).catch(() => ({}));
    setMsg(`Heatet er kalt opp. Push-varsler sendt: ${r.sent ?? 0}.`); reload();
  }

  if (!current || !me) return <p className="empty">Ingen heat igjen å stille opp.</p>;
  const checked = lanes.filter((l) => data.entries.find((e) => e.id === l.entry_id)?.checked_in_at).length;
  return (
    <div>
      <div className="row between" style={{ margin: '12px 0' }}>
        <button className="btn" disabled={idx <= 0} onClick={() => setHeatId(heats[idx - 1].id)}>← Forrige</button>
        <select value={current.id} onChange={(e) => setHeatId(e.target.value)} style={{ maxWidth: 220 }}>
          {heats.map((h) => { const m = data.meetEvents.find((x) => x.id === h.meet_event_id); return <option key={h.id} value={h.id}>Øv. {m?.number} heat {h.number}</option>; })}
        </select>
        <button className="btn" disabled={idx >= heats.length - 1} onClick={() => setHeatId(heats[idx + 1].id)}>Neste →</button>
      </div>
      <section className="card">
        <h2 style={{ marginTop: 0 }}>{me.number}. {eventTitle(me)}</h2>
        <div className="row between"><span>Heat {current.number} · {HEAT_STATUS[current.status]}</span><b>{checked}/{lanes.length} inne</b></div>
        {msg && <p className="alert" style={{ marginTop: 8 }}>{msg}</p>}
        <div style={{ marginTop: 8 }}>
          {lanes.map((l) => {
            const en = data.entries.find((e) => e.id === l.entry_id);
            const res = data.results.find((r) => r.entry_id === l.entry_id && r.meet_event_id === me.id);
            const n = name(en);
            const inn = !!en?.checked_in_at;
            const legs = en?.team_id ? data.members.filter((m) => m.team_id === en.team_id && m.meet_event_id === me.id).sort((a, b) => a.leg - b.leg) : [];
            return (
              <div key={l.entry_id} className={`checkin-row ${inn ? 'done' : ''}`}>
                <span className="lane-no">{l.lane}</span>
                <div style={{ flex: 1 }}>
                  <b>{n.name}</b>{res?.code === 'DNS' && <span className="badge red" style={{ marginLeft: 6 }}>DNS</span>}
                  <div className="small muted">{n.club}{n.birthYear ? ` · ${n.birthYear}` : ''}</div>
                  {legs.length > 0 && <div className="tiny">{legs.map((g) => { const a = data.athletes.find((x) => x.id === g.athlete_id); return `${g.leg}. ${a ? `${a.first_name} ${a.last_name}` : '?'}`; }).join(' · ')}</div>}
                </div>
                <div className="row">
                  <button className={`btn ${inn ? '' : 'primary'}`} onClick={() => toggle(l.entry_id, !inn)}>{inn ? 'Angre' : 'Sjekk inn'}</button>
                  <button className="btn small ghost" onClick={() => dns(l.entry_id)}>DNS</button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="row between" style={{ marginTop: 12 }}>
          <button className="btn dark" onClick={toMarshalling} disabled={current.status !== 'scheduled'}>Kall opp heatet (push)</button>
          <button className="btn" onClick={() => idx < heats.length - 1 && setHeatId(heats[idx + 1].id)}>Neste heat</button>
        </div>
      </section>
      <p className="tiny" style={{ marginTop: 12 }}>DSQ meldes av dommer til sekretariatet med kode. Marshal registrerer bare oppmøte og DNS.</p>
    </div>
  );
}
