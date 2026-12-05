import { formatTime } from '@livredning/core';

const COLORS = ['#d7261e', '#1d5fa8', '#1f8a4c', '#b7791f', '#6b46c1', '#0f766e'];

/** Enkel linjegraf over tider per øvelse (lavere er bedre, så aksen er snudd). */
export function ProgressChart({ series }: { series: { name: string; points: { date: string; cs: number }[] }[] }) {
  const W = 640, H = 220, P = 36;
  const all = series.flatMap((s) => s.points);
  const t0 = Math.min(...all.map((p) => +new Date(p.date)));
  const t1 = Math.max(...all.map((p) => +new Date(p.date)));
  return (
    <div className="grid cols-2">
      {series.map((s, i) => {
        const min = Math.min(...s.points.map((p) => p.cs)), max = Math.max(...s.points.map((p) => p.cs));
        const x = (d: string) => P + ((+new Date(d) - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
        const y = (cs: number) => P + ((cs - min) / Math.max(1, max - min)) * (H - 2 * P);
        const path = s.points.map((p, k) => `${k ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.cs).toFixed(1)}`).join('');
        return (
          <figure key={s.name} style={{ margin: 0 }}>
            <figcaption className="small"><b>{s.name}</b> <span className="tiny">beste {formatTime(min)}</span></figcaption>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Utvikling ${s.name}`}>
              <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="var(--line)" />
              <text x={4} y={P + 4} fontSize="12" fill="var(--ink-3)">{formatTime(min)}</text>
              <text x={4} y={H - P} fontSize="12" fill="var(--ink-3)">{formatTime(max)}</text>
              <path d={path} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="2.5" />
              {s.points.map((p, k) => <circle key={k} cx={x(p.date)} cy={y(p.cs)} r="4" fill={COLORS[i % COLORS.length]}><title>{p.date}: {formatTime(p.cs)}</title></circle>)}
            </svg>
          </figure>
        );
      })}
    </div>
  );
}
