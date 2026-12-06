import { useCallback } from 'react';
import { Alert, FlatList, Image, Pressable, RefreshControl, Share, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { formatTime } from '@livredning/core';
import { sb, imageUrl } from '@/lib/supabase';
import { useMe } from '@/lib/auth';
import { useCached } from '@/lib/cache';
import { C, s } from '@/lib/theme';
import { dateNo } from '@/lib/format';

const REACTIONS: [string, string][] = [['heia', '🙌'], ['fire', '🔥'], ['strong', '💪'], ['clap', '👏']];

export default function Feed() {
  const { session } = useMe();
  // Siste feed vises med en gang fra telefonen, og oppdateres i bakgrunnen.
  const { data: cached, setData: setPosts, loading, reload: load } = useCached('feed', async () => {
    const { data } = await sb.from('posts')
      .select('*, post_images(id, storage_path, width, height, sort_order, photo_tags(athlete_id)), reactions(kind, user_id), comments(count)')
      .is('hidden_reason', null).order('created_at', { ascending: false }).limit(40);
    const list = data ?? [];
    const authorIds = [...new Set(list.map((p) => p.author_id))];
    const resultIds = list.map((p) => p.result_id).filter(Boolean);
    const [{ data: profs }, { data: res }] = await Promise.all([
      authorIds.length ? sb.from('profiles').select('id, display_name').in('id', authorIds) : Promise.resolve({ data: [] as any[] }),
      resultIds.length ? sb.from('results_public').select('*, meets(name), meet_events(events(name_nb))').in('id', resultIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    const pm = new Map((profs ?? []).map((p: any) => [p.id, p.display_name])), rm = new Map((res ?? []).map((r: any) => [r.id, r]));
    return list.map((p) => ({ ...p, author: pm.get(p.author_id) || 'Medlem', result: p.result_id ? rm.get(p.result_id) : null }));
  });
  const posts = cached ?? [];
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function react(p: any, kind: string) {
    if (!session) return Alert.alert('Logg inn for å reagere');
    const uid = session.user.id;
    const mine = p.reactions.some((r: any) => r.kind === kind && r.user_id === uid);
    // Vis reaksjonen med en gang, lagre i bakgrunnen.
    setPosts((list) => list?.map((x) => x.id !== p.id ? x : {
      ...x, reactions: mine ? x.reactions.filter((r: any) => !(r.kind === kind && r.user_id === uid)) : [...x.reactions, { kind, user_id: uid }],
    }));
    const { error } = mine ? await sb.from('reactions').delete().match({ post_id: p.id, kind, user_id: uid })
      : await sb.from('reactions').insert({ post_id: p.id, kind });
    if (error) load();
  }
  function report(p: any) {
    Alert.alert('Rapporter innlegg', 'Hva gjelder det?', [
      { text: 'Jeg vil fjernes fra bildet', onPress: () => sb.from('reports').insert({ post_id: p.id, kind: 'remove_me', reason: 'Ber om å bli fjernet' }).then(() => { Alert.alert('Innlegget er skjult til det er gjennomgått.'); load(); }) },
      { text: 'Upassende innhold', onPress: () => sb.from('reports').insert({ post_id: p.id, kind: 'report', reason: 'Upassende' }).then(() => Alert.alert('Takk, NLS ser på det.')) },
      { text: 'Avbryt', style: 'cancel' },
    ]);
  }

  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad} data={posts} keyExtractor={(p) => p.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={session ? (
          <Link href="/ny-post" asChild><Pressable style={[s.btn, { marginBottom: 12 }]}><Text style={s.btnText}>Del noe fra stevnet</Text></Pressable></Link>
        ) : undefined}
        ListEmptyComponent={<Text style={s.empty}>{loading || !cached ? 'Laster …' : 'Ingen innlegg ennå.'}</Text>}
        renderItem={({ item: p }) => (
          <View style={s.card}>
            <View style={s.between}><Text style={[s.body, { fontWeight: '700' }]}>{p.author}</Text><Text style={s.muted}>{dateNo(p.created_at)}</Text></View>
            {p.result && (
              <View style={{ backgroundColor: C.navy, borderRadius: 12, padding: 12, marginTop: 8 }}>
                <Text style={{ color: C.yellow, fontWeight: '800' }}>{p.result.meet_events?.events?.name_nb}</Text>
                <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>{p.result.name}</Text>
                <Text style={{ color: '#fff' }}>{p.result.time_cs ? formatTime(p.result.time_cs) : ''}{p.result.place ? ` · ${p.result.place}. plass` : ''} · {p.result.meets?.name}</Text>
              </View>
            )}
            {!!p.body && <Text style={[s.body, { marginTop: 8 }]}>{p.body}</Text>}
            {[...p.post_images].sort((a: any, b: any) => a.sort_order - b.sort_order).map((i: any) => (
              <Image key={i.id} source={{ uri: imageUrl(i.storage_path) }} style={{ width: '100%', aspectRatio: i.width && i.height ? i.width / i.height : 4 / 3, borderRadius: 10, marginTop: 8 }} />
            ))}
            <View style={[s.row, { marginTop: 10, flexWrap: 'wrap' }]}>
              {REACTIONS.map(([k, e]) => {
                const n = p.reactions.filter((r: any) => r.kind === k).length;
                const mine = session && p.reactions.some((r: any) => r.kind === k && r.user_id === session.user.id);
                return <Pressable key={k} onPress={() => react(p, k)} style={[s.chip, mine && { borderColor: C.red }]}><Text>{e} {n || ''}</Text></Pressable>;
              })}
              <Text style={s.muted}>💬 {p.comments?.[0]?.count ?? 0}</Text>
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => Share.share({ message: `${p.body}\nhttps://livredning.no/feed#${p.id}` })}><Text style={s.muted}>Del</Text></Pressable>
              <Pressable onPress={() => report(p)}><Text style={s.muted}>  ⋯</Text></Pressable>
            </View>
          </View>
        )}
      />
    </View>
  );
}
