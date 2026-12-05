import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { formatTime } from '@livredning/core';
import { sb } from '@/lib/supabase';
import { C, s } from '@/lib/theme';

/** Nasjonal rangering: basseng (beste tid) og strand (plasseringspoeng siste 12 mnd). */
export default function Ranking() {
  const [kind, setKind] = useState<'pool' | 'beach'>('pool');
  const [gender, setGender] = useState<'F' | 'M'>('F');
  const [events, setEvents] = useState<any[]>([]);
  const [eventId, setEventId] = useState<string | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    sb.from('events').select('id, name_nb, discipline, is_team, measure').eq('active', true).order('sort_order').then(({ data }) => setEvents(data ?? []));
  }, []);
  const list = events.filter((e) => e.discipline === kind && !e.is_team);
  useEffect(() => { if (list.length && !list.some((e) => e.id === eventId)) setEventId(kind === 'beach' ? null : list[0].id); }, [kind, events]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    (async () => {
      setLoading(true);
      if (kind === 'pool') {
        if (!eventId) { setRows([]); setLoading(false); return; }
        const { data } = await sb.rpc('pool_ranking', { p_event: eventId, p_gender: gender, p_season: new Date().getFullYear() });
        setRows(data ?? []);
      } else {
        const from = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
        const { data } = await sb.rpc('beach_ranking', { p_gender: gender, p_event: eventId, p_from: from, p_best_n: 5 });
        setRows(data ?? []);
      }
      setLoading(false);
    })();
  }, [kind, gender, eventId]);

  const Chip = ({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) => (
    <Pressable onPress={onPress} style={[s.chip, on && s.chipOn]}><Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600' }}>{label}</Text></Pressable>
  );
  return (
    <View style={s.screen}>
      <View style={[s.pad, { gap: 8, paddingBottom: 4 }]}>
        <View style={s.row}>
          <Chip on={kind === 'pool'} label="Basseng" onPress={() => setKind('pool')} />
          <Chip on={kind === 'beach'} label="Strand" onPress={() => setKind('beach')} />
          <View style={{ flex: 1 }} />
          <Chip on={gender === 'F'} label="Kvinner" onPress={() => setGender('F')} />
          <Chip on={gender === 'M'} label="Menn" onPress={() => setGender('M')} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {kind === 'beach' && <Chip on={!eventId} label="Samlet" onPress={() => setEventId(null)} />}
          {list.map((e) => <Chip key={e.id} on={eventId === e.id} label={e.name_nb} onPress={() => setEventId(e.id)} />)}
        </ScrollView>
      </View>
      <FlatList
        contentContainerStyle={s.pad} data={rows} keyExtractor={(r) => r.athlete_id}
        ListEmptyComponent={<Text style={s.empty}>{loading ? 'Laster …' : 'Ingen godkjente resultater ennå.'}</Text>}
        renderItem={({ item: r }) => (
          <View style={[s.card, s.between, { paddingVertical: 10 }]}>
            <Text style={[s.mono, { width: 36, color: r.rank <= 3 ? C.red : C.ink }]}>{r.rank}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[s.body, { fontWeight: '600' }]}>{r.name}</Text>
              <Text style={s.muted}>{r.club_name}{r.birth_year ? ` · ${r.birth_year}` : ''}{kind === 'beach' ? ` · ${r.meets_counted} stevner` : r.meet_name ? ` · ${r.meet_name}` : ''}</Text>
            </View>
            <Text style={s.mono}>{kind === 'pool' ? formatTime(r.time_cs) : `${Number(r.points)} p`}</Text>
          </View>
        )}
      />
    </View>
  );
}
