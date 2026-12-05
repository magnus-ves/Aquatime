import { StyleSheet } from 'react-native';

export const C = {
  // Aqua Time: red = aksent (basseng sterk), yellow = skum på mørk flate, navy = dyphav
  red: '#0e7490', redSoft: '#e2f4f8', yellow: '#67e8f9', navy: '#0a2540', ink: '#0a2540', ink2: '#5b6b7f',
  line: '#dce4ec', bg: '#f4f7fa', card: '#ffffff', green: '#17794a', greenSoft: '#e3f3ea', pool: '#0891b2',
};

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 16 },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  h1: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: C.ink, marginBottom: 8 },
  h2: { fontSize: 18, fontWeight: '700', color: C.ink, marginBottom: 6 },
  body: { fontSize: 15, color: C.ink },
  muted: { fontSize: 13, color: C.ink2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  btn: { backgroundColor: C.red, borderRadius: 8, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  btnGhost: { borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center', backgroundColor: C.card },
  btnGhostText: { color: C.ink, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: '#fff', color: C.ink },
  mono: { fontVariant: ['tabular-nums'], fontWeight: '700' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  chipOn: { backgroundColor: C.navy, borderColor: C.navy },
  empty: { textAlign: 'center', color: C.ink2, padding: 32 },
});
