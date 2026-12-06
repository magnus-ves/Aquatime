import { GENDER, ROUND } from '@livredning/core';
import type { MeetEvent } from './types';

export function dateNo(d: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!d) return '';
  return new Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', ...opts }).format(new Date(d.length === 10 ? d + 'T12:00:00' : d));
}
export function dateRange(a: string, b: string) {
  return a === b ? dateNo(a) : `${dateNo(a, { day: 'numeric', month: 'short' })}–${dateNo(b)}`;
}
export function timeNo(d: string | null | undefined) {
  if (!d) return '';
  return new Intl.DateTimeFormat('nb-NO', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Oslo' }).format(new Date(d));
}
export function eventTitle(me: MeetEvent) {
  const parts = [me.events?.name_nb ?? 'Øvelse', GENDER[me.gender]];
  if (me.age_classes) parts.push(me.age_classes.name);
  if (me.round !== 'timed_final') parts.push(ROUND[me.round]);
  return parts.join(' · ');
}
export function initials(name: string) {
  return name.split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
}
export const currentSeason = () => new Date().getFullYear();
