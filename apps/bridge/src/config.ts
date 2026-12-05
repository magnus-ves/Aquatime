import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface BridgeConfig {
  supabaseUrl: string;
  supabaseKey: string;
  meetId?: string;
  /** Delt mappe Quantum leser startlister fra */
  startlistDir: string;
  /** Mappe Quantum skriver resultatfiler til */
  resultDir: string;
  /** Lokal mappe for innlogging, kø og logg */
  dataDir: string;
  pollSeconds: number;
  /** Seriellport for OSM6 (valgfritt), f.eks. COM3 eller /dev/ttyUSB0 */
  serialPort?: string;
  serialBaud?: number;
  /** Regulært uttrykk med navngitte grupper lane og time (og ev. place) for linjer fra seriellporten */
  serialPattern?: string;
}

const DEFAULTS: BridgeConfig = {
  supabaseUrl: 'https://rftreeavpmxnzlsyuxpx.supabase.co',
  supabaseKey: 'sb_publishable_pRrPCHLrQxJCwAuE1jpnjQ_FDZ1LSoh',
  startlistDir: './quantum/startlister',
  resultDir: './quantum/resultater',
  dataDir: './data',
  pollSeconds: 2,
  serialBaud: 9600,
};

export const CONFIG_FILE = resolve(process.env.LIVREDNING_BRIDGE_CONFIG ?? 'bridge.config.json');

export function loadConfig(): BridgeConfig {
  const file = existsSync(CONFIG_FILE) ? JSON.parse(readFileSync(CONFIG_FILE, 'utf8')) : {};
  const c = { ...DEFAULTS, ...file } as BridgeConfig;
  for (const d of [c.startlistDir, c.resultDir, c.dataDir, join(c.dataDir, 'behandlet')]) mkdirSync(d, { recursive: true });
  return c;
}

export function saveConfig(patch: Partial<BridgeConfig>) {
  const cur = existsSync(CONFIG_FILE) ? JSON.parse(readFileSync(CONFIG_FILE, 'utf8')) : {};
  writeFileSync(CONFIG_FILE, JSON.stringify({ ...cur, ...patch }, null, 2));
}
