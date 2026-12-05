import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase/server';

export interface Viewer {
  id: string;
  email?: string;
  displayName: string;
  isAdmin: boolean;
  clubs: { club_id: string; role: 'club_admin' | 'team_leader'; name: string }[];
  meetRoles: { meet_id: string; role: string }[];
}

export async function getViewer(): Promise<Viewer | null> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const [{ data: profile }, { data: clubs }, { data: roles }] = await Promise.all([
    sb.from('profiles').select('display_name, is_nls_admin').eq('id', user.id).maybeSingle(),
    sb.from('club_members').select('club_id, role, clubs(name)').eq('user_id', user.id),
    sb.from('meet_officials').select('meet_id, role').eq('user_id', user.id),
  ]);
  return {
    id: user.id,
    email: user.email,
    displayName: profile?.display_name || user.email || 'Bruker',
    isAdmin: !!profile?.is_nls_admin,
    clubs: (clubs ?? []).map((c: any) => ({ club_id: c.club_id, role: c.role, name: c.clubs?.name ?? '' })),
    meetRoles: roles ?? [],
  };
}

export async function requireViewer(next = '/'): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect(`/logg-inn?neste=${encodeURIComponent(next)}`);
  return v;
}
