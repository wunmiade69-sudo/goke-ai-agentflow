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
