import { officialMeet } from '@/lib/officialPage';
import { Marshal } from './Marshal';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Marshal' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { meet, isOfficial } = await officialMeet(id, `/marshal/${id}`);
  if (!isOfficial) return <main className="page narrow"><p className="alert error">Du er ikke funksjonær på dette stevnet.</p></main>;
  return (
    <main className="page narrow">
      <span className="eyebrow">Marshal / oppstilling</span><h1>{meet.name}</h1>
      <Marshal meetId={id} />
    </main>
  );
}
