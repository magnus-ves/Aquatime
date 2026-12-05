import Link from 'next/link';
import { officialMeet } from '@/lib/officialPage';
import { Secretariat } from './Secretariat';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sekretariat' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { meet, isOfficial, isOrganizer } = await officialMeet(id, `/sekretariat/${id}`);
  if (!isOfficial) return <main className="page narrow"><p className="alert error">Du er ikke funksjonær på dette stevnet.</p></main>;
  return (
    <main className="page wide">
      <div className="row between">
        <div><span className="eyebrow">Sekretariat</span><h1>{meet.name}</h1></div>
        <div className="row"><Link className="btn" href={`/arrangor/${id}`}>Oppsett</Link><Link className="btn" href={`/stevner/${id}/storskjerm`} target="_blank">Storskjerm</Link></div>
      </div>
      <Secretariat meetId={id} isOrganizer={isOrganizer} />
    </main>
  );
}
