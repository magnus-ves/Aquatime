'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PAYMENT_STATUS, formatOre, formatTime, parseTime } from '@livredning/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { SUPABASE_URL } from '@/lib/config';
import { eventTitle } from '@/lib/format';
import type { Meet, MeetEvent } from '@/lib/types';

export function EntryManager({ meet, clubId }: { meet: Meet; clubId: string }) {
  const sb = supabaseBrowser();
  const [events, setEvents] = useState<MeetEvent[]>([]);
  const [athletes, setAthletes] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  const [newTeam, setNewTeam] = useState({ name: '', gender: 'X' });
  const year = Number(meet.start_date.slice(0, 4));
  const open = meet.status === 'entries_open';

  const load = useCallback(async () => {
    const [{ data: me }, { data: ath }, { data: tm }] = await Promise.all([
      sb.from('meet_events').select('*, events(*), age_classes(*)').eq('meet_id', meet.id).is('parent_id', null).order('number'),
      sb.from('athletes').select('*').eq('club_id', clubId).order('last_name'),
      sb.from('teams').select('*').eq('meet_id', meet.id).eq('club_id', clubId).order('name'),
    ]);
    setEvents((me ?? []) as MeetEvent[]); setAthletes(ath ?? []); setTeams(tm ?? []);
    const ids = (me ?? []).map((m: any) => m.id);
    if (ids.length) {
      const { data: en } = await sb.from('entries').select('*').in('meet_event_id', ids).eq('club_id', clubId);
      setEntries(en ?? []);
    }
    if (tm?.length) {
      const { data: mem } = await sb.from('team_members').select('*').in('team_id', tm.map((t: any) => t.id));
      setMembers(mem ?? []);
    } else setMembers([]);
  }, [sb, meet.id, clubId]);
  useEffect(() => { load(); }, [load]);

  const eligible = (me: MeetEvent, a: any) => {
    if (me.gender !== 'X' && me.gender !== a.gender) return false;
    const age = year - a.birth_year;
    if (me.age_classes && (age < me.age_classes.min_age || age > me.age_classes.max_age)) return false;
    return true;
  };
  const err = (e: any) => e && setMsg({ t: 'error', m: e.message });

  async function toggleAthlete(me: MeetEvent, a: any) {
    const ex = entries.find((e) => e.meet_event_id === me.id && e.athlete_id === a.id);
    if (ex) err((await sb.from('entries').delete().eq('id', ex.id)).error);
    else err((await sb.from('entries').insert({ meet_event_id: me.id, athlete_id: a.id })).error);
    load();
  }
  async function setTime(entry: any, text: string) {
    const cs = text.trim() ? parseTime(text) : null;
    if (text.trim() && cs == null) { setMsg({ t: 'error', m: `Ugyldig tid «${text}». Skriv f.eks. 1:02.34` }); return; }
    err((await sb.from('entries').update({ entry_time_cs: cs }).eq('id', entry.id)).error);
    load();
  }
  async function toggleTeam(me: MeetEvent, t: any) {
    const ex = entries.find((e) => e.meet_event_id === me.id && e.team_id === t.id);
    if (ex) err((await sb.from('entries').delete().eq('id', ex.id)).error);
    else err((await sb.from('entries').insert({ meet_event_id: me.id, team_id: t.id })).error);
    load();
  }
  async function addTeam(e: React.FormEvent) {
    e.preventDefault();
    err((await sb.from('teams').insert({ meet_id: meet.id, club_id: clubId, name: newTeam.name, gender: newTeam.gender })).error);
    setNewTeam({ name: '', gender: 'X' }); load();
  }
  async function setLeg(teamId: string, meId: string, leg: number, athleteId: string) {
    const del = await sb.from('team_members').delete().eq('team_id', teamId).eq('meet_event_id', meId).eq('leg', leg);
    if (del.error) return err(del.error);
    if (athleteId) err((await sb.from('team_members').insert({ team_id: teamId, meet_event_id: meId, leg, athlete_id: athleteId })).error);
    load();
  }

  const unpaid = entries.filter((e) => e.payment_status === 'unpaid');
  const sum = unpaid.reduce((a, e) => a + e.fee_ore, 0);

  async function payVipps() {
    setMsg(null);
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch(`${SUPABASE_URL}/functions/v1/vipps-payment`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ meet_id: meet.id, club_id: clubId, return_url: `${window.location.origin}/lagleder/pamelding/${meet.id}?klubb=${clubId}&betaling=ok` }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg({ t: 'error', m: j.error ?? 'Vipps er ikke tilgjengelig' }); return; }
    window.location.href = j.redirect_url;
  }
  async function invoice() {
    const { error } = await sb.rpc('request_invoice', { p_meet: meet.id, p_club: clubId });
    setMsg(error ? { t: 'error', m: error.message } : { t: 'ok', m: 'Startene er registrert for faktura til klubben.' });
    load();
  }

  const individual = events.filter((e) => !e.events?.is_team);
  const team = events.filter((e) => e.events?.is_team);

  return (
    <div className="stack">
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
      <section className="card">
        <div className="row between">
          <h2>Oppsummering</h2>
          <span>{entries.length} starter · ubetalt {formatOre(sum)}</span>
        </div>
        <div className="row">
          {sum > 0 && <button className="btn vipps" onClick={payVipps}>Betal {formatOre(sum)} med Vipps</button>}
          {sum > 0 && <button className="btn" onClick={invoice}>Faktura til klubben</button>}
          {sum === 0 && entries.length > 0 && <span className="badge green">Alt er betalt eller fakturert</span>}
        </div>
      </section>

      <section className="card">
        <h2>Individuelle øvelser</h2>
        {individual.map((me) => {
          const elig = athletes.filter((a) => eligible(me, a));
          return (
            <details key={me.id} open={entries.some((e) => e.meet_event_id === me.id)}>
              <summary><b>{me.number}. {eventTitle(me)}</b> <span className="tiny">{entries.filter((e) => e.meet_event_id === me.id).length} påmeldt</span></summary>
              <table className="table"><tbody>
                {elig.map((a) => {
                  const en = entries.find((e) => e.meet_event_id === me.id && e.athlete_id === a.id);
                  const needsConsent = year - a.birth_year < 13 && !a.guardian_consent;
                  return (
                    <tr key={a.id}>
                      <td style={{ width: 32 }}><input type="checkbox" checked={!!en} disabled={!open || needsConsent} onChange={() => toggleAthlete(me, a)} /></td>
                      <td>{a.first_name} {a.last_name} <span className="tiny">{a.birth_year}</span>{needsConsent && <span className="badge yellow">Mangler samtykke</span>}</td>
                      <td>{en && <input key={en.entry_time_cs} className="mono" style={{ width: 110 }} placeholder="Påm.tid" defaultValue={en.entry_time_cs ? formatTime(en.entry_time_cs) : ''} disabled={!open} onBlur={(e) => setTime(en, e.target.value)} />}</td>
                      <td className="num tiny">{en && PAYMENT_STATUS[en.payment_status]}</td>
                    </tr>
                  );
                })}
                {!elig.length && <tr><td className="tiny">Ingen utøvere i klubben passer i denne klassen.</td></tr>}
              </tbody></table>
            </details>
          );
        })}
        {!individual.length && <p className="tiny">Ingen individuelle øvelser.</p>}
      </section>

      {team.length > 0 && (
        <section className="card">
          <h2>Lag og stafetter</h2>
          <form className="row" onSubmit={addTeam}>
            <input required placeholder="Lagnavn, f.eks. Klubben 1" value={newTeam.name} onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })} />
            <select value={newTeam.gender} onChange={(e) => setNewTeam({ ...newTeam, gender: e.target.value })}><option value="F">Kvinner</option><option value="M">Menn</option><option value="X">Mix</option></select>
            <button className="btn" disabled={!open}>Opprett lag</button>
          </form>
          {team.map((me) => {
            const size = me.events?.team_size ?? 4;
            const ts = teams.filter((t) => me.gender === 'X' || t.gender === me.gender);
            return (
              <div key={me.id} style={{ marginTop: 16 }}>
                <h3>{me.number}. {eventTitle(me)}</h3>
                {ts.map((t) => {
                  const en = entries.find((e) => e.meet_event_id === me.id && e.team_id === t.id);
                  return (
                    <div key={t.id} className="heat" style={{ marginBottom: 8 }}>
                      <div className="heat-head"><input type="checkbox" checked={!!en} disabled={!open} onChange={() => toggleTeam(me, t)} /> {t.name}
                        {en && <input key={en.entry_time_cs} className="mono" style={{ width: 110, marginLeft: 'auto' }} placeholder="Påm.tid" defaultValue={en.entry_time_cs ? formatTime(en.entry_time_cs) : ''} onBlur={(e) => setTime(en, e.target.value)} />}</div>
                      {en && <div className="row" style={{ padding: 8 }}>
                        {Array.from({ length: size }, (_, i) => i + 1).map((leg) => {
                          const cur = members.find((m) => m.team_id === t.id && m.meet_event_id === me.id && m.leg === leg);
                          return (
                            <label key={leg}>Etappe {leg}
                              <select value={cur?.athlete_id ?? ''} onChange={(e) => setLeg(t.id, me.id, leg, e.target.value)}>
                                <option value="">–</option>
                                {athletes.filter((a) => t.gender === 'X' || a.gender === t.gender).map((a) => <option key={a.id} value={a.id}>{a.first_name} {a.last_name}</option>)}
                              </select>
                            </label>
                          );
                        })}
                      </div>}
                    </div>
                  );
                })}
                {!ts.length && <p className="tiny">Opprett et lag først.</p>}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
