// Lesing av tider over seriellport (Omega OSM6 / scoreboard-utgang).
//
// VIKTIG: Omegas protokoll varierer mellom oppsett og fastvareversjoner. Broen leser derfor linjer og tolker dem med
// et regulært uttrykk fra konfigurasjonen (serialPattern) med navngitte grupper «lane» og «time» (og ev. «place»).
// Sjekk mønsteret mot faktisk utdata fra anlegget før stevnet (kjør `livredning-bridge serial-test`).
// Øvelse og heat hentes fra heatet som står som «I gang» i sekretariatet.
import { parseTime } from '@livredning/core';

export interface SerialHit { lane: number; timeCs: number | null; place?: number }

export function parseSerialLine(line: string, pattern: RegExp): SerialHit | null {
  const m = line.match(pattern);
  if (!m?.groups?.lane) return null;
  const timeCs = m.groups.time ? parseTime(m.groups.time.trim()) : null;
  return { lane: Number(m.groups.lane), timeCs, place: m.groups.place ? Number(m.groups.place) : undefined };
}

/** Åpner porten hvis pakken «serialport» er installert (valgfri avhengighet). */
export async function openSerial(path: string, baudRate: number, onLine: (line: string) => void): Promise<() => void> {
  let mod: any;
  try {
    mod = await import('serialport' as string);
  } catch {
    throw new Error('Seriell lesing krever pakken «serialport»: npm install serialport -w @livredning/bridge');
  }
  const port = new mod.SerialPort({ path, baudRate });
  const parser = port.pipe(new mod.ReadlineParser({ delimiter: '\r\n' }));
  parser.on('data', (l: string) => onLine(String(l)));
  return () => port.close();
}
