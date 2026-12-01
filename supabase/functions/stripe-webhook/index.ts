// @ts-nocheck
// CORDA · Función «stripe-webhook»: Stripe avisa aquí cuando un pago se completó y CORDA marca el mes como «Pagado».
// IMPORTANTE: al desplegarla, desactiva «Verify JWT» (Stripe no manda sesión de usuario; la seguridad es la firma).
// Secretos necesarios: STRIPE_WEBHOOK_SECRET (whsec_…). SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya vienen incluidos.
import { createClient } from 'npm:@supabase/supabase-js@2';

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

// Verifica la firma de Stripe: HMAC-SHA256 de «tiempo.cuerpo» con el secreto del webhook.
async function validSignature(body, header, secret) {
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.split('=')).filter((p) => p.length === 2));
  const t = parts.t;
  if (!t || !parts.v1 || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${body}`)));
  return String(header).split(',').filter((p) => p.startsWith('v1=')).some((p) => same(p.slice(3), expected));
}

// Despierta a «enviar-avisos» para que el coach reciba al instante «Pago recibido» (no pasa nada si falla: el aviso llega en la siguiente vuelta, cada 5 minutos).
const avisarAlCoach = async () => {
  try {
    const secret = Deno.env.get('CORDA_PUSH_SECRET');
    if (!secret) return;
    await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/enviar-avisos`, { method: 'POST', headers: { 'x-corda-secret': secret }, signal: AbortSignal.timeout(8000) });
  } catch (_e) { /* el aviso llegará en la siguiente vuelta */ }
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Método no permitido', { status: 405 });
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret) return new Response('Webhook sin configurar', { status: 500 });

  const body = await req.text();
  if (!(await validSignature(body, req.headers.get('stripe-signature'), secret))) return new Response('Firma no válida', { status: 400 });

  const event = JSON.parse(body);
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) return new Response('ok');
  const s = event.data?.object || {};
  if (s.payment_status !== 'paid') return new Response('ok');

  const { academy_id, member_id, month } = s.metadata || {};
  if (!academy_id || !member_id || !/^\d{4}-\d{2}$/.test(String(month))) return new Response('ok');

  const db = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
  const { data: row } = await db.from('items').select('data')
    .eq('academy_id', academy_id).eq('member_id', member_id).eq('kind', 'fee_month').eq('key', month).maybeSingle();
  if (row?.data?.paidOnline?.session === s.id) { await avisarAlCoach(); return new Response('ok'); }   // ya registrado (Stripe puede repetir el aviso, o lo registró crear-pago)

  const data = {
    ...(row?.data || {}),
    payment: 'Pagado',
    paidOnline: { session: s.id, amount: (s.amount_total || 0) / 100, at: new Date().toISOString(), method: 'card' },
  };
  const { error } = await db.from('items').upsert(
    { academy_id, member_id, kind: 'fee_month', key: month, data },
    { onConflict: 'academy_id,member_id,kind,key' },
  );
  if (error) { console.error('Error al guardar el pago:', JSON.stringify(error)); return new Response('Error al guardar', { status: 500 }); }   // Stripe reintentará
  await avisarAlCoach();
  return new Response('ok');
});
