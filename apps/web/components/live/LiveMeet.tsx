'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { HEAT_STATUS, delayMinutes, estimateStarts, formatDelta, formatTime, heatsAhead, seedDelta } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { eventTitle, timeNo } from '@/lib/format';
import type { Heat, Meet, MeetEvent, PublicResult } from '@/lib/types';
import { currentHeat, useMeetLive, type LaneRow } from './useMeetLive';
import type { LiveSnapshot } from './liveData';
import { ResultValue } from './ResultCell';
import { Icon } from '../Icon';

type Tab = 'live' | 'program' | 'resultater';

export function LiveMeet({ meet, meetEvents, initial, follows, loggedIn, header, children }: {
  meet: Meet; meetEvents: MeetEvent[]; initial: LiveSnapshot; follows: string[]; loggedIn: boolean;
  header?: React.ReactNode; children?: React.ReactNode;
}) {
  const ids = useMemo(() => meetEvents.map((m) => m.id), [meetEvents]);
  const live = useMeetLive(meet.id, initial.heats, ids, initial);
  const [tab, setTab] = useState<Tab>(meet.status === 'running' ? 'live' : meet.status === 'approved' || meet.status === 'locked' ? 'resultater' : 'program');
  const [followed, setFollowed] = useState(new Set(follows));
  const [onlyFollowed, setOnlyFollowed] = useState(false);
  const meById = useMemo(() => new Map(meetEvents.map((m) => [m.id, m])), [meetEvents]);
  const order = (h: Heat) => (meById.get(h.meet_event_id)?.number ?? 0) * 1000 + h.number;
  const cur = currentHeat(live.heats, order);
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const inOrder = useMemo(() => [...live.heats].sort((a, b) => order(a) - order(b)), [live.heats]); // eslint-disable-line react-hooks/exhaustive-deps
  const estimates = useMemo(() => estimateStarts(inOrder, now), [inOrder, now]);
  const delay = delayMinutes(inOrder, now);
  const q = query.trim().toLowerCase();
  const matches = (l: LaneRow) => !q || l.name.toLowerCase().includes(q) || l.club.toLowerCase().includes(q);

  // «Mine utøvere» (som i Meet Mobile): kommende starter for dem du følger, med bane og beregnet tid.
  const mine = useMemo(() => {
    if (!followed.size) return [];
    const heatById = new Map(live.heats.map((h) => [h.id, h]));
    return live.lanes
      .filter((l) => l.athlete_id && followed.has(l.athlete_id))
      .map((l) => ({ l, h: heatById.get(l.heat_id)! }))
      .filter(({ h }) => h && (h.status === 'scheduled' || h.status === 'marshalling' || h.status === 'running'))
      .sort((a, b) => order(a.h) - order(b.h))
      .slice(0, 6);
  }, [live.lanes, live.heats, followed]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const heatView = (h: Heat, now = false) => {
    const me = meById.get(h.meet_event_id)!;
    const rows = live.byHeat.get(h.id) ?? [];
    const visible = (onlyFollowed ? rows.filter((r) => r.athlete_id && followed.has(r.athlete_id)) : rows).filter(matches);
    if ((onlyFollowed || q) && !visible.length) return null;
    const est = estimates.get(h.id);
    return (
      <div className={`heat ${now ? 'now' : ''}`} key={h.id}>
        <div className="heat-head">
          <div className="t">
            <b>{now ? eventTitle(me) : `Heat ${h.number}`}</b>
            <span>{now ? `Øvelse ${me.number} · Heat ${h.number}` : `Øvelse ${me.number} · ${eventTitle(me)}`}{est && h.status !== 'running' ? ` · ca. ${timeNo(est.toISOString())}` : ''}</span>
          </div>
          <span className="spacer" />
          <span className={`badge ${h.status === 'running' ? 'live' : h.status === 'official' ? 'blue' : h.status === 'finished' ? 'green' : ''}`}>
            {h.status === 'running' && <span className="live-dot" />}{HEAT_STATUS[h.status]}
          </span>
        </div>
        {visible.length ? (
          <ul className="lanes">
            {visible.map((l) => <LaneLine key={l.entry_id} l={l} r={live.resultByEntry.get(l.entry_id)} measure={me.events?.measure} hit={!!q}
              followed={!!l.athlete_id && followed.has(l.athlete_id)} onFollow={l.athlete_id ? () => toggleFollow(l.athlete_id!) : undefined} />)}
          </ul>
        ) : <p className="note">Startlisten er ikke klar.</p>}
      </div>
    );
  };

  const nextHeats = live.heats.filter((h) => (h.status === 'scheduled' || h.status === 'marshalling') && h.id !== cur?.id)
    .sort((a, b) => order(a) - order(b)).slice(0, 3);
  const done = live.heats.filter((h) => h.status === 'finished' || h.status === 'official').length;
  const pct = live.heats.length ? Math.round((done / live.heats.length) * 100) : 0;
  const tabLabel = (t: Tab) => (t === 'live' ? 'Live' : t === 'program' ? 'Program og startlister' : 'Resultater');

  return (
    <>
      <div className="meet-hero">
        <div className="meet-hero-inner">
          {header}
          <div className="tabs" role="tablist">
            {(['live', 'program', 'resultater'] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{tabLabel(t)}</button>
            ))}
          </div>
        </div>
      </div>
      <main className="page" style={{ paddingTop: 32 }}>
        <div className="live-bar">
          <div className="progress" aria-label="Fremdrift">
            <span>{done} av {live.heats.length} heat ferdig</span>
            <div className="track"><div className="fill" style={{ width: `${pct}%` }} /></div>
          </div>
          <span className={`badge ${delay > 2 ? 'yellow' : 'green'}`} title="Sammenlignet med planlagt tid for heatet som pågår">{delay > 2 ? `${delay} min forsinket` : 'I rute'}</span>
          <span className="spacer" />
          <input className="search" type="search" placeholder="Finn utøver eller klubb" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Finn utøver eller klubb" />
          <label className="check"><input type="checkbox" checked={onlyFollowed} onChange={(e) => setOnlyFollowed(e.target.checked)} /> Bare de jeg følger ({followed.size})</label>
          <span className={`conn ${live.connected ? 'on' : ''}`}><i />{live.connected ? 'Sanntid' : 'Kobler til'}</span>
        </div>

        {tab === 'live' && mine.length > 0 && (
          <section className="mine">
            <div className="col-title"><h2>Dine utøvere</h2></div>
            <div className="mine-list">
              {mine.map(({ l, h }) => {
                const me = meById.get(h.meet_event_id)!;
                const ahead = heatsAhead(inOrder, h.id);
                const est = estimates.get(h.id);
                return (
                  <div key={l.entry_id} className={`mine-card ${h.status === 'running' ? 'now' : ''}`}>
                    <span className="lane">{l.lane}</span>
                    <div className="who"><b>{l.name}</b><span>{eventTitle(me)} · Heat {h.number}</span></div>
                    <div className="when">
                      <b>{h.status === 'running' ? 'Svømmer nå' : ahead === 0 ? 'Neste heat' : ahead != null ? `Om ${ahead} heat` : HEAT_STATUS[h.status]}</b>
                      {est && h.status !== 'running' && <span>ca. {timeNo(est.toISOString())}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'live' && (
          <div className="live-grid">
            <section>
              <div className="col-title"><h2>Nå</h2></div>
              {cur ? heatView(cur, true) : <p className="empty">Ingen heat er i gang.</p>}
            </section>
            <section>
              <div className="col-title"><h2>Neste</h2></div>
              {nextHeats.length ? nextHeats.map((h) => heatView(h)) : <p className="empty">Ingen flere heat er satt opp.</p>}
            </section>
          </div>
        )}

        {tab === 'program' && (
          <div>
            {meetEvents.map((me) => {
              const hs = live.heats.filter((h) => h.meet_event_id === me.id).sort((a, b) => a.number - b.number);
              const running = hs.some((h) => h.status === 'running');
              const fin = hs.filter((h) => h.status === 'finished' || h.status === 'official').length;
              return (
                <details key={me.id} className={`event-block ${running ? 'has-live' : ''}`} open={running}>
                  <summary>
                    <span className="no">{me.number}</span>
                    <span className="t"><b>{eventTitle(me)}</b><span>{hs.length} heat{hs.length && fin ? ` · ${fin} ferdig` : ''}</span></span>
                    {running && <span className="badge live"><span className="live-dot" />Pågår</span>}
                    <Icon name="chevron" className="chev" />
                  </summary>
                  <div className="inner">{hs.length ? hs.map((h) => heatView(h)) : <p className="tiny">Heat er ikke satt opp.</p>}</div>
                </details>
              );
            })}
          </div>
        )}

        {tab === 'resultater' && (
          <div>
            {meetEvents.map((me) => {
              const rs = live.results.filter((r) => r.meet_event_id === me.id);
              if (!rs.length) return null;
              return <EventResults key={me.id} me={me} results={rs} />;
            })}
            {!live.results.length && <p className="empty">Ingen resultater ennå.</p>}
          </div>
        )}
        {children}
      </main>
    </>
  );
}

function LaneLine({ l, r, measure, followed, onFollow, hit }: { l: LaneRow; r?: PublicResult; measure?: string; followed: boolean; onFollow?: () => void; hit?: boolean }) {
  const place = r?.place && !r.unranked ? r.heat_place ?? r.place : null;
  const delta = measure === 'time' && r?.code === 'OK' ? seedDelta(r.time_cs, l.entry_time_cs) : null;
  return (
    <li className={`lane-row ${followed || hit ? 'me' : ''}`}>
      <span className="lane">{l.lane}</span>
      <div className="who">
        {l.athlete_id ? <Link href={`/utover/${l.athlete_id}`}>{l.name}</Link> : <b>{l.name}</b>}
        <span>{l.club}{l.entry_time_cs && measure === 'time' ? ` · påmeldt ${formatTime(l.entry_time_cs)}` : ''}</span>
      </div>
      <span className="pl">{place ? <span className={`place ${place <= 3 ? `p${place}` : ''}`}>{place}</span> : null}</span>
      <span className="res">
        <ResultValue r={r} measure={measure} />
        {delta != null && <span className={`delta ${delta < 0 ? 'faster' : ''}`} title="Mot påmeldt tid">{formatDelta(delta)}</span>}
      </span>
      {onFollow ? (
        <button className={`star ${followed ? 'on' : ''}`} aria-pressed={followed} title={followed ? 'Slutt å følge' : 'Følg og få varsel før start'} onClick={onFollow}>
          <Icon name="star" />
        </button>
      ) : <span />}
    </li>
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
    <section className="event-block">
      <header>
        <span className="no">{me.number}</span>
        <span className="t"><b>{eventTitle(me)}</b><span>{results.length} resultater · {results[0]?.status === 'approved' ? 'godkjent av NLS' : results[0]?.status === 'locked' ? 'låst' : 'foreløpig'}</span></span>
        {unranked && <span className="badge green">Urangert, barneidrett</span>}
      </header>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th className="rank">{unranked ? '' : 'Pl.'}</th><th>Navn</th><th className="hide-sm">Klubb</th><th className="num">Resultat</th><th className="num hide-sm">Mellomtider</th></tr></thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id}>
                <td className="rank">{unranked || !r.place ? '' : <span className={`rank-chip ${r.place <= 3 ? `p${r.place}` : ''}`}>{r.place}</span>}</td>
                <td>{r.athlete_id ? <Link href={`/utover/${r.athlete_id}`}>{r.name}</Link> : <b>{r.name}</b>}{r.birth_year ? <span className="tiny"> {String(r.birth_year).slice(2)}</span> : null}<span className="sub show-sm">{r.club_name}</span></td>
                <td className="hide-sm muted">{r.club_name}</td>
                <td className="num"><ResultValue r={r} measure={me.events?.measure} /></td>
                <td className="num hide-sm tiny mono">{Array.isArray(r.splits) ? r.splits.map((s: any) => formatTime(s.time_cs)).join(' · ') : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
