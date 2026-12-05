'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

export function ClubMembers({ clubId, members, canEdit }: { clubId: string; members: any[]; canEdit: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('team_leader');
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabaseBrowser().rpc('add_club_member', { p_club: clubId, p_email: email, p_role: role });
    setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: 'Lagt til.' });
    if (!error) { setEmail(''); router.refresh(); }
  }
  async function remove(uid: string) {
    await supabaseBrowser().from('club_members').delete().eq('club_id', clubId).eq('user_id', uid);
    router.refresh();
  }
  return (
    <section className="card">
      <h2>Lagledere og klubbadmin</h2>
      <ul className="list">{members.map((m) => (
        <li key={m.user_id} className="row between"><span>{m.display_name} <span className="badge">{m.role === 'club_admin' ? 'Klubbadmin' : 'Lagleder'}</span></span>
          {canEdit && <button className="btn small ghost" onClick={() => remove(m.user_id)}>Fjern</button>}</li>
      ))}</ul>
      {canEdit && (
        <form className="row" onSubmit={add} style={{ marginTop: 8 }}>
          <input type="email" required placeholder="E-post" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select value={role} onChange={(e) => setRole(e.target.value)}><option value="team_leader">Lagleder</option><option value="club_admin">Klubbadmin</option></select>
          <button className="btn">Legg til</button>
        </form>
      )}
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
    </section>
  );
}
