'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { GENDER, HEAT_STATUS, formatTime } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { eventTitle } from '@/lib/format';
import type { Heat, Meet, MeetEvent, PublicResult } from '@/lib/types';
import { currentHeat, useMeetLive, type LaneRow } from './useMeetLive';
import { ResultValue } from './ResultCell';

type Tab = 'live' | 'program' | 'resultater';

export function LiveMeet({ meet, meetEvents, initialHeats, follows, loggedIn }: {
  meet: Meet; meetEvents: MeetEvent[]; initialHeats: Heat[]; follows: string[]; loggedIn: boolean;
}) {
  const ids = useMemo(() => meetEvents.map((m) => m.id), [meetEvents]);
  const live = useMeetLive(meet.id, initialHeats, ids);
  const [tab, setTab] = useState<Tab>(meet.status === 'running' ? 'live' : meet.status === 'approved' || meet.status === 'locked' ? 'resultater' : 'program');
  const [followed, setFollowed] = useState(new Set(follows));
  const [onlyFollowed, setOnlyFollowed] = useState(false);
  const meById = useMemo(() => new Map(meetEvents.map((m) => [m.id, m])), [meetEvents]);
  const order = (h: Heat) => (meById.get(h.meet_event_id)?.number ?? 0) * 1000 + h.number;
  const cur = currentHeat(live.heats, order);

  async function toggleFollow(athleteId: string) {
    if (!loggedIn) { window.location.href = `/logg-inn?neste=/stevner/${meet.id}`; return; }
    const sb = supabaseBrowser();
    const next = new Set(followed);
    if (next.has(athleteId)) {
      await sb.from('follows').delete().eq('target_type', 'athlete').eq('target_id', athleteId);
      next.delete(athleteId);
    } else {
      await sb.from('follows').insert({ target_type: 'athlete', target_id: athleteId });
      next.add(athleteId);
    }
    setFollowed(next);
  }

  const heatView = (h: Heat) => {
    const me = meById.get(h.meet_event_id)!;
    const rows = live.byHeat.get(h.id) ?? [];
    const visible = onlyFollowed ? rows.filter((r) => r.athlete_id && followed.has(r.athlete_id)) : rows;
    if (onlyFollowed && !visible.length) return null;
    return (
      <div className="heat" key={h.id}>
        <div className="heat-head">
          <span>Øv. {me.number} · Heat {h.number}</span>
          <span className="spacer" />
          <span className={`badge ${h.status === 'running' ? 'live' : h.status === 'official' ? 'blue' : ''}`}>
            {h.status === 'running' && <span className="live-dot" />}{HEAT_STATUS[h.status]}
          </span>
        </div>
        <table className="table">
          <tbody>
            {visible.map((l) => <LaneLine key={l.entry_id} l={l} r={live.resultByEntry.get(l.entry_id)} measure={me.events?.measure}
              followed={!!l.athlete_id && followed.has(l.athlete_id)} onFollow={l.athlete_id ? () => toggleFollow(l.athlete_id!) : undefined} />)}
            {!visible.length && <tr><td className="tiny">Startlisten er ikke klar.</td></tr>}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div>
      <div className="row between">
        <div className="tabs" style={{ flex: 1 }}>
          {(['live', 'program', 'resultater'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {t === 'live' ? 'Live' : t === 'program' ? 'Program og startlister' : 'Resultater'}
            </button>
          ))}
        </div>
        <label className="check small"><input type="checkbox" checked={onlyFollowed} onChange={(e) => setOnlyFollowed(e.target.checked)} /> Bare de jeg følger ({followed.size})</label>
        <span className="tiny" title="Sanntid">{live.connected ? '● sanntid' : '○ kobler til …'}</span>
      </div>

      {tab === 'live' && (
        <div className="grid cols-2">
          <div>
            <h3>Nå</h3>
            {cur ? heatView(cur) : <p className="empty">Ingen heat er i gang.</p>}
          </div>
          <div>
            <h3>Neste</h3>
            {live.heats.filter((h) => h.status === 'scheduled' || h.status === 'marshalling').filter((h) => h.id !== cur?.id)
              .sort((a, b) => order(a) - order(b)).slice(0, 2).map(heatView)}
          </div>
        </div>
      )}

      {tab === 'program' && (
        <div className="stack">
          {meetEvents.map((me) => {
            const hs = live.heats.filter((h) => h.meet_event_id === me.id).sort((a, b) => a.number - b.number);
            return (
              <details key={me.id} className="card" open={hs.some((h) => h.status === 'running')}>
                <summary className="row"><strong>{me.number}. {eventTitle(me)}</strong><span className="spacer" /><span className="tiny">{hs.length} heat</span></summary>
                <div style={{ marginTop: 12 }}>{hs.length ? hs.map(heatView) : <p className="tiny">Heat er ikke satt opp.</p>}</div>
              </details>
            );
          })}
        </div>
      )}

      {tab === 'resultater' && (
        <div className="stack">
          {meetEvents.map((me) => {
            const rs = live.results.filter((r) => r.meet_event_id === me.id);
            if (!rs.length) return null;
            return <EventResults key={me.id} me={me} results={rs} />;
          })}
          {!live.results.length && <p className="empty">Ingen resultater ennå.</p>}
        </div>
      )}
    </div>
  );
}

function LaneLine({ l, r, measure, followed, onFollow }: { l: LaneRow; r?: PublicResult; measure?: string; followed: boolean; onFollow?: () => void }) {
  return (
    <tr className={followed ? 'me' : ''}>
      <td style={{ width: 40 }}><span className="lane">{l.lane}</span></td>
      <td>
        {l.athlete_id ? <Link href={`/utover/${l.athlete_id}`}>{l.name}</Link> : l.name}
        <div className="tiny">{l.club}</div>
      </td>
      <td className="num">{r?.place && !r.unranked ? <span className="badge">{r.place}.</span> : null}</td>
      <td className="num"><ResultValue r={r} measure={measure} /></td>
      <td style={{ width: 36 }}>
        {onFollow && <button className="btn ghost small" title={followed ? 'Slutt å følge' : 'Følg og få varsel før start'} onClick={onFollow}>{followed ? '★' : '☆'}</button>}
      </td>
    </tr>
  );
}

function EventResults({ me, results }: { me: MeetEvent; results: PublicResult[] }) {
  const unranked = results.some((r) => r.unranked);
  const sorted = [...results].sort((a, b) => {
    if (unranked) return a.name.localeCompare(b.name, 'nb');
    if (a.code !== 'OK' && b.code === 'OK') return 1;
    if (b.code !== 'OK' && a.code === 'OK') return -1;
    return (a.place ?? 999) - (b.place ?? 999);
  });
  return (
    <section className="card">
      <div className="row between">
        <h3>{me.number}. {eventTitle(me)}</h3>
        {unranked && <span className="badge green">Urangert – barneidrett</span>}
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th className="rank">{unranked ? '' : 'Pl.'}</th><th>Navn</th><th className="hide-sm">Klubb</th><th className="num">Resultat</th><th className="num hide-sm">Mellomtider</th></tr></thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id}>
                <td className="rank">{unranked ? '' : r.place ?? ''}</td>
                <td>{r.athlete_id ? <Link href={`/utover/${r.athlete_id}`}>{r.name}</Link> : r.name}{r.birth_year ? <span className="tiny"> {String(r.birth_year).slice(2)}</span> : null}</td>
                <td className="hide-sm">{r.club_name}</td>
                <td className="num"><ResultValue r={r} measure={me.events?.measure} /></td>
                <td className="num hide-sm tiny mono">{Array.isArray(r.splits) ? r.splits.map((s: any) => formatTime(s.time_cs)).join(' · ') : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny">{GENDER[me.gender]} · {results.length} resultater · status: {results[0]?.status === 'approved' ? 'godkjent av NLS' : results[0]?.status === 'locked' ? 'låst' : 'foreløpig'}</p>
    </section>
  );
}
