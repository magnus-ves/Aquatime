'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<'password' | 'link' | 'signup'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ t: 'ok' | 'error'; m: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const sb = supabaseBrowser();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const redirectTo = `${window.location.origin}/auth/callback?neste=${encodeURIComponent(next)}`;
    if (mode === 'link') {
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
      setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: 'Sjekk e-posten din for en innloggingslenke.' });
    } else if (mode === 'signup') {
      const { error, data } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo, data: { display_name: name } } });
      if (error) setMsg({ t: 'error', m: error.message });
      else if (data.session) { router.push(next); router.refresh(); }
      else setMsg({ t: 'ok', m: 'Konto opprettet. Bekreft e-posten din for å logge inn.' });
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) setMsg({ t: 'error', m: error.message === 'Invalid login credentials' ? 'Feil e-post eller passord.' : error.message });
      else { router.push(next); router.refresh(); }
    }
    setBusy(false);
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="tabs">
        <button type="button" className={mode === 'password' ? 'active' : ''} onClick={() => setMode('password')}>Passord</button>
        <button type="button" className={mode === 'link' ? 'active' : ''} onClick={() => setMode('link')}>E-postlenke</button>
        <button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Ny bruker</button>
      </div>
      {mode === 'signup' && <label>Navn<input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>}
      <label>E-post<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
      {mode !== 'link' && <label>Passord<input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /></label>}
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
      <button className="btn primary" disabled={busy}>{mode === 'link' ? 'Send lenke' : mode === 'signup' ? 'Opprett konto' : 'Logg inn'}</button>
      {mode === 'signup' && <p className="tiny">Er du under 13 år, må en foresatt opprette kontoen.</p>}
    </form>
  );
}
