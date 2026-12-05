import { supabaseServer } from '@/lib/supabase/server';
import { MeetCard } from '@/components/MeetCard';
import type { Meet } from '@/lib/types';

export const metadata = { title: 'Stevner' };
export const dynamic = 'force-dynamic';

export default async function Meets({ searchParams }: { searchParams: Promise<{ ar?: string; type?: string }> }) {
  const sp = await searchParams;
  const year = Number(sp.ar) || new Date().getFullYear();
  const sb = await supabaseServer();
  let q = sb.from('meets').select('*').gte('start_date', `${year}-01-01`).lte('start_date', `${year}-12-31`).order('start_date');
  if (sp.type) q = q.eq('kind', sp.type);
  const { data } = await q;
  const meets = (data ?? []) as Meet[];
  return (
    <main className="page">
      <h1>Stevner {year}</h1>
      <form className="filters">
        <label>År<select name="ar" defaultValue={year}>{[0, 1, 2, 3].map((i) => <option key={i}>{new Date().getFullYear() + 1 - i}</option>)}</select></label>
        <label>Type<select name="type" defaultValue={sp.type ?? ''}><option value="">Alle</option><option value="pool">Basseng</option><option value="beach">Strand</option><option value="combined">Basseng og strand</option></select></label>
        <button className="btn">Vis</button>
      </form>
      {meets.length ? <div className="grid cols-3">{meets.map((m) => <MeetCard key={m.id} meet={m} />)}</div>
        : <p className="empty">Ingen stevner i {year}.</p>}
    </main>
  );
}
