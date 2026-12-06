import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import { formatTime } from '@livredning/core';
import { sb } from '@/lib/supabase';
import { useMe } from '@/lib/auth';
import { registerPush } from '@/lib/push';
import { C, s } from '@/lib/theme';

export default function Profile() {
  const { session, meets, isAdmin } = useMe();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [athletes, setAthletes] = useState<any[]>([]);
  const [bests, setBests] = useState<Record<string, any[]>>({});
  const [follows, setFollows] = useState<any[]>([]);
  const [push, setPush] = useState(false);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const uid = session.user.id;
      // Alt som ikke avhenger av hverandre hentes samtidig.
      const [{ data: g }, { data: f }, { data: t }] = await Promise.all([
        sb.from('guardians').select('athlete_id').eq('user_id', uid),
        sb.from('follows').select('*').eq('user_id', uid),
        sb.from('push_tokens').select('token').eq('user_id', uid).limit(1),
      ]);
      setFollows(f ?? []); setPush(!!t?.length);
      const ids = (g ?? []).map((x: any) => x.athlete_id);
      const { data: a } = await sb.from('athletes').select('id, first_name, last_name, birth_year, clubs(name)').or([`user_id.eq.${uid}`, ...(ids.length ? [`id.in.(${ids.join(',')})`] : [])].join(','));
      setAthletes(a ?? []);
      const all = await Promise.all((a ?? []).map((x: any) => sb.rpc('athlete_bests', { p_athlete: x.id })));
      setBests(Object.fromEntries((a ?? []).map((x: any, i: number) => [x.id, all[i].data ?? []])));
    })();
  }, [session]);

  async function sendCode() {
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    if (error) return Alert.alert('Feil', error.message);
    setSent(true);
  }
  async function verify() {
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    if (error) Alert.alert('Feil kode', error.message);
  }
  async function togglePush(on: boolean) {
    if (on) { const t = await registerPush(); setPush(!!t); if (!t) Alert.alert('Varsler er ikke slått på', 'Gi appen lov til å sende varsler i innstillingene.'); }
    else { await sb.from('push_tokens').delete().eq('user_id', session!.user.id); setPush(false); }
  }

  if (!session) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 12 }]}>
        <Text style={s.h1}>Logg inn</Text>
        <Text style={s.muted}>Vi sender en engangskode på e-post. Ingen passord.</Text>
        <TextInput style={s.input} placeholder="E-post" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
        {sent && <TextInput style={s.input} placeholder="Kode fra e-posten" keyboardType="number-pad" value={code} onChangeText={setCode} />}
        <Pressable style={s.btn} onPress={sent ? verify : sendCode}><Text style={s.btnText}>{sent ? 'Logg inn' : 'Send kode'}</Text></Pressable>
      </ScrollView>
    );
  }
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Text style={s.h1}>Hei!</Text>
      <Text style={[s.muted, { marginBottom: 12 }]}>{session.user.email}{isAdmin ? ' · NLS-administrator' : ''}</Text>

      <View style={[s.card, s.between]}>
        <View style={{ flex: 1 }}><Text style={s.h2}>Heat-varsler</Text><Text style={s.muted}>Få beskjed når en du følger kalles opp til start.</Text></View>
        <Switch value={push} onValueChange={togglePush} trackColor={{ true: C.red }} />
      </View>

      {meets.length > 0 && (
        <View style={s.card}>
          <Text style={s.h2}>Funksjonær</Text>
          {meets.map((m) => (
            <Link key={m.meet_id + m.role} href={{ pathname: '/marshal/[id]', params: { id: m.meet_id } }} asChild>
              <Pressable style={[s.between, { paddingVertical: 8 }]}><Text style={s.body}>{m.name}</Text><Text style={{ color: C.red, fontWeight: '700' }}>Marshal →</Text></Pressable>
            </Link>
          ))}
        </View>
      )}

      {athletes.map((a) => (
        <View key={a.id} style={s.card}>
          <Text style={s.h2}>{a.first_name} {a.last_name}</Text>
          <Text style={s.muted}>{a.clubs?.name} · {a.birth_year}</Text>
          {(bests[a.id] ?? []).slice(0, 8).map((b: any) => (
            <View key={b.event_id + (b.course ?? '')} style={[s.between, { paddingVertical: 4 }]}>
              <Text style={s.body}>{b.event_name} {b.course ? `(${b.course})` : ''}</Text><Text style={s.mono}>{b.time_cs ? formatTime(b.time_cs) : ''}</Text>
            </View>
          ))}
        </View>
      ))}
      <View style={s.card}>
        <Text style={s.h2}>Følger</Text>
        <Text style={s.muted}>{follows.length ? `${follows.length} utøvere, klubber og stevner` : 'Følg utøvere og klubber fra nettsiden for å få varsler.'}</Text>
      </View>
      <Pressable style={s.btnGhost} onPress={() => sb.auth.signOut()}><Text style={s.btnGhostText}>Logg ut</Text></Pressable>
    </ScrollView>
  );
}
