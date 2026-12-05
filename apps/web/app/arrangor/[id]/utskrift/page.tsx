import { notFound } from 'next/navigation';
import { formatTime, RESULT_CODE } from '@livredning/core';
import { supabaseServer } from '@/lib/supabase/server';
import { loadMeetFull } from '@/lib/meetData';
import { officialMeet } from '@/lib/officialPage';
import { entryNamer } from '@/lib/names';
import { dateRange, eventTitle } from '@/lib/format';
import { PrintButton } from './PrintButton';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string }> }) {
  const { id } = await params;
  const { type = 'startliste' } = await searchParams;
  const { isOfficial } = await officialMeet(id, `/arrangor/${id}/utskrift`);
  if (!isOfficial) notFound();
  const sb = await supabaseServer();
  const d = await loadMeetFull(sb, id);
  const name = entryNamer(d);
  const title = type === 'resultater' ? 'Resultatliste' : type === 'lagleder' ? 'Oversikt per klubb' : 'Startliste';
  return (
    <main className="page print">
      <div className="row between print-hide"><span /><PrintButton /></div>
      <h1>{d.meet.name}</h1>
      <p className="muted">{title} · {dateRange(d.meet.start_date, d.meet.end_date)} · {d.meet.city ?? ''}</p>
      {type === 'lagleder' ? d.clubs.map((c) => {
        const en = d.entries.filter((e) => e.club_id === c.id && !e.scratched);
        return (
          <section key={c.id} className="print-page">
            <h2>{c.name} ({en.length} starter)</h2>
            <table className="table"><tbody>{en.map((e) => {
              const me = d.meetEvents.find((m) => m.id === e.meet_event_id);
              const l = d.lanes.find((x) => x.entry_id === e.id);
              const h = l && d.heats.find((x) => x.id === l.heat_id);
              return <tr key={e.id}><td>{me?.number}. {me && eventTitle(me)}</td><td>{name(e).name}</td><td>{h ? `Heat ${h.number}, bane ${l!.lane}` : ''}</td><td className="num mono">{formatTime(e.entry_time_cs)}</td></tr>;
            })}</tbody></table>
          </section>
        );
      }) : d.meetEvents.map((me) => {
        const hs = d.heats.filter((h) => h.meet_event_id === me.id);
        if (type === 'resultater') {
          const rs = d.results.filter((r) => r.meet_event_id === me.id)
            .sort((a, b) => (a.code === 'OK' ? 0 : 1) - (b.code === 'OK' ? 0 : 1) || (a.time_cs ?? 9e9) - (b.time_cs ?? 9e9) || (a.place ?? 99) - (b.place ?? 99));
          if (!rs.length) return null;
          return (
            <section key={me.id}>
              <h2>{me.number}. {eventTitle(me)}</h2>
              <table className="table"><tbody>{rs.map((r, i) => {
                const n = name(r);
                return <tr key={r.id}><td>{r.code === 'OK' ? `${i + 1}.` : ''}</td><td>{n.name}</td><td>{n.birthYear ?? ''}</td><td>{n.club}</td>
                  <td className="num mono">{r.code === 'OK' ? (r.time_cs ? formatTime(r.time_cs) : r.place ? `${r.place}. pl.` : r.judge_points ?? '') : `${RESULT_CODE[r.code]} ${r.dq_code ?? ''}`}</td></tr>;
              })}</tbody></table>
            </section>
          );
        }
        return (
          <section key={me.id}>
            <h2>{me.number}. {eventTitle(me)}</h2>
            {hs.map((h) => (
              <table key={h.id} className="table" style={{ marginBottom: 12 }}>
                <thead><tr><th colSpan={5}>Heat {h.number}</th></tr></thead>
                <tbody>{d.lanes.filter((l) => l.heat_id === h.id).sort((a, b) => a.lane - b.lane).map((l) => {
                  const e = d.entries.find((x) => x.id === l.entry_id); const n = name(e);
                  return <tr key={l.entry_id}><td>{l.lane}</td><td>{n.name}</td><td>{n.birthYear ?? ''}</td><td>{n.club}</td><td className="num mono">{formatTime(e?.entry_time_cs)}</td></tr>;
                })}</tbody>
              </table>
            ))}
          </section>
        );
      })}
    </main>
  );
}
