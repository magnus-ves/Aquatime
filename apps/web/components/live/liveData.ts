import { fetchHeats as h, fetchLanes, fetchResults as r, fetchSnapshot as s, type LiveDb, type LiveLane } from '@livredning/core';
import type { Heat, PublicResult } from '@/lib/types';

/** Typet innpakning rundt den delte live-hentingen i @livredning/core (brukes også av mobilappen). */
export type LaneRow = LiveLane;
export interface LiveSnapshot { heats: Heat[]; results: PublicResult[]; lanes: LaneRow[] }

export const fetchHeats = (db: LiveDb, ids: string[]) => h<Heat>(db, ids);
export const fetchResults = (db: LiveDb, meetId: string, meetEventId?: string | null) => r<PublicResult>(db, meetId, meetEventId);
export { fetchLanes };
export const fetchSnapshot = (db: LiveDb, meetId: string, ids: string[]): Promise<LiveSnapshot> => s<Heat, PublicResult>(db, meetId, ids);
