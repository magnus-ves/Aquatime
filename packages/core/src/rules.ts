// Barneidrett, personvern og samtykke.
// NIFs barneidrettsbestemmelser: resultatlister og rangering først fra året barnet fyller 11.

export const UNRANKED_MAX_AGE = 10;
export const GUARDIAN_CONSENT_UNDER = 13; // foresatte samtykker for barn under 13 år
export const CHILD_PHOTO_CONSENT_UNDER = 15; // både barn og foresatte samtykker til bilder under 15 år

/** Alder regnes per kalenderår. */
export function ageInYear(birthYear: number, date: Date | string = new Date()): number {
  const y = typeof date === 'string' ? Number(date.slice(0, 4)) : date.getFullYear();
  return y - birthYear;
}

export function isUnrankedAge(age: number): boolean {
  return age <= UNRANKED_MAX_AGE;
}

export function needsGuardianConsent(age: number): boolean {
  return age < GUARDIAN_CONSENT_UNDER;
}

export interface ConsentState {
  birthYear: number;
  photoConsent: boolean;
  photoConsentChild: boolean;
}

export function canBeTagged(a: ConsentState, now = new Date()): boolean {
  if (!a.photoConsent) return false;
  return ageInYear(a.birthYear, now) >= CHILD_PHOTO_CONSENT_UNDER || a.photoConsentChild;
}

/** Barn under 13 år poster ikke selv – lagleder eller foresatt gjør det. */
export function mustPostViaAdult(age: number): boolean {
  return age < 13;
}

export type NameMode = 'full' | 'short' | 'initials';

export function displayName(first: string, last: string, mode: NameMode = 'full'): string {
  if (mode === 'full') return `${first} ${last}`;
  if (mode === 'short') return `${first} ${last.charAt(0)}.`;
  return `${first.charAt(0)}.${last.charAt(0)}.`;
}

/** Tekst på resultatkort: aldri plassering for barn til og med 10 år. */
export function resultCardLine(opts: { age: number; place?: number | null; timeText?: string | null }): string {
  if (isUnrankedAge(opts.age)) return opts.timeText ? opts.timeText : 'Fullført';
  const parts: string[] = [];
  if (opts.place) parts.push(`${opts.place}. plass`);
  if (opts.timeText) parts.push(opts.timeText);
  return parts.join(' · ') || 'Fullført';
}
