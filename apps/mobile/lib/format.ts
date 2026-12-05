import { GENDER, ROUND } from '@livredning/core';

export function dateNo(d?: string | null) {
  if (!d) return '';
  return new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function eventTitle(me: any) {
  const p = [me.events?.name_nb ?? 'Øvelse', GENDER[me.gender]];
  if (me.age_classes) p.push(me.age_classes.name);
  if (me.round !== 'timed_final') p.push(ROUND[me.round]);
  return p.join(' · ');
}
