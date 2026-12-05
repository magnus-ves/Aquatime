import Link from 'next/link';
import { MEET_KIND, MEET_STATUS } from '@livredning/core';
import { dateNo, dateRange } from '@/lib/format';
import type { Meet } from '@/lib/types';
import { Icon } from './Icon';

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
  const live = meet.status === 'running';
  const multi = meet.start_date !== meet.end_date;
  return (
    <Link href={`/stevner/${meet.id}`} className={`meet-card ${live ? 'is-live' : ''}`}>
      <div className="cal" aria-hidden>
        <b>{dateNo(meet.start_date, { day: 'numeric' })}</b>
        <span>{dateNo(meet.start_date, { month: 'short' }).replace('.', '')}</span>
      </div>
      <div className="body">
        <strong>{meet.name}</strong>
        <span className="where"><Icon name="pin" /><span>{[meet.venue, meet.city].filter(Boolean).join(', ') || 'Sted kommer'}</span></span>
        <span className="where"><Icon name={meet.kind === 'beach' ? 'wave' : 'calendar'} /><span>{MEET_KIND[meet.kind]}{multi ? ` · ${dateRange(meet.start_date, meet.end_date)}` : ` · ${dateNo(meet.start_date, { year: 'numeric' })}`}</span></span>
        <div className="row">
          {statusBadge(meet.status)}
          {meet.is_external && <span className="badge">Importert</span>}
          {meet.is_demo && <span className="badge yellow">Demo</span>}
        </div>
      </div>
    </Link>
  );
}
