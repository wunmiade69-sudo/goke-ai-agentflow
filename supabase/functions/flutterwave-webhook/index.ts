import { withSupabase } from 'npm:@supabase/server';

const cors = { 'Content-Type': 'application/json' };
const api = 'https://api.flutterwave.com/v3';
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: cors });
const minor = (amount: number, currency: string) => Math.round(amount * (['XAF','XOF','UGX','RWF'].includes(currency) ? 1 : 100));

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function signatureValid(raw: string, req: Request, secret: string) {
  const signature = req.headers.get('flutterwave-signature');
  if (signature) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return same(btoa(binary), signature);
  }
  const legacy = req.headers.get('verif-hash');
  return Boolean(legacy && same(legacy, secret));
}
async function verify(id: string, secret: string) {
  const response = await fetch(api + '/transactions/' + encodeURIComponent(id) + '/verify', {
    signal: AbortSignal.timeout(18000), headers: { Authorization: 'Bearer ' + secret, Accept: 'application/json' }
  });
  const result = await response.json().catch(() => ({})) as any;
  if (!response.ok || result.status !== 'success' || !result.data) throw new Error('Flutterwave verification request failed.');
  return result.data;
}
const handler = withSupabase({ auth: 'none' }, async (req, ctx) => {
  if (req.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
  const secret = Deno.env.get('FLUTTERWAVE_SECRET_KEY') || '';
  const hash = Deno.env.get('FLUTTERWAVE_WEBHOOK_SECRET_HASH') || '';
  if (!secret || !hash) return reply({ error: 'Webhook configuration is missing.' }, 503);
  const raw = await req.text();
  if (!(await signatureValid(raw, req, hash))) return reply({ error: 'Invalid webhook signature.' }, 401);
  let event: any;
  try { event = JSON.parse(raw); } catch { return reply({ error: 'Invalid JSON.' }, 400); }
  const data = event.data || {};
  const eventName = String(event.type || event.event || '');
  if (!eventName.includes('charge') && !eventName.includes('payment')) return reply({ received: true, ignored: true });
  const transactionId = String(data.id || '');
  const reference = String(data.tx_ref || data.reference || '');
  if (!transactionId || !reference) return reply({ received: true, ignored: true, reason: 'transaction_reference_missing' });
  const admin = ctx.supabaseAdmin;
  let { data: payment } = await admin.from('payments').select('*').eq('provider', 'flutterwave').eq('provider_reference', reference).maybeSingle();

  if (!payment) {
    const customerEmail = String(data.customer?.email || '').toLowerCase();
    const planId = Number(data.payment_plan || data.plan_id || data.meta?.flutterwave_plan_id || 0);
    const orgId = String(data.meta?.organization_id || '');
    if (customerEmail && planId) {
      let query = admin.from('subscriptions').select('id,organization_id,provider_plan_id,billing_customer_email').eq('provider', 'flutterwave').eq('provider_plan_id', planId).eq('billing_customer_email', customerEmail);
      if (orgId) query = query.eq('organization_id', orgId);
      const { data: subscription } = await query.maybeSingle();
      if (subscription) {
        const { data: price } = await admin.from('billing_plan_prices').select('plan_code,billing_interval,currency,amount,flutterwave_plan_id').eq('flutterwave_plan_id', planId).eq('is_enabled', true).maybeSingle();
        if (price) {
          const amount = Number(price.amount);
          const metadata = { plan_code: price.plan_code, billing_interval: price.billing_interval, currency: price.currency, amount_major: amount, flutterwave_plan_id: planId, customer_email: customerEmail, recurring_renewal: true };
          const { data: created } = await admin.from('payments').insert({
            organization_id: subscription.organization_id, subscription_id: subscription.id, provider: 'flutterwave',
            provider_reference: reference, amount_minor: minor(amount, price.currency), currency: price.currency, status: 'pending', metadata
          }).select('*').single();
          payment = created;
        }
      }
    }
  }
  if (!payment) return reply({ received: true, ignored: true, reason: 'payment_not_mapped' });
  const status = String(data.status || '').toLowerCase();
  if (status === 'successful' || status === 'succeeded') {
    try {
      const item = await verify(transactionId, secret);
      if (item.status !== 'successful' || item.tx_ref !== payment.provider_reference || item.currency !== payment.currency) {
        throw new Error('Verified transaction data does not match the saved payment.');
      }
      const { data: activation, error: activationError } = await admin.rpc('activate_verified_flutterwave_payment', {
        p_payment_id: payment.id,
        p_tx_ref: String(item.tx_ref),
        p_currency: String(item.currency),
        p_amount: Number(item.amount || 0),
        p_transaction_id: String(item.id || transactionId),
        p_flw_ref: String(item.flw_ref || '')
      });
      if (activationError) throw new Error(activationError.message || 'Subscription activation failed.');
      return reply({
        received: true,
        processed: !activation?.alreadyProcessed,
        alreadyProcessed: Boolean(activation?.alreadyProcessed)
      });
    } catch (error) {
      return reply({ received: false, error: error instanceof Error ? error.message : 'Verification failed.' }, 500);
    }
  }
  if (['failed','cancelled','canceled'].includes(status)) {
    await admin.from('payments').update({ status: 'failed' }).eq('id', payment.id).neq('status', 'successful');
    await admin.rpc('release_first_purchase_discount', { p_payment_id: payment.id });
    if (payment.metadata?.recurring_renewal) await admin.from('subscriptions').update({ status: 'past_due', updated_at: new Date().toISOString() }).eq('organization_id', payment.organization_id).eq('status', 'active');
  }
  return reply({ received: true, processed: false });
});
Deno.serve(async (req: Request) => {
  try { return await handler(req); }
  catch { return reply({ error: 'Webhook processing failed.' }, 500); }
});
