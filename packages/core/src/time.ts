// Tider lagres som hundredeler (centisekunder, «cs»).

/** «1:02.34», «62.34», «62,34», «00:01:02.34» → 6234. Returnerer null for ugyldig input. */
export function parseTime(input: string | null | undefined): number | null {
  if (input == null) return null;
  const s = String(input).trim().replace(',', '.');
  if (!s || /^(nt|-|dns|dnf|dq)$/i.test(s)) return null;
  const m = s.match(/^(?:(\d+):)?(?:(\d+):)?(\d+)(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  let h = 0, min = 0;
  const sec = Number(m[3]);
  if (m[1] !== undefined && m[2] !== undefined) { h = Number(m[1]); min = Number(m[2]); }
  else if (m[1] !== undefined) { min = Number(m[1]); }
  const frac = m[4] ? Math.round(Number((m[4] + '00').slice(0, 3)) / 10) : 0;
  if (m[1] !== undefined && sec >= 60) return null;
  const cs = ((h * 60 + min) * 60 + sec) * 100 + frac;
  return cs > 0 ? cs : null;
}

/** 6234 → «1:02,34», 3412 → «34,12». Komma foran hundredelene, som i norsk svømming og livredning. */
export function formatTime(cs: number | null | undefined): string {
  if (cs == null || !Number.isFinite(cs)) return '–';
  const total = Math.round(cs);
  const h = Math.floor(total / 360000);
  const min = Math.floor((total % 360000) / 6000);
  const sec = Math.floor((total % 6000) / 100);
  const hund = total % 100;
  const ss = String(sec).padStart(min || h ? 2 : 1, '0') + ',' + String(hund).padStart(2, '0');
  if (h) return `${h}:${String(min).padStart(2, '0')}:${ss}`;
  if (min) return `${min}:${ss}`;
  return ss;
}

/** Lenex-format «HH:MM:SS.hh». */
export function toLenexTime(cs: number | null | undefined): string {
  if (cs == null) return 'NT';
  const h = Math.floor(cs / 360000);
  const min = Math.floor((cs % 360000) / 6000);
  const sec = Math.floor((cs % 6000) / 100);
  const hund = cs % 100;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(h)}:${p(min)}:${p(sec)}.${p(hund)}`;
}

export function fromLenexTime(s: string | null | undefined): number | null {
  if (!s || s === 'NT') return null;
  return parseTime(s);
}

/** Differanse som «+1.23». */
export function formatDiff(cs: number): string {
  return (cs >= 0 ? '+' : '−') + formatTime(Math.abs(cs));
}

export function formatOre(ore: number): string {
  return new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK' }).format(ore / 100);
}
