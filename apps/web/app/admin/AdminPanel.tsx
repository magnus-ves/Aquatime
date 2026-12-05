'use client';
import { useEffect, useState } from 'react';
import { ApproveTab } from './tabs/ApproveTab';
import { RecordsTab } from './tabs/RecordsTab';
import { ImportTab } from './tabs/ImportTab';
import { CatalogTab } from './tabs/CatalogTab';
import { ClubsCupsTab } from './tabs/ClubsCupsTab';
import { ModerationTab } from './tabs/ModerationTab';
import { AdminsTab } from './tabs/AdminsTab';

const TABS = [
  ['godkjenning', 'Godkjenning'], ['rekorder', 'Rekorder'], ['import', 'Import'], ['katalog', 'Øvelser og klasser'],
  ['klubber', 'Klubber og cuper'], ['moderering', 'Moderering'], ['admin', 'Administratorer'],
] as const;

export function AdminPanel() {
  const [tab, setTab] = useState('godkjenning');
  useEffect(() => { const h = window.location.hash.slice(1); if (h) setTab(h); }, []);
  return (
    <div>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => { setTab(k); window.location.hash = k; }}>{l}</button>)}</div>
      {tab === 'godkjenning' && <ApproveTab />}
      {tab === 'rekorder' && <RecordsTab />}
      {tab === 'import' && <ImportTab />}
      {tab === 'katalog' && <CatalogTab />}
      {tab === 'klubber' && <ClubsCupsTab />}
      {tab === 'moderering' && <ModerationTab />}
      {tab === 'admin' && <AdminsTab />}
    </div>
  );
}
