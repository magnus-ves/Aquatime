// Heat og baner. Basseng: seeding på påmeldingstid etter ILS/FINA-praksis.
// Strand: heat med startposisjoner, videre fra heat til semi/finale, utslag i beach flags og round robin.

export interface SeedEntry {
  id: string;
  entryTimeCs?: number | null;
  /** brukes for loddtrekning blant utøvere uten tid og på strand */
  random?: number;
}

export interface SeededLane {
  entryId: string;
  lane: number;
}

export interface SeededHeat {
  number: number;
  lanes: SeededLane[];
}

/** Baneorden fra midten og utover: 8 baner → 4,5,3,6,2,7,1,8. */
export function laneOrder(lanes: number, firstLane = 1): number[] {
  const order: number[] = [];
  const mid = Math.ceil(lanes / 2);
  order.push(mid);
  for (let i = 1; order.length < lanes; i++) {
    if (mid + i <= lanes) order.push(mid + i);
    if (mid - i >= 1 && order.length < lanes) order.push(mid - i);
  }
  return order.map((l) => l + firstLane - 1);
}

function rnd(e: SeedEntry): number {
  return e.random ?? Math.random();
}

/** Raskest først; uten tid sist, i tilfeldig rekkefølge. */
export function sortByEntryTime<T extends SeedEntry>(entries: T[]): T[] {
  const withR = entries.map((e) => ({ e, r: rnd(e) }));
  withR.sort((a, b) => {
    const at = a.e.entryTimeCs ?? Infinity;
    const bt = b.e.entryTimeCs ?? Infinity;
    if (at !== bt) return at - bt;
    return a.r - b.r;
  });
  return withR.map((x) => x.e);
}

/** Antall utøvere per heat. Første heat har minst 3 når det er mer enn ett heat. */
export function heatSizes(n: number, lanes: number): number[] {
  if (n <= 0) return [];
  const heats = Math.ceil(n / lanes);
  const sizes = Array(heats).fill(lanes);
  const rest = n - (heats - 1) * lanes;
  sizes[0] = rest;
  if (heats > 1 && rest < 3) {
    const move = 3 - rest;
    sizes[0] = 3;
    sizes[1] = lanes - move;
  }
  return sizes;
}

/**
 * Direkte finale (timed final): raskeste i siste heat, baner fra midten og ut.
 */
export function seedTimedFinal(entries: SeedEntry[], lanes = 8): SeededHeat[] {
  const sorted = sortByEntryTime(entries);
  const sizes = heatSizes(sorted.length, lanes);
  const order = laneOrder(lanes);
  const heats: SeededHeat[] = sizes.map((_, i) => ({ number: i + 1, lanes: [] }));
  let idx = 0;
  for (let h = heats.length - 1; h >= 0; h--) {
    for (let k = 0; k < sizes[h]; k++) {
      heats[h].lanes.push({ entryId: sorted[idx++].id, lane: order[k] });
    }
  }
  return heats;
}

/**
 * Forsøksheat før semi/finale: de tre siste heatene sirkelseedes, resten som direkte finale.
 */
export function seedPrelims(entries: SeedEntry[], lanes = 8): SeededHeat[] {
  const sorted = sortByEntryTime(entries);
  const sizes = heatSizes(sorted.length, lanes);
  const heatsCount = sizes.length;
  if (heatsCount <= 1) return seedTimedFinal(entries, lanes);
  const order = laneOrder(lanes);
  const circle = Math.min(3, heatsCount);
  const heats: SeededHeat[] = sizes.map((_, i) => ({ number: i + 1, lanes: [] }));
  const circleSlots = sizes.slice(heatsCount - circle).reduce((a, b) => a + b, 0);
  const fill = Array(heatsCount).fill(0);
  let idx = 0;
  // Sirkelseeding: 1. til siste heat, 2. til nest siste, 3. til tredje siste, 4. til siste …
  for (let k = 0; idx < circleSlots; k++) {
    for (let c = 0; c < circle && idx < circleSlots; c++) {
      const h = heatsCount - 1 - c;
      if (fill[h] >= sizes[h]) continue;
      heats[h].lanes.push({ entryId: sorted[idx++].id, lane: order[fill[h]++] });
    }
  }
  for (let h = heatsCount - 1 - circle; h >= 0; h--) {
    for (let k = 0; k < sizes[h]; k++) {
      heats[h].lanes.push({ entryId: sorted[idx++].id, lane: order[fill[h]++] });
    }
  }
  return heats;
}

export interface Qualifier {
  id: string;
  /** tid (basseng) – lavest er best */
  timeCs?: number | null;
  /** plass i eget heat (strand) */
  heatPlace?: number | null;
  heatNumber?: number;
}

/** Finale eller semifinale fra forsøk: de beste på tid, seedet fra midten (en finale) eller i sirkel (to semier). */
export function seedFromPrelims(qualifiers: Qualifier[], count: number, lanes = 8, semis = 1): SeededHeat[] {
  const best = qualifiers
    .filter((q) => q.timeCs != null)
    .sort((a, b) => (a.timeCs as number) - (b.timeCs as number))
    .slice(0, count);
  if (semis <= 1) {
    const order = laneOrder(lanes);
    return [{ number: 1, lanes: best.map((q, i) => ({ entryId: q.id, lane: order[i] })) }];
  }
  return seedPrelims(best.map((q) => ({ id: q.id, entryTimeCs: q.timeCs })), Math.ceil(count / semis));
}

// ---------------------------------------------------------------- strand

/**
 * Strandheat: fordeles i slange etter seeding (f.eks. rangering), ellers loddtrekning.
 * Startposisjoner trekkes tilfeldig innen heatet.
 */
export function seedBeachHeats(entries: SeedEntry[], perHeat: number, seeded = false): SeededHeat[] {
  if (entries.length === 0) return [];
  const heatsCount = Math.ceil(entries.length / perHeat);
  const list = seeded ? sortByEntryTime(entries) : [...entries].sort((a, b) => rnd(a) - rnd(b));
  const heats: SeededHeat[] = Array.from({ length: heatsCount }, (_, i) => ({ number: i + 1, lanes: [] }));
  list.forEach((e, i) => {
    const round = Math.floor(i / heatsCount);
    const pos = i % heatsCount;
    const h = round % 2 === 0 ? pos : heatsCount - 1 - pos;
    heats[h].lanes.push({ entryId: e.id, lane: 0 });
  });
  for (const h of heats) {
    const positions = h.lanes.map((_, i) => i + 1).sort(() => Math.random() - 0.5);
    h.lanes.forEach((l, i) => (l.lane = positions[i]));
  }
  return heats;
}

/** Hvem går videre fra strandheat: de beste N fra hvert heat, fylt opp med de beste på tvers ved behov. */
export function beachAdvance(results: Qualifier[], target: number): string[] {
  const byHeat = new Map<number, Qualifier[]>();
  for (const r of results) {
    if (r.heatPlace == null) continue;
    const h = r.heatNumber ?? 1;
    if (!byHeat.has(h)) byHeat.set(h, []);
    byHeat.get(h)!.push(r);
  }
  const heats = [...byHeat.values()].map((l) => l.sort((a, b) => (a.heatPlace as number) - (b.heatPlace as number)));
  if (heats.length === 0) return [];
  const perHeat = Math.floor(target / heats.length);
  const chosen: Qualifier[] = [];
  for (const h of heats) chosen.push(...h.slice(0, perHeat));
  const rest = heats.flatMap((h) => h.slice(perHeat)).sort((a, b) => (a.heatPlace as number) - (b.heatPlace as number));
  while (chosen.length < target && rest.length) chosen.push(rest.shift()!);
  return chosen.map((q) => q.id);
}

/**
 * Beach flags: hver runde har ett flagg færre enn deltakere (ILS bruker ofte å slå ut flere per runde
 * når feltet er stort). Returnerer antall deltakere i hver runde ned til to i finalen.
 */
export function beachFlagsRounds(n: number, eliminatePerRound = 1): number[] {
  const rounds: number[] = [];
  let left = n;
  while (left >= 2) {
    rounds.push(left);
    if (left === 2) break;
    left = Math.max(2, left - (left > 8 ? Math.max(eliminatePerRound, 2) : eliminatePerRound));
  }
  return rounds;
}

/**
 * Plasseringer fra utslagsrekkefølge: den som slås ut sist blir nr. 2, vinneren nr. 1.
 * eliminated = ider i den rekkefølgen de ble slått ut.
 */
export function knockoutPlaces(eliminated: string[], winner: string): { id: string; place: number }[] {
  const total = eliminated.length + 1;
  const res = eliminated.map((id, i) => ({ id, place: total - i }));
  res.push({ id: winner, place: 1 });
  return res.sort((a, b) => a.place - b.place);
}

/** Round robin med sirkelmetoden. Returnerer runder med par. Odd antall gir «fri» (null). */
export function roundRobin(ids: string[]): [string | null, string | null][][] {
  const list: (string | null)[] = [...ids];
  if (list.length % 2) list.push(null);
  const n = list.length;
  const rounds: [string | null, string | null][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string | null, string | null][] = [];
    for (let i = 0; i < n / 2; i++) pairs.push([list[i], list[n - 1 - i]]);
    rounds.push(pairs.filter(([a, b]) => a !== null && b !== null));
    list.splice(1, 0, list.pop()!);
  }
  return rounds;
}
