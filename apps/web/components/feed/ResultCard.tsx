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
      <span className="rc-event">{t.event}</span>
      <span className="rc-name">{r.name}</span>
      <span className="big">{t.main}</span>
      <span className="rc-meet">{t.meet}</span>
    </div>
  );
}

/** Tegner kortet som PNG for deling på Instagram, Facebook og Snapchat (1080×1350). */
export async function resultCardPng(r: CardResult): Promise<Blob> {
  const t = cardTexts(r);
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1350;
  const g = c.getContext('2d')!;
  await document.fonts?.ready;
  // Flat dyphav-flate, banetau i basseng-farge, logo fra logofilen (aldri skrevet som tekst).
  g.fillStyle = '#0a2540'; g.fillRect(0, 0, 1080, 1350);
  g.setLineDash([28, 20]); g.lineWidth = 4;
  [180, 300, 420].forEach((y, i) => { g.strokeStyle = i === 1 ? '#0891b2' : '#1e4470'; g.beginPath(); g.moveTo(0, y); g.lineTo(1080, y); g.stroke(); });
  g.setLineDash([]);
  const logo = await new Promise<HTMLImageElement | null>((res) => {
    const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = '/brand/aquatime-on-dark.svg';
  });
  if (logo) { const h = 64, w = (logo.naturalWidth / logo.naturalHeight || 4) * h; g.drawImage(logo, 80, 1206, w, h); }
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const font = (w: number, px: number) => `${w} ${px}px ${family}`;
  g.fillStyle = '#67e8f9'; g.font = font(500, 36);
  if ('letterSpacing' in g) (g as any).letterSpacing = '4px';
  g.fillText(t.event.toUpperCase(), 80, 640);
  if ('letterSpacing' in g) (g as any).letterSpacing = '0px';
  g.fillStyle = '#ffffff'; g.font = font(700, 68); g.fillText(r.name, 80, 740);
  g.fillStyle = '#67e8f9'; g.font = font(700, 150); g.fillText(t.main, 72, 920);
  g.fillStyle = 'rgba(255,255,255,0.65)'; g.font = font(400, 38); g.fillText(t.meet, 80, 1010);
  return new Promise((res) => c.toBlob((b) => res(b!), 'image/png'));
}
