#!/usr/bin/env node
// Tidtakerbro: Omega Quantum ⇄ Livredningsappen.
//   livredning-bridge login            logg inn med engangskode på e-post
//   livredning-bridge meet <stevne-id> velg stevne
//   livredning-bridge run              skriv startlister, les resultatfiler, send resultater (med lokal kø)
//   livredning-bridge status | flush | serial-test
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { lenexBytesToXml } from '@livredning/core';
import { loadConfig, saveConfig, CONFIG_FILE } from './config.js';
import { makeClient } from './client.js';
import { loadMeet } from './meet.js';
import { writeStartlists } from './startlists.js';
import { parseResultFile } from './results.js';
import { mapRows, type ResultUpsert } from './mapper.js';
import { ResultQueue } from './queue.js';
import { FolderWatcher } from './watcher.js';
import { openSerial, parseSerialLine } from './osm6.js';

const cfg = loadConfig();
const sb = makeClient(cfg);
const queue = new ResultQueue(cfg.dataDir);
const log = (...a: unknown[]) => console.log(new Date().toLocaleTimeString('nb-NO'), ...a);

async function ask(q: string) {
  const rl = createInterface({ input: stdin, output: stdout });
  const a = await rl.question(q);
  rl.close();
  return a.trim();
}

async function requireLogin() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) { console.error('Ikke innlogget. Kjør: livredning-bridge login'); process.exit(1); }
  return user;
}

async function login() {
  const email = await ask('E-post (funksjonær på stevnet): ');
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) throw error;
  const token = await ask('Kode fra e-posten: ');
  const { error: e2 } = await sb.auth.verifyOtp({ email, token, type: 'email' });
  if (e2) throw e2;
  console.log('Innlogget. Økten lagres i', cfg.dataDir);
}

async function run() {
  const user = await requireLogin();
  if (!cfg.meetId) { console.error('Velg stevne først: livredning-bridge meet <id>'); process.exit(1); }
  const { data: ok } = await sb.rpc('is_meet_official', { p_meet: cfg.meetId });
  if (!ok) { console.error(`${user.email} er ikke funksjonær på dette stevnet.`); process.exit(1); }
  let meet = await loadMeet(sb, cfg.meetId);
  log(`Stevne: ${meet.meet.name}. Startlister → ${cfg.startlistDir}. Resultater ← ${cfg.resultDir}.`);
  const watcher = new FolderWatcher(cfg.resultDir, cfg.dataDir);
  let hash: string | undefined;
  let online = true;

  const ingest = (rows: ResultUpsert[]) => { queue.push(rows); };

  if (cfg.serialPort && cfg.serialPattern) {
    const re = new RegExp(cfg.serialPattern);
    await openSerial(cfg.serialPort, cfg.serialBaud ?? 9600, (line) => {
      const hit = parseSerialLine(line, re);
      const heat = meet.heats.find((h) => h.status === 'running');
      if (!hit || !heat) return;
      const me = meet.meetEvents.find((m) => m.id === heat.meet_event_id);
      const { mapped, unknown } = mapRows(meet, [{ eventNumber: me.number, heatNumber: heat.number, lane: hit.lane, timeCs: hit.timeCs, code: 'OK', place: hit.place ?? null, splits: [] }]);
      if (unknown.length) log('Seriell: ukjent', unknown.join(', '));
      ingest(mapped);
      if (mapped.length) log(`Seriell: bane ${hit.lane} ${line.trim()}`);
    });
    log(`Leser OSM6 på ${cfg.serialPort}`);
  }

  const tick = async () => {
    try {
      meet = await loadMeet(sb, cfg.meetId!);
      if (!online) log('Forbindelsen er tilbake.');
      online = true;
      const sl = writeStartlists(cfg.startlistDir, meet, hash);
      hash = sl.hash;
      if (sl.written) log('Startlister oppdatert:', sl.files.map((f) => f.split(/[\\/]/).pop()).join(', '));
    } catch (e: any) {
      if (online) log('Frakoblet – resultater lagres lokalt:', e.message ?? e);
      online = false;
    }
    for (const name of watcher.changed()) {
      try {
        const rows = parseResultFile(name, watcher.read(name), lenexBytesToXml);
        const { mapped, unknown } = mapRows(meet, rows);
        ingest(mapped);
        watcher.markDone(name);
        log(`${name}: ${mapped.length} resultater${unknown.length ? `, ${unknown.length} ukjente (${unknown.slice(0, 3).join('; ')})` : ''}`);
      } catch (e: any) {
        log(`${name}: kunne ikke leses (${e.message ?? e}). Prøver igjen.`);
      }
    }
    if (online && queue.pending().length) {
      const r = await queue.flush(sb);
      log(`Sendt ${r.sent} resultater${r.left ? `, ${r.left} venter (${r.error})` : ''}.`);
    }
  };
  await tick();
  setInterval(tick, cfg.pollSeconds * 1000);
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  switch (cmd) {
    case 'login': return login();
    case 'logout': await sb.auth.signOut(); return console.log('Logget ut.');
    case 'meet':
      if (!arg) throw new Error('Bruk: livredning-bridge meet <stevne-id>');
      saveConfig({ meetId: arg });
      return console.log(`Stevne lagret i ${CONFIG_FILE}`);
    case 'run': return run();
    case 'export': {
      await requireLogin();
      const r = writeStartlists(cfg.startlistDir, await loadMeet(sb, cfg.meetId!));
      return console.log('Skrev', r.files.join(', '));
    }
    case 'flush': { await requireLogin(); const r = await queue.flush(sb); return console.log(r); }
    case 'status': {
      const { data: { user } } = await sb.auth.getUser();
      return console.log({ innlogget: user?.email ?? null, stevne: cfg.meetId ?? null, iKø: queue.pending().length, konfig: CONFIG_FILE });
    }
    case 'serial-test': {
      if (!cfg.serialPort) throw new Error('Sett serialPort i konfigurasjonen');
      const re = cfg.serialPattern ? new RegExp(cfg.serialPattern) : null;
      await openSerial(cfg.serialPort, cfg.serialBaud ?? 9600, (l) => console.log(JSON.stringify(l), re ? parseSerialLine(l, re) : ''));
      return;
    }
    default:
      console.log('Kommandoer: login, logout, meet <id>, run, export, flush, status, serial-test');
  }
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
