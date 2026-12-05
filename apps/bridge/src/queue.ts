import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ResultUpsert } from './mapper.js';

/** Lokal kø (JSON-linjer). Alt skrives hit først, så tider aldri går tapt om nettet faller ut. */
export class ResultQueue {
  private file: string;
  constructor(dataDir: string) { this.file = join(dataDir, 'queue.jsonl'); }

  pending(): ResultUpsert[] {
    if (!existsSync(this.file)) return [];
    return readFileSync(this.file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  }
  push(rows: ResultUpsert[]) { if (rows.length) appendFileSync(this.file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); }
  private replace(rows: ResultUpsert[]) { writeFileSync(this.file, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')); }

  /** Sender ventende resultater. Siste versjon per påmelding vinner. */
  async flush(sb: SupabaseClient): Promise<{ sent: number; left: number; error?: string }> {
    const latest = new Map<string, ResultUpsert>();
    for (const r of this.pending()) latest.set(`${r.meet_event_id}|${r.entry_id}`, r);
    const left: ResultUpsert[] = [];
    let sent = 0, error: string | undefined;
    for (const r of latest.values()) {
      try {
        const { data: ex, error: e1 } = await sb.from('results').select('id, status').eq('meet_event_id', r.meet_event_id).eq('entry_id', r.entry_id).maybeSingle();
        if (e1) throw e1;
        if (ex && ex.status !== 'provisional') { sent++; continue; } // låst eller godkjent: ikke overskriv
        const res = ex ? await sb.from('results').update(r).eq('id', ex.id) : await sb.from('results').insert(r);
        if (res.error) throw res.error;
        sent++;
      } catch (e: any) {
        left.push(r);
        error ??= e?.message ?? String(e);
      }
    }
    this.replace(left);
    return { sent, left: left.length, error };
  }
}
