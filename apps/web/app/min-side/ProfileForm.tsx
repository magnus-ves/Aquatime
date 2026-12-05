'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [v, setV] = useState(name);
  const [ok, setOk] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const sb = supabaseBrowser();
    const { data: { user } } = await sb.auth.getUser();
    await sb.from('profiles').update({ display_name: v }).eq('id', user!.id);
    setOk(true);
  }
  return (
    <form className="form" onSubmit={save}>
      <label>Visningsnavn<input value={v} onChange={(e) => { setV(e.target.value); setOk(false); }} /></label>
      <p className="tiny">{email}</p>
      <button className="btn">{ok ? 'Lagret ✓' : 'Lagre'}</button>
    </form>
  );
}
