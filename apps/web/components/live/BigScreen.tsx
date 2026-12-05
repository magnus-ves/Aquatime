'use client';
import { useEffect, useMemo, useState } from 'react';
import { HEAT_STATUS } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { imageUrl } from '@/lib/config';
import { eventTitle } from '@/lib/format';
import type { Heat, Meet, MeetEvent } from '@/lib/types';
import { currentHeat, useMeetLive } from './useMeetLive';
import { ResultValue } from './ResultCell';

export function BigScreen({ meet, meetEvents, initialHeats, mode }: { meet: Meet; meetEvents: MeetEvent[]; initialHeats: Heat[]; mode: 'screen' | 'overlay' }) {
  const ids = useMemo(() => meetEvents.map((m) => m.id), [meetEvents]);
  const live = useMeetLive(meet.id, initialHeats, ids);
  const meById = useMemo(() => new Map(meetEvents.map((m) => [m.id, m])), [meetEvents]);
  const order = (h: Heat) => (meById.get(h.meet_event_id)?.number ?? 0) * 1000 + h.number;
  const cur = currentHeat(live.heats, order);
  const me = cur ? meById.get(cur.meet_event_id) : undefined;
  const rows = cur ? live.byHeat.get(cur.id) ?? [] : [];
  const sorted = [...rows].sort((a, b) => {
    const ra = live.resultByEntry.get(a.entry_id), rb = live.resultByEntry.get(b.entry_id);
    const pa = ra?.heat_place ?? ra?.place ?? null, pb = rb?.heat_place ?? rb?.place ?? null;
    if (pa != null && pb != null) return pa - pb;
    if (pa != null) return -1;
    if (pb != null) return 1;
    if (ra?.time_cs && rb?.time_cs) return ra.time_cs - rb.time_cs;
    return a.lane - b.lane;
  });

  useEffect(() => {
    document.body.classList.add(mode === 'overlay' ? 'overlay' : 'screen');
    if (mode === 'overlay') document.body.style.background = 'transparent';
    document.querySelector('.topbar')?.setAttribute('style', 'display:none');
    document.querySelector('.footer')?.setAttribute('style', 'display:none');
  }, [mode]);

  if (mode === 'overlay') {
    if (!cur || !me) return null;
    return (
      <div className="lower-third">
        <div className="lt-head"><span>{eventTitle(me)}</span><span>Heat {cur.number}</span></div>
        <table><tbody>
          {sorted.map((l) => (
            <tr key={l.entry_id}><td style={{ width: '3vw' }}><b>{l.lane}</b></td><td>{l.name}</td><td style={{ opacity: 0.7 }}>{l.club}</td>
              <td style={{ textAlign: 'right' }}><ResultValue r={live.resultByEntry.get(l.entry_id)} measure={me.events?.measure} /></td></tr>
          ))}
        </tbody></table>
      </div>
    );
  }

  return (
    <div className="bigscreen">
      <div className="panel">
        <div style={{ color: 'var(--foam)', fontWeight: 500, fontSize: '1.2vw', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{meet.name}</div>
        {cur && me ? (
          <>
            <h1>{me.number}. {eventTitle(me)} – heat {cur.number}</h1>
            <div style={{ fontSize: '1.4vw', marginBottom: '1vh' }}>{HEAT_STATUS[cur.status]}</div>
            <table><tbody>
              {sorted.map((l, i) => {
                const r = live.resultByEntry.get(l.entry_id);
                return (
                  <tr key={l.entry_id} className={i === 0 && r ? 'lead' : ''}>
                    <td style={{ width: '4vw' }}><span className="lane">{l.lane}</span></td>
                    <td><b>{l.name}</b><div style={{ fontSize: '1.2vw', opacity: 0.65 }}>{l.club}</div></td>
                    <td style={{ textAlign: 'right', width: '6vw' }}>{r?.place && !r.unranked ? `${r.place}.` : ''}</td>
                    <td style={{ textAlign: 'right', width: '14vw' }}><ResultValue r={r} measure={me.events?.measure} /></td>
                  </tr>
                );
              })}
            </tbody></table>
          </>
        ) : <h1>Velkommen</h1>}
      </div>
      <div className="panel"><ScreenFeed meetId={meet.id} /></div>
    </div>
  );
}

function ScreenFeed({ meetId }: { meetId: string }) {
  const [posts, setPosts] = useState<any[]>([]);
  useEffect(() => {
    const sb = supabaseBrowser();
    const load = () => sb.from('posts').select('id, body, created_at, post_images(storage_path, sort_order)').eq('meet_id', meetId)
      .order('created_at', { ascending: false }).limit(4).then(({ data }) => setPosts(data ?? []));
    load();
    const ch = sb.channel(`screen-feed-${meetId}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts', filter: `meet_id=eq.${meetId}` }, load).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [meetId]);
  return (
    <div>
      <h2 style={{ fontSize: '1.8vw' }}>Fra stevnet</h2>
      {posts.map((p) => (
        <div key={p.id} style={{ marginBottom: '2vh' }}>
          {p.post_images?.[0] && <img src={imageUrl(p.post_images[0].storage_path)} alt="" style={{ width: '100%', borderRadius: 12, maxHeight: '28vh', objectFit: 'cover' }} />}
          <div style={{ fontSize: '1.3vw' }}>{p.body}</div>
        </div>
      ))}
    </div>
  );
}
