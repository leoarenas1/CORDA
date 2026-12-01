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

    const body = await req.json().catch(() => ({}));
    const { data: me } = await sb.from('profiles').select('academy_id, approved, academies(name)').eq('id', user.id).maybeSingle();
    if (!me || !me.approved || !me.academy_id) return json({ error: 'Tu cuenta aún no está aprobada.' }, 403);

    // Confirmación al volver de Stripe: se le pregunta a Stripe (con la clave secreta) si la sesión está pagada.
    // No depende del navegador ni del webhook; el webhook queda como respaldo.
    if (body.session_id !== undefined) {
      const sid = String(body.session_id);
      if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sid)) return json({ error: 'Sesión de pago no válida.' }, 400);
      const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sid}`, { headers: { Authorization: `Bearer ${stripeKey}` } });
      const st = await r.json();
      if (!r.ok) return json({ error: 'No se pudo consultar el pago.' }, 502);
      if (st.payment_status !== 'paid') return json({ paid: false });
      const m = st.metadata || {};
      if (m.academy_id !== me.academy_id || !m.member_id || !/^\d{4}-\d{2}$/.test(String(m.month))) return json({ error: 'Este pago no corresponde a tu academia.' }, 403);
      // El usuario debe poder ver esa mensualidad (él mismo, su tutor o el staff).
      const { data: seen } = await sb.from('items').select('key').eq('academy_id', me.academy_id).eq('member_id', m.member_id).eq('kind', 'fee_month').eq('key', m.month).maybeSingle();
      if (!seen) return json({ error: 'No tienes acceso a esa mensualidad.' }, 403);
      const db = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
      const { data: cur } = await db.from('items').select('data').eq('academy_id', me.academy_id).eq('member_id', m.member_id).eq('kind', 'fee_month').eq('key', m.month).maybeSingle();
      if (cur?.data?.paidOnline?.session !== st.id) {
        const data = { ...(cur?.data || {}), payment: 'Pagado', paidOnline: { session: st.id, amount: (st.amount_total || 0) / 100, at: new Date().toISOString(), method: 'card' } };
        const { error } = await db.from('items').upsert({ academy_id: me.academy_id, member_id: m.member_id, kind: 'fee_month', key: m.month, data }, { onConflict: 'academy_id,member_id,kind,key' });
        if (error) { console.error('Error al registrar el pago:', JSON.stringify(error)); return json({ error: 'No se pudo registrar el pago.', detalle: error.message }, 500); }
      }
      return json({ paid: true, month: m.month });
    }

    const { member_id, month } = body;
    if (typeof member_id !== 'string' || !member_id || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month))) return json({ error: 'Datos de pago no válidos.' }, 400);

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
      success_url: `${APP}/?pago=ok&sid={CHECKOUT_SESSION_ID}`,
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
