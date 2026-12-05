// Poeng for plassering (strand, cup, klubb). Tabellen er en innstilling NLS fastsetter.

export type PointsTable = Map<number, number> | Record<number, number>;

export const DEFAULT_BEACH_POINTS: Record<number, number> = {
  1: 20, 2: 18, 3: 16, 4: 14, 5: 12, 6: 10, 7: 8, 8: 6, 9: 4, 10: 2, 11: 1, 12: 1, 13: 1, 14: 1, 15: 1, 16: 1,
};

export function pointsFor(table: PointsTable, place: number | null | undefined): number {
  if (!place) return 0;
  if (table instanceof Map) return table.get(place) ?? 0;
  return table[place] ?? 0;
}

/** Sum av de beste N verdiene (null = alle). */
export function bestN(values: number[], n: number | null | undefined): number {
  const sorted = [...values].sort((a, b) => b - a);
  return (n ? sorted.slice(0, n) : sorted).reduce((a, b) => a + b, 0);
}

/** Plassering fra tider (likt = delt plass). */
export function placesFromTimes<T extends { timeCs: number | null }>(rows: T[]): (T & { place: number | null })[] {
  const ok = rows.filter((r) => r.timeCs != null).sort((a, b) => (a.timeCs as number) - (b.timeCs as number));
  const placed = new Map<T, number>();
  ok.forEach((r, i) => {
    const prev = ok[i - 1];
    placed.set(r, prev && prev.timeCs === r.timeCs ? placed.get(prev)! : i + 1);
  });
  return rows.map((r) => ({ ...r, place: placed.get(r) ?? null }));
}
