import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { MeetCard } from '@/components/MeetCard';
import { dateNo } from '@/lib/format';
import type { Meet } from '@/lib/types';

export const metadata = { title: 'Stevner' };
export const dynamic = 'force-dynamic';

export default async function Meets({ searchParams }: { searchParams: Promise<{ ar?: string; type?: string }> }) {
  const sp = await searchParams;
  const thisYear = new Date().getFullYear();
  const year = Number(sp.ar) || thisYear;
  const sb = await supabaseServer();
  let q = sb.from('meets').select('*').gte('start_date', `${year}-01-01`).lte('start_date', `${year}-12-31`).order('start_date');
  if (sp.type) q = q.eq('kind', sp.type);
  const { data } = await q;
  const meets = (data ?? []) as Meet[];
  const byMonth = new Map<string, Meet[]>();
  for (const m of meets) {
    const k = m.start_date.slice(0, 7);
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k)!.push(m);
  }
  const href = (o: { ar?: number; type?: string }) => {
    const p = new URLSearchParams();
    const y = o.ar ?? year; const t = o.type ?? sp.type ?? '';
    if (y !== thisYear) p.set('ar', String(y));
    if (t) p.set('type', t);
    const s = p.toString();
    return `/stevner${s ? `?${s}` : ''}`;
  };
  const kinds = [['', 'Alle'], ['pool', 'Basseng'], ['beach', 'Strand'], ['combined', 'Basseng og strand']];
  return (
    <main className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Terminliste</span>
          <h1>Stevner {year}</h1>
          <p>{meets.length} stevner{sp.type ? ` · ${kinds.find((k) => k[0] === sp.type)?.[1].toLowerCase()}` : ''}. Velg et stevne for program, startlister og live resultater.</p>
        </div>
        <div className="row">
          <nav className="segmented">{[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => <Link key={y} href={href({ ar: y })} className={y === year ? 'active' : ''}>{y}</Link>)}</nav>
        </div>
      </div>
      <nav className="segmented" style={{ marginBottom: 32 }}>{kinds.map(([k, l]) => <Link key={k} href={href({ type: k })} className={(sp.type ?? '') === k ? 'active' : ''}>{l}</Link>)}</nav>
      {meets.length ? [...byMonth].sort((a, b) => a[0].localeCompare(b[0])).map(([k, ms]) => (
        <section key={k} style={{ marginBottom: 40 }}>
          <div className="section-head"><h2 style={{ textTransform: 'capitalize' }}>{dateNo(`${k}-01`, { month: 'long' })}</h2><span className="tiny">{ms.length} {ms.length === 1 ? 'stevne' : 'stevner'}</span></div>
          <div className="grid cols-3">{ms.map((m) => <MeetCard key={m.id} meet={m} />)}</div>
        </section>
      )) : <p className="empty">Ingen stevner i {year}.</p>}
    </main>
  );
}
