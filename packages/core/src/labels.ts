// Norske visningsnavn for verdier fra databasen.

export const MEET_STATUS: Record<string, string> = {
  draft: 'Utkast',
  entries_open: 'Påmelding åpen',
  entries_closed: 'Påmelding stengt',
  running: 'Pågår',
  locked: 'Låst – venter på NLS',
  approved: 'Godkjent av NLS',
};

export const MEET_KIND: Record<string, string> = { pool: 'Basseng', beach: 'Strand', combined: 'Basseng og strand' };

export const ROUND: Record<string, string> = {
  timed_final: 'Direkte finale',
  heat: 'Forsøk',
  semi: 'Semifinale',
  final: 'Finale',
  knockout: 'Utslag',
  round_robin: 'Round robin',
};

export const HEAT_STATUS: Record<string, string> = {
  scheduled: 'Planlagt',
  marshalling: 'Oppstilling',
  running: 'I gang',
  finished: 'Ferdig',
  official: 'Offisielt',
};

export const GENDER: Record<string, string> = { F: 'Kvinner', M: 'Menn', X: 'Mix' };
export const GENDER_SHORT: Record<string, string> = { F: 'K', M: 'M', X: 'Mix' };

export const RESULT_CODE: Record<string, string> = { OK: '', DQ: 'DSQ', DNS: 'DNS', DNF: 'DNF' };

export const PAYMENT_STATUS: Record<string, string> = {
  unpaid: 'Ikke betalt',
  pending: 'Venter på Vipps',
  paid: 'Betalt',
  invoice: 'Faktura',
  refunded: 'Refundert',
  free: 'Gratis',
};

export const OFFICIAL_ROLE: Record<string, string> = {
  organizer: 'Stevneleder / arrangør',
  secretariat: 'Sekretariat',
  referee: 'Dommer',
  marshal: 'Marshal',
};

export const COURSE: Record<string, string> = { LCM: '50 m basseng', SCM: '25 m basseng', OPEN: 'Åpent vann / strand' };
