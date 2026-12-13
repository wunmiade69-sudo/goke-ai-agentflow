-- Exact AI cost accounting and per-call continuation reservations.
-- Existing plan allowances, 20% paid-plan AI caps and $1.50 trial credits are preserved.

alter table public.usage_events
  add column if not exists estimated_cost_usd numeric(20,10);

create or replace function private.sync_usage_event_estimated_cost_usd()
returns trigger
language plpgsql
set search_path=public,private,pg_temp
as $function$
declare
  v_cost_text text;
begin
  v_cost_text := new.metadata->>'estimated_cost_usd';
  if coalesce(v_cost_text,'') ~ '^[0-9]+([.][0-9]+)?$' then
    new.estimated_cost_usd := v_cost_text::numeric;
  elsif tg_op = 'INSERT' and coalesce(new.estimated_cost_minor,0) > 0 then
    new.estimated_cost_usd := new.estimated_cost_minor::numeric / 100;
  end if;
  return new;
end;
$function$;

revoke all on function private.sync_usage_event_estimated_cost_usd() from public,anon,authenticated;
drop trigger if exists usage_events_sync_exact_ai_cost on public.usage_events;
create trigger usage_events_sync_exact_ai_cost
before insert or update of metadata on public.usage_events
for each row execute function private.sync_usage_event_estimated_cost_usd();

update public.usage_events
set estimated_cost_usd = case
  when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
    then (metadata->>'estimated_cost_usd')::numeric
  when coalesce(estimated_cost_minor,0) > 0
    then estimated_cost_minor::numeric / 100
  else estimated_cost_usd
end
where estimated_cost_usd is null
  and (
    coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
    or coalesce(estimated_cost_minor,0) > 0
  );

create or replace function private.extend_ai_usage_reservation(
  p_reservation_id uuid,
  p_additional_tokens bigint,
  p_additional_cost_usd numeric
)
returns jsonb
language plpgsql
security definer
set search_path=public,private,pg_temp
as $function$
declare
  v_reservation public.usage_reservations%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_plan public.plan_usage_allowances%rowtype;
  v_policy public.organization_usage_policies%rowtype;
  v_period public.usage_periods%rowtype;
  v_max_tokens bigint;
  v_max_spend numeric(14,6);
  v_mode text;
  v_thresholds integer[];
  v_used_tokens bigint := 0;
  v_used_spend numeric(20,10) := 0;
  v_reserved_tokens bigint := 0;
  v_reserved_spend numeric(20,10) := 0;
  v_next_tokens bigint;
  v_next_spend numeric(20,10);
  v_additional_tokens bigint := greatest(coalesce(p_additional_tokens,0),0);
  v_additional_cost numeric(20,10) := greatest(coalesce(p_additional_cost_usd,0),0);
  v_metric text;
  v_value numeric(20,10);
  v_limit numeric(20,10);
  v_threshold integer;
begin
  -- Lock ordering follows reserve_ai_usage: subscription, period, reservation.
  select * into v_reservation
  from public.usage_reservations
  where id=p_reservation_id;
  if not found then raise exception 'Usage reservation not found'; end if;

  select * into v_subscription
  from public.subscriptions
  where organization_id=v_reservation.organization_id
  limit 1
  for update;
  if not found then
    return jsonb_build_object('allowed',false,'code','active_plan_missing',
      'message','An active plan is required to continue this AI response.');
  end if;

  perform 1 from public.usage_periods
  where organization_id=v_reservation.organization_id
    and period_start=v_reservation.period_start
  for update;

  select * into v_reservation
  from public.usage_reservations
  where id=p_reservation_id
  for update;
  if v_reservation.status <> 'reserved' then
    return jsonb_build_object('allowed',false,'code','reservation_not_open',
      'message','This AI usage reservation is no longer open.');
  end if;

  select * into v_period
  from public.usage_periods
  where organization_id=v_reservation.organization_id
    and period_start=v_reservation.period_start;
  if not found then raise exception 'Usage period not found'; end if;

  select * into v_plan
  from public.plan_usage_allowances
  where plan_code=v_subscription.plan_code;
  if not found then
    return jsonb_build_object('allowed',false,'code','plan_allowance_missing',
      'message','The usage allowance for this plan is not configured.');
  end if;

  select * into v_policy
  from public.organization_usage_policies
  where organization_id=v_reservation.organization_id;

  v_max_tokens := case
    when v_plan.max_monthly_ai_tokens is null then v_policy.max_monthly_ai_tokens
    when v_policy.max_monthly_ai_tokens is null then v_plan.max_monthly_ai_tokens
    else least(v_plan.max_monthly_ai_tokens,v_policy.max_monthly_ai_tokens)
  end;

  if lower(v_subscription.status)='trial' then
    v_max_spend := coalesce(v_subscription.trial_credit_usd,1.50);
    if v_policy.max_monthly_estimated_spend_usd is not null then
      v_max_spend := least(v_max_spend,v_policy.max_monthly_estimated_spend_usd);
    end if;
  else
    v_max_spend := case
      when v_plan.max_monthly_estimated_spend_usd is null then v_policy.max_monthly_estimated_spend_usd
      when v_policy.max_monthly_estimated_spend_usd is null then v_plan.max_monthly_estimated_spend_usd
      else least(v_plan.max_monthly_estimated_spend_usd,v_policy.max_monthly_estimated_spend_usd)
    end;
    v_max_spend := private.effective_paid_period_ai_spend_cap(
      v_reservation.organization_id,v_max_spend,v_subscription.currency,
      v_subscription.billing_interval,v_subscription.status,v_subscription.plan_code
    );
  end if;

  v_mode := case
    when v_plan.enforcement_mode='block' or coalesce(v_policy.enforcement_mode,'off')='block' then 'block'
    when v_plan.enforcement_mode='warn' or coalesce(v_policy.enforcement_mode,'off')='warn' then 'warn'
    else 'off'
  end;
  v_thresholds := coalesce(v_policy.warning_thresholds,v_plan.warning_thresholds,array[50,80,90,100]);

  select
    coalesce(sum(quantity) filter (where event_type in ('agent_message','agent_message_failed') and unit='token'),0),
    coalesce(sum(coalesce(estimated_cost_usd,case
      when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
        then (metadata->>'estimated_cost_usd')::numeric
      else 0 end)),0)
  into v_used_tokens,v_used_spend
  from public.usage_events
  where organization_id=v_reservation.organization_id
    and created_at >= v_reservation.period_start::timestamptz
    and created_at < v_period.period_end;

  select coalesce(sum(projected_tokens),0),coalesce(sum(projected_cost_usd),0)
  into v_reserved_tokens,v_reserved_spend
  from public.usage_reservations
  where organization_id=v_reservation.organization_id
    and period_start=v_reservation.period_start
    and status='reserved'
    and id<>p_reservation_id;

  v_next_tokens := v_used_tokens + v_reserved_tokens + v_reservation.projected_tokens + v_additional_tokens;
  v_next_spend := v_used_spend + v_reserved_spend + v_reservation.projected_cost_usd + v_additional_cost;

  if v_mode='block' then
    if v_max_tokens is not null and v_next_tokens > v_max_tokens then
      return jsonb_build_object('allowed',false,'code','monthly_token_limit',
        'message','This continuation would exceed your plan monthly AI token allowance. The completed portion of the response has been kept.');
    elsif v_max_spend is not null and v_next_spend > v_max_spend then
      return jsonb_build_object('allowed',false,'code','monthly_spend_limit',
        'message','This continuation would exceed your plan AI spending allowance. The completed portion of the response has been kept.');
    end if;
  end if;

  update public.usage_reservations
  set projected_tokens=projected_tokens+v_additional_tokens,
      projected_cost_usd=projected_cost_usd+v_additional_cost
  where id=p_reservation_id;

  if coalesce(v_policy.alerts_enabled,true) then
    foreach v_metric in array array['tokens','estimated_spend'] loop
      v_value := case when v_metric='tokens' then v_next_tokens else v_next_spend end;
      v_limit := case when v_metric='tokens' then v_max_tokens else v_max_spend end;
      if v_limit is not null and v_limit > 0 then
        foreach v_threshold in array v_thresholds loop
          if v_value >= v_limit * v_threshold / 100.0 then
            insert into public.usage_alerts(
              organization_id,period_start,metric,threshold_percent,current_value,limit_value,message
            ) values (
              v_reservation.organization_id,v_reservation.period_start,v_metric,v_threshold,v_value,v_limit,
              case when v_metric='tokens'
                then 'Your business has used '||v_threshold||'% of its monthly AI token allowance.'
                else 'Your business has used '||v_threshold||'% of its estimated monthly AI spending budget.'
              end
            ) on conflict do nothing;
          end if;
        end loop;
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'allowed',true,
    'reservationId',p_reservation_id,
    'additionalTokens',v_additional_tokens,
    'additionalCostUsd',v_additional_cost,
    'usage',jsonb_build_object(
      'tokens',v_used_tokens+v_reserved_tokens+v_reservation.projected_tokens+v_additional_tokens,
      'estimatedSpendUsd',v_used_spend+v_reserved_spend+v_reservation.projected_cost_usd+v_additional_cost
    ),
    'limits',jsonb_build_object('tokens',v_max_tokens,'estimatedSpendUsd',v_max_spend),
    'enforcementMode',v_mode
  );
end;
$function$;

revoke all on function private.extend_ai_usage_reservation(uuid,bigint,numeric) from public,anon,authenticated;

create or replace function public.extend_ai_usage_reservation(
  p_reservation_id uuid,
  p_additional_tokens bigint,
  p_additional_cost_usd numeric
)
returns jsonb
language sql
security definer
set search_path=public,private,pg_temp
as $function$
  select private.extend_ai_usage_reservation($1,$2,$3);
$function$;

revoke all on function public.extend_ai_usage_reservation(uuid,bigint,numeric) from public,anon,authenticated;
grant execute on function public.extend_ai_usage_reservation(uuid,bigint,numeric) to service_role;


-- Keep the platform finance report consistent with the exact event-cost ledger
-- and itemized provider/model usage for new mixed-provider responses.
CREATE OR REPLACE FUNCTION public.platform_profit_summary(p_actor_user_id uuid, p_month_start date DEFAULT (date_trunc('month'::text, (now() AT TIME ZONE 'UTC'::text)))::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_start date := coalesce(p_month_start,date_trunc('month',now() at time zone 'UTC')::date);
  v_next date;
  v_receipts jsonb := '[]'::jsonb;
  v_provider_costs jsonb := '[]'::jsonb;
  v_active_subscriptions jsonb := '[]'::jsonb;
  v_gross_usd numeric(18,6) := 0;
  v_ai_cost_usd numeric(18,8) := 0;
  v_confirmed_count bigint := 0;
  v_failed_count bigint := 0;
  v_ai_calls bigint := 0;
  v_unknown_price_calls bigint := 0;
  v_trial_credits numeric(18,6) := 0;
  v_trial_count bigint := 0;
  v_input_tokens bigint := 0;
  v_output_tokens bigint := 0;
begin
  if p_actor_user_id is null or not exists (
    select 1 from public.platform_admins where user_id=p_actor_user_id
  ) then
    raise exception 'Platform administrator access is required';
  end if;

  v_next := (v_start + interval '1 month')::date;

  select
    coalesce(sum(amount_minor / 100.0) filter (where currency='USD'),0)
  into v_gross_usd
  from public.payments
  where status='successful'
    and verified_at >= v_start::timestamptz
    and verified_at < v_next::timestamptz;

  select count(*) into v_confirmed_count
  from public.payments
  where status='successful'
    and verified_at >= v_start::timestamptz
    and verified_at < v_next::timestamptz;

  select count(*) into v_failed_count
  from public.payments
  where status='failed'
    and created_at >= v_start::timestamptz
    and created_at < v_next::timestamptz;

  select coalesce(jsonb_agg(jsonb_build_object(
    'currency',currency,
    'paymentCount',payment_count,
    'grossAmount',gross_amount
  ) order by currency),'[]'::jsonb)
  into v_receipts
  from (
    select currency,count(*)::bigint as payment_count,
      round(sum(amount_minor / case when currency in ('XAF','XOF','UGX','RWF') then 1.0 else 100.0 end),2) as gross_amount
    from public.payments
    where status='successful'
      and verified_at >= v_start::timestamptz
      and verified_at < v_next::timestamptz
    group by currency
  ) p;

  select
    count(*) filter (where event_type='agent_message'),
    count(*) filter (where event_type='agent_message'
      and estimated_cost_usd is null
      and (coalesce(metadata->>'estimated_cost_usd','') !~ '^[0-9]+([.][0-9]+)?$'
        or metadata->>'pricing_basis'='unavailable')),
    coalesce(sum(coalesce(estimated_cost_usd,case
      when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
      then (metadata->>'estimated_cost_usd')::numeric else 0 end)),0),
    coalesce(sum(case
      when coalesce(metadata->>'input_tokens','') ~ '^[0-9]+$'
      then (metadata->>'input_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0),
    coalesce(sum(case
      when coalesce(metadata->>'output_tokens','') ~ '^[0-9]+$'
      then (metadata->>'output_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0)
  into v_ai_calls,v_unknown_price_calls,v_ai_cost_usd,v_input_tokens,v_output_tokens
  from public.usage_events
  where created_at >= v_start::timestamptz
    and created_at < v_next::timestamptz;

  select coalesce(jsonb_agg(jsonb_build_object(
    'provider',provider,
    'model',model_name,
    'successfulCalls',calls,
    'inputTokens',input_tokens,
    'outputTokens',output_tokens,
    'totalTokens',input_tokens+output_tokens,
    'unknownPriceCalls',unknown_price_calls,
    'estimatedCostUsd',estimated_cost_usd
  ) order by provider,model_name),'[]'::jsonb)
  into v_provider_costs
  from (
    select
      coalesce(cost_item->>'provider','unknown') as provider,
      coalesce(cost_item->>'model','unknown') as model_name,
      coalesce(sum(case
        when event_type='agent_message' and coalesce(cost_item->>'call_count','') ~ '^[0-9]+$'
          then (cost_item->>'call_count')::bigint
        when event_type='agent_message' then 1 else 0 end),0)::bigint as calls,
      coalesce(sum(case
        when coalesce(cost_item->>'input_tokens','') ~ '^[0-9]+$'
          then (cost_item->>'input_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0) as input_tokens,
      coalesce(sum(case
        when coalesce(cost_item->>'output_tokens','') ~ '^[0-9]+$'
          then (cost_item->>'output_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0) as output_tokens,
      coalesce(sum(case
        when event_type='agent_message'
          and (coalesce(cost_item->>'estimated_cost_usd','') !~ '^[0-9]+([.][0-9]+)?$'
            or metadata->>'pricing_basis'='unavailable')
          then case when coalesce(cost_item->>'call_count','') ~ '^[0-9]+$'
            then (cost_item->>'call_count')::bigint else 1 end
        else 0 end),0)::bigint as unknown_price_calls,
      round(coalesce(sum(case
        when coalesce(cost_item->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
          then (cost_item->>'estimated_cost_usd')::numeric else 0 end),0),8) as estimated_cost_usd
    from public.usage_events e
    cross join lateral jsonb_array_elements(
      case
        when jsonb_typeof(e.metadata->'provider_cost_breakdown')='array'
          then e.metadata->'provider_cost_breakdown'
        else jsonb_build_array(jsonb_build_object(
          'provider',e.metadata->>'provider',
          'model',e.metadata->>'model',
          'input_tokens',e.metadata->>'input_tokens',
          'output_tokens',e.metadata->>'output_tokens',
          'estimated_cost_usd',coalesce(e.estimated_cost_usd::text,e.metadata->>'estimated_cost_usd'),
          'call_count',coalesce(e.metadata->>'provider_call_count','1')
        ))
      end
    ) as provider_parts(cost_item)
    where e.created_at >= v_start::timestamptz
      and e.created_at < v_next::timestamptz
    group by coalesce(cost_item->>'provider','unknown'),coalesce(cost_item->>'model','unknown')
  ) costs;

  select coalesce(jsonb_agg(jsonb_build_object(
    'planCode',plan_code,
    'currency',currency,
    'activeSubscriptions',subscriber_count
  ) order by plan_code,currency),'[]'::jsonb)
  into v_active_subscriptions
  from (
    select plan_code,currency,count(*)::bigint as subscriber_count
    from public.subscriptions
    where status='active'
      and (current_period_end is null or current_period_end > now())
    group by plan_code,currency
  ) s;

  select count(*),coalesce(sum(trial_credit_usd),0)
  into v_trial_count,v_trial_credits
  from private.trial_credit_grants
  where granted_at >= v_start::timestamptz and granted_at < v_next::timestamptz;

  return jsonb_build_object(
    'periodStart',v_start,
    'periodEnd',v_next,
    'grossReceiptsByCurrency',v_receipts,
    'grossUsdReceipts',round(v_gross_usd,2),
    'confirmedPaymentCount',v_confirmed_count,
    'failedCheckoutCount',v_failed_count,
    'aiCalls',v_ai_calls,
    'inputTokens',v_input_tokens,
    'outputTokens',v_output_tokens,
    'totalTokens',v_input_tokens+v_output_tokens,
    'estimatedAiProviderCostUsd',round(v_ai_cost_usd,8),
    'aiCallsWithoutKnownPrice',v_unknown_price_calls,
    'usdContributionBeforeProcessorFeesHostingAndTaxes',round(v_gross_usd-v_ai_cost_usd,8),
    'contributionNote','This is confirmed USD receipts minus estimated AI provider costs only. It excludes Flutterwave fees, hosting, payroll, taxes, refunds and other operating expenses.',
    'providerCosts',v_provider_costs,
    'activeSubscriptionsByPlan',v_active_subscriptions,
    'trialCreditsIssued',v_trial_count,
    'trialCreditValueUsd',round(v_trial_credits,2),
    'unitEconomicsByPlan',coalesce((
      select jsonb_agg(jsonb_build_object(
        'planCode',p.plan_code,
        'monthlyPriceUsd',round(p.amount,2),
        'aiCostCapUsd',round(a.max_monthly_estimated_spend_usd,2),
        'regularContributionBeforePaymentFeesUsd',round(p.amount-a.max_monthly_estimated_spend_usd,2),
        'welcomeFirstPaymentUsd',round(p.amount*0.8,2),
        'firstPaymentContributionBeforeFeesUsd',round(p.amount*0.8-a.max_monthly_estimated_spend_usd,2),
        'regularContributionIfMerchantAbsorbsLocalCardFeeUsd',round(p.amount-(p.amount*0.02*1.075)-a.max_monthly_estimated_spend_usd,2),
        'regularContributionIfMerchantAbsorbsInternationalCardFeeUsd',round(p.amount-(p.amount*0.048*1.075)-a.max_monthly_estimated_spend_usd,2),
        'firstPaymentContributionIfMerchantAbsorbsLocalCardFeeUsd',round(p.amount*0.8-(p.amount*0.8*0.02*1.075)-a.max_monthly_estimated_spend_usd,2),
        'firstPaymentContributionIfMerchantAbsorbsInternationalCardFeeUsd',round(p.amount*0.8-(p.amount*0.8*0.048*1.075)-a.max_monthly_estimated_spend_usd,2)
      ) order by p.amount)
      from public.billing_plan_prices p
      join public.plan_usage_allowances a on a.plan_code=p.plan_code
      where p.currency='USD' and p.billing_interval='monthly' and p.is_enabled=true
    ),'[]'::jsonb)
  );
end;
$function$
;


-- Count billable tokens from empty/failed provider attempts and prevent
-- reservation/finalization lock-order inversion under concurrent requests.
CREATE OR REPLACE FUNCTION private.reserve_ai_usage(p_organization_id uuid, p_agent_id uuid, p_requested_by uuid, p_projected_tokens bigint, p_projected_cost_usd numeric, p_provider text, p_model_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_membership public.organization_members%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_plan public.plan_usage_allowances%rowtype;
  v_policy public.organization_usage_policies%rowtype;
  v_period_start date;
  v_period_end timestamptz;
  v_max_requests bigint;
  v_max_tokens bigint;
  v_max_spend numeric(14,6);
  v_mode text;
  v_thresholds integer[];
  v_used_requests bigint := 0;
  v_used_tokens bigint := 0;
  v_used_spend numeric(18,8) := 0;
  v_reserved_requests bigint := 0;
  v_reserved_tokens bigint := 0;
  v_reserved_spend numeric(18,8) := 0;
  v_next_requests bigint;
  v_next_tokens bigint;
  v_next_spend numeric(18,8);
  v_tokens bigint := greatest(coalesce(p_projected_tokens,0),0);
  v_reservation_id uuid;
  v_metric text;
  v_value numeric(18,8);
  v_limit numeric(18,8);
  v_threshold integer;
  v_alert_message text;
  v_block_reason text;
  v_block_code text;
  v_window_requests bigint := 0;
  v_window_reserved bigint := 0;
  v_minute_requests bigint := 0;
  v_minute_reserved bigint := 0;
  v_inflight bigint := 0;
  v_window_minutes integer := 420;
  v_window_limit integer := 35;
  v_per_minute_limit integer := 6;
  v_concurrency_limit integer := 2;
  v_oldest_request_at timestamptz;
  v_retry_after_seconds integer := 1;
begin
  select * into v_membership
  from public.organization_members
  where organization_id=p_organization_id and user_id=p_requested_by and status='active';
  if not found then raise exception 'Active business membership is required'; end if;

  select * into v_subscription
  from public.subscriptions
  where organization_id=p_organization_id
  limit 1
  for update;
  if not found then raise exception 'An active plan is required'; end if;

  if lower(v_subscription.status) = 'trial'
     and coalesce(v_subscription.trial_expires_at, v_subscription.current_period_end) <= now() then
    return jsonb_build_object('allowed',false,'code','trial_expired',
      'message','Your 7-day free trial has ended. Choose a paid plan to continue.',
      'periodEnd',coalesce(v_subscription.trial_expires_at,v_subscription.current_period_end));
  end if;

  v_period_start := coalesce(v_subscription.current_period_start::date,
    date_trunc('month',now() at time zone 'utc')::date);
  v_period_end := coalesce(v_subscription.current_period_end,(v_period_start + interval '1 month')::timestamptz);

  insert into public.usage_periods(organization_id,period_start,period_end)
  values(p_organization_id,v_period_start,v_period_end)
  on conflict (organization_id,period_start) do update
    set period_end=excluded.period_end,updated_at=now();

  perform 1 from public.usage_periods
  where organization_id=p_organization_id and period_start=v_period_start
  for update;

  update public.usage_reservations
  set status='expired',finalized_at=now()
  where organization_id=p_organization_id and period_start=v_period_start
    and status='reserved' and created_at < now()-interval '2 minutes';

  select * into v_plan from public.plan_usage_allowances
  where plan_code=v_subscription.plan_code;
  if not found then
    return jsonb_build_object('allowed',false,'code','plan_allowance_missing',
      'message','The usage allowance for this plan is not configured. Contact support.');
  end if;

  select * into v_policy from public.organization_usage_policies
  where organization_id=p_organization_id;

  v_max_requests := case
    when v_plan.max_monthly_ai_requests is null then v_policy.max_monthly_ai_requests
    when v_policy.max_monthly_ai_requests is null then v_plan.max_monthly_ai_requests
    else least(v_plan.max_monthly_ai_requests,v_policy.max_monthly_ai_requests) end;
  v_max_tokens := case
    when v_plan.max_monthly_ai_tokens is null then v_policy.max_monthly_ai_tokens
    when v_policy.max_monthly_ai_tokens is null then v_plan.max_monthly_ai_tokens
    else least(v_plan.max_monthly_ai_tokens,v_policy.max_monthly_ai_tokens) end;

  if lower(v_subscription.status) = 'trial' then
    v_max_spend := coalesce(v_subscription.trial_credit_usd,3.00);
    if v_policy.max_monthly_estimated_spend_usd is not null then
      v_max_spend := least(v_max_spend,v_policy.max_monthly_estimated_spend_usd);
    end if;
  else
    v_max_spend := case
      when v_plan.max_monthly_estimated_spend_usd is null then v_policy.max_monthly_estimated_spend_usd
      when v_policy.max_monthly_estimated_spend_usd is null then v_plan.max_monthly_estimated_spend_usd
      else least(v_plan.max_monthly_estimated_spend_usd,v_policy.max_monthly_estimated_spend_usd)
    end;
    v_max_spend := private.effective_paid_period_ai_spend_cap(
      p_organization_id, v_max_spend, v_subscription.currency,
      v_subscription.billing_interval, v_subscription.status, v_subscription.plan_code
    );
  end if;

  v_mode := case
    when v_plan.enforcement_mode='block' or coalesce(v_policy.enforcement_mode,'off')='block' then 'block'
    when v_plan.enforcement_mode='warn' or coalesce(v_policy.enforcement_mode,'off')='warn' then 'warn'
    else 'off' end;
  v_thresholds := coalesce(v_policy.warning_thresholds,v_plan.warning_thresholds,array[50,80,90,100]);

  v_window_minutes := greatest(v_plan.rate_window_minutes,1);
  v_window_limit := greatest(v_plan.max_requests_per_window,1);
  v_per_minute_limit := greatest(v_plan.max_requests_per_minute,1);
  v_concurrency_limit := greatest(v_plan.max_concurrent_requests,1);

  select
    count(*) filter (where event_type in ('agent_message','agent_message_failed')),
    coalesce(sum(quantity) filter (where event_type in ('agent_message','agent_message_failed') and unit='token'),0),
    coalesce(sum(case
      when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
      then (metadata->>'estimated_cost_usd')::numeric else 0 end),0)
  into v_used_requests,v_used_tokens,v_used_spend
  from public.usage_events
  where organization_id=p_organization_id
    and created_at >= v_period_start::timestamptz and created_at < v_period_end;

  select count(*),coalesce(sum(projected_tokens),0),coalesce(sum(projected_cost_usd),0)
  into v_reserved_requests,v_reserved_tokens,v_reserved_spend
  from public.usage_reservations
  where organization_id=p_organization_id and period_start=v_period_start and status='reserved';

  v_next_requests := v_used_requests + v_reserved_requests + 1;
  v_next_tokens := v_used_tokens + v_reserved_tokens + v_tokens;
  v_next_spend := v_used_spend + v_reserved_spend + coalesce(p_projected_cost_usd,0);

  select count(*) into v_window_requests
  from public.usage_events
  where organization_id=p_organization_id
    and event_type in ('agent_message','agent_message_failed')
    and created_at >= now()-make_interval(mins => v_window_minutes);
  select count(*) into v_window_reserved
  from public.usage_reservations
  where organization_id=p_organization_id and status='reserved'
    and created_at >= now()-make_interval(mins => v_window_minutes);

  select count(*) into v_minute_requests
  from public.usage_events
  where organization_id=p_organization_id
    and event_type in ('agent_message','agent_message_failed')
    and created_at >= now()-interval '1 minute';
  select count(*) into v_minute_reserved
  from public.usage_reservations
  where organization_id=p_organization_id and status='reserved'
    and created_at >= now()-interval '1 minute';

  select count(*) into v_inflight
  from public.usage_reservations
  where organization_id=p_organization_id and status='reserved'
    and created_at >= now()-interval '2 minutes';

  if v_inflight >= v_concurrency_limit then
    v_block_code := 'rate_limit_concurrency';
    v_block_reason := 'This business has reached its simultaneous AI request limit. Wait for an active response to finish.';
    v_retry_after_seconds := 5;
  elsif v_minute_requests + v_minute_reserved >= v_per_minute_limit then
    v_block_code := 'rate_limit_per_minute';
    v_block_reason := 'You are sending requests too quickly. Please wait before trying again.';
    select min(created_at) into v_oldest_request_at from (
      select created_at from public.usage_events
      where organization_id=p_organization_id and event_type in ('agent_message','agent_message_failed')
        and created_at >= now()-interval '1 minute'
      union all
      select created_at from public.usage_reservations
      where organization_id=p_organization_id and status='reserved'
        and created_at >= now()-interval '1 minute'
    ) recent;
    if v_oldest_request_at is not null then
      v_retry_after_seconds := greatest(1,ceil(extract(epoch from (v_oldest_request_at + interval '1 minute' - now())))::integer);
    end if;
  elsif v_window_requests + v_window_reserved >= v_window_limit then
    v_block_code := 'rate_limit_window';
    v_block_reason := 'This plan has reached its rolling request allowance. It will reset automatically after the plan window.';
    select min(created_at) into v_oldest_request_at from (
      select created_at from public.usage_events
      where organization_id=p_organization_id and event_type in ('agent_message','agent_message_failed')
        and created_at >= now()-make_interval(mins => v_window_minutes)
      union all
      select created_at from public.usage_reservations
      where organization_id=p_organization_id and status='reserved'
        and created_at >= now()-make_interval(mins => v_window_minutes)
    ) recent;
    if v_oldest_request_at is not null then
      v_retry_after_seconds := greatest(1,ceil(extract(epoch from (v_oldest_request_at + make_interval(mins => v_window_minutes) - now())))::integer);
    end if;
  end if;

  if v_block_code is null and v_mode='block' then
    if v_max_requests is not null and v_next_requests > v_max_requests then
      v_block_code := 'monthly_request_limit';
      v_block_reason := 'The monthly AI request allowance for this plan has been reached. Usage will reset at the next billing period.';
    elsif v_max_tokens is not null and v_next_tokens > v_max_tokens then
      v_block_code := 'monthly_token_limit';
      v_block_reason := 'This request would exceed the monthly AI token allowance. Shorten the message or wait for the next billing period.';
    elsif v_max_spend is not null and p_projected_cost_usd is null then
      v_block_code := 'model_cost_unavailable';
      v_block_reason := 'A spending cap is active, but this AI model does not have a verified price estimate. Select a model with supported pricing.';
    elsif v_max_spend is not null and v_next_spend > v_max_spend then
      v_block_code := 'monthly_spend_limit';
      v_block_reason := 'The AI spending allowance for this billing period has been reached. Review usage or wait for the next billing period.';
    end if;
  end if;

  if v_block_code is not null then
    insert into public.usage_alerts(organization_id,period_start,metric,threshold_percent,current_value,limit_value,message)
    values(p_organization_id,v_period_start,'budget_limit',100,
      greatest(v_next_requests,v_next_tokens),greatest(coalesce(v_max_requests,0),coalesce(v_max_tokens,0)),v_block_reason)
    on conflict do nothing;
    return jsonb_build_object('allowed',false,'code',v_block_code,'message',v_block_reason,
      'periodStart',v_period_start,'periodEnd',v_period_end,'enforcementMode',v_mode,
      'retryAfterSeconds',v_retry_after_seconds,
      'rateLimit',jsonb_build_object('requestsPerWindow',v_window_limit,'windowMinutes',v_window_minutes,
        'requestsPerMinute',v_per_minute_limit,'maxConcurrentRequests',v_concurrency_limit));
  end if;

  insert into public.usage_reservations(
    organization_id,agent_id,requested_by,period_start,projected_tokens,projected_cost_usd,provider,model_name
  ) values (
    p_organization_id,p_agent_id,p_requested_by,v_period_start,v_tokens,p_projected_cost_usd,p_provider,p_model_name
  ) returning id into v_reservation_id;

  if coalesce(v_policy.alerts_enabled,true) then
    foreach v_metric in array array['requests','tokens','estimated_spend'] loop
      v_value := case v_metric when 'requests' then v_next_requests when 'tokens' then v_next_tokens else v_next_spend end;
      v_limit := case v_metric when 'requests' then v_max_requests when 'tokens' then v_max_tokens else v_max_spend end;
      if v_limit is not null and v_limit > 0 then
        foreach v_threshold in array v_thresholds loop
          if v_value >= v_limit * v_threshold / 100.0 then
            v_alert_message := case v_metric
              when 'requests' then 'Your business has used ' || v_threshold || '% of its monthly AI request allowance.'
              when 'tokens' then 'Your business has used ' || v_threshold || '% of its monthly AI token allowance.'
              else 'Your business has used ' || v_threshold || '% of its estimated monthly AI spending budget.' end;
            insert into public.usage_alerts(
              organization_id,period_start,metric,threshold_percent,current_value,limit_value,message
            ) values(p_organization_id,v_period_start,v_metric,v_threshold,v_value,v_limit,v_alert_message)
            on conflict do nothing;
          end if;
        end loop;
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'allowed',true,'reservationId',v_reservation_id,'periodStart',v_period_start,'periodEnd',v_period_end,
    'limits',jsonb_build_object('requests',v_max_requests,'tokens',v_max_tokens,'estimatedSpendUsd',v_max_spend),
    'rateLimit',jsonb_build_object('requestsPerWindow',v_window_limit,'windowMinutes',v_window_minutes,
      'requestsPerMinute',v_per_minute_limit,'maxConcurrentRequests',v_concurrency_limit),
    'usage',jsonb_build_object('requests',v_used_requests+v_reserved_requests,'tokens',v_used_tokens+v_reserved_tokens,'estimatedSpendUsd',v_used_spend+v_reserved_spend),
    'enforcementMode',v_mode
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION private.finalize_ai_usage(p_reservation_id uuid, p_success boolean, p_input_tokens bigint DEFAULT 0, p_output_tokens bigint DEFAULT 0, p_estimated_cost_usd numeric DEFAULT NULL::numeric, p_cost_source text DEFAULT NULL::text, p_error_code text DEFAULT NULL::text, p_provider_http_status integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_reservation public.usage_reservations%rowtype;
  v_event_id uuid;
  v_total_tokens bigint;
  v_total_requests bigint;
  v_total_spend numeric(18,8);
  v_plan public.plan_usage_allowances%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_policy public.organization_usage_policies%rowtype;
  v_max_requests bigint;
  v_max_tokens bigint;
  v_max_spend numeric(14,6);
  v_thresholds integer[];
  v_metric text;
  v_value numeric(18,8);
  v_limit numeric(18,8);
  v_threshold integer;
begin
  select * into v_reservation from public.usage_reservations where id=p_reservation_id;
  if not found then raise exception 'Usage reservation not found'; end if;
  select * into v_subscription from public.subscriptions
  where organization_id=v_reservation.organization_id limit 1 for update;
  if not found then raise exception 'Subscription not found for usage reservation'; end if;
  perform 1 from public.usage_periods
  where organization_id=v_reservation.organization_id and period_start=v_reservation.period_start
  for update;
  select * into v_reservation from public.usage_reservations where id=p_reservation_id for update;
  if not found then raise exception 'Usage reservation not found'; end if;
  if v_reservation.status <> 'reserved' then
    return jsonb_build_object('status',v_reservation.status,'alreadyFinalized',true);
  end if;

  v_total_tokens := greatest(coalesce(p_input_tokens,0),0)
    + greatest(coalesce(p_output_tokens,0),0);

  insert into public.usage_events(
    organization_id,agent_id,event_type,quantity,unit,
    estimated_cost_minor,currency,metadata
  ) values (
    v_reservation.organization_id,
    v_reservation.agent_id,
    case when p_success then 'agent_message' else 'agent_message_failed' end,
    case when v_total_tokens > 0 then v_total_tokens else 1 end,
    case when v_total_tokens > 0 then 'token' else 'request' end,
    case when p_estimated_cost_usd is null then 0
      else greatest(0,round(p_estimated_cost_usd*100))::bigint end,
    'USD',
    jsonb_build_object(
      'provider',v_reservation.provider,
      'model',v_reservation.model_name,
      'input_tokens',greatest(coalesce(p_input_tokens,0),0),
      'output_tokens',greatest(coalesce(p_output_tokens,0),0),
      'estimated_cost_usd',p_estimated_cost_usd,
      'cost_source',p_cost_source,
      'pricing_basis',case when p_estimated_cost_usd is null then 'unavailable' else 'standard_paid_tier_estimate' end,
      'error_code',p_error_code,
      'provider_http_status',p_provider_http_status
    )
  ) returning id into v_event_id;

  update public.usage_reservations
  set status=case when p_success then 'consumed' else 'failed' end,
      actual_tokens=v_total_tokens,
      actual_cost_usd=p_estimated_cost_usd,
      error_code=p_error_code,
      finalized_at=now()
  where id=p_reservation_id;

  select * into v_policy
  from public.organization_usage_policies
  where organization_id=v_reservation.organization_id;

  select a.* into v_plan
  from public.plan_usage_allowances a
  join public.subscriptions s on s.plan_code=a.plan_code
  where s.organization_id=v_reservation.organization_id
  limit 1;

  select * into v_subscription
  from public.subscriptions
  where organization_id=v_reservation.organization_id
  limit 1;
  if lower(coalesce(v_subscription.status, '')) = 'trial' then
    v_plan.max_monthly_estimated_spend_usd := coalesce(v_subscription.trial_credit_usd,1.50);
  end if;

  v_max_requests := case
    when v_plan.max_monthly_ai_requests is null then v_policy.max_monthly_ai_requests
    when v_policy.max_monthly_ai_requests is null then v_plan.max_monthly_ai_requests
    else least(v_plan.max_monthly_ai_requests,v_policy.max_monthly_ai_requests)
  end;
  v_max_tokens := case
    when v_plan.max_monthly_ai_tokens is null then v_policy.max_monthly_ai_tokens
    when v_policy.max_monthly_ai_tokens is null then v_plan.max_monthly_ai_tokens
    else least(v_plan.max_monthly_ai_tokens,v_policy.max_monthly_ai_tokens)
  end;
  v_max_spend := case
    when v_plan.max_monthly_estimated_spend_usd is null then v_policy.max_monthly_estimated_spend_usd
    when v_policy.max_monthly_estimated_spend_usd is null then v_plan.max_monthly_estimated_spend_usd
    else least(v_plan.max_monthly_estimated_spend_usd,v_policy.max_monthly_estimated_spend_usd)
  end;
  v_max_spend := private.effective_paid_period_ai_spend_cap(
    v_reservation.organization_id, v_max_spend, v_subscription.currency,
    v_subscription.billing_interval, v_subscription.status, v_subscription.plan_code
  );
  v_thresholds := coalesce(v_policy.warning_thresholds,v_plan.warning_thresholds,array[50,80,90,100]);

  select
    count(*) filter (where event_type in ('agent_message','agent_message_failed')),
    coalesce(sum(quantity) filter (where event_type in ('agent_message','agent_message_failed') and unit='token'),0),
    coalesce(sum(case
      when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+(\.[0-9]+)?$'
      then (metadata->>'estimated_cost_usd')::numeric else 0 end),0)
  into v_total_requests,v_total_tokens,v_total_spend
  from public.usage_events
  where organization_id=v_reservation.organization_id
    and created_at >= v_reservation.period_start::timestamptz
    and created_at < (
      select period_end from public.usage_periods
      where organization_id=v_reservation.organization_id
        and period_start=v_reservation.period_start
    );

  if coalesce(v_policy.alerts_enabled,true) then
    foreach v_metric in array array['requests','tokens','estimated_spend'] loop
      v_value := case v_metric
        when 'requests' then v_total_requests
        when 'tokens' then v_total_tokens
        else v_total_spend
      end;
      v_limit := case v_metric
        when 'requests' then v_max_requests
        when 'tokens' then v_max_tokens
        else v_max_spend
      end;

      if v_limit is not null and v_limit > 0 then
        foreach v_threshold in array v_thresholds loop
          if v_value >= v_limit * v_threshold / 100.0 then
            insert into public.usage_alerts(
              organization_id,period_start,metric,threshold_percent,
              current_value,limit_value,message
            ) values (
              v_reservation.organization_id,
              v_reservation.period_start,
              v_metric,
              v_threshold,
              v_value,
              v_limit,
              case v_metric
                when 'requests' then 'Your business has used '||v_threshold||'% of its monthly AI request allowance.'
                when 'tokens' then 'Your business has used '||v_threshold||'% of its monthly AI token allowance.'
                else 'Your business has used '||v_threshold||'% of its estimated monthly AI spending budget.'
              end
            )
            on conflict do nothing;
          end if;
        end loop;
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'status',case when p_success then 'consumed' else 'failed' end,
    'eventId',v_event_id,
    'tokens',v_total_tokens,
    'requests',v_total_requests,
    'estimatedSpendUsd',v_total_spend
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.platform_profit_summary(p_actor_user_id uuid, p_month_start date DEFAULT (date_trunc('month'::text, (now() AT TIME ZONE 'UTC'::text)))::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_start date := coalesce(p_month_start,date_trunc('month',now() at time zone 'UTC')::date);
  v_next date;
  v_receipts jsonb := '[]'::jsonb;
  v_provider_costs jsonb := '[]'::jsonb;
  v_active_subscriptions jsonb := '[]'::jsonb;
  v_gross_usd numeric(18,6) := 0;
  v_ai_cost_usd numeric(18,8) := 0;
  v_confirmed_count bigint := 0;
  v_failed_count bigint := 0;
  v_ai_calls bigint := 0;
  v_failed_ai_calls bigint := 0;
  v_unknown_price_calls bigint := 0;
  v_trial_credits numeric(18,6) := 0;
  v_trial_count bigint := 0;
  v_input_tokens bigint := 0;
  v_output_tokens bigint := 0;
begin
  if p_actor_user_id is null or not exists (
    select 1 from public.platform_admins where user_id=p_actor_user_id
  ) then
    raise exception 'Platform administrator access is required';
  end if;

  v_next := (v_start + interval '1 month')::date;

  select
    coalesce(sum(amount_minor / 100.0) filter (where currency='USD'),0)
  into v_gross_usd
  from public.payments
  where status='successful'
    and verified_at >= v_start::timestamptz
    and verified_at < v_next::timestamptz;

  select count(*) into v_confirmed_count
  from public.payments
  where status='successful'
    and verified_at >= v_start::timestamptz
    and verified_at < v_next::timestamptz;

  select count(*) into v_failed_count
  from public.payments
  where status='failed'
    and created_at >= v_start::timestamptz
    and created_at < v_next::timestamptz;

  select coalesce(jsonb_agg(jsonb_build_object(
    'currency',currency,
    'paymentCount',payment_count,
    'grossAmount',gross_amount
  ) order by currency),'[]'::jsonb)
  into v_receipts
  from (
    select currency,count(*)::bigint as payment_count,
      round(sum(amount_minor / case when currency in ('XAF','XOF','UGX','RWF') then 1.0 else 100.0 end),2) as gross_amount
    from public.payments
    where status='successful'
      and verified_at >= v_start::timestamptz
      and verified_at < v_next::timestamptz
    group by currency
  ) p;

  select
    count(*) filter (where event_type='agent_message'),
    count(*) filter (where event_type='agent_message_failed'),
    count(*) filter (where event_type in ('agent_message','agent_message_failed')
      and (coalesce(metadata->>'estimated_cost_usd','') !~ '^[0-9]+([.][0-9]+)?
    coalesce(sum(case
      when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
      then (metadata->>'estimated_cost_usd')::numeric else 0 end),0),
    coalesce(sum(case
      when coalesce(metadata->>'input_tokens','') ~ '^[0-9]+$'
      then (metadata->>'input_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0),
    coalesce(sum(case
      when coalesce(metadata->>'output_tokens','') ~ '^[0-9]+$'
      then (metadata->>'output_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0)
  into v_ai_calls,v_unknown_price_calls,v_ai_cost_usd,v_input_tokens,v_output_tokens
  from public.usage_events
  where created_at >= v_start::timestamptz
    and created_at < v_next::timestamptz;

  select coalesce(jsonb_agg(jsonb_build_object(
    'provider',provider,
    'model',model_name,
    'successfulCalls',calls,
    'inputTokens',input_tokens,
    'outputTokens',output_tokens,
    'totalTokens',input_tokens+output_tokens,
    'unknownPriceCalls',unknown_price_calls,
    'estimatedCostUsd',estimated_cost_usd
  ) order by provider,model_name),'[]'::jsonb)
  into v_provider_costs
  from (
    select
      coalesce(metadata->>'provider','unknown') as provider,
      coalesce(metadata->>'model','unknown') as model_name,
      count(*) filter (where event_type='agent_message')::bigint as calls,
      coalesce(sum(case
        when coalesce(metadata->>'input_tokens','') ~ '^[0-9]+$'
        then (metadata->>'input_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0) as input_tokens,
      coalesce(sum(case
        when coalesce(metadata->>'output_tokens','') ~ '^[0-9]+$'
        then (metadata->>'output_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0) as output_tokens,
      count(*) filter (where event_type='agent_message'
        and (coalesce(metadata->>'estimated_cost_usd','') !~ '^[0-9]+([.][0-9]+)?$'
          or metadata->>'pricing_basis'='unavailable'))::bigint as unknown_price_calls,
      round(coalesce(sum(case
        when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
        then (metadata->>'estimated_cost_usd')::numeric else 0 end),0),8) as estimated_cost_usd
    from public.usage_events
    where created_at >= v_start::timestamptz
      and created_at < v_next::timestamptz
    group by coalesce(metadata->>'provider','unknown'),coalesce(metadata->>'model','unknown')
  ) costs;

  select coalesce(jsonb_agg(jsonb_build_object(
    'planCode',plan_code,
    'currency',currency,
    'activeSubscriptions',subscriber_count
  ) order by plan_code,currency),'[]'::jsonb)
  into v_active_subscriptions
  from (
    select plan_code,currency,count(*)::bigint as subscriber_count
    from public.subscriptions
    where status='active'
      and (current_period_end is null or current_period_end > now())
    group by plan_code,currency
  ) s;

  select count(*),coalesce(sum(trial_credit_usd),0)
  into v_trial_count,v_trial_credits
  from private.trial_credit_grants
  where granted_at >= v_start::timestamptz and granted_at < v_next::timestamptz;

  return jsonb_build_object(
    'periodStart',v_start,
    'periodEnd',v_next,
    'grossReceiptsByCurrency',v_receipts,
    'grossUsdReceipts',round(v_gross_usd,2),
    'confirmedPaymentCount',v_confirmed_count,
    'failedCheckoutCount',v_failed_count,
    'aiCalls',v_ai_calls,
    'failedAiCalls',v_failed_ai_calls,
    'inputTokens',v_input_tokens,
    'outputTokens',v_output_tokens,
    'totalTokens',v_input_tokens+v_output_tokens,
    'estimatedAiProviderCostUsd',round(v_ai_cost_usd,8),
    'aiCallsWithoutKnownPrice',v_unknown_price_calls,
    'usdContributionBeforeProcessorFeesHostingAndTaxes',round(v_gross_usd-v_ai_cost_usd,8),
    'contributionNote','This is confirmed USD receipts minus estimated AI provider costs only. It excludes Flutterwave fees, hosting, payroll, taxes, refunds and other operating expenses.',
    'providerCosts',v_provider_costs,
    'activeSubscriptionsByPlan',v_active_subscriptions,
    'trialCreditsIssued',v_trial_count,
    'trialCreditValueUsd',round(v_trial_credits,2),
    'unitEconomicsByPlan',coalesce((
      select jsonb_agg(jsonb_build_object(
        'planCode',p.plan_code,
        'monthlyPriceUsd',round(p.amount,2),
        'aiCostCapUsd',round(a.max_monthly_estimated_spend_usd,2),
        'regularContributionBeforePaymentFeesUsd',round(p.amount-a.max_monthly_estimated_spend_usd,2),
        'welcomeFirstPaymentUsd',round(p.amount*0.8,2),
        'firstPaymentContributionBeforeFeesUsd',round(p.amount*0.8-a.max_monthly_estimated_spend_usd,2),
        'regularContributionIfMerchantAbsorbsLocalCardFeeUsd',round(p.amount-(p.amount*0.02*1.075)-a.max_monthly_estimated_spend_usd,2),
        'regularContributionIfMerchantAbsorbsInternationalCardFeeUsd',round(p.amount-(p.amount*0.048*1.075)-a.max_monthly_estimated_spend_usd,2),
        'firstPaymentContributionIfMerchantAbsorbsLocalCardFeeUsd',round(p.amount*0.8-(p.amount*0.8*0.02*1.075)-a.max_monthly_estimated_spend_usd,2),
        'firstPaymentContributionIfMerchantAbsorbsInternationalCardFeeUsd',round(p.amount*0.8-(p.amount*0.8*0.048*1.075)-a.max_monthly_estimated_spend_usd,2)
      ) order by p.amount)
      from public.billing_plan_prices p
      join public.plan_usage_allowances a on a.plan_code=p.plan_code
      where p.currency='USD' and p.billing_interval='monthly' and p.is_enabled=true
    ),'[]'::jsonb)
  );
end;
$function$

        or metadata->>'pricing_basis'='unavailable')),
    coalesce(sum(case
      when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
      then (metadata->>'estimated_cost_usd')::numeric else 0 end),0),
    coalesce(sum(case
      when coalesce(metadata->>'input_tokens','') ~ '^[0-9]+$'
      then (metadata->>'input_tokens')::bigint else 0 end) filter (where event_type in ('agent_message','agent_message_failed')),0),
    coalesce(sum(case
      when coalesce(metadata->>'output_tokens','') ~ '^[0-9]+$'
      then (metadata->>'output_tokens')::bigint else 0 end) filter (where event_type in ('agent_message','agent_message_failed')),0)
  into v_ai_calls,v_failed_ai_calls,v_unknown_price_calls,v_ai_cost_usd,v_input_tokens,v_output_tokens
  from public.usage_events
  where created_at >= v_start::timestamptz
    and created_at < v_next::timestamptz;

  select coalesce(jsonb_agg(jsonb_build_object(
    'provider',provider,
    'model',model_name,
    'successfulCalls',calls,
    'inputTokens',input_tokens,
    'outputTokens',output_tokens,
    'totalTokens',input_tokens+output_tokens,
    'unknownPriceCalls',unknown_price_calls,
    'estimatedCostUsd',estimated_cost_usd
  ) order by provider,model_name),'[]'::jsonb)
  into v_provider_costs
  from (
    select
      coalesce(metadata->>'provider','unknown') as provider,
      coalesce(metadata->>'model','unknown') as model_name,
      count(*) filter (where event_type='agent_message')::bigint as calls,
      coalesce(sum(case
        when coalesce(metadata->>'input_tokens','') ~ '^[0-9]+$'
        then (metadata->>'input_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0) as input_tokens,
      coalesce(sum(case
        when coalesce(metadata->>'output_tokens','') ~ '^[0-9]+$'
        then (metadata->>'output_tokens')::bigint else 0 end) filter (where event_type='agent_message'),0) as output_tokens,
      count(*) filter (where event_type='agent_message'
        and (coalesce(metadata->>'estimated_cost_usd','') !~ '^[0-9]+([.][0-9]+)?$'
          or metadata->>'pricing_basis'='unavailable'))::bigint as unknown_price_calls,
      round(coalesce(sum(case
        when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+([.][0-9]+)?$'
        then (metadata->>'estimated_cost_usd')::numeric else 0 end),0),8) as estimated_cost_usd
    from public.usage_events
    where created_at >= v_start::timestamptz
      and created_at < v_next::timestamptz
    group by coalesce(metadata->>'provider','unknown'),coalesce(metadata->>'model','unknown')
  ) costs;

  select coalesce(jsonb_agg(jsonb_build_object(
    'planCode',plan_code,
    'currency',currency,
    'activeSubscriptions',subscriber_count
  ) order by plan_code,currency),'[]'::jsonb)
  into v_active_subscriptions
  from (
    select plan_code,currency,count(*)::bigint as subscriber_count
    from public.subscriptions
    where status='active'
      and (current_period_end is null or current_period_end > now())
    group by plan_code,currency
  ) s;

  select count(*),coalesce(sum(trial_credit_usd),0)
  into v_trial_count,v_trial_credits
  from private.trial_credit_grants
  where granted_at >= v_start::timestamptz and granted_at < v_next::timestamptz;

  return jsonb_build_object(
    'periodStart',v_start,
    'periodEnd',v_next,
    'grossReceiptsByCurrency',v_receipts,
    'grossUsdReceipts',round(v_gross_usd,2),
    'confirmedPaymentCount',v_confirmed_count,
    'failedCheckoutCount',v_failed_count,
    'aiCalls',v_ai_calls,
    'inputTokens',v_input_tokens,
    'outputTokens',v_output_tokens,
    'totalTokens',v_input_tokens+v_output_tokens,
    'estimatedAiProviderCostUsd',round(v_ai_cost_usd,8),
    'aiCallsWithoutKnownPrice',v_unknown_price_calls,
    'usdContributionBeforeProcessorFeesHostingAndTaxes',round(v_gross_usd-v_ai_cost_usd,8),
    'contributionNote','This is confirmed USD receipts minus estimated AI provider costs only. It excludes Flutterwave fees, hosting, payroll, taxes, refunds and other operating expenses.',
    'providerCosts',v_provider_costs,
    'activeSubscriptionsByPlan',v_active_subscriptions,
    'trialCreditsIssued',v_trial_count,
    'trialCreditValueUsd',round(v_trial_credits,2),
    'unitEconomicsByPlan',coalesce((
      select jsonb_agg(jsonb_build_object(
        'planCode',p.plan_code,
        'monthlyPriceUsd',round(p.amount,2),
        'aiCostCapUsd',round(a.max_monthly_estimated_spend_usd,2),
        'regularContributionBeforePaymentFeesUsd',round(p.amount-a.max_monthly_estimated_spend_usd,2),
        'welcomeFirstPaymentUsd',round(p.amount*0.8,2),
        'firstPaymentContributionBeforeFeesUsd',round(p.amount*0.8-a.max_monthly_estimated_spend_usd,2),
        'regularContributionIfMerchantAbsorbsLocalCardFeeUsd',round(p.amount-(p.amount*0.02*1.075)-a.max_monthly_estimated_spend_usd,2),
        'regularContributionIfMerchantAbsorbsInternationalCardFeeUsd',round(p.amount-(p.amount*0.048*1.075)-a.max_monthly_estimated_spend_usd,2),
        'firstPaymentContributionIfMerchantAbsorbsLocalCardFeeUsd',round(p.amount*0.8-(p.amount*0.8*0.02*1.075)-a.max_monthly_estimated_spend_usd,2),
        'firstPaymentContributionIfMerchantAbsorbsInternationalCardFeeUsd',round(p.amount*0.8-(p.amount*0.8*0.048*1.075)-a.max_monthly_estimated_spend_usd,2)
      ) order by p.amount)
      from public.billing_plan_prices p
      join public.plan_usage_allowances a on a.plan_code=p.plan_code
      where p.currency='USD' and p.billing_interval='monthly' and p.is_enabled=true
    ),'[]'::jsonb)
  );
end;
$function$
;
