import { requireViewer } from '@/lib/auth';
import { AdminPanel } from './AdminPanel';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'NLS-administrasjon' };

export default async function Page() {
  const v = await requireViewer('/admin');
  if (!v.isAdmin) return <main className="page narrow"><p className="alert error">Denne siden er bare for NLS-administratorer.</p></main>;
  return (
    <main className="page">
      <span className="eyebrow">Norges Livredningsselskap</span><h1>Administrasjon</h1>
      <AdminPanel />
    </main>
  );
}
