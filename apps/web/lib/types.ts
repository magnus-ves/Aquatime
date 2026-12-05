export interface Meet {
  id: string; name: string; venue: string | null; city: string | null; start_date: string; end_date: string;
  kind: 'pool' | 'beach' | 'combined'; course: string; status: string; organizer_club_id: string | null;
  entry_deadline: string | null; entry_fee_ore: number; team_entry_fee_ore: number; relay_change_deadline: string | null;
  points_table_id: string | null; cup_id: string | null; is_external: boolean; is_demo: boolean;
}
export interface EventRow {
  id: string; code: string; ils_name: string; name_nb: string; name_en: string; discipline: 'pool' | 'beach';
  is_team: boolean; team_size: number | null; measure: 'time' | 'place' | 'points'; distance: number | null;
  sort_order: number; active: boolean;
}
export interface AgeClass { id: string; code: string; name: string; min_age: number; max_age: number; ranked: boolean; sort_order: number }
export interface MeetEvent {
  id: string; meet_id: string; event_id: string; age_class_id: string | null; gender: 'F' | 'M' | 'X';
  round: string; number: number; session: number; scheduled_at: string | null; lanes: number;
  advance_count: number | null; parent_id: string | null; lenex_event_id: number | null;
  events?: EventRow; age_classes?: AgeClass | null;
}
export interface Heat { id: string; meet_event_id: string; number: number; scheduled_at: string | null; status: string }
export interface PublicResult {
  id: string; meet_id: string; meet_event_id: string; heat_id: string | null; entry_id: string | null;
  athlete_id: string | null; team_id: string | null; club_id: string | null; lane: number | null;
  time_cs: number | null; judge_points: number | null; code: string; dq_code: string | null; splits: any;
  status: string; name: string; club_name: string | null; birth_year: number | null; unranked: boolean;
  place: number | null; heat_place: number | null; updated_at: string;
}
