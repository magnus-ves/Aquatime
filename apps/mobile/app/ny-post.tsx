import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { sb } from '@/lib/supabase';
import { useMe } from '@/lib/auth';
import { C, s } from '@/lib/theme';

const MAX_IMAGES = 10;

/** Nytt innlegg med inntil 10 bilder. Bildene skaleres ned og kodes på nytt, slik at posisjon og annen EXIF fjernes. */
export default function NewPost() {
  const { session } = useMe();
  const [body, setBody] = useState('');
  const [images, setImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [tagQuery, setTagQuery] = useState('');
  const [hits, setHits] = useState<any[]>([]);
  const [tags, setTags] = useState<any[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (tagQuery.length < 2) { setHits([]); return; }
    sb.from('athletes_public').select('id, display_name, club_name, can_be_tagged').ilike('display_name', `%${tagQuery}%`).limit(8).then(({ data }) => setHits(data ?? []));
  }, [tagQuery]);

  async function pick() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX_IMAGES - images.length, exif: false, quality: 1 });
    if (!r.canceled) setImages([...images, ...r.assets].slice(0, MAX_IMAGES));
  }

  async function submit() {
    if (!session) return;
    if (!body.trim() && !images.length) return;
    if ((images.length || tags.length) && !confirmed) return Alert.alert('Bekreft samtykke', 'Alle som kan kjennes igjen på bildene må ha sagt ja. For barn under 15 må både barnet og foreldrene ha sagt ja.');
    setBusy(true);
    const { data: post, error } = await sb.from('posts').insert({ body: body.trim() }).select('id').single();
    if (error || !post) { setBusy(false); return Alert.alert('Kunne ikke poste', error?.message); }
    for (let i = 0; i < images.length; i++) {
      const a = images[i];
      const ctx = ImageManipulator.manipulate(a.uri);
      if ((a.width ?? 0) > 1600) ctx.resize({ width: 1600 });
      const rendered = await ctx.renderAsync();
      const out = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
      const bytes = await (await fetch(out.uri)).arrayBuffer();
      const path = `${session.user.id}/${post.id}/${i}.jpg`;
      const up = await sb.storage.from('post-images').upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
      if (up.error) { Alert.alert(`Bilde ${i + 1}`, up.error.message); continue; }
      const { data: img } = await sb.from('post_images').insert({ post_id: post.id, storage_path: path, width: out.width, height: out.height, sort_order: i }).select('id').single();
      if (img && tags.length) await sb.from('photo_tags').insert(tags.map((t) => ({ image_id: img.id, athlete_id: t.id })));
    }
    setBusy(false);
    router.back();
  }

  if (!session) return <Text style={s.empty}>Logg inn under Profil for å poste.</Text>;
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 12 }]}>
      <TextInput style={[s.input, { minHeight: 100, textAlignVertical: 'top' }]} multiline maxLength={4000} placeholder="Hva skjedde på stevnet?" value={body} onChangeText={setBody} />
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {images.map((a, i) => (
          <Pressable key={a.uri} onLongPress={() => setImages(images.filter((_, j) => j !== i))}>
            <Image source={{ uri: a.uri }} style={{ width: 90, height: 90, borderRadius: 8 }} />
          </Pressable>
        ))}
        {images.length < MAX_IMAGES && <Pressable onPress={pick} style={[s.btnGhost, { width: 90, height: 90, justifyContent: 'center' }]}><Text style={s.btnGhostText}>+ Bilde</Text></Pressable>}
      </ScrollView>
      {images.length > 0 && <Text style={s.muted}>Hold inne for å fjerne. Bildene lagres i EU uten posisjonsdata.</Text>}
      {images.length > 0 && (
        <View style={s.card}>
          <Text style={s.h2}>Tagg utøvere</Text>
          <TextInput style={s.input} placeholder="Søk navn" value={tagQuery} onChangeText={setTagQuery} />
          {hits.map((h) => (
            <Pressable key={h.id} disabled={!h.can_be_tagged} onPress={() => { setTags([...tags.filter((t) => t.id !== h.id), h]); setTagQuery(''); }} style={{ paddingVertical: 8, opacity: h.can_be_tagged ? 1 : 0.45 }}>
              <Text style={s.body}>{h.display_name} <Text style={s.muted}>{h.club_name}{h.can_be_tagged ? '' : ' · har ikke samtykket til tagging'}</Text></Text>
            </Pressable>
          ))}
          <View style={[s.row, { flexWrap: 'wrap', marginTop: 6 }]}>{tags.map((t) => <Pressable key={t.id} style={s.chip} onPress={() => setTags(tags.filter((x) => x.id !== t.id))}><Text>{t.display_name} ✕</Text></Pressable>)}</View>
        </View>
      )}
      {(images.length > 0 || tags.length > 0) && (
        <View style={[s.row, { alignItems: 'flex-start' }]}>
          <Switch value={confirmed} onValueChange={setConfirmed} trackColor={{ true: C.red }} />
          <Text style={[s.muted, { flex: 1 }]}>Alle som kan kjennes igjen har sagt ja til å bli vist. For barn under 15 har både barnet og foreldrene sagt ja.</Text>
        </View>
      )}
      <Pressable style={[s.btn, busy && { opacity: 0.5 }]} disabled={busy} onPress={submit}><Text style={s.btnText}>{busy ? 'Poster …' : 'Post'}</Text></Pressable>
    </ScrollView>
  );
}
