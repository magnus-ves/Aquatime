'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { loadMeetFull, type MeetFull } from '@/lib/meetData';
import { SettingsTab } from './tabs/SettingsTab';
import { ProgramTab } from './tabs/ProgramTab';
import { OfficialsTab } from './tabs/OfficialsTab';
import { EntriesTab } from './tabs/EntriesTab';
import { HeatsTab } from './tabs/HeatsTab';
import { ExportTab } from './tabs/ExportTab';

const TABS = [
  ['oppsett', 'Oppsett og status'], ['program', 'Program'], ['heat', 'Heat og seeding'], ['pamelding', 'Påmeldinger og betaling'],
  ['funksjonarer', 'Funksjonærer'], ['eksport', 'Lenex og utskrift'],
] as const;

export function OrganizerMeet({ meetId, isOrganizer }: { meetId: string; isOrganizer: boolean }) {
  const sb = supabaseBrowser();
  const [tab, setTab] = useState<string>('oppsett');
  const [data, setData] = useState<MeetFull | null>(null);
  const [msg, setMsg] = useState<{ t: string; m: string } | null>(null);
  const reload = useCallback(async () => setData(await loadMeetFull(sb, meetId)), [sb, meetId]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { const h = window.location.hash.slice(1); if (h) setTab(h); }, []);
  if (!data) return <p className="empty">Laster …</p>;
  const props = { data, reload, isOrganizer, notify: (t: string, m: string) => setMsg({ t, m }) };
  return (
    <div>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => { setTab(k); window.location.hash = k; setMsg(null); }}>{l}</button>)}</div>
      {msg && <p className={`alert ${msg.t}`} style={{ marginBottom: 12 }}>{msg.m}</p>}
      {tab === 'oppsett' && <SettingsTab {...props} />}
      {tab === 'program' && <ProgramTab {...props} />}
      {tab === 'heat' && <HeatsTab {...props} />}
      {tab === 'pamelding' && <EntriesTab {...props} />}
      {tab === 'funksjonarer' && <OfficialsTab {...props} />}
      {tab === 'eksport' && <ExportTab {...props} />}
    </div>
  );
}

export interface TabProps { data: MeetFull; reload: () => Promise<void>; isOrganizer: boolean; notify: (t: string, m: string) => void }
