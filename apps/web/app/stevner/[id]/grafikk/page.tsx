import { notFound } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { BigScreen } from '@/components/live/BigScreen';
import type { Heat, MeetEvent } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Strømmegrafikk' };

/** Gjennomsiktig grafikk til direktesending (legg inn som nettleserkilde i OBS, 1920×1080). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await supabaseServer();
  const [{ data: meet }, { data: mes }] = await Promise.all([
    sb.from('meets').select('*').eq('id', id).maybeSingle(),
    sb.from('meet_events').select('*, events(*), age_classes(*)').eq('meet_id', id).order('number'),
  ]);
  if (!meet) notFound();
  const ids = (mes ?? []).map((m: any) => m.id);
  const { data: hs } = ids.length ? await sb.from('heats').select('*').in('meet_event_id', ids) : { data: [] };
  return <BigScreen meet={meet} meetEvents={(mes ?? []) as MeetEvent[]} initialHeats={(hs ?? []) as Heat[]} mode="overlay" />;
}
