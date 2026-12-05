'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { imageUrl } from '@/lib/config';
import { dateNo, initials } from '@/lib/format';
import { ResultCard, resultCardPng, type CardResult } from './ResultCard';

export interface PostData {
  id: string; body: string; created_at: string; author_id: string; author: string;
  athlete: { id: string; display_name: string } | null; result: (CardResult & { id: string }) | null;
  images: { id: string; path: string; tags: string[] }[];
  reactions: { kind: string; user_id: string }[]; commentCount: number; comments_enabled: boolean;
  hidden_reason: string | null; visibility: string;
}

const KINDS: [string, string][] = [['heia', '👏 Heia'], ['fire', '🔥'], ['strong', '💪'], ['clap', '🏅']];

export function PostCard({ post, viewerId, isAdmin, compact }: { post: PostData; viewerId: string | null; isAdmin: boolean; compact?: boolean }) {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [reactions, setReactions] = useState(post.reactions);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const mine = viewerId === post.author_id;

  async function react(kind: string) {
    if (!viewerId) { window.location.href = '/logg-inn?neste=/feed'; return; }
    const has = reactions.some((r) => r.kind === kind && r.user_id === viewerId);
    if (has) {
      await sb.from('reactions').delete().eq('post_id', post.id).eq('kind', kind).eq('user_id', viewerId);
      setReactions(reactions.filter((r) => !(r.kind === kind && r.user_id === viewerId)));
    } else {
      await sb.from('reactions').insert({ post_id: post.id, kind });
      setReactions([...reactions, { kind, user_id: viewerId }]);
    }
  }
  async function loadComments() {
    const { data } = await sb.from('comments').select('id, body, author_id, created_at, hidden').eq('post_id', post.id).order('created_at');
    const ids = [...new Set((data ?? []).map((c) => c.author_id))];
    const { data: ps } = ids.length ? await sb.from('profiles').select('id, display_name').in('id', ids) : { data: [] as any[] };
    const pm = new Map((ps ?? []).map((p: any) => [p.id, p.display_name]));
    setComments((data ?? []).map((c) => ({ ...c, author: pm.get(c.author_id) ?? 'Bruker' })));
  }
  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const { error } = await sb.from('comments').insert({ post_id: post.id, body: text.trim() });
    if (error) setNote(error.message); else { setText(''); loadComments(); }
  }
  async function report(kind: 'report' | 'remove_me') {
    if (!viewerId) { window.location.href = '/logg-inn?neste=/feed'; return; }
    const reason = kind === 'report' ? prompt('Hva er galt med innlegget?') ?? '' : 'Ønsker å bli fjernet fra bildet';
    if (kind === 'report' && !reason) return;
    const { error } = await sb.from('reports').insert({ post_id: post.id, kind, reason });
    setNote(error ? error.message : kind === 'remove_me' ? 'Innlegget er skjult til det er gjennomgått.' : 'Takk – en moderator ser på det.');
    if (!error && kind === 'remove_me') router.refresh();
  }
  async function remove() {
    if (!confirm('Slette innlegget?')) return;
    await sb.from('posts').delete().eq('id', post.id);
    router.refresh();
  }
  async function toggleComments() {
    await sb.from('posts').update({ comments_enabled: !post.comments_enabled }).eq('id', post.id);
    router.refresh();
  }
  async function share() {
    if (!post.result) return;
    const blob = await resultCardPng(post.result);
    const file = new File([blob], 'resultat.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: post.body });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'resultat.png'; a.click(); }
  }

  return (
    <article className="post">
      {post.hidden_reason && <p className="alert warn small">Skjult for andre: {post.hidden_reason === 'remove_request' ? 'noen har bedt om å bli fjernet fra bildet' : post.hidden_reason}</p>}
      <div className="post-head">
        <div className="avatar">{initials(post.author)}</div>
        <div>
          <b>{post.author}</b>
          {post.athlete && <span className="small muted"> om <a href={`/utover/${post.athlete.id}`}>{post.athlete.display_name}</a></span>}
          <div className="tiny">{dateNo(post.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{post.visibility === 'club' ? ' · bare klubben' : ''}</div>
        </div>
      </div>
      {post.result && <ResultCard r={post.result} />}
      {post.body && <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{post.body}</p>}
      {post.images.length > 0 && (
        <div className="post-images">
          {post.images.slice(0, compact ? 3 : 10).map((i) => (
            <a key={i.id} href={imageUrl(i.path)} target="_blank" rel="noreferrer" title={i.tags.length ? `På bildet: ${i.tags.join(', ')}` : ''}>
              <img src={imageUrl(i.path)} alt={i.tags.length ? `Bilde med ${i.tags.join(', ')}` : 'Bilde fra stevnet'} loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {post.images.some((i) => i.tags.length) && <p className="tiny">På bildene: {[...new Set(post.images.flatMap((i) => i.tags))].join(', ')}</p>}
      <div className="reactions">
        {KINDS.map(([k, label]) => {
          const n = reactions.filter((r) => r.kind === k).length;
          const on = reactions.some((r) => r.kind === k && r.user_id === viewerId);
          return <button key={k} className={`btn small ${on ? 'primary' : ''}`} onClick={() => react(k)}>{label}{n ? ` ${n}` : ''}</button>;
        })}
        {post.comments_enabled && <button className="btn small ghost" onClick={() => { setShowComments(!showComments); if (!showComments) loadComments(); }}>💬 {post.commentCount || ''} Kommentarer</button>}
        <span className="spacer" />
        {post.result && <button className="btn small ghost" onClick={share}>Del som bilde</button>}
        {!compact && (
          <details className="small">
            <summary className="btn small ghost">•••</summary>
            <div className="stack" style={{ position: 'absolute', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, padding: 8, zIndex: 5 }}>
              {post.images.length > 0 && <button className="btn small" onClick={() => report('remove_me')}>Fjern meg fra bildet</button>}
              <button className="btn small" onClick={() => report('report')}>Rapporter</button>
              {mine && <button className="btn small" onClick={toggleComments}>{post.comments_enabled ? 'Skru av kommentarer' : 'Skru på kommentarer'}</button>}
              {(mine || isAdmin) && <button className="btn small" onClick={remove}>Slett</button>}
            </div>
          </details>
        )}
      </div>
      {note && <p className="alert small" style={{ marginTop: 8 }}>{note}</p>}
      {showComments && (
        <div style={{ marginTop: 10 }}>
          <ul className="list">{comments.map((c) => <li key={c.id} className="small"><b>{c.author}</b> {c.body}</li>)}</ul>
          {viewerId && <form className="row" onSubmit={addComment}><input style={{ flex: 1 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Skriv en kommentar" maxLength={2000} /><button className="btn small">Send</button></form>}
        </div>
      )}
    </article>
  );
}
