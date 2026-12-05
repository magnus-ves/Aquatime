import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sb } from './supabase';

interface Me { session: Session | null; isAdmin: boolean; meets: { meet_id: string; role: string; name: string }[]; refresh: () => void }
const Ctx = createContext<Me>({ session: null, isAdmin: false, meets: [], refresh: () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setAdmin] = useState(false);
  const [meets, setMeets] = useState<Me['meets']>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session) { setAdmin(false); setMeets([]); return; }
    sb.from('profiles').select('is_nls_admin').eq('id', session.user.id).maybeSingle().then(({ data }) => setAdmin(!!data?.is_nls_admin));
    sb.from('meet_officials').select('meet_id, role, meets(name, status)').eq('user_id', session.user.id)
      .then(({ data }) => setMeets((data ?? []).filter((m: any) => m.meets && !['approved'].includes(m.meets.status)).map((m: any) => ({ meet_id: m.meet_id, role: m.role, name: m.meets.name }))));
  }, [session, tick]);
  return <Ctx.Provider value={{ session, isAdmin, meets, refresh: () => setTick((t) => t + 1) }}>{children}</Ctx.Provider>;
}
export const useMe = () => useContext(Ctx);
