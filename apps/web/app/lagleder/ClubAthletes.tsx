'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

export function ClubAthletes({ clubId, athletes }: { clubId: string; athletes: any[] }) {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [f, setF] = useState({ first_name: '', last_name: '', birth_year: '', gender: 'F', license: '' });
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  const [link, setLink] = useState<{ id: string; email: string; as: string } | null>(null);
  const year = new Date().getFullYear();

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await sb.from('athletes').insert({ ...f, birth_year: Number(f.birth_year), club_id: clubId, license: f.license || null });
    if (error) setMsg({ t: 'error', m: error.message });
    else { setMsg({ t: 'ok', m: `${f.first_name} er lagt til.` }); setF({ first_name: '', last_name: '', birth_year: '', gender: 'F', license: '' }); router.refresh(); }
  }
  async function doLink(e: React.FormEvent) {
    e.preventDefault();
    if (!link) return;
    const { error } = await sb.rpc('link_athlete_user', { p_athlete: link.id, p_email: link.email, p_as: link.as });
    setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: 'Brukeren er koblet til.' });
    if (!error) { setLink(null); router.refresh(); }
  }
  async function toggle(a: any, field: string) {
    const { error } = await sb.from('athletes').update({ [field]: !a[field] }).eq('id', a.id);
    if (error) setMsg({ t: 'error', m: error.message }); else router.refresh();
  }

  return (
    <section className="card">
      <h2>Utøvere ({athletes.length})</h2>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Navn</th><th>Født</th><th>Kjønn</th><th title="Foresatte har samtykket (påkrevd under 13 år)">Samtykke foresatte</th><th title="Kan tagges på bilder">Bilder</th><th>Bruker</th><th /></tr></thead>
        <tbody>{athletes.map((a) => {
          const age = year - a.birth_year;
          return (
            <tr key={a.id}>
              <td><a href={`/utover/${a.id}`}>{a.first_name} {a.last_name}</a>{a.name_mode !== 'full' && <span className="tiny"> (vises forkortet)</span>}</td>
              <td>{a.birth_year} <span className="tiny">({age} år)</span></td>
              <td>{a.gender === 'F' ? 'K' : 'M'}</td>
              <td>{age < 13 ? <button className={`btn small ${a.guardian_consent ? '' : 'primary'}`} onClick={() => toggle(a, 'guardian_consent')}>{a.guardian_consent ? '✓ Ja' : 'Mangler'}</button> : <span className="tiny">Ikke påkrevd</span>}</td>
              <td>{a.photo_consent ? (age < 15 && !a.photo_consent_child ? <span className="badge yellow">Mangler barnets ja</span> : <span className="badge green">Ja</span>) : <span className="badge">Nei</span>}</td>
              <td className="tiny">{a.user_id ? 'Koblet' : ''}</td>
              <td><button className="btn small ghost" onClick={() => setLink({ id: a.id, email: '', as: age < 13 ? 'guardian' : 'self' })}>Koble bruker</button></td>
            </tr>
          );
        })}</tbody>
      </table></div>
      {link && (
        <form className="row" onSubmit={doLink} style={{ marginTop: 12 }}>
          <input type="email" required placeholder="E-post til brukeren" value={link.email} onChange={(e) => setLink({ ...link, email: e.target.value })} />
          <select value={link.as} onChange={(e) => setLink({ ...link, as: e.target.value })}><option value="self">Utøveren selv</option><option value="guardian">Foresatt</option></select>
          <button className="btn primary">Koble</button><button type="button" className="btn ghost" onClick={() => setLink(null)}>Avbryt</button>
        </form>
      )}
      <hr />
      <h3>Legg til utøver</h3>
      <form className="form-row" onSubmit={add}>
        <label>Fornavn<input required value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} /></label>
        <label>Etternavn<input required value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} /></label>
        <label>Fødselsår<input required type="number" min={1920} max={year} value={f.birth_year} onChange={(e) => setF({ ...f, birth_year: e.target.value })} /></label>
        <label>Kjønn<select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}><option value="F">Kvinne</option><option value="M">Mann</option></select></label>
        <label>Lisensnr.<input value={f.license} onChange={(e) => setF({ ...f, license: e.target.value })} /></label>
        <label>&nbsp;<button className="btn primary">Legg til</button></label>
      </form>
      {msg && <p className={`alert ${msg.t}`} style={{ marginTop: 8 }}>{msg.m}</p>}
      <p className="tiny">Barn under 13 år kan ikke meldes på før foresatte har samtykket. Foresatte kan samtykke selv på «Min side» når de er koblet til.</p>
    </section>
  );
}
