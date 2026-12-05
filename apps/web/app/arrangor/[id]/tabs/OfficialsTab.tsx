'use client';
import { useEffect, useState } from 'react';
import { OFFICIAL_ROLE } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { TabProps } from '../OrganizerMeet';

export function OfficialsTab({ data, isOrganizer, notify }: TabProps) {
  const sb = supabaseBrowser();
  const [list, setList] = useState<any[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('secretariat');
  const load = () => sb.rpc('meet_official_list', { p_meet: data.meet.id }).then(({ data }) => setList(data ?? []));
  useEffect(() => { load(); }, []);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await sb.rpc('add_meet_official', { p_meet: data.meet.id, p_email: email, p_role: role });
    if (error) notify('error', error.message); else { setEmail(''); notify('ok', 'Funksjonær lagt til'); load(); }
  }
  async function remove(uid: string, r: string) {
    const { error } = await sb.from('meet_officials').delete().eq('meet_id', data.meet.id).eq('user_id', uid).eq('role', r);
    if (error) notify('error', error.message); else load();
  }
  return (
    <section className="card">
      <h2>Funksjonærer</h2>
      <table className="table"><tbody>{list.map((o) => (
        <tr key={o.user_id + o.role}><td>{o.display_name}</td><td><span className="badge">{OFFICIAL_ROLE[o.role]}</span></td>
          <td className="num">{isOrganizer && <button className="btn ghost small" onClick={() => remove(o.user_id, o.role)}>Fjern</button>}</td></tr>
      ))}</tbody></table>
      {isOrganizer && (
        <form className="row" onSubmit={add} style={{ marginTop: 12 }}>
          <input type="email" required placeholder="E-post" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select value={role} onChange={(e) => setRole(e.target.value)}>{Object.entries(OFFICIAL_ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <button className="btn primary">Legg til</button>
        </form>
      )}
      <ul className="small muted" style={{ marginTop: 12 }}>
        <li><b>Sekretariat</b> registrerer tider og plasseringer, håndterer DQ og publiserer resultater.</li>
        <li><b>Dommer</b> melder DQ fra mobilen. <b>Marshal</b> sjekker inn utøvere ved oppstilling.</li>
        <li>Personen må ha opprettet konto først.</li>
      </ul>
    </section>
  );
}
