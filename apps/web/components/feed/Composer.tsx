'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { IMAGE_BUCKET } from '@/lib/config';
import type { Viewer } from '@/lib/auth';
import { ResultCard } from './ResultCard';

const MAX_IMAGES = 10;

/** Komprimerer og tegner bildet på nytt som JPEG. Det fjerner EXIF, også posisjonsdata. */
async function compress(file: File, max = 2048): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.82));
  return { blob, w, h };
}

export function Composer({ viewer, resultId, meetId }: { viewer: Viewer; resultId?: string; meetId?: string }) {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [athletes, setAthletes] = useState<any[]>([]);
  const [athleteId, setAthleteId] = useState('');
  const [asClub, setAsClub] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'club'>('public');
  const [commentsOn, setCommentsOn] = useState(true);
  const [tagQuery, setTagQuery] = useState('');
  const [tagHits, setTagHits] = useState<any[]>([]);
  const [tags, setTags] = useState<any[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);

  useEffect(() => {
    // Utøvere brukeren forvalter: seg selv, barn (foresatt) og klubbens utøvere (lagleder)
    (async () => {
      const clubIds = viewer.clubs.map((c) => c.club_id);
      const { data: g } = await sb.from('guardians').select('athlete_id').eq('user_id', viewer.id);
      const ors = [`user_id.eq.${viewer.id}`];
      if (clubIds.length) ors.push(`club_id.in.(${clubIds.join(',')})`);
      if (g?.length) ors.push(`id.in.(${g.map((x) => x.athlete_id).join(',')})`);
      const { data } = await sb.from('athletes').select('id, first_name, last_name, birth_year, user_id').or(ors.join(',')).order('first_name');
      setAthletes(data ?? []);
    })();
  }, [sb, viewer]);

  useEffect(() => {
    if (!resultId) return;
    sb.from('results_public').select('*, meets(name, start_date), meet_events(events(name_nb, measure))').eq('id', resultId).maybeSingle()
      .then(({ data }) => { setResult(data); if (data?.athlete_id) setAthleteId(data.athlete_id); });
  }, [sb, resultId]);

  useEffect(() => {
    if (tagQuery.length < 2) { setTagHits([]); return; }
    const t = setTimeout(async () => {
      const { data } = await sb.from('athletes_public').select('id, display_name, club_name, can_be_tagged').ilike('display_name', `%${tagQuery}%`).limit(8);
      setTagHits(data ?? []);
    }, 250);
    return () => clearTimeout(t);
  }, [sb, tagQuery]);

  const chosen = athletes.find((a) => a.id === athleteId);
  const childSelfPost = chosen && new Date().getFullYear() - chosen.birth_year < 13 && chosen.user_id === viewer.id && !viewer.clubs.length;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() && !files.length && !result) return;
    if ((files.length || tags.length) && !confirmed) { setMsg({ t: 'error', m: 'Bekreft at alle som kan kjennes igjen på bildene har sagt ja.' }); return; }
    setBusy(true); setMsg(null);
    const { data: post, error } = await sb.from('posts').insert({
      body: body.trim(), athlete_id: athleteId || null, as_club_id: asClub || null, meet_id: meetId || result?.meet_id || null,
      result_id: result?.id ?? null, visibility, comments_enabled: commentsOn,
    }).select('id').single();
    if (error || !post) { setMsg({ t: 'error', m: error?.message ?? 'Kunne ikke poste' }); setBusy(false); return; }
    for (let i = 0; i < files.length; i++) {
      const { blob, w, h } = await compress(files[i]);
      const path = `${viewer.id}/${post.id}/${i}.jpg`;
      const up = await sb.storage.from(IMAGE_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (up.error) { setMsg({ t: 'error', m: `Bilde ${i + 1}: ${up.error.message}` }); continue; }
      const { data: img } = await sb.from('post_images').insert({ post_id: post.id, storage_path: path, width: w, height: h, sort_order: i }).select('id').single();
      if (img && tags.length) {
        const { error: te } = await sb.from('photo_tags').insert(tags.map((t) => ({ image_id: img.id, athlete_id: t.id })));
        if (te) setMsg({ t: 'error', m: te.message });
      }
    }
    setBody(''); setFiles([]); setTags([]); setConfirmed(false); setResult(null); setBusy(false);
    router.replace('/feed');
    router.refresh();
  }

  return (
    <form className="card form" onSubmit={submit}>
      {result && <ResultCard r={result} />}
      <textarea placeholder={result ? 'Skriv noe om resultatet …' : 'Del noe fra stevnet …'} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} />
      <div className="form-row">
        <label>Handler om utøver
          <select value={athleteId} onChange={(e) => setAthleteId(e.target.value)}>
            <option value="">Ingen</option>
            {athletes.map((a) => <option key={a.id} value={a.id}>{a.first_name} {a.last_name}</option>)}
          </select>
        </label>
        {viewer.clubs.length > 0 && (
          <label>Post som
            <select value={asClub} onChange={(e) => setAsClub(e.target.value)}>
              <option value="">Meg selv</option>
              {viewer.clubs.map((c) => <option key={c.club_id} value={c.club_id}>{c.name}</option>)}
            </select>
          </label>
        )}
        <label>Synlighet
          <select value={visibility} onChange={(e) => setVisibility(e.target.value as any)}>
            <option value="public">Alle</option><option value="club">Bare klubben</option>
          </select>
        </label>
      </div>
      {childSelfPost && <p className="alert warn small">For utøvere under 13 år poster lagleder eller foresatt.</p>}
      <label>Bilder (opptil {MAX_IMAGES})
        <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, MAX_IMAGES))} />
      </label>
      {files.length > 0 && <p className="tiny">{files.length} bilde(r). Bildene komprimeres og posisjonsdata fjernes før opplasting. Filene lagres i EU.</p>}
      {files.length > 0 && (
        <div>
          <label>Tagg utøvere på bildene<input value={tagQuery} onChange={(e) => setTagQuery(e.target.value)} placeholder="Søk etter navn" /></label>
          <div className="row" style={{ marginTop: 6 }}>
            {tagHits.map((h) => (
              <button type="button" key={h.id} className="btn small" disabled={!h.can_be_tagged || tags.some((t) => t.id === h.id)}
                title={h.can_be_tagged ? '' : 'Har ikke registrert samtykke til bilder'} onClick={() => { setTags([...tags, h]); setTagQuery(''); }}>
                {h.display_name}{!h.can_be_tagged && ' (ikke samtykke)'}
              </button>
            ))}
          </div>
          {tags.length > 0 && <div className="row" style={{ marginTop: 6 }}>{tags.map((t) => <span key={t.id} className="badge blue">{t.display_name} <button type="button" className="btn ghost small" onClick={() => setTags(tags.filter((x) => x.id !== t.id))}>×</button></span>)}</div>}
          <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            Alle som kan kjennes igjen på bildene har sagt ja til at bildet deles (for barn under 15 år: både barnet og foresatte).</label>
        </div>
      )}
      <div className="row">
        <label className="check small"><input type="checkbox" checked={commentsOn} onChange={(e) => setCommentsOn(e.target.checked)} /> Tillat kommentarer</label>
        <span className="spacer" />
        <button className="btn primary" disabled={busy || !!childSelfPost}>{busy ? 'Poster …' : 'Post'}</button>
      </div>
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
    </form>
  );
}
