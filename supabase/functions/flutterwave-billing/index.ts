import { withSupabase } from 'npm:@supabase/server';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};
const api = 'https://api.flutterwave.com/v3';
const appUrl = 'https://agentflow-paxibot.vercel.app';
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: cors });
const minor = (amount: number, currency: string) => Math.round(amount * (['XAF','XOF','UGX','RWF'].includes(currency) ? 1 : 100));
const uuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

async function flw(path: string, secret: string, method = 'GET', body?: Record<string, unknown>) {
  const response = await fetch(api + path, {
    method, signal: AbortSignal.timeout(18000),
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json', Accept: 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const result = await response.json().catch(() => ({})) as any;
  if (!response.ok || result.status === 'error') throw new Error(result.message || 'Flutterwave request failed.');
  return result;
}

async function applyVerifiedPayment(admin: any, payment: any, transactionId: string, secret: string) {
  const verification = await flw('/transactions/' + encodeURIComponent(transactionId) + '/verify', secret);
  const item = verification.data;
  if (!item || item.status !== 'successful' || item.tx_ref !== payment.provider_reference) {
    throw new Error('Flutterwave has not verified this payment reference as successful.');
  }
  if (item.currency !== payment.currency) {
    throw new Error('The verified currency does not match the saved payment.');
  }
  const { data, error } = await admin.rpc('activate_verified_flutterwave_payment', {
    p_payment_id: payment.id,
    p_tx_ref: String(item.tx_ref),
    p_currency: String(item.currency),
    p_amount: Number(item.amount || 0),
    p_transaction_id: String(item.id || transactionId),
    p_flw_ref: String(item.flw_ref || '')
  });
  if (error) throw new Error(error.message || 'Verified payment could not be activated.');
  return data;
}

const handle = withSupabase({ auth: 'user' }, async (req, ctx) => {
  if (req.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
  let input: any;
  try { input = await req.json(); } catch { return reply({ error: 'Request must be valid JSON.' }, 400); }
  const { data: auth, error: authError } = await ctx.supabase.auth.getUser();
  if (authError || !auth.user) return reply({ error: 'Please sign in again.' }, 401);
  const orgId = typeof input.organizationId === 'string' ? input.organizationId : '';
  if (!uuid(orgId)) return reply({ error: 'A valid business account is required.' }, 400);
  const { data: member } = await ctx.supabase.from('organization_members').select('role,status').eq('organization_id', orgId).eq('user_id', auth.user.id).maybeSingle();
  if (!member || member.status !== 'active') return reply({ error: 'You do not have access to this business account.' }, 403);
  if (!['owner','admin'].includes(member.role)) return reply({ error: 'Only a business owner or admin can manage billing.' }, 403);

  const admin = ctx.supabaseAdmin;
  const action = String(input.action || '');
  const secret = Deno.env.get('FLUTTERWAVE_SECRET_KEY') || '';
  if (action === 'health') return reply({ configured: Boolean(secret), webhookConfigured: Boolean(Deno.env.get('FLUTTERWAVE_WEBHOOK_SECRET_HASH')), provider: 'flutterwave' });
  if (action === 'catalog') {
    const currency = String(input.currency || 'NGN');
    const priceResult = await admin.from('billing_plan_prices')
      .select('plan_code,display_name,currency,billing_interval,amount')
      .eq('currency', currency).eq('is_enabled', true).order('amount');
    const allowanceResult = await admin.from('plan_usage_allowances')
      .select('plan_code,max_monthly_estimated_spend_usd,max_requests_per_window,rate_window_minutes,max_requests_per_minute,max_concurrent_requests,max_input_tokens_per_request,max_output_tokens_per_request,max_agents,max_channels,max_automation_rules,max_knowledge_sources,max_knowledge_storage_bytes,max_team_members,max_tools_per_agent,allow_whatsapp,allow_follow_ups,allow_customer_creation');
    if (priceResult.error || allowanceResult.error) return reply({ error: 'The plan catalogue is unavailable.' }, 500);
    const [{ data: successfulPayments }, { data: reservation }] = await Promise.all([
      admin.from('payments').select('id').eq('organization_id', orgId).eq('provider', 'flutterwave').eq('status', 'successful').limit(1),
      admin.from('billing_first_purchase_discounts').select('payment_id,expires_at,redeemed_at').eq('organization_id', orgId).maybeSingle()
    ]);
    const hasPaid = Boolean(successfulPayments?.length);
    const reservationLive = Boolean(reservation && !reservation.redeemed_at && new Date(reservation.expires_at).getTime() + 60 * 60 * 1000 > Date.now());
    const discountAvailable = !hasPaid && !reservationLive;
    const plans = (priceResult.data || []).map((row: any) => {
      const allowance = (allowanceResult.data || []).find((item: any) => item.plan_code === row.plan_code);
      const storageBytes = Number(allowance?.max_knowledge_storage_bytes || 0);
      const storageLabel = storageBytes >= 1073741824 ? Number((storageBytes / 1073741824).toFixed(1)) + ' GB' : Math.round(storageBytes / 1048576) + ' MB';
      const features = allowance ? [
        Number(allowance.max_agents) + ' active AI agent' + (Number(allowance.max_agents) === 1 ? '' : 's'),
        'Up to ' + allowance.max_channels + ' channels' + (allowance.allow_whatsapp ? ', including WhatsApp' : ' (Website and Telegram)'),
        allowance.max_automation_rules + ' automated workflows',
        allowance.max_knowledge_sources + ' knowledge sources · ' + storageLabel,
        allowance.max_team_members + ' team seat' + (Number(allowance.max_team_members) === 1 ? '' : 's'),
        allowance.allow_customer_creation ? 'Prepare customer records and follow-ups for owner approval' :
          allowance.allow_follow_ups ? 'Prepare follow-up tasks for owner approval' : 'Read-only customer lookup',
        'Up to ' + Number(allowance.max_input_tokens_per_request).toLocaleString('en-US') + ' input and ' + Number(allowance.max_output_tokens_per_request).toLocaleString('en-US') + ' output tokens per request',
        'Conversation memory: ' + (row.plan_code === 'business' ? 20 : row.plan_code === 'growth' ? 12 : 6) + ' turns',
        'Rolling allowance: ' + allowance.max_requests_per_window + ' requests per ' + (allowance.rate_window_minutes % 60 === 0 ? allowance.rate_window_minutes / 60 + ' hours' : allowance.rate_window_minutes + ' minutes'),
        'Rate protection: ' + allowance.max_requests_per_minute + ' requests per minute · ' + allowance.max_concurrent_requests + ' simultaneous',
        'Monthly AI usage is tracked and protected by an automatic spending limit'
      ] : [];
      return {
        plan_code: row.plan_code,
        display_name: row.display_name,
        currency: row.currency,
        interval: row.billing_interval,
        amount: Number(row.amount),
        firstPaymentAmount: discountAvailable ? Math.round(Number(row.amount) * 0.8 * 100) / 100 : Number(row.amount),
        discountPercent: discountAvailable ? 20 : 0,
        features
      };
    });
    return reply({
      configured: Boolean(secret),
      plans,
      firstPurchaseDiscount: { available: discountAvailable, percent: 20, code: 'WELCOME20' }
    });
  }
  if (!secret) return reply({ error: 'Flutterwave is not connected. Add FLUTTERWAVE_SECRET_KEY to Supabase Edge Function Secrets.' }, 503);

  if (action === 'checkout') {
    const currency = String(input.currency || '');
    const planCode = String(input.planCode || '');
    const interval = String(input.interval || '');
    if (!/^[A-Z]{3}$/.test(currency) || !['starter','growth','business','enterprise'].includes(planCode) || !['monthly','yearly'].includes(interval)) return reply({ error: 'Choose a valid plan, currency and billing interval.' }, 400);
    const { data: preference } = await ctx.supabase.from('organization_billing_preferences').select('currency,payment_provider').eq('organization_id', orgId).maybeSingle();
    if (!preference || preference.currency !== currency || preference.payment_provider !== 'flutterwave') return reply({ error: 'Save this currency as your billing preference before checkout.' }, 409);
    const { data: price } = await admin.from('billing_plan_prices').select('*').eq('plan_code', planCode).eq('currency', currency).eq('billing_interval', interval).eq('is_enabled', true).maybeSingle();
    if (!price) return reply({ error: 'This plan is not enabled in the selected currency yet.' }, 409);
    const baseAmount = Number(price.amount);
    if (!Number.isFinite(baseAmount) || baseAmount <= 0) return reply({ error: 'The saved plan price is invalid.' }, 500);
    let planId = Number(price.flutterwave_plan_id || 0);
    if (planId) {
      const existing = await flw('/payment-plans/' + planId, secret);
      if (Number(existing.data?.amount) !== baseAmount || existing.data?.currency !== currency || existing.data?.status !== 'active') return reply({ error: 'The stored Flutterwave payment plan no longer matches this price. Contact billing support.' }, 409);
    } else {
      const created = await flw('/payment-plans', secret, 'POST', {
        name: 'Goke AI ' + price.display_name + ' ' + currency + ' ' + interval,
        amount: baseAmount, currency, interval
      });
      planId = Number(created.data?.id || 0);
      if (!planId || Number(created.data?.amount) !== baseAmount || created.data?.currency !== currency) return reply({ error: 'Flutterwave did not return a matching recurring plan.' }, 502);
      const { error: savePlanError } = await admin.from('billing_plan_prices').update({ flutterwave_plan_id: planId }).eq('id', price.id).is('flutterwave_plan_id', null);
      if (savePlanError) return reply({ error: 'The recurring payment plan was created but its mapping could not be saved. Contact billing support.' }, 500);
    }

    const { data: org } = await ctx.supabase.from('organizations').select('name').eq('id', orgId).maybeSingle();
    const { data: profile } = await ctx.supabase.from('profiles').select('full_name').eq('id', auth.user.id).maybeSingle();
    const customerName = profile?.full_name || auth.user.email?.split('@')[0] || 'Goke AI customer';
    const txRef = 'goke_' + crypto.randomUUID();
    const { data: sub } = await admin.from('subscriptions').select('id').eq('organization_id', orgId).maybeSingle();
    const metadata = {
      plan_code: planCode, billing_interval: interval, amount_major: baseAmount,
      base_amount_major: baseAmount, discount_percent: 0,
      flutterwave_plan_id: planId, customer_email: auth.user.email || '',
      initiated_by: auth.user.id
    };
    const { data: payment, error: insertError } = await admin.from('payments').insert({
      organization_id: orgId, subscription_id: sub?.id || null, provider: 'flutterwave',
      provider_reference: txRef, amount_minor: minor(baseAmount, currency), currency,
      status: 'pending', metadata
    }).select('id').single();
    if (insertError || !payment) return reply({ error: 'We could not create a payment reference. Please retry.' }, 500);

    const linkExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const linkExpiration = linkExpiresAt.toISOString();
    let chargeAmount = baseAmount;
    let discountPercent = 0;
    let checkoutMetadata: any = { ...metadata };
    const { data: reservationResult, error: reservationError } = await admin.rpc('reserve_first_purchase_discount', {
      p_organization_id: orgId,
      p_payment_id: payment.id,
      p_expires_at: linkExpiration
    });
    if (reservationError) {
      await admin.from('payments').update({ status: 'failed' }).eq('id', payment.id);
      return reply({ error: 'We could not reserve the first-purchase offer safely. Please retry.' }, 500);
    }
    if (reservationResult?.status === 'already_reserved') {
      await admin.from('payments').update({ status: 'failed' }).eq('id', payment.id);
      const { data: held } = await admin.from('billing_first_purchase_discounts').select('payment_id').eq('organization_id', orgId).maybeSingle();
      if (held?.payment_id) {
        const { data: previous } = await admin.from('payments').select('provider_reference,status,metadata')
          .eq('id', held.payment_id).eq('organization_id', orgId).maybeSingle();
        const savedLink = previous?.metadata?.checkout_url;
        if (previous?.status === 'pending' && typeof savedLink === 'string' && savedLink.startsWith('https://checkout.flutterwave.com/')) {
          return reply({
            checkoutUrl: savedLink, txRef: previous.provider_reference,
            amount: Number(previous.metadata.amount_major || baseAmount),
            baseAmount: Number(previous.metadata.base_amount_major || baseAmount),
            currency, planCode, interval,
            discountPercent: Number(previous.metadata.discount_percent || 0),
            reusedCheckout: true
          });
        }
      }
      return reply({ error: 'A first-purchase checkout is already reserved for this business. Use the open checkout link or retry after it expires.' }, 409);
    }
    if (reservationResult?.status === 'reserved') {
      chargeAmount = Math.round(baseAmount * 0.8 * 100) / 100;
      discountPercent = 20;
      checkoutMetadata = {
        ...metadata,
        amount_major: chargeAmount,
        discount_percent: 20,
        discount_major: Math.round((baseAmount - chargeAmount) * 100) / 100,
        promo_code: 'WELCOME20'
      };
      const { error: discountUpdateError } = await admin.from('payments').update({
        amount_minor: minor(chargeAmount, currency),
        metadata: checkoutMetadata
      }).eq('id', payment.id).eq('status', 'pending');
      if (discountUpdateError) {
        await admin.rpc('release_first_purchase_discount', { p_payment_id: payment.id });
        await admin.from('payments').update({ status: 'failed' }).eq('id', payment.id);
        return reply({ error: 'The introductory discount could not be saved. No payment was started.' }, 500);
      }
    }

    let checkoutDiagnostics: Record<string, unknown> = {};
    try {
      const checkout = await flw('/payments', secret, 'POST', {
        tx_ref: txRef,
        amount: chargeAmount,
        currency,
        redirect_url: appUrl + '/?payment=return',
        link_expiration: linkExpiration,
        payment_plan: planId,
        payment_options: 'card',
        customer: { email: auth.user.email, name: customerName },
        customizations: {
          title: 'Goke AI AgentFlow',
          description: price.display_name + ' ' + interval + ' subscription for ' + (org?.name || 'your business') +
            (discountPercent ? ' — 20% first-purchase discount' : ''),
          logo: appUrl + '/goke-ai-agentflow-mark.webp'
        },
        meta: {
          organization_id: orgId, plan_code: planCode, billing_interval: interval,
          flutterwave_plan_id: planId, promo_code: discountPercent ? 'WELCOME20' : null
        }
      });
      const candidateEntries = [
        ['data.link', checkout?.data?.link],
        ['data.checkout_url', checkout?.data?.checkout_url],
        ['data.payment_link', checkout?.data?.payment_link],
        ['link', checkout?.link]
      ] as const;
      const selectedLink = candidateEntries.find(([, value]) => typeof value === 'string' && value.trim().length > 0);
      const link = selectedLink ? String(selectedLink[1]).trim() : '';
      let parsedLink: URL | null = null;
      try { parsedLink = link ? new URL(link) : null; } catch { parsedLink = null; }
      checkoutDiagnostics = {
        responseStatus: String(checkout?.status ?? 'missing'),
        responseMessage: String(checkout?.message ?? '').slice(0, 160),
        dataFields: checkout?.data && typeof checkout.data === 'object' ? Object.keys(checkout.data).slice(0, 20) : [],
        selectedLinkField: selectedLink?.[0] ?? null,
        linkType: selectedLink ? typeof selectedLink[1] : 'missing',
        linkHost: parsedLink?.hostname ?? null,
        linkPathValid: Boolean(parsedLink?.pathname.startsWith('/v3/hosted/pay/'))
      };
      const validHostedCheckout = parsedLink?.protocol === 'https:' &&
        parsedLink.hostname === 'checkout.flutterwave.com' &&
        parsedLink.pathname.startsWith('/v3/hosted/pay/');
      if (!validHostedCheckout) throw new Error('Flutterwave did not return a valid hosted checkout URL. Check the saved checkout diagnostic.');
      await admin.from('payments').update({
        metadata: { ...checkoutMetadata, checkout_url: parsedLink.toString(), checkout_diagnostics: checkoutDiagnostics }
      }).eq('id', payment.id);
      return reply({
        checkoutUrl: parsedLink.toString(), txRef, amount: chargeAmount, baseAmount,
        discountPercent, currency, planCode, interval
      });
    } catch (error) {
      await admin.from('payments').update({
        status: 'failed',
        metadata: {
          ...checkoutMetadata,
          checkout_error: String(error).slice(0, 180),
          checkout_diagnostics: checkoutDiagnostics
        }
      }).eq('id', payment.id);
      await admin.rpc('release_first_purchase_discount', { p_payment_id: payment.id });
      return reply({ error: error instanceof Error ? error.message : 'Checkout could not be started.' }, 502);
    }
  }

  if (action === 'verify') {
    const txRef = String(input.txRef || '');
    const transactionId = String(input.transactionId || '');
    if (!/^goke_[0-9a-f-]{36}$/i.test(txRef) || !transactionId) return reply({ error: 'The payment reference is incomplete.' }, 400);
    const { data: payment } = await admin.from('payments').select('*').eq('organization_id', orgId).eq('provider', 'flutterwave').eq('provider_reference', txRef).maybeSingle();
    if (!payment) return reply({ error: 'The payment reference was not found for this business account.' }, 404);
    try { return reply(await applyVerifiedPayment(admin, payment, transactionId, secret)); }
    catch (error) { return reply({ error: error instanceof Error ? error.message : 'Payment verification failed.' }, 422); }
  }
  return reply({ error: 'Unsupported billing action.' }, 400);
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const response = await handle(req);
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(cors)) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return reply({ error: 'The billing service could not complete this request.' }, 500);
  }
});
