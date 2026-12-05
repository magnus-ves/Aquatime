import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { MEET_KIND, MEET_STATUS } from '@livredning/core';
import { sb } from '@/lib/supabase';
import { C, s } from '@/lib/theme';
import { dateNo } from '@/lib/format';

/** Stevner: pågående først, så kommende og nylig avsluttede. */
export default function Live() {
  const [meets, setMeets] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    const from = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
    const { data } = await sb.from('meets').select('id, name, city, start_date, end_date, status, kind')
      .gte('end_date', from).neq('status', 'draft').order('start_date').limit(60);
    const rank = (m: any) => (m.status === 'running' ? 0 : m.start_date >= new Date().toISOString().slice(0, 10) ? 1 : 2);
    setMeets((data ?? []).sort((a, b) => rank(a) - rank(b)));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <FlatList
      style={s.screen} contentContainerStyle={s.pad} data={meets} keyExtractor={(m) => m.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      ListEmptyComponent={<Text style={s.empty}>{loading ? 'Laster …' : 'Ingen stevner akkurat nå.'}</Text>}
      renderItem={({ item: m }) => (
        <Link href={{ pathname: '/stevne/[id]', params: { id: m.id } }} asChild>
          <Pressable style={[s.card, m.status === 'running' && { borderColor: C.red, borderWidth: 2 }]}>
            <View style={s.between}>
              <Text style={[s.muted, { fontWeight: '700', color: m.status === 'running' ? C.red : C.ink2 }]}>{m.status === 'running' ? '● LIVE' : MEET_STATUS[m.status]}</Text>
              <Text style={s.muted}>{MEET_KIND[m.kind]}</Text>
            </View>
            <Text style={s.h2}>{m.name}</Text>
            <Text style={s.muted}>{dateNo(m.start_date)}{m.city ? ` · ${m.city}` : ''}</Text>
          </Pressable>
        </Link>
      )}
    />
  );
}
