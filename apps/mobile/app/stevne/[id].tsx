import { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { HEAT_STATUS, RESULT_CODE, delayMinutes, estimateStarts, fetchHeats, fetchResults, fetchSnapshot, formatDelta, formatTime, seedDelta } from '@livredning/core';
import { sb } from '@/lib/supabase';
import { useCached } from '@/lib/cache';

const clock = (d: Date) => d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Oslo' });
import { C, s } from '@/lib/theme';
import { eventTitle } from '@/lib/format';

/** Live: øvelser med heat, startlister og resultater som oppdateres i sanntid. */
export default function MeetLive() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [open, setOpen] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  // Siste kjente stevne vises med en gang; deretter holdes det ferskt med sanntid.
  const { data, setData, loading, reload: load } = useCached(`meet:${id}`, async () => {
    const [{ data: m }, { data: mes }] = await Promise.all([
      sb.from('meets').select('*').eq('id', id).single(),
      sb.from('meet_events').select('*, events(name_nb, measure, discipline), age_classes(name)').eq('meet_id', id).order('number'),
    ]);
    const snap = await fetchSnapshot<any, any>(sb, id, (mes ?? []).map((x: any) => x.id));
    return { meet: m, events: mes ?? [], ...snap };
  });
  const meet = data?.meet;
  const events: any[] = data?.events ?? [];
  const heats: any[] = data?.heats ?? [];
  const lanes: any[] = data?.lanes ?? [];
  const results: any[] = data?.results ?? [];

  useEffect(() => {
    // Bare øvelsen som endret seg hentes på nytt, og hendelser som kommer tett slås sammen.
    const pending = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = async () => {
      timer = null;
      const evs = [...pending]; pending.clear();
      for (const meId of evs) {
        const [hs, rs] = await Promise.all([fetchHeats<any>(sb, [meId]), fetchResults<any>(sb, id, meId)]);
        setData((d) => d && {
          ...d,
          heats: [...d.heats.filter((h: any) => h.meet_event_id !== meId), ...hs],
          results: [...d.results.filter((r: any) => r.meet_event_id !== meId), ...rs],
        });
      }
    };
    const ch = sb.channel(`m-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_updates', filter: `meet_id=eq.${id}` }, (p: any) => {
        const meId = p.new?.meet_event_id;
        if (!meId) { load(); return; }
        pending.add(meId);
        if (!timer) timer = setTimeout(flush, 250);
      })
      .subscribe();
    // Når appen kommer tilbake i forgrunnen: hent alt én gang (sanntid kan ha vært borte).
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') load(); });
    const tick = setInterval(() => setNow(new Date()), 30000);
    return () => { sb.removeChannel(ch); sub.remove(); clearInterval(tick); if (timer) clearTimeout(timer); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const resultByEntry = useMemo(() => new Map(results.filter((r) => r.entry_id).map((r) => [r.entry_id, r])), [results]);
  const lanesByHeat = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const l of lanes) { if (!m.has(l.heat_id)) m.set(l.heat_id, []); m.get(l.heat_id)!.push(l); }
    for (const v of m.values()) v.sort((a, b) => a.lane - b.lane);
    return m;
  }, [lanes]);
  const evNo = useMemo(() => new Map(events.map((e) => [e.id, e.number])), [events]);
  const inOrder = useMemo(() => [...heats].sort((a, b) => (evNo.get(a.meet_event_id) ?? 0) * 1000 + a.number - ((evNo.get(b.meet_event_id) ?? 0) * 1000 + b.number)), [heats, evNo]);
  const estimates = useMemo(() => estimateStarts(inOrder, now), [inOrder, now]);
  const delay = delayMinutes(inOrder, now);

  const current = useMemo(() => inOrder.find((h) => h.status === 'running') ?? inOrder.find((h) => h.status === 'marshalling'), [inOrder]);
  if (!meet) return <Text style={s.empty}>Laster …</Text>;
  const resultFor = (entryId: string) => resultByEntry.get(entryId);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Stack.Screen options={{ title: meet.name }} />
      {current && (() => {
        const me = events.find((e) => e.id === current.meet_event_id);
        return (
          <View style={[s.card, { backgroundColor: C.navy }]}>
            <Text style={{ color: C.yellow, fontWeight: '800' }}>{HEAT_STATUS[current.status].toUpperCase()}</Text>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>{me?.number}. {me && eventTitle(me)} – heat {current.number}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.7)', marginTop: 4 }}>{delay > 2 ? `${delay} min forsinket` : 'I rute'}</Text>
          </View>
        );
      })()}
      {events.map((me) => {
        const hs = heats.filter((h) => h.meet_event_id === me.id);
        const rs = results.filter((r) => r.meet_event_id === me.id && r.code === 'OK').sort((a, b) => (a.place ?? 999) - (b.place ?? 999) || (a.time_cs ?? 9e9) - (b.time_cs ?? 9e9));
        const isOpen = open === me.id;
        return (
          <Pressable key={me.id} style={s.card} onPress={() => setOpen(isOpen ? null : me.id)}>
            <View style={s.between}>
              <Text style={[s.body, { fontWeight: '700', flex: 1 }]}>{me.number}. {eventTitle(me)}</Text>
              <Text style={s.muted}>{rs.length ? `${rs.length} res.` : `${hs.length} heat`}</Text>
            </View>
            {isOpen && (rs.length ? rs.concat(results.filter((r) => r.meet_event_id === me.id && r.code !== 'OK')).map((r) => (
              <View key={r.id} style={[s.between, { paddingVertical: 6, borderTopWidth: 1, borderColor: C.line }]}>
                <Text style={[s.mono, { width: 32 }]}>{r.place ? `${r.place}.` : ''}</Text>
                <View style={{ flex: 1 }}><Text style={s.body}>{r.name}</Text><Text style={s.muted}>{r.club_name}</Text></View>
                <Text style={s.mono}>{r.code !== 'OK' ? RESULT_CODE[r.code] : r.time_cs ? formatTime(r.time_cs) : r.judge_points ?? ''}</Text>
              </View>
            )) : hs.map((h) => (
              <View key={h.id} style={{ marginTop: 8 }}>
                <Text style={[s.muted, { fontWeight: '700' }]}>Heat {h.number} · {HEAT_STATUS[h.status]}{estimates.get(h.id) && h.status !== 'running' ? ` · ca. ${clock(estimates.get(h.id)!)}` : ''}</Text>
                {(lanesByHeat.get(h.id) ?? []).map((l) => {
                  const r = resultFor(l.entry_id);
                  return (
                    <View key={l.entry_id} style={[s.between, { paddingVertical: 4 }]}>
                      <Text style={[s.mono, { width: 28 }]}>{l.lane}</Text>
                      <View style={{ flex: 1 }}><Text style={s.body}>{l.name}</Text>{!!l.club && <Text style={s.muted}>{l.club}</Text>}</View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={s.mono}>{r ? (r.code !== 'OK' ? RESULT_CODE[r.code] : formatTime(r.time_cs)) : l.entry_time_cs ? formatTime(l.entry_time_cs) : ''}</Text>
                        {(() => { const d = r?.code === 'OK' ? seedDelta(r.time_cs, l.entry_time_cs) : null; return d != null ? <Text style={{ fontSize: 12, fontWeight: '700', color: d < 0 ? C.green : C.ink2 }}>{formatDelta(d)}</Text> : null; })()}
                      </View>
                    </View>
                  );
                })}
              </View>
            )))}
          </Pressable>
        );
      })}
      <Text style={[s.muted, { textAlign: 'center' }]}>Barn til og med 10 år vises uten plassering.</Text>
    </ScrollView>
  );
}
