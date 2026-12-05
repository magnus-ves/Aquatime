import { StyleSheet } from 'react-native';

export const C = {
  red: '#d7262e', redSoft: '#fde8e8', yellow: '#ffc61a', navy: '#0f2542', ink: '#14171c', ink2: '#5b6472',
  line: '#e3e6eb', bg: '#f6f7f9', card: '#ffffff', green: '#1f7a45', greenSoft: '#e3f4ea',
};

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 16 },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink, marginBottom: 8 },
  h2: { fontSize: 18, fontWeight: '700', color: C.ink, marginBottom: 6 },
  body: { fontSize: 15, color: C.ink },
  muted: { fontSize: 13, color: C.ink2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  btn: { backgroundColor: C.red, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  btnGhost: { borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center', backgroundColor: C.card },
  btnGhostText: { color: C.ink, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: '#fff', color: C.ink },
  mono: { fontVariant: ['tabular-nums'], fontWeight: '700' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  chipOn: { backgroundColor: C.navy, borderColor: C.navy },
  empty: { textAlign: 'center', color: C.ink2, padding: 32 },
});
