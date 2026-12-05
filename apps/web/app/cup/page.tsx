import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';

export const metadata = { title: 'Cup' };
export const dynamic = 'force-dynamic';

export default async function Cups() {
  const sb = await supabaseServer();
  const { data } = await sb.from('cups').select('*, meets(id)').order('season', { ascending: false });
  return (
    <main className="page">
      <h1>Cupserier</h1>
      <div className="grid cols-3">
        {(data ?? []).map((c: any) => (
          <Link key={c.id} href={`/cup/${c.id}`} className="meet-card">
            <span className="date">Sesong {c.season}</span><strong>{c.name}</strong>
            <span className="small muted">{c.meets?.length ?? 0} stevner · {c.best_n ? `beste ${c.best_n} teller` : 'alle stevner teller'}</span>
          </Link>
        ))}
      </div>
      {!data?.length && <p className="empty">Ingen cupserier ennå.</p>}
    </main>
  );
}
