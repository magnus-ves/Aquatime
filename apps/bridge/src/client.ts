import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BridgeConfig } from './config.js';

/** Supabase-klient som lagrer innloggingen i en fil, så broen holder seg innlogget mellom omstarter. */
export function makeClient(c: BridgeConfig): SupabaseClient {
  const file = join(c.dataDir, 'session.json');
  const read = (): Record<string, string> => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});
  const storage = {
    getItem: (k: string) => read()[k] ?? null,
    setItem: (k: string, v: string) => writeFileSync(file, JSON.stringify({ ...read(), [k]: v }), { mode: 0o600 }),
    removeItem: (k: string) => { const d = read(); delete d[k]; if (Object.keys(d).length) writeFileSync(file, JSON.stringify(d), { mode: 0o600 }); else rmSync(file, { force: true }); },
  };
  return createClient(c.supabaseUrl, c.supabaseKey, { auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
}
