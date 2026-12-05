import { notFound } from 'next/navigation';
import { requireViewer } from './auth';
import { supabaseServer } from './supabase/server';

/** Felles inngang for sekretariat og marshal: krever innlogget funksjonær på stevnet. */
export async function officialMeet(id: string, path: string) {
  await requireViewer(path);
  const sb = await supabaseServer();
  const [{ data: meet }, { data: isOff }, { data: isOrg }] = await Promise.all([
    sb.from('meets').select('id, name, status, kind').eq('id', id).maybeSingle(),
    sb.rpc('is_meet_official', { p_meet: id }),
    sb.rpc('has_meet_role', { p_meet: id, p_roles: ['organizer'] }),
  ]);
  if (!meet) notFound();
  return { meet, isOfficial: !!isOff, isOrganizer: !!isOrg };
}
