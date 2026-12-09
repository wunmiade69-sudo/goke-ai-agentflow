-- Phase 5: configurable plan usage allowances, organization overrides,
-- atomic preflight reservations, final usage accounting, and in-app alerts.

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Bootstrap the existing product owner as the platform administrator.
insert into public.platform_admins(user_id)
values ('acd9bfe6-2a36-4558-9aa0-ddc349a35c09')
on conflict (user_id) do nothing;

create or replace function private.is_platform_admin(p_user_id uuid default auth.uid())
returns boolean language sql stable security definer
set search_path=public,private,pg_temp
as $$ select exists(select 1 from public.platform_admins where user_id=p_user_id); $$;
revoke all on function private.is_platform_admin(uuid) from public,anon;
grant execute on function private.is_platform_admin(uuid) to authenticated,service_role;

create table if not exists public.plan_usage_allowances (
  plan_code text primary key check (plan_code in ('starter','growth','business')),
  max_monthly_ai_requests bigint,
  max_monthly_ai_tokens bigint,
  max_monthly_estimated_spend_usd numeric(14,6),
  warning_thresholds integer[] not null default array[50,80,90,100],
  enforcement_mode text not null default 'off' check (enforcement_mode in ('off','warn','block')),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (max_monthly_ai_requests is null or max_monthly_ai_requests > 0),
  check (max_monthly_ai_tokens is null or max_monthly_ai_tokens > 0),
  check (max_monthly_estimated_spend_usd is null or max_monthly_estimated_spend_usd > 0),
  check (array_length(warning_thresholds,1) between 1 and 5),
  check (warning_thresholds <@ array[25,50,75,80,90,95,100])
);
insert into public.plan_usage_allowances(plan_code)
values ('starter'),('growth'),('business') on conflict (plan_code) do nothing;

create table if not exists public.organization_usage_policies (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  max_monthly_ai_requests bigint,
  max_monthly_ai_tokens bigint,
  max_monthly_estimated_spend_usd numeric(14,6),
  warning_thresholds integer[] not null default array[50,80,90,100],
  enforcement_mode text not null default 'off' check (enforcement_mode in ('off','warn','block')),
  alerts_enabled boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_monthly_ai_requests is null or max_monthly_ai_requests > 0),
  check (max_monthly_ai_tokens is null or max_monthly_ai_tokens > 0),
  check (max_monthly_estimated_spend_usd is null or max_monthly_estimated_spend_usd > 0),
  check (array_length(warning_thresholds,1) between 1 and 5),
  check (warning_thresholds <@ array[25,50,75,80,90,95,100])
);

create table if not exists public.usage_periods (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_start date not null,
  period_end timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id,period_start)
);

create table if not exists public.usage_reservations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid references public.agents(id) on delete set null,
  requested_by uuid references auth.users(id) on delete set null,
  period_start date not null,
  projected_tokens bigint not null default 0 check (projected_tokens >= 0),
  projected_cost_usd numeric(14,8),
  actual_tokens bigint not null default 0 check (actual_tokens >= 0),
  actual_cost_usd numeric(14,8),
  status text not null default 'reserved' check (status in ('reserved','consumed','failed','expired','released')),
  provider text,
  model_name text,
  error_code text,
  created_at timestamptz not null default now(),
  finalized_at timestamptz
);
create index if not exists usage_reservations_org_period_status_idx
  on public.usage_reservations(organization_id,period_start,status,created_at);
create index if not exists usage_events_org_period_type_idx
  on public.usage_events(organization_id,created_at,event_type);

create table if not exists public.usage_alerts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_start date not null,
  metric text not null check (metric in ('requests','tokens','estimated_spend','budget_limit')),
  threshold_percent integer not null check (threshold_percent between 1 and 100),
  current_value numeric(18,6) not null,
  limit_value numeric(18,6) not null,
  message text not null,
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid references auth.users(id) on delete set null,
  unique (organization_id,period_start,metric,threshold_percent)
);
create index if not exists usage_alerts_org_period_created_idx
  on public.usage_alerts(organization_id,period_start,created_at desc);

alter table public.platform_admins enable row level security;
alter table public.plan_usage_allowances enable row level security;
alter table public.organization_usage_policies enable row level security;
alter table public.usage_periods enable row level security;
alter table public.usage_reservations enable row level security;
alter table public.usage_alerts enable row level security;

-- Accounting tables are explicitly service-role-only.
drop policy if exists usage_periods_service_role_all on public.usage_periods;
create policy usage_periods_service_role_all on public.usage_periods
for all to service_role using (true) with check (true);
drop policy if exists usage_reservations_service_role_all on public.usage_reservations;
create policy usage_reservations_service_role_all on public.usage_reservations
for all to service_role using (true) with check (true);

drop policy if exists platform_admins_read_self on public.platform_admins;
create policy platform_admins_read_self on public.platform_admins
for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists plan_usage_allowances_platform_admin on public.plan_usage_allowances;
create policy plan_usage_allowances_platform_admin on public.plan_usage_allowances
for all to authenticated using (private.is_platform_admin((select auth.uid())))
with check (private.is_platform_admin((select auth.uid())));
drop policy if exists organization_usage_policies_select_member on public.organization_usage_policies;
create policy organization_usage_policies_select_member on public.organization_usage_policies
for select to authenticated using (private.is_org_member(organization_id));
drop policy if exists usage_alerts_select_member on public.usage_alerts;
create policy usage_alerts_select_member on public.usage_alerts
for select to authenticated using (private.is_org_member(organization_id));
drop policy if exists usage_alerts_ack_admin on public.usage_alerts;
create policy usage_alerts_ack_admin on public.usage_alerts
for update to authenticated using (private.has_org_role(organization_id,array['owner','admin']))
with check (private.has_org_role(organization_id,array['owner','admin']));

revoke all on public.platform_admins from anon,authenticated;
grant select on public.platform_admins to authenticated;
revoke all on public.plan_usage_allowances from anon,authenticated;
grant select,insert,update on public.plan_usage_allowances to authenticated;
revoke all on public.organization_usage_policies from anon,authenticated;
grant select on public.organization_usage_policies to authenticated;
revoke all on public.usage_periods,public.usage_reservations from anon,authenticated;
revoke all on public.usage_alerts from anon,authenticated;
grant select,update on public.usage_alerts to authenticated;
grant all on public.plan_usage_allowances,public.organization_usage_policies,
  public.usage_periods,public.usage_reservations,public.usage_alerts to service_role;

-- Reserve an in-flight request before the AI provider is called.
create or replace function private.reserve_ai_usage(
  p_organization_id uuid,p_agent_id uuid,p_requested_by uuid,p_projected_tokens bigint,
  p_projected_cost_usd numeric,p_provider text,p_model_name text
) returns jsonb language plpgsql security definer
set search_path=public,private,pg_temp
as $$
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
  v_used_requests bigint:=0;
  v_used_tokens bigint:=0;
  v_used_spend numeric(18,8):=0;
  v_reserved_requests bigint:=0;
  v_reserved_tokens bigint:=0;
  v_reserved_spend numeric(18,8):=0;
  v_next_requests bigint;
  v_next_tokens bigint;
  v_next_spend numeric(18,8);
  v_tokens bigint:=greatest(coalesce(p_projected_tokens,0),0);
  v_reservation_id uuid;
  v_metric text;
  v_value numeric(18,8);
  v_limit numeric(18,8);
  v_threshold integer;
  v_alert_message text;
  v_block_reason text;
begin
  select * into v_membership from public.organization_members
  where organization_id=p_organization_id and user_id=p_requested_by and status='active';
  if not found then raise exception 'Active business membership is required'; end if;
  select * into v_subscription from public.subscriptions where organization_id=p_organization_id limit 1;
  if not found then raise exception 'An active plan is required'; end if;

  v_period_start:=coalesce(v_subscription.current_period_start::date,date_trunc('month',now() at time zone 'utc')::date);
  v_period_end:=coalesce(v_subscription.current_period_end,(v_period_start+interval '1 month')::timestamptz);
  insert into public.usage_periods(organization_id,period_start,period_end)
  values(p_organization_id,v_period_start,v_period_end)
  on conflict(organization_id,period_start) do update set period_end=excluded.period_end,updated_at=now();
  perform 1 from public.usage_periods where organization_id=p_organization_id and period_start=v_period_start for update;

  update public.usage_reservations set status='expired',finalized_at=now()
  where organization_id=p_organization_id and period_start=v_period_start
    and status='reserved' and created_at<now()-interval '2 minutes';

  select * into v_plan from public.plan_usage_allowances where plan_code=v_subscription.plan_code;
  if not found then v_plan.plan_code:=v_subscription.plan_code; v_plan.enforcement_mode:='off'; v_plan.warning_thresholds:=array[50,80,90,100]; end if;
  select * into v_policy from public.organization_usage_policies where organization_id=p_organization_id;

  v_max_requests:=case when v_plan.max_monthly_ai_requests is null then v_policy.max_monthly_ai_requests
    when v_policy.max_monthly_ai_requests is null then v_plan.max_monthly_ai_requests
    else least(v_plan.max_monthly_ai_requests,v_policy.max_monthly_ai_requests) end;
  v_max_tokens:=case when v_plan.max_monthly_ai_tokens is null then v_policy.max_monthly_ai_tokens
    when v_policy.max_monthly_ai_tokens is null then v_plan.max_monthly_ai_tokens
    else least(v_plan.max_monthly_ai_tokens,v_policy.max_monthly_ai_tokens) end;
  v_max_spend:=case when v_plan.max_monthly_estimated_spend_usd is null then v_policy.max_monthly_estimated_spend_usd
    when v_policy.max_monthly_estimated_spend_usd is null then v_plan.max_monthly_estimated_spend_usd
    else least(v_plan.max_monthly_estimated_spend_usd,v_policy.max_monthly_estimated_spend_usd) end;
  v_mode:=case when v_plan.enforcement_mode='block' or coalesce(v_policy.enforcement_mode,'off')='block' then 'block'
    when v_plan.enforcement_mode='warn' or coalesce(v_policy.enforcement_mode,'off')='warn' then 'warn' else 'off' end;
  v_thresholds:=coalesce(v_policy.warning_thresholds,v_plan.warning_thresholds,array[50,80,90,100]);

  select count(*) filter(where event_type in ('agent_message','agent_message_failed')),
    coalesce(sum(quantity) filter(where event_type='agent_message' and unit='token'),0),
    coalesce(sum(case when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+(\.[0-9]+)?$'
      then (metadata->>'estimated_cost_usd')::numeric else 0 end),0)
  into v_used_requests,v_used_tokens,v_used_spend
  from public.usage_events where organization_id=p_organization_id
    and created_at>=v_period_start::timestamptz and created_at<v_period_end;

  select count(*),coalesce(sum(projected_tokens),0),coalesce(sum(projected_cost_usd),0)
  into v_reserved_requests,v_reserved_tokens,v_reserved_spend
  from public.usage_reservations where organization_id=p_organization_id
    and period_start=v_period_start and status='reserved';

  v_next_requests:=v_used_requests+v_reserved_requests+1;
  v_next_tokens:=v_used_tokens+v_reserved_tokens+v_tokens;
  v_next_spend:=v_used_spend+v_reserved_spend+coalesce(p_projected_cost_usd,0);

  if v_mode='block' then
    if v_max_requests is not null and v_next_requests>v_max_requests then
      v_block_reason:='The monthly AI request allowance for this plan has been reached. Usage will reset at the next billing period.';
    elsif v_max_tokens is not null and v_next_tokens>v_max_tokens then
      v_block_reason:='This request would exceed the monthly AI token allowance. Shorten the message or wait for the next billing period.';
    elsif v_max_spend is not null and p_projected_cost_usd is null then
      v_block_reason:='A spending cap is active, but this AI model does not have a verified price estimate. Select a model with supported pricing or change the spending policy to warnings only.';
    elsif v_max_spend is not null and v_next_spend>v_max_spend then
      v_block_reason:='The estimated monthly AI spending allowance has been reached. Review usage or wait for the next billing period.';
    end if;
  end if;

  if v_block_reason is not null then
    insert into public.usage_alerts(organization_id,period_start,metric,threshold_percent,current_value,limit_value,message)
    values(p_organization_id,v_period_start,'budget_limit',100,greatest(v_next_requests,v_next_tokens),
      greatest(coalesce(v_max_requests,0),coalesce(v_max_tokens,0)),v_block_reason)
    on conflict(organization_id,period_start,metric,threshold_percent) do nothing;
    return jsonb_build_object('allowed',false,'code','usage_limit_reached','message',v_block_reason,
      'periodStart',v_period_start,'periodEnd',v_period_end,'enforcementMode',v_mode);
  end if;

  insert into public.usage_reservations(organization_id,agent_id,requested_by,period_start,
    projected_tokens,projected_cost_usd,provider,model_name)
  values(p_organization_id,p_agent_id,p_requested_by,v_period_start,v_tokens,p_projected_cost_usd,p_provider,p_model_name)
  returning id into v_reservation_id;

  if coalesce(v_policy.alerts_enabled,true) then
    foreach v_metric in array array['requests','tokens','estimated_spend'] loop
      v_value:=case v_metric when 'requests' then v_next_requests when 'tokens' then v_next_tokens else v_next_spend end;
      v_limit:=case v_metric when 'requests' then v_max_requests when 'tokens' then v_max_tokens else v_max_spend end;
      if v_limit is not null and v_limit>0 then
        foreach v_threshold in array v_thresholds loop
          if v_value>=v_limit*v_threshold/100.0 then
            v_alert_message:=case v_metric when 'requests' then 'Your business has used '||v_threshold||'% of its monthly AI request allowance.'
              when 'tokens' then 'Your business has used '||v_threshold||'% of its monthly AI token allowance.'
              else 'Your business has used '||v_threshold||'% of its estimated monthly AI spending budget.' end;
            insert into public.usage_alerts(organization_id,period_start,metric,threshold_percent,current_value,limit_value,message)
            values(p_organization_id,v_period_start,v_metric,v_threshold,v_value,v_limit,v_alert_message)
            on conflict(organization_id,period_start,metric,threshold_percent) do nothing;
          end if;
        end loop;
      end if;
    end loop;
  end if;

  return jsonb_build_object('allowed',true,'reservationId',v_reservation_id,
    'periodStart',v_period_start,'periodEnd',v_period_end,
    'limits',jsonb_build_object('requests',v_max_requests,'tokens',v_max_tokens,'estimatedSpendUsd',v_max_spend),
    'usage',jsonb_build_object('requests',v_used_requests+v_reserved_requests,'tokens',v_used_tokens+v_reserved_tokens,'estimatedSpendUsd',v_used_spend+v_reserved_spend),
    'enforcementMode',v_mode);
end;
$$;

-- Finalization writes the actual provider usage and reevaluates effective plan + business caps.
create or replace function private.finalize_ai_usage(
  p_reservation_id uuid,p_success boolean,p_input_tokens bigint default 0,p_output_tokens bigint default 0,
  p_estimated_cost_usd numeric default null,p_cost_source text default null,p_error_code text default null,
  p_provider_http_status integer default null
) returns jsonb language plpgsql security definer
set search_path=public,private,pg_temp
as $$
declare
  v_reservation public.usage_reservations%rowtype;
  v_event_id uuid;
  v_total_tokens bigint;
  v_total_requests bigint;
  v_total_spend numeric(18,8);
  v_plan public.plan_usage_allowances%rowtype;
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
  select * into v_reservation from public.usage_reservations where id=p_reservation_id for update;
  if not found then raise exception 'Usage reservation not found'; end if;
  if v_reservation.status<>'reserved' then return jsonb_build_object('status',v_reservation.status,'alreadyFinalized',true); end if;
  perform 1 from public.usage_periods where organization_id=v_reservation.organization_id and period_start=v_reservation.period_start for update;
  v_total_tokens:=greatest(coalesce(p_input_tokens,0),0)+greatest(coalesce(p_output_tokens,0),0);
  insert into public.usage_events(organization_id,agent_id,event_type,quantity,unit,estimated_cost_minor,currency,metadata)
  values(v_reservation.organization_id,v_reservation.agent_id,
    case when p_success then 'agent_message' else 'agent_message_failed' end,
    case when p_success then v_total_tokens else 1 end,
    case when p_success then 'token' else 'request' end,
    case when p_estimated_cost_usd is null then 0 else greatest(0,round(p_estimated_cost_usd*100))::bigint end,
    'USD',jsonb_build_object('provider',v_reservation.provider,'model',v_reservation.model_name,
      'input_tokens',case when p_success then greatest(coalesce(p_input_tokens,0),0) else 0 end,
      'output_tokens',case when p_success then greatest(coalesce(p_output_tokens,0),0) else 0 end,
      'estimated_cost_usd',p_estimated_cost_usd,'cost_source',p_cost_source,
      'pricing_basis',case when p_estimated_cost_usd is null then 'unavailable' else 'standard_paid_tier_estimate' end,
      'error_code',p_error_code,'provider_http_status',p_provider_http_status))
  returning id into v_event_id;
  update public.usage_reservations set status=case when p_success then 'consumed' else 'failed' end,
    actual_tokens=case when p_success then v_total_tokens else 0 end,actual_cost_usd=p_estimated_cost_usd,
    error_code=p_error_code,finalized_at=now() where id=p_reservation_id;

  select * into v_policy from public.organization_usage_policies where organization_id=v_reservation.organization_id;
  select a.* into v_plan from public.plan_usage_allowances a join public.subscriptions s on s.plan_code=a.plan_code
    where s.organization_id=v_reservation.organization_id limit 1;
  v_max_requests:=case when v_plan.max_monthly_ai_requests is null then v_policy.max_monthly_ai_requests
    when v_policy.max_monthly_ai_requests is null then v_plan.max_monthly_ai_requests
    else least(v_plan.max_monthly_ai_requests,v_policy.max_monthly_ai_requests) end;
  v_max_tokens:=case when v_plan.max_monthly_ai_tokens is null then v_policy.max_monthly_ai_tokens
    when v_policy.max_monthly_ai_tokens is null then v_plan.max_monthly_ai_tokens
    else least(v_plan.max_monthly_ai_tokens,v_policy.max_monthly_ai_tokens) end;
  v_max_spend:=case when v_plan.max_monthly_estimated_spend_usd is null then v_policy.max_monthly_estimated_spend_usd
    when v_policy.max_monthly_estimated_spend_usd is null then v_plan.max_monthly_estimated_spend_usd
    else least(v_plan.max_monthly_estimated_spend_usd,v_policy.max_monthly_estimated_spend_usd) end;
  v_thresholds:=coalesce(v_policy.warning_thresholds,v_plan.warning_thresholds,array[50,80,90,100]);

  select count(*) filter(where event_type in ('agent_message','agent_message_failed')),
    coalesce(sum(quantity) filter(where event_type='agent_message' and unit='token'),0),
    coalesce(sum(case when coalesce(metadata->>'estimated_cost_usd','') ~ '^[0-9]+(\.[0-9]+)?$'
      then (metadata->>'estimated_cost_usd')::numeric else 0 end),0)
  into v_total_requests,v_total_tokens,v_total_spend from public.usage_events
  where organization_id=v_reservation.organization_id and created_at>=v_reservation.period_start::timestamptz
    and created_at<(select period_end from public.usage_periods where organization_id=v_reservation.organization_id and period_start=v_reservation.period_start);

  if coalesce(v_policy.alerts_enabled,true) then
    foreach v_metric in array array['requests','tokens','estimated_spend'] loop
      v_value:=case v_metric when 'requests' then v_total_requests when 'tokens' then v_total_tokens else v_total_spend end;
      v_limit:=case v_metric when 'requests' then v_max_requests when 'tokens' then v_max_tokens else v_max_spend end;
      if v_limit is not null and v_limit>0 then
        foreach v_threshold in array v_thresholds loop
          if v_value>=v_limit*v_threshold/100.0 then
            insert into public.usage_alerts(organization_id,period_start,metric,threshold_percent,current_value,limit_value,message)
            values(v_reservation.organization_id,v_reservation.period_start,v_metric,v_threshold,v_value,v_limit,
              case v_metric when 'requests' then 'Your business has used '||v_threshold||'% of its monthly AI request allowance.'
                when 'tokens' then 'Your business has used '||v_threshold||'% of its monthly AI token allowance.'
                else 'Your business has used '||v_threshold||'% of its estimated monthly AI spending budget.' end)
            on conflict do nothing;
          end if;
        end loop;
      end if;
    end loop;
  end if;
  return jsonb_build_object('status',case when p_success then 'consumed' else 'failed' end,'eventId',v_event_id,
    'tokens',v_total_tokens,'requests',v_total_requests,'estimatedSpendUsd',v_total_spend);
end;
$$;

revoke all on function private.reserve_ai_usage(uuid,uuid,uuid,bigint,numeric,text,text) from public,anon,authenticated;
revoke all on function private.finalize_ai_usage(uuid,boolean,bigint,bigint,numeric,text,text,integer) from public,anon,authenticated;
grant execute on function private.reserve_ai_usage(uuid,uuid,uuid,bigint,numeric,text,text) to service_role;
grant execute on function private.finalize_ai_usage(uuid,boolean,bigint,bigint,numeric,text,text,integer) to service_role;

create or replace function public.reserve_ai_usage(
  p_organization_id uuid,p_agent_id uuid,p_requested_by uuid,p_projected_tokens bigint,
  p_projected_cost_usd numeric,p_provider text,p_model_name text
) returns jsonb language sql security definer set search_path=public,private,pg_temp
as $$ select private.reserve_ai_usage($1,$2,$3,$4,$5,$6,$7); $$;
create or replace function public.finalize_ai_usage(
  p_reservation_id uuid,p_success boolean,p_input_tokens bigint default 0,p_output_tokens bigint default 0,
  p_estimated_cost_usd numeric default null,p_cost_source text default null,p_error_code text default null,
  p_provider_http_status integer default null
) returns jsonb language sql security definer set search_path=public,private,pg_temp
as $$ select private.finalize_ai_usage($1,$2,$3,$4,$5,$6,$7,$8); $$;
revoke all on function public.reserve_ai_usage(uuid,uuid,uuid,bigint,numeric,text,text) from public,anon,authenticated;
revoke all on function public.finalize_ai_usage(uuid,boolean,bigint,bigint,numeric,text,text,integer) from public,anon,authenticated;
grant execute on function public.reserve_ai_usage(uuid,uuid,uuid,bigint,numeric,text,text) to service_role;
grant execute on function public.finalize_ai_usage(uuid,boolean,bigint,bigint,numeric,text,text,integer) to service_role;
