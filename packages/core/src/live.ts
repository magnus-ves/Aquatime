/**
 * Live-data delt mellom web, mobil og bro: henting av heat, startlister og resultater,
 * og beregninger som andre tidtakingsplattformer viser (beregnet starttid, differanse mot påmeldt tid).
 */

/** Minste del av en Supabase-klient vi trenger, så kjernen ikke avhenger av klientbiblioteket. */
export interface LiveDb { from(table: string): any }

export interface LiveHeat { id: string; meet_event_id: string; number: number; scheduled_at: string | null; status: string; official_at?: string | null }
export interface LiveLane {
  heat_id: string; lane: number; entry_id: string; athlete_id: string | null; team_id: string | null;
  club_id: string | null; checked_in_at: string | null; name: string; club: string; entry_time_cs: number | null;
}
export interface LiveSnapshotOf<H, R> { heats: H[]; results: R[]; lanes: LiveLane[] }

const NONE = ['00000000-0000-0000-0000-000000000000'];

export async function fetchHeats<H = LiveHeat>(db: LiveDb, meetEventIds: string[]): Promise<H[]> {
  const { data } = await db.from('heats').select('*').in('meet_event_id', meetEventIds.length ? meetEventIds : NONE).order('number');
  return (data ?? []) as H[];
}

export async function fetchResults<R = any>(db: LiveDb, meetId: string, meetEventId?: string | null): Promise<R[]> {
  let q = db.from('results_public').select('*').eq('meet_id', meetId);
  if (meetEventId) q = q.eq('meet_event_id', meetEventId);
  const { data } = await q;
  return (data ?? []) as R[];
}

/** Startlister med navn fra de offentlige visningene, så personvernreglene for barn gjelder overalt. */
export async function fetchLanes(db: LiveDb, heatIds: string[]): Promise<LiveLane[]> {
  if (!heatIds.length) return [];
  const { data } = await db.from('heat_lanes')
    .select('heat_id, lane, entry_id, entries(athlete_id, team_id, club_id, checked_in_at, entry_time_cs)').in('heat_id', heatIds);
  const raw = (data ?? []) as any[];
  const athleteIds = [...new Set(raw.map((l) => l.entries?.athlete_id).filter(Boolean))];
  const teamIds = [...new Set(raw.map((l) => l.entries?.team_id).filter(Boolean))];
  const [{ data: aps }, { data: tms }] = await Promise.all([
    athleteIds.length ? db.from('athletes_public').select('id, display_name, club_name').in('id', athleteIds) : Promise.resolve({ data: [] }),
    teamIds.length ? db.from('teams').select('id, name, clubs(name)').in('id', teamIds) : Promise.resolve({ data: [] }),
  ]);
  const an = new Map<string, any>((aps ?? []).map((a: any) => [a.id, a]));
  const tn = new Map<string, any>((tms ?? []).map((t: any) => [t.id, t]));
  return raw.map((l) => {
    const e = l.entries ?? {};
    const a = e.athlete_id ? an.get(e.athlete_id) : null;
    const t = e.team_id ? tn.get(e.team_id) : null;
    return {
      heat_id: l.heat_id, lane: l.lane, entry_id: l.entry_id, athlete_id: e.athlete_id ?? null, team_id: e.team_id ?? null,
      club_id: e.club_id ?? null, checked_in_at: e.checked_in_at ?? null, entry_time_cs: e.entry_time_cs ?? null,
      name: a?.display_name ?? t?.name ?? '—', club: a?.club_name ?? t?.clubs?.name ?? '',
    };
  });
}

export async function fetchSnapshot<H extends { id: string } = LiveHeat, R = any>(db: LiveDb, meetId: string, meetEventIds: string[]): Promise<LiveSnapshotOf<H, R>> {
  const heats = await fetchHeats<H>(db, meetEventIds);
  const [results, lanes] = await Promise.all([fetchResults<R>(db, meetId), fetchLanes(db, heats.map((h) => h.id))]);
  return { heats, results, lanes };
}

/**
 * Beregnet starttid per heat, slik Meet Mobile og Swimify viser den.
 * Planlagt tid pluss forsinkelsen akkurat nå: hvor mye senere enn planlagt heatet som pågår startet.
 * Heat uten planlagt tid får ingen beregning.
 */
export function estimateStarts<H extends LiveHeat>(heatsInOrder: H[], now: Date = new Date()): Map<string, Date> {
  const out = new Map<string, Date>();
  const cur = heatsInOrder.find((h) => h.status === 'running') ?? heatsInOrder.find((h) => h.status === 'marshalling');
  let delayMs = 0;
  if (cur?.scheduled_at) delayMs = Math.max(0, now.getTime() - new Date(cur.scheduled_at).getTime());
  for (const h of heatsInOrder) {
    if (!h.scheduled_at || h.status === 'finished' || h.status === 'official') continue;
    out.set(h.id, new Date(new Date(h.scheduled_at).getTime() + delayMs));
  }
  return out;
}

/** Forsinkelse i hele minutter (0 når stevnet går etter planen). */
export function delayMinutes<H extends LiveHeat>(heatsInOrder: H[], now: Date = new Date()): number {
  const cur = heatsInOrder.find((h) => h.status === 'running');
  if (!cur?.scheduled_at) return 0;
  return Math.max(0, Math.round((now.getTime() - new Date(cur.scheduled_at).getTime()) / 60000));
}

/** Antall heat før dette heatet starter (0 = pågår eller neste). */
export function heatsAhead<H extends LiveHeat>(heatsInOrder: H[], heatId: string): number | null {
  const idx = heatsInOrder.findIndex((h) => h.id === heatId);
  if (idx < 0) return null;
  const curIdx = heatsInOrder.findIndex((h) => h.status === 'running' || h.status === 'marshalling');
  const from = curIdx >= 0 ? curIdx : heatsInOrder.findIndex((h) => h.status === 'scheduled');
  if (from < 0) return null;
  return Math.max(0, idx - from);
}

/** Differanse mot påmeldt tid i hundredeler. Negativ betyr raskere. */
export function seedDelta(timeCs: number | null | undefined, entryCs: number | null | undefined): number | null {
  if (!timeCs || !entryCs) return null;
  return timeCs - entryCs;
}

/** «−0,85» / «+1,20» med komma, slik tider skrives i norsk livredning. */
export function formatDelta(cs: number): string {
  const sign = cs < 0 ? '−' : '+';
  const a = Math.abs(cs);
  const sec = Math.floor(a / 100), hund = a % 100;
  const min = Math.floor(sec / 60);
  const body = min ? `${min}:${String(sec % 60).padStart(2, '0')}` : String(sec);
  return `${sign}${body},${String(hund).padStart(2, '0')}`;
}
