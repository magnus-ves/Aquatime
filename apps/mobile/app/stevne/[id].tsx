import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { HEAT_STATUS, RESULT_CODE, formatTime } from '@livredning/core';
import { sb } from '@/lib/supabase';
import { C, s } from '@/lib/theme';
import { eventTitle } from '@/lib/format';

/** Live: øvelser med heat, startlister og resultater som oppdateres i sanntid. */
export default function MeetLive() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [meet, setMeet] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [heats, setHeats] = useState<any[]>([]);
  const [lanes, setLanes] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: m }, { data: mes }, { data: rs }] = await Promise.all([
      sb.from('meets').select('*').eq('id', id).single(),
      sb.from('meet_events').select('*, events(name_nb, measure, discipline), age_classes(name)').eq('meet_id', id).order('number'),
      sb.from('results_public').select('*').eq('meet_id', id),
    ]);
    setMeet(m); setEvents(mes ?? []); setResults(rs ?? []);
    const ids = (mes ?? []).map((x: any) => x.id);
    if (ids.length) {
      const { data: hs } = await sb.from('heats').select('*').in('meet_event_id', ids).order('number');
      setHeats(hs ?? []);
      const hids = (hs ?? []).map((h: any) => h.id);
      if (hids.length) {
        const { data: ls } = await sb.from('heat_lanes').select('heat_id, lane, entry_id, entries(athlete_id, team_id)').in('heat_id', hids);
        const aids = [...new Set((ls ?? []).map((l: any) => l.entries?.athlete_id).filter(Boolean))];
        const tids = [...new Set((ls ?? []).map((l: any) => l.entries?.team_id).filter(Boolean))];
        const [{ data: ap }, { data: tm }] = await Promise.all([
          aids.length ? sb.from('athletes_public').select('id, display_name, club_name').in('id', aids) : Promise.resolve({ data: [] as any[] }),
          tids.length ? sb.from('teams').select('id, name').in('id', tids) : Promise.resolve({ data: [] as any[] }),
        ]);
        const an = new Map((ap ?? []).map((a: any) => [a.id, a])), tn = new Map((tm ?? []).map((t: any) => [t.id, t]));
        setLanes((ls ?? []).map((l: any) => {
          const a: any = an.get(l.entries?.athlete_id), t: any = tn.get(l.entries?.team_id);
          return { ...l, name: a?.display_name ?? t?.name ?? '–', club: a?.club_name ?? '' };
        }));
      }
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
    const ch = sb.channel(`m-${id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'live_updates', filter: `meet_id=eq.${id}` }, () => load()).subscribe();
    const t = setInterval(load, 30000);
    return () => { sb.removeChannel(ch); clearInterval(t); };
  }, [id, load]);

  const current = useMemo(() => heats.find((h) => ['marshalling', 'running'].includes(h.status)), [heats]);
  if (!meet) return <Text style={s.empty}>Laster …</Text>;
  const resultFor = (entryId: string) => results.find((r) => r.entry_id === entryId);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Stack.Screen options={{ title: meet.name }} />
      {current && (() => {
        const me = events.find((e) => e.id === current.meet_event_id);
        return (
          <View style={[s.card, { backgroundColor: C.navy }]}>
            <Text style={{ color: C.yellow, fontWeight: '800' }}>{HEAT_STATUS[current.status].toUpperCase()}</Text>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>{me?.number}. {me && eventTitle(me)} – heat {current.number}</Text>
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
                <Text style={[s.muted, { fontWeight: '700' }]}>Heat {h.number} · {HEAT_STATUS[h.status]}</Text>
                {lanes.filter((l) => l.heat_id === h.id).sort((a, b) => a.lane - b.lane).map((l) => {
                  const r = resultFor(l.entry_id);
                  return (
                    <View key={l.entry_id} style={[s.between, { paddingVertical: 4 }]}>
                      <Text style={[s.mono, { width: 28 }]}>{l.lane}</Text>
                      <View style={{ flex: 1 }}><Text style={s.body}>{l.name}</Text>{!!l.club && <Text style={s.muted}>{l.club}</Text>}</View>
                      <Text style={s.mono}>{r ? (r.code !== 'OK' ? RESULT_CODE[r.code] : formatTime(r.time_cs)) : ''}</Text>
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
