import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Finner nye eller endrede filer i en mappe ved å se på tidsstempel og størrelse (fungerer også på nettverksdisker). */
export class FolderWatcher {
  private seenFile: string;
  private seen: Record<string, string>;
  constructor(private dir: string, dataDir: string, private pattern = /\.(lef|lxf|xml|csv|txt)$/i) {
    this.seenFile = join(dataDir, 'seen.json');
    this.seen = existsSync(this.seenFile) ? JSON.parse(readFileSync(this.seenFile, 'utf8')) : {};
  }
  /** Filer som er nye eller endret siden sist, og som ikke har endret seg det siste sekundet (ferdigskrevet). */
  changed(now = Date.now()): string[] {
    const out: string[] = [];
    for (const name of readdirSync(this.dir)) {
      if (!this.pattern.test(name) || name.endsWith('.tmp')) continue;
      const st = statSync(join(this.dir, name));
      if (now - st.mtimeMs < 1000) continue;
      const sig = `${st.mtimeMs}|${st.size}`;
      if (this.seen[name] !== sig) out.push(name);
    }
    return out;
  }
  markDone(name: string) {
    const st = statSync(join(this.dir, name));
    this.seen[name] = `${st.mtimeMs}|${st.size}`;
    writeFileSync(this.seenFile, JSON.stringify(this.seen, null, 2));
  }
  read(name: string): Uint8Array { return new Uint8Array(readFileSync(join(this.dir, name))); }
}
