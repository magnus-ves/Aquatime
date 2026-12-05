import type { MeetFull } from './meetData';

/** Navn på en påmelding (utøver eller lag) og klubbnavn, for funksjonærvisninger. */
export function entryNamer(d: MeetFull) {
  const ath = new Map(d.athletes.map((a) => [a.id, a]));
  const team = new Map(d.teams.map((t) => [t.id, t]));
  const club = new Map(d.clubs.map((c) => [c.id, c]));
  return (e: { athlete_id?: string | null; team_id?: string | null; club_id?: string | null } | undefined) => {
    if (!e) return { name: '–', club: '', birthYear: null as number | null };
    const a = e.athlete_id ? ath.get(e.athlete_id) : undefined;
    const t = e.team_id ? team.get(e.team_id) : undefined;
    const c = club.get(e.club_id ?? a?.club_id ?? t?.club_id ?? '');
    return {
      name: a ? `${a.first_name} ${a.last_name}` : t?.name ?? '–',
      club: c?.short_name || c?.name || '',
      birthYear: (a?.birth_year ?? null) as number | null,
    };
  };
}
