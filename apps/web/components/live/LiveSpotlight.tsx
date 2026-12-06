'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { HEAT_STATUS } from '@livredning/core';
import { eventTitle } from '@/lib/format';
import type { Heat, Meet, MeetEvent } from '@/lib/types';
import { Icon } from '../Icon';
import { currentHeat, useMeetLive } from './useMeetLive';
import type { LiveSnapshot } from './liveData';
import { ResultValue } from './ResultCell';

/** Forsidens live-panel: heatet som svømmes nå, sortert etter plassering når tidene kommer. */
export function LiveSpotlight({ meet, meetEvents, initial }: { meet: Meet; meetEvents: MeetEvent[]; initial: LiveSnapshot }) {
  const ids = useMemo(() => meetEvents.map((m) => m.id), [meetEvents]);
  const live = useMeetLive(meet.id, initial.heats, ids, initial);
  const meById = useMemo(() => new Map(meetEvents.map((m) => [m.id, m])), [meetEvents]);
  const order = (h: Heat) => (meById.get(h.meet_event_id)?.number ?? 0) * 1000 + h.number;
  const cur = currentHeat(live.heats, order);
  const me = cur ? meById.get(cur.meet_event_id) : undefined;
  const rows = cur ? [...(live.byHeat.get(cur.id) ?? [])] : [];
  rows.sort((a, b) => {
    const ra = live.resultByEntry.get(a.entry_id), rb = live.resultByEntry.get(b.entry_id);
    const pa = ra?.heat_place ?? ra?.place, pb = rb?.heat_place ?? rb?.place;
    if (pa != null && pb != null) return pa - pb;
    if (pa != null) return -1;
    if (pb != null) return 1;
    return a.lane - b.lane;
  });
  const done = live.heats.filter((h) => h.status === 'finished' || h.status === 'official').length;

  return (
    <div className="spotlight">
      <div className="spotlight-head">
        <div className="row"><span className="badge live"><span className="live-dot" />Live nå</span>{cur && <span className="meta">{HEAT_STATUS[cur.status]}</span>}</div>
        <Link href={`/stevner/${meet.id}`}>{meet.name}</Link>
        {me && cur && <span className="meta">Øvelse {me.number} · {eventTitle(me)} · Heat {cur.number}</span>}
      </div>
      {rows.slice(0, 5).map((l, i) => {
        const r = live.resultByEntry.get(l.entry_id);
        return (
          <div key={l.entry_id} className={`spotlight-row ${i === 0 && r ? 'first' : ''}`}>
            <span className="lane">{l.lane}</span>
            <div className="who"><b>{l.name}</b><span>{l.club}</span></div>
            <ResultValue r={r} measure={me?.events?.measure} />
          </div>
        );
      })}
      {!rows.length && <div className="spotlight-row"><span /><div className="who"><span>Startlisten for neste heat kommer snart.</span></div><span /></div>}
      <div className="spotlight-foot">
        <span>{done} av {live.heats.length} heat ferdig</span>
        <Link href={`/stevner/${meet.id}`}>Følg stevnet <Icon name="arrow" /></Link>
      </div>
    </div>
  );
}
