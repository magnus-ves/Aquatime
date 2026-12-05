import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { HEAT_STATUS } from '@livredning/core';
import { sb, SUPABASE_URL } from '@/lib/supabase';
import { C, s } from '@/lib/theme';
import { eventTitle } from '@/lib/format';

/** Marshal på mobilen: bla gjennom heat, sjekk inn, meld DNS og kall opp heatet (push til følgere). */
export default function Marshal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [events, setEvents] = useState<any[]>([]);
  const [heats, setHeats] = useState<any[]>([]);
  const [lanes, setLanes] = useState<any[]>([]);
  const [idx, setIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: mes } = await sb.from('meet_events').select('*, events(name_nb), age_classes(name)').eq('meet_id', id).order('number');
    const ids = (mes ?? []).map((m: any) => m.id);
    const { data: hs } = ids.length ? await sb.from('heats').select('*').in('meet_event_id', ids) : { data: [] as any[] };
    const order = new Map((mes ?? []).map((m: any) => [m.id, m.number]));
    const sorted = (hs ?? []).sort((a: any, b: any) => (order.get(a.meet_event_id)! - order.get(b.meet_event_id)!) || a.number - b.number);
    const hids = sorted.map((h: any) => h.id);
    const { data: ls } = hids.length
      ? await sb.from('heat_lanes').select('heat_id, lane, entry_id, entries(id, checked_in_at, athlete_id, team_id, athletes(first_name, last_name, birth_year), teams(name), clubs(name))').in('heat_id', hids)
      : { data: [] as any[] };
    setEvents(mes ?? []); setHeats(sorted); setLanes(ls ?? []);
    setIdx((i) => i ?? Math.max(0, sorted.findIndex((h: any) => !['finished', 'official'].includes(h.status))));
    setLoading(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const heat = idx != null ? heats[idx] : undefined;
  const me = heat && events.find((e) => e.id === heat.meet_event_id);
  const rows = heat ? lanes.filter((l) => l.heat_id === heat.id).sort((a, b) => a.lane - b.lane) : [];

  async function checkIn(entryId: string, on: boolean) {
    const { error } = await sb.rpc('check_in', { p_entry: entryId, p_in: on });
    if (error) Alert.alert('Feil', error.message); else load();
  }
  async function dns(entryId: string) {
    if (!heat || !me) return;
    const { data: ex } = await sb.from('results').select('id').eq('meet_event_id', me.id).eq('entry_id', entryId).maybeSingle();
    const row = { meet_event_id: me.id, heat_id: heat.id, entry_id: entryId, code: 'DNS', source: 'manual' };
    const { error } = ex ? await sb.from('results').update(row).eq('id', ex.id) : await sb.from('results').insert(row);
    Alert.alert(error ? 'Feil' : 'DNS registrert', error?.message);
  }
  async function callUp() {
    if (!heat) return;
    await sb.from('heats').update({ status: 'marshalling' }).eq('id', heat.id);
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(`${SUPABASE_URL}/functions/v1/notify-heat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify({ heat_id: heat.id }),
    }).then((x) => x.json()).catch(() => ({}));
    Alert.alert('Heatet er kalt opp', `Push-varsler sendt: ${r.sent ?? 0}`);
    load();
  }

  if (!heat || !me) return <Text style={s.empty}>{loading ? 'Laster …' : 'Ingen heat er seedet ennå.'}</Text>;
  const inn = rows.filter((r) => r.entries?.checked_in_at).length;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Stack.Screen options={{ title: `Øv. ${me.number} · heat ${heat.number}` }} />
      <View style={[s.between, { marginBottom: 12 }]}>
        <Pressable style={s.btnGhost} disabled={idx === 0} onPress={() => setIdx((idx ?? 0) - 1)}><Text style={s.btnGhostText}>← Forrige</Text></Pressable>
        <Text style={[s.body, { fontWeight: '800' }]}>{inn}/{rows.length} inne</Text>
        <Pressable style={s.btnGhost} disabled={idx === heats.length - 1} onPress={() => setIdx((idx ?? 0) + 1)}><Text style={s.btnGhostText}>Neste →</Text></Pressable>
      </View>
      <Text style={s.h2}>{eventTitle(me)}</Text>
      <Text style={[s.muted, { marginBottom: 8 }]}>Heat {heat.number} · {HEAT_STATUS[heat.status]}</Text>
      {rows.map((l) => {
        const e = l.entries ?? {};
        const on = !!e.checked_in_at;
        return (
          <View key={l.entry_id} style={[s.card, s.between, on && { opacity: 0.55 }]}>
            <Text style={{ fontSize: 24, fontWeight: '800', width: 40 }}>{l.lane}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[s.body, { fontWeight: '700' }]}>{e.athletes ? `${e.athletes.first_name} ${e.athletes.last_name}` : e.teams?.name}</Text>
              <Text style={s.muted}>{e.clubs?.name}{e.athletes?.birth_year ? ` · ${e.athletes.birth_year}` : ''}</Text>
            </View>
            <Pressable onLongPress={() => dns(l.entry_id)} onPress={() => checkIn(l.entry_id, !on)} style={[on ? s.btnGhost : s.btn, { paddingVertical: 14 }]}>
              <Text style={on ? s.btnGhostText : s.btnText}>{on ? 'Angre' : 'Inne'}</Text>
            </Pressable>
          </View>
        );
      })}
      <Text style={[s.muted, { marginBottom: 12 }]}>Hold inne på knappen for å melde DNS.</Text>
      {heat.status === 'scheduled' && <Pressable style={[s.btn, { backgroundColor: C.navy }]} onPress={callUp}><Text style={s.btnText}>Kall opp heatet (push)</Text></Pressable>}
    </ScrollView>
  );
}
