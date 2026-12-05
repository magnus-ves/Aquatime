'use client';
import { useState } from 'react';
import { displayName } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';

export function AthleteSettings({ a, isSelf }: { a: any; isSelf: boolean }) {
  const [s, setS] = useState({ name_mode: a.name_mode, guardian_consent: a.guardian_consent, photo_consent: a.photo_consent, photo_consent_child: a.photo_consent_child });
  const [msg, setMsg] = useState('');
  const age = new Date().getFullYear() - a.birth_year;
  async function save(patch: Partial<typeof s>) {
    const next = { ...s, ...patch };
    setS(next);
    const { error } = await supabaseBrowser().from('athletes').update(patch).eq('id', a.id);
    setMsg(error ? error.message : 'Lagret');
  }
  return (
    <div className="card">
      <div className="row between"><h3>{a.first_name} {a.last_name}</h3><span className="tiny">{a.birth_year} · {a.clubs?.name}</span></div>
      <div className="form-row">
        <label>Navn i offentlige lister
          <select value={s.name_mode} onChange={(e) => save({ name_mode: e.target.value })}>
            <option value="full">{displayName(a.first_name, a.last_name, 'full')}</option>
            <option value="short">{displayName(a.first_name, a.last_name, 'short')}</option>
            <option value="initials">{displayName(a.first_name, a.last_name, 'initials')}</option>
          </select>
        </label>
      </div>
      <div className="stack" style={{ marginTop: 10 }}>
        {age < 13 && <label className="check"><input type="checkbox" checked={s.guardian_consent} disabled={isSelf} onChange={(e) => save({ guardian_consent: e.target.checked })} />
          Jeg er foresatt og samtykker til at {a.first_name} deltar og at resultater lagres (påkrevd under 13 år).</label>}
        <label className="check"><input type="checkbox" checked={s.photo_consent} onChange={(e) => save({ photo_consent: e.target.checked })} />
          {age < 15 ? 'Foresatte samtykker' : 'Jeg samtykker'} til at {a.first_name} kan tagges på bilder i feeden.</label>
        {age < 15 && <label className="check"><input type="checkbox" checked={s.photo_consent_child} onChange={(e) => save({ photo_consent_child: e.target.checked })} />
          {a.first_name} har selv sagt ja til å bli tagget (påkrevd under 15 år).</label>}
      </div>
      {msg && <p className="tiny">{msg}</p>}
    </div>
  );
}
