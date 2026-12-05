import { formatTime, resultCardLine } from '@livredning/core';
import { dateNo } from '@/lib/format';

export interface CardResult {
  name: string; time_cs: number | null; place: number | null; heat_place: number | null; unranked: boolean; code: string;
  birth_year: number | null; meets?: { name: string; start_date: string } | null;
  meet_events?: { events?: { name_nb: string; measure: string } | null } | null;
}

export function cardTexts(r: CardResult) {
  const age = r.birth_year && r.meets ? Number(r.meets.start_date.slice(0, 4)) - r.birth_year : 99;
  const timeText = r.time_cs ? formatTime(r.time_cs) : null;
  const place = r.unranked ? null : r.place ?? r.heat_place;
  return {
    event: r.meet_events?.events?.name_nb ?? '',
    main: r.code !== 'OK' ? r.code : resultCardLine({ age, place, timeText }),
    meet: r.meets ? `${r.meets.name} · ${dateNo(r.meets.start_date)}` : '',
  };
}

/** Resultatkort: tid og plassering – aldri plassering for klasser til og med 10 år. */
export function ResultCard({ r }: { r: CardResult }) {
  const t = cardTexts(r);
  return (
    <div className="result-card">
      <span style={{ fontWeight: 700, opacity: 0.9 }}>{r.name}</span>
      <span>{t.event}</span>
      <span className="big">{t.main}</span>
      <span className="small" style={{ opacity: 0.9 }}>{t.meet}</span>
    </div>
  );
}

/** Tegner kortet som PNG for deling på Instagram, Facebook og Snapchat (1080×1350). */
export async function resultCardPng(r: CardResult): Promise<Blob> {
  const t = cardTexts(r);
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1350;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 1080, 1350);
  grad.addColorStop(0, '#d7261e'); grad.addColorStop(1, '#7a120d');
  g.fillStyle = grad; g.fillRect(0, 0, 1080, 1350);
  g.strokeStyle = '#ffc400'; g.lineWidth = 120;
  g.beginPath(); g.arc(980, 120, 260, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#fff';
  g.font = '700 64px system-ui, sans-serif'; g.fillText(r.name, 80, 640);
  g.font = '500 52px system-ui, sans-serif'; g.fillText(t.event, 80, 730);
  g.font = '800 150px ui-monospace, Menlo, monospace'; g.fillText(t.main, 80, 920);
  g.font = '500 40px system-ui, sans-serif'; g.globalAlpha = 0.9; g.fillText(t.meet, 80, 1010);
  g.globalAlpha = 1; g.font = '700 36px system-ui, sans-serif'; g.fillText('LIVREDNING', 80, 1260);
  return new Promise((res) => c.toBlob((b) => res(b!), 'image/png'));
}
