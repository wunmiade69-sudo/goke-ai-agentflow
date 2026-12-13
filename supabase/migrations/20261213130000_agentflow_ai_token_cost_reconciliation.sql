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
    coalesce(sum(quantity) filter (where event_type='agent_message' and unit='token'),0),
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
