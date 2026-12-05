'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { dateNo } from '@/lib/format';

export function ModerationTab() {
  const sb = supabaseBrowser();
  const [reports, setReports] = useState<any[]>([]);
  const [hidden, setHidden] = useState<any[]>([]);
  const load = async () => {
    const [{ data: r }, { data: h }] = await Promise.all([
      sb.from('reports').select('*, posts(id, body, hidden_reason, visibility), comments(id, body, hidden)').is('resolved_at', null).order('created_at'),
      sb.from('posts').select('id, body, hidden_reason, created_at').not('hidden_reason', 'is', null).order('created_at', { ascending: false }).limit(50),
    ]);
    setReports(r ?? []); setHidden(h ?? []);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function resolve(id: string) {
    const { data: { user } } = await sb.auth.getUser();
    await sb.from('reports').update({ resolved_at: new Date().toISOString(), resolved_by: user?.id }).eq('id', id);
  }
  async function act(r: any, action: 'hide' | 'delete' | 'keep') {
    if (r.comment_id) {
      if (action === 'delete') await sb.from('comments').delete().eq('id', r.comment_id);
      else await sb.from('comments').update({ hidden: action === 'hide' }).eq('id', r.comment_id);
    } else if (r.post_id) {
      if (action === 'delete') await sb.from('posts').delete().eq('id', r.post_id);
      else await sb.from('posts').update({ hidden_reason: action === 'hide' ? 'moderated' : null }).eq('id', r.post_id);
    }
    await resolve(r.id); load();
  }
  async function restore(id: string) { await sb.from('posts').update({ hidden_reason: null }).eq('id', id); load(); }
  return (
    <div className="stack">
      <section className="card">
        <h2>Rapporter ({reports.length})</h2>
        {!reports.length && <p className="empty">Ingen åpne rapporter.</p>}
        {reports.map((r) => (
          <div key={r.id} style={{ borderTop: '1px solid var(--line)', padding: '12px 0' }}>
            <div className="row between"><span className={`badge ${r.kind === 'remove_me' ? 'red' : 'yellow'}`}>{r.kind === 'remove_me' ? 'Be om å bli fjernet' : 'Rapport'}</span><span className="tiny">{dateNo(r.created_at)}</span></div>
            <p className="small" style={{ margin: '6px 0' }}><b>Grunn:</b> {r.reason || '–'}</p>
            <blockquote className="small" style={{ margin: 0, paddingLeft: 10, borderLeft: '3px solid var(--line)' }}>{(r.comments?.body ?? r.posts?.body ?? '(slettet)').slice(0, 400)}</blockquote>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn small" onClick={() => act(r, 'keep')}>Behold</button>
              <button className="btn small" onClick={() => act(r, 'hide')}>Skjul</button>
              <button className="btn small primary" onClick={() => confirm('Slette for godt?') && act(r, 'delete')}>Slett</button>
            </div>
          </div>
        ))}
      </section>
      <section className="card">
        <h2>Skjulte innlegg</h2>
        {hidden.map((p) => (
          <div key={p.id} className="row between" style={{ borderTop: '1px solid var(--line)', padding: '8px 0' }}>
            <span className="small">{p.body.slice(0, 120) || '(bilde)'} <span className="tiny">· {p.hidden_reason}</span></span>
            <button className="btn small ghost" onClick={() => restore(p.id)}>Gjenopprett</button>
          </div>
        ))}
      </section>
    </div>
  );
}
