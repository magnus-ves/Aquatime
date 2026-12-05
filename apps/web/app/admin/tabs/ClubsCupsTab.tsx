'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase/client';
import { currentSeason } from '@/lib/format';

export function ClubsCupsTab() {
  const sb = supabaseBrowser();
  const [clubs, setClubs] = useState<any[]>([]);
  const [cups, setCups] = useState<any[]>([]);
  const [tables, setTables] = useState<any[]>([]);
  const [meets, setMeets] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  const load = async () => {
    const [a, b, c, d] = await Promise.all([
      sb.from('clubs').select('*').order('name'), sb.from('cups').select('*').order('season', { ascending: false }),
      sb.from('points_tables').select('id, name'), sb.from('meets').select('id, name, start_date, cup_id, kind').gte('start_date', `${currentSeason() - 1}-01-01`).order('start_date'),
    ]);
    setClubs(a.data ?? []); setCups(b.data ?? []); setTables(c.data ?? []); setMeets(d.data ?? []);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (error: any, ok: string) => { setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: ok }); load(); };

  async function addClub(f: FormData) {
    const { data: club, error } = await sb.from('clubs').insert({ name: f.get('name'), short_name: f.get('short') || null, krets: f.get('krets') || null, contact_email: f.get('email') || null }).select('id').single();
    if (!error && f.get('email')) {
      const { error: e2 } = await sb.rpc('add_club_member', { p_club: club!.id, p_email: f.get('email'), p_role: 'club_admin' });
      return done(null, e2 ? `Klubben er opprettet, men ${f.get('email')} har ikke konto ennå. Legg til klubbadmin når personen har logget inn første gang.` : 'Klubb opprettet med klubbadministrator.');
    }
    done(error, 'Klubb opprettet.');
  }
  async function addCup(f: FormData) {
    const { error } = await sb.from('cups').insert({ name: f.get('name'), season: Number(f.get('season')), discipline: f.get('discipline'), best_n: Number(f.get('best_n')) || null, points_table_id: f.get('table') || null });
    done(error, 'Cup opprettet.');
  }
  async function setCup(meetId: string, cupId: string) {
    const { error } = await sb.from('meets').update({ cup_id: cupId || null }).eq('id', meetId); done(error, 'Cup-tilknytning lagret.');
  }
  const shown = clubs.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="stack">
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
      <section className="card table-wrap">
        <div className="row between"><h2>Klubber ({clubs.length})</h2><input placeholder="Søk" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <table className="table"><tbody>{shown.slice(0, 200).map((c) => (
          <tr key={c.id}><td><Link href={`/klubb/${c.id}`}>{c.name}</Link>{c.is_demo && <span className="badge yellow" style={{ marginLeft: 6 }}>Demo</span>}</td><td>{c.short_name}</td><td>{c.krets}</td><td className="small">{c.contact_email}</td></tr>
        ))}</tbody></table>
        <form className="row" style={{ flexWrap: 'wrap', marginTop: 12 }} action={addClub}>
          <input name="name" placeholder="Klubbnavn" required /><input name="short" placeholder="Kortnavn" style={{ width: 110 }} /><input name="krets" placeholder="Krets" style={{ width: 140 }} />
          <input name="email" type="email" placeholder="E-post klubbadmin" /><button className="btn small primary">Opprett klubb</button>
        </form>
      </section>
      <section className="card table-wrap">
        <h2>Cuper</h2>
        <table className="table"><tbody>{cups.map((c) => (
          <tr key={c.id}><td><Link href={`/cup/${c.id}`}>{c.name}</Link></td><td>{c.season}</td><td>{c.discipline === 'beach' ? 'Strand' : 'Basseng'}</td><td>{c.best_n ? `Beste ${c.best_n} teller` : 'Alle teller'}</td></tr>
        ))}</tbody></table>
        <form className="row" style={{ flexWrap: 'wrap', marginTop: 12 }} action={addCup}>
          <input name="name" placeholder="Navn" required /><input name="season" type="number" defaultValue={currentSeason()} style={{ width: 90 }} />
          <select name="discipline"><option value="beach">Strand</option><option value="pool">Basseng</option></select>
          <input name="best_n" type="number" placeholder="Beste N" style={{ width: 90 }} />
          <select name="table"><option value="">Standard poengtabell</option>{tables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button className="btn small primary">Opprett cup</button>
        </form>
        <h3 style={{ marginTop: 20 }}>Stevner i cup</h3>
        <table className="table"><tbody>{meets.map((m) => (
          <tr key={m.id}><td>{m.name}</td><td>{m.start_date}</td>
            <td><select value={m.cup_id ?? ''} onChange={(e) => setCup(m.id, e.target.value)}><option value="">Ingen cup</option>{cups.map((c) => <option key={c.id} value={c.id}>{c.name} {c.season}</option>)}</select></td></tr>
        ))}</tbody></table>
      </section>
    </div>
  );
}
