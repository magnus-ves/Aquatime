import Link from 'next/link';
import { MEET_KIND, MEET_STATUS } from '@livredning/core';
import { dateRange } from '@/lib/format';
import type { Meet } from '@/lib/types';

export function statusBadge(status: string) {
  const cls = status === 'running' ? 'live' : status === 'entries_open' ? 'green' : status === 'approved' ? 'blue' : status === 'locked' ? 'yellow' : '';
  return (
    <span className={`badge ${cls}`}>
      {status === 'running' && <span className="live-dot" />}
      {MEET_STATUS[status] ?? status}
    </span>
  );
}

export function MeetCard({ meet }: { meet: Meet }) {
  return (
    <Link href={`/stevner/${meet.id}`} className="meet-card">
      <span className="date">{dateRange(meet.start_date, meet.end_date)}</span>
      <strong>{meet.name}</strong>
      <span className="small muted">{[meet.venue, meet.city].filter(Boolean).join(', ')} · {MEET_KIND[meet.kind]}</span>
      <div className="row">{statusBadge(meet.status)}{meet.is_external && <span className="badge">Importert</span>}{meet.is_demo && <span className="badge yellow">Demo</span>}</div>
    </Link>
  );
}
