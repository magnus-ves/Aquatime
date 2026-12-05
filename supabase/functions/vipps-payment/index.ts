// Vipps ePayment for startkontingent.
//  POST { action: 'create', meet_id, club_id, return_url }  (innlogget lagleder) → { redirect_url }
//  POST { action: 'check', reference }                       → synker status fra Vipps
//  POST fra Vipps-webhook ({ reference, name })               → samme som check (stoler ikke på innholdet)
// Hemmeligheter: VIPPS_CLIENT_ID, VIPPS_CLIENT_SECRET, VIPPS_SUBSCRIPTION_KEY, VIPPS_MSN, VIPPS_ENV (test|prod)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const env = (k: string) => Deno.env.get(k) ?? '';
const VIPPS_BASE = env('VIPPS_ENV') === 'prod' ? 'https://api.vipps.no' : 'https://apitest.vipps.no';
const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

function vippsConfigured() {
  return !!(env('VIPPS_CLIENT_ID') && env('VIPPS_CLIENT_SECRET') && env('VIPPS_SUBSCRIPTION_KEY') && env('VIPPS_MSN'));
}
function vippsHeaders(token?: string): Record<string, string> {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    'Ocp-Apim-Subscription-Key': env('VIPPS_SUBSCRIPTION_KEY'),
    'Merchant-Serial-Number': env('VIPPS_MSN'),
    'Vipps-System-Name': 'livredningsappen',
    'Vipps-System-Version': '0.1.0',
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}
async function accessToken(): Promise<string> {
  const res = await fetch(`${VIPPS_BASE}/accesstoken/get`, {
    method: 'POST',
    headers: { ...vippsHeaders(), client_id: env('VIPPS_CLIENT_ID'), client_secret: env('VIPPS_CLIENT_SECRET') },
  });
  if (!res.ok) throw new Error(`Vipps accesstoken: ${res.status}`);
  return (await res.json()).access_token;
}

async function create(req: Request, body: any) {
  const auth = req.headers.get('Authorization') ?? '';
  const user = createClient(env('SUPABASE_URL'), (env('SUPABASE_ANON_KEY') || 'sb_publishable_pRrPCHLrQxJCwAuE1jpnjQ_FDZ1LSoh'), { global: { headers: { Authorization: auth } } });
  const { data: u } = await user.auth.getUser();
  if (!u.user) return json({ error: 'Du må være logget inn' }, 401);
  const { data: leader } = await user.rpc('is_club_leader', { p_club: body.club_id });
  if (!leader) return json({ error: 'Bare lagleder kan betale for klubben' }, 403);
  if (!vippsConfigured()) return json({ error: 'Vipps er ikke satt opp ennå. Velg faktura, eller be NLS legge inn Vipps-nøklene.' }, 503);

  const { data: rows } = await admin.from('entries').select('id, fee_ore, meet_events!inner(meet_id)')
    .eq('club_id', body.club_id).eq('meet_events.meet_id', body.meet_id).eq('payment_status', 'unpaid');
  const entries = rows ?? [];
  const amount = entries.reduce((a: number, e: any) => a + e.fee_ore, 0);
  if (!amount) return json({ error: 'Ingenting å betale' }, 400);
  const { data: meet } = await admin.from('meets').select('name').eq('id', body.meet_id).single();
  const reference = `lr-${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;

  const token = await accessToken();
  const res = await fetch(`${VIPPS_BASE}/epayment/v1/payments`, {
    method: 'POST',
    headers: { ...vippsHeaders(token), 'Idempotency-Key': reference },
    body: JSON.stringify({
      amount: { currency: 'NOK', value: amount },
      paymentMethod: { type: 'WALLET' },
      reference,
      returnUrl: `${body.return_url}&ref=${reference}`,
      userFlow: 'WEB_REDIRECT',
      paymentDescription: `Startkontingent ${meet?.name ?? ''}`.slice(0, 100),
    }),
  });
  const j = await res.json();
  if (!res.ok) return json({ error: `Vipps: ${j.title ?? res.status}` }, 502);
  await admin.from('payments').insert({
    meet_id: body.meet_id, club_id: body.club_id, created_by: u.user.id, amount_ore: amount, method: 'vipps',
    reference, status: 'created', entry_ids: entries.map((e: any) => e.id),
  });
  await admin.from('entries').update({ payment_status: 'pending', payment_ref: reference }).in('id', entries.map((e: any) => e.id));
  return json({ redirect_url: j.redirectUrl, reference });
}

async function check(reference: string) {
  const { data: p } = await admin.from('payments').select('*').eq('reference', reference).maybeSingle();
  if (!p) return json({ error: 'Ukjent referanse' }, 404);
  if (p.status === 'paid') return json({ status: 'paid' });
  const token = await accessToken();
  const res = await fetch(`${VIPPS_BASE}/epayment/v1/payments/${reference}`, { headers: vippsHeaders(token) });
  if (!res.ok) return json({ error: `Vipps: ${res.status}` }, 502);
  const j = await res.json();
  let status = p.status;
  if (j.state === 'AUTHORIZED') {
    const cap = await fetch(`${VIPPS_BASE}/epayment/v1/payments/${reference}/capture`, {
      method: 'POST', headers: { ...vippsHeaders(token), 'Idempotency-Key': `cap-${reference}` },
      body: JSON.stringify({ modificationAmount: { currency: 'NOK', value: p.amount_ore } }),
    });
    status = cap.ok ? 'paid' : 'authorized';
  } else if (j.aggregate?.capturedAmount?.value >= p.amount_ore) status = 'paid';
  else if (['ABORTED', 'EXPIRED', 'TERMINATED'].includes(j.state)) status = j.state.toLowerCase();
  await admin.from('payments').update({ status, updated_at: new Date().toISOString() }).eq('id', p.id);
  if (status === 'paid') await admin.from('entries').update({ payment_status: 'paid' }).in('id', p.entry_ids);
  if (['aborted', 'expired', 'terminated'].includes(status)) await admin.from('entries').update({ payment_status: 'unpaid', payment_ref: null }).in('id', p.entry_ids);
  return json({ status });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === 'create') return await create(req, body);
    if (!vippsConfigured()) return json({ error: 'Vipps er ikke satt opp' }, 503);
    if (body.action === 'check' || body.reference) return await check(String(body.reference));
    return json({ error: 'Ukjent handling' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
