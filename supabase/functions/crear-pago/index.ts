// @ts-nocheck
// CORDA · Función «crear-pago»: abre una sesión de Stripe Checkout para pagar una mensualidad.
// La llama la app (con la sesión del usuario). El importe NUNCA viene del navegador: se lee de la
// mensualidad guardada en la base de datos, y solo si el usuario tiene permiso de verla (RLS).
// Secretos necesarios (Supabase → Edge Functions → Secrets): STRIPE_SECRET_KEY.
import { createClient } from 'npm:@supabase/supabase-js@2';

const APP = 'https://app.cordatenis.com';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  try {
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    if (!stripeKey) return json({ error: 'El pago en línea aún no está configurado.' }, 500);

    const auth = req.headers.get('Authorization') || '';
    const sb = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: 'Inicia sesión para pagar.' }, 401);

    const { member_id, month } = await req.json().catch(() => ({}));
    if (typeof member_id !== 'string' || !member_id || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month))) return json({ error: 'Datos de pago no válidos.' }, 400);

    const { data: me } = await sb.from('profiles').select('academy_id, approved, academies(name)').eq('id', user.id).maybeSingle();
    if (!me || !me.approved || !me.academy_id) return json({ error: 'Tu cuenta aún no está aprobada.' }, 403);

    // RLS: solo devuelve la fila si este usuario puede verla (el propio jugador, su tutor o el staff).
    const { data: row } = await sb.from('items').select('data')
      .eq('academy_id', me.academy_id).eq('member_id', member_id).eq('kind', 'fee_month').eq('key', month).maybeSingle();
    if (!row) return json({ error: 'No encontramos esa mensualidad.' }, 404);
    if (row.data?.payment === 'Pagado') return json({ error: 'Este mes ya está pagado.' }, 409);
    const amount = Number(row.data?.amount);
    if (!(amount >= 10 && amount <= 100000)) return json({ error: 'Tu academia aún no define el importe de este mes.' }, 422);

    const academy = me.academies?.name || 'CORDA';
    const form = new URLSearchParams({
      mode: 'payment',
      success_url: `${APP}/?pago=ok`,
      cancel_url: `${APP}/?pago=cancelado`,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'mxn',
      'line_items[0][price_data][unit_amount]': String(Math.round(amount * 100)),
      'line_items[0][price_data][product_data][name]': `Mensualidad ${month} · ${academy}`,
      'metadata[academy_id]': me.academy_id,
      'metadata[member_id]': member_id,
      'metadata[month]': month,
    });
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    const session = await res.json();
    if (!res.ok || !session.url) {
      console.error('Stripe rechazó la sesión:', res.status, JSON.stringify(session?.error || session));
      return json({ error: 'No se pudo abrir el pago. Intenta de nuevo.', detalle: session?.error?.message || null }, 502);
    }
    return json({ url: session.url });
  } catch (_e) {
    return json({ error: 'Ocurrió un error. Intenta de nuevo.' }, 500);
  }
});
