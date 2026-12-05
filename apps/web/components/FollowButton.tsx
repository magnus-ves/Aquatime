'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export function FollowButton({ type, id, initial, loggedIn }: { type: 'athlete' | 'club' | 'meet'; id: string; initial: boolean; loggedIn: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (!loggedIn) { window.location.href = `/logg-inn?neste=${encodeURIComponent(window.location.pathname)}`; return; }
    setBusy(true);
    const sb = supabaseBrowser();
    if (on) await sb.from('follows').delete().eq('target_type', type).eq('target_id', id);
    else await sb.from('follows').insert({ target_type: type, target_id: id });
    setOn(!on); setBusy(false);
  }
  return <button className={`btn ${on ? '' : 'primary'}`} disabled={busy} onClick={toggle}>{on ? '★ Følger' : '☆ Følg'}</button>;
}
