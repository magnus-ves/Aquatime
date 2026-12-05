'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export function AdminsTab() {
  const sb = supabaseBrowser();
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  async function submit(f: FormData) {
    const on = f.get('action') === 'add';
    const { error } = await sb.rpc('make_nls_admin', { p_email: String(f.get('email')).trim(), p_on: on });
    setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: on ? 'Personen er nå NLS-administrator.' : 'Administratorrettigheten er fjernet.' });
  }
  return (
    <section className="card narrow">
      <h2>NLS-administratorer</h2>
      <p className="small muted">Administratorer godkjenner stevner og rekorder, importerer resultater, redigerer øvelser og modererer feeden. Personen må ha logget inn minst én gang.</p>
      <form className="row" style={{ flexWrap: 'wrap' }} action={submit}>
        <input name="email" type="email" placeholder="E-post" required style={{ flex: 1 }} />
        <select name="action"><option value="add">Gi tilgang</option><option value="remove">Fjern tilgang</option></select>
        <button className="btn primary">Lagre</button>
      </form>
      {msg && <p className={`alert ${msg.t}`} style={{ marginTop: 12 }}>{msg.m}</p>}
    </section>
  );
}
