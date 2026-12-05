// Push-varsel til følgere før et heat. Kalles av sekretariatet når heatet settes til «Oppstilling».
//  POST { heat_id }  (innlogget funksjonær)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { heat_id } = await req.json().catch(() => ({}));
  if (!heat_id) return json({ error: 'heat_id mangler' }, 400);
  const user = createClient(env('SUPABASE_URL'), (env('SUPABASE_ANON_KEY') || 'sb_publishable_pRrPCHLrQxJCwAuE1jpnjQ_FDZ1LSoh'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const { data: heat } = await admin.from('heats').select('id, meet_events(meet_id)').eq('id', heat_id).single();
  if (!heat) return json({ error: 'Ukjent heat' }, 404);
  const { data: ok } = await user.rpc('is_meet_official', { p_meet: (heat as any).meet_events.meet_id });
  if (!ok) return json({ error: 'Ingen tilgang' }, 403);

  const { data: rows, error } = await admin.rpc('heat_followers', { p_heat: heat_id });
  if (error) return json({ error: error.message }, 500);
  const messages = (rows ?? []).map((r: any) => ({
    to: r.token, sound: 'default', title: `${r.athlete_name} starter snart`,
    body: `${r.event_name}, heat ${r.heat_number}, bane ${r.lane}`, data: { heat_id },
  }));
  for (let i = 0; i < messages.length; i += 100) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100)),
    });
  }
  const users = [...new Set((rows ?? []).map((r: any) => r.user_id))];
  if (users.length) await admin.from('notifications_sent').upsert(users.map((u) => ({ heat_id, user_id: u })));
  return json({ sent: messages.length });
});
