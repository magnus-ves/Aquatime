import Link from 'next/link';
import { getViewer } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { FeedList } from '@/components/feed/FeedList';
import { Composer } from '@/components/feed/Composer';

export const metadata = { title: 'Feed' };
export const dynamic = 'force-dynamic';

export default async function Feed({ searchParams }: { searchParams: Promise<{ vis?: string; stevne?: string; resultat?: string }> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const sb = await supabaseServer();
  const { data: meets } = await sb.from('meets').select('id, name').neq('status', 'draft').order('start_date', { ascending: false }).limit(20);
  const filter = sp.vis ?? 'alle';
  return (
    <main className="page narrow">
      <div className="page-head">
        <div>
          <span className="eyebrow">Feed</span>
          <h1>Fra bassengkanten</h1>
          <p>Resultatkort, bilder og heiarop fra klubber og stevner.</p>
        </div>
      </div>
      <div className="row between" style={{ marginBottom: 16 }}>
      {viewer ? <nav className="segmented">
        <Link href="/feed" className={filter === 'alle' ? 'active' : ''}>Alle</Link>
        {viewer && <Link href="/feed?vis=folger" className={filter === 'folger' ? 'active' : ''}>Følger</Link>}
        {viewer?.clubs.length ? <Link href="/feed?vis=klubb" className={filter === 'klubb' ? 'active' : ''}>Egen klubb</Link> : null}
      </nav> : <span />}
      <form className="row" style={{ gap: 8 }}>
        {filter !== 'alle' && <input type="hidden" name="vis" value={filter} />}
        <select name="stevne" aria-label="Stevne" defaultValue={sp.stevne ?? ''}><option value="">Alle stevner</option>{(meets ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <button className="btn">Filtrer</button>
      </form>
      </div>
      {viewer ? <Composer viewer={viewer} resultId={sp.resultat} meetId={sp.stevne} /> :
        <p className="alert"><Link href="/logg-inn?neste=/feed">Logg inn</Link> for å poste, heie og kommentere.</p>}
      <div style={{ marginTop: 16 }}>
        <FeedList limit={30} meetId={sp.stevne} following={filter === 'folger' ? viewer?.id : undefined}
          clubIds={filter === 'klubb' ? viewer?.clubs.map((c) => c.club_id) : undefined} />
      </div>
    </main>
  );
}
