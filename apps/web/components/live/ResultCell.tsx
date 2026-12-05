import { formatTime } from '@livredning/core';
import type { PublicResult } from '@/lib/types';

export function ResultValue({ r, measure }: { r?: PublicResult; measure?: string }) {
  if (!r) return <span className="tiny">–</span>;
  if (r.code !== 'OK') return <span className="badge red" title={r.dq_code ?? ''}>{r.code === 'DQ' ? 'DSQ' : r.code}{r.dq_code ? ` ${r.dq_code}` : ''}</span>;
  if (measure === 'points') return <span className="time">{r.judge_points ?? '–'} p</span>;
  if (measure === 'place') return r.unranked ? <span className="badge green">Fullført</span> : <span className="time">{r.heat_place ? `${r.heat_place}.` : '–'}</span>;
  return <span className="time">{formatTime(r.time_cs)}</span>;
}
