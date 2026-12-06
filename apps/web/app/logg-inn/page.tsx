import { LoginForm } from './LoginForm';

export const metadata = { title: 'Logg inn' };

export default async function Login({ searchParams }: { searchParams: Promise<{ neste?: string; feil?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="page narrow">
      <div className="card">
        <h1>Logg inn</h1>
        {sp.feil && <p className="alert error">Innloggingen feilet. Prøv igjen.</p>}
        <LoginForm next={sp.neste ?? '/'} />
      </div>
    </main>
  );
}
