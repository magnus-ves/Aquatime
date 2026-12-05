import { notFound } from 'next/navigation';
import { requireViewer } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dateNo } from '@/lib/format';
import { EntryManager } from './EntryManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Påmelding' };

export default async function Entry({ params, searchParams }: { params: Promise<{ meetId: string }>; searchParams: Promise<{ klubb?: string; betaling?: string }> }) {
  const { meetId } = await params;
  const sp = await searchParams;
  const viewer = await requireViewer(`/lagleder/pamelding/${meetId}`);
  const sb = await supabaseServer();
  const clubId = sp.klubb ?? viewer.clubs[0]?.club_id;
  if (!clubId) notFound();
  const [{ data: meet }, { data: club }] = await Promise.all([
    sb.from('meets').select('*').eq('id', meetId).maybeSingle(),
    sb.from('clubs').select('id, name').eq('id', clubId).maybeSingle(),
  ]);
  if (!meet || !club) notFound();
  return (
    <main className="page">
      <span className="eyebrow">Påmelding · {club.name}</span>
      <h1>{meet.name}</h1>
      <p className="muted">{dateNo(meet.start_date)} · {meet.status === 'entries_open' ? `Påmeldingen er åpen${meet.entry_deadline ? ` til ${dateNo(meet.entry_deadline, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : ''}` : 'Påmeldingen er stengt'}
        {meet.relay_change_deadline ? ` · stafettrekkefølge kan endres til ${dateNo(meet.relay_change_deadline, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</p>
      {sp.betaling === 'ok' && <p className="alert ok">Takk! Betalingen registreres når Vipps bekrefter den.</p>}
      <EntryManager meet={meet} clubId={clubId} />
    </main>
  );
}
