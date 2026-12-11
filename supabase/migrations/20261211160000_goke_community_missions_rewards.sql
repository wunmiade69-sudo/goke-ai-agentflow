-- Phase 5: Community Missions & Rewards.
-- Adds a reward catalogue, point redemption ledger workflow, and exact lifetime balance/leaderboard RPCs.
-- All participant-facing writes are service-role only and must be reached through the authenticated Telegram webhook.

create table if not exists public.community_rewards (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  reward_key text not null check (char_length(reward_key) between 3 and 80),
  title text not null check (char_length(title) between 3 and 160),
  description text not null default '',
  points_cost integer not null check (points_cost between 1 and 1000000),
  status text not null default 'draft'
    check (status in ('draft','active','paused','archived')),
  inventory_limit integer check (inventory_limit is null or inventory_limit > 0),
  max_per_member integer not null default 1 check (max_per_member between 1 and 100),
  fulfillment_type text not null default 'manual'
    check (fulfillment_type in ('manual','digital','physical')),
  fulfillment_instructions text not null default '',
  config jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (community_id, reward_key),
  unique (id, organization_id),
  unique (id, community_id, organization_id),
  constraint community_rewards_community_org_fk
    foreign key (community_id, organization_id) references public.community_spaces(id, organization_id) on delete cascade
);

create unique index if not exists community_members_id_community_uidx
  on public.community_members(id, community_id);

create table if not exists public.community_reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  reward_id uuid not null references public.community_rewards(id) on delete restrict,
  member_id uuid not null references public.community_members(id) on delete cascade,
  points_cost integer not null check (points_cost > 0),
  status text not null default 'pending_review'
    check (status in ('pending_review','approved','rejected','fulfilled','cancelled')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  request_note text not null default '',
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, idempotency_key),
  unique (id, organization_id),
  constraint community_reward_redemptions_reward_org_fk
    foreign key (reward_id, organization_id) references public.community_rewards(id, organization_id) on delete restrict,
  constraint community_reward_redemptions_member_org_fk
    foreign key (member_id, organization_id) references public.community_members(id, organization_id) on delete cascade,
  constraint community_reward_redemptions_community_org_fk
    foreign key (community_id, organization_id) references public.community_spaces(id, organization_id) on delete cascade,
  constraint community_reward_redemptions_reward_community_org_fk
    foreign key (reward_id, community_id, organization_id) references public.community_rewards(id, community_id, organization_id) on delete restrict,
  constraint community_reward_redemptions_member_community_fk
    foreign key (member_id, community_id) references public.community_members(id, community_id) on delete cascade
);

create index if not exists community_rewards_community_status_idx
  on public.community_rewards(community_id, status, created_at desc);
create index if not exists community_reward_redemptions_org_status_idx
  on public.community_reward_redemptions(organization_id, status, created_at desc);
create index if not exists community_reward_redemptions_member_idx
  on public.community_reward_redemptions(member_id, created_at desc);

alter table public.community_rewards enable row level security;
alter table public.community_reward_redemptions enable row level security;

create policy community_rewards_select_admin on public.community_rewards
  for select to authenticated
  using (private.has_org_role(organization_id, array['owner','admin']));
create policy community_rewards_insert_admin on public.community_rewards
  for insert to authenticated
  with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_rewards_update_admin on public.community_rewards
  for update to authenticated
  using (private.has_org_role(organization_id, array['owner','admin']))
  with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_rewards_delete_admin on public.community_rewards
  for delete to authenticated
  using (private.has_org_role(organization_id, array['owner','admin']));

create policy community_reward_redemptions_select_admin on public.community_reward_redemptions
  for select to authenticated
  using (private.has_org_role(organization_id, array['owner','admin']));

revoke all on public.community_rewards, public.community_reward_redemptions from anon, authenticated;
grant select, insert, update, delete on public.community_rewards to authenticated;
grant select on public.community_reward_redemptions to authenticated;
grant all on public.community_rewards, public.community_reward_redemptions to service_role;

create trigger community_rewards_updated_at before update on public.community_rewards
  for each row execute function private.set_updated_at();
create trigger community_reward_redemptions_updated_at before update on public.community_reward_redemptions
  for each row execute function private.set_updated_at();

-- A Telegram user's private chat is not the same as a group chat. Persist the
-- community selected by the official deep-link so private /tasks, /points and
-- /rewards commands remain unambiguous when a bot manages multiple communities.
create unique index if not exists community_spaces_id_channel_uidx
  on public.community_spaces(id, channel_id);

create table if not exists public.community_telegram_member_context (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  telegram_user_id text not null check (char_length(telegram_user_id) between 1 and 40),
  selected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (channel_id, telegram_user_id),
  constraint community_tg_context_channel_org_fk
    foreign key (channel_id, organization_id) references public.channels(id, organization_id) on delete cascade,
  constraint community_tg_context_community_org_fk
    foreign key (community_id, organization_id) references public.community_spaces(id, organization_id) on delete cascade,
  constraint community_tg_context_channel_community_fk
    foreign key (community_id, channel_id) references public.community_spaces(id, channel_id) on delete cascade
);
create index if not exists community_tg_context_community_idx
  on public.community_telegram_member_context(community_id, selected_at desc);
alter table public.community_telegram_member_context enable row level security;
create policy community_tg_context_select_admin on public.community_telegram_member_context
  for select to authenticated using (private.has_org_role(organization_id, array['owner','admin']));
revoke all on public.community_telegram_member_context from anon, authenticated;
grant select on public.community_telegram_member_context to authenticated;
grant all on public.community_telegram_member_context to service_role;
create trigger community_tg_context_updated_at before update on public.community_telegram_member_context
  for each row execute function private.set_updated_at();

-- Lock the member and reward rows so concurrent redeems cannot overspend a wallet,
-- exceed inventory, or bypass per-member limits. The points debit and request are atomic.
create or replace function public.agentflow_redeem_community_reward(
  p_organization_id uuid,
  p_community_id uuid,
  p_reward_id uuid,
  p_member_id uuid,
  p_idempotency_key text,
  p_request_note text default ''
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_reward public.community_rewards%rowtype;
  v_member public.community_members%rowtype;
  v_existing public.community_reward_redemptions%rowtype;
  v_balance bigint := 0;
  v_member_claims bigint := 0;
  v_total_claims bigint := 0;
  v_rewards_enabled boolean := false;
  v_community_available boolean := false;
  v_redemption_id uuid;
begin
  if p_organization_id is null or p_community_id is null or p_reward_id is null or p_member_id is null
     or length(coalesce(p_idempotency_key,'')) < 8 or length(p_idempotency_key) > 200 then
    return jsonb_build_object('ok',false,'error','invalid_request');
  end if;

  perform pg_advisory_xact_lock(hashtext(p_organization_id::text || ':' || p_idempotency_key));

  select * into v_existing
  from public.community_reward_redemptions
  where organization_id=p_organization_id and idempotency_key=p_idempotency_key;
  if found then
    if v_existing.community_id <> p_community_id or v_existing.member_id <> p_member_id or v_existing.reward_id <> p_reward_id then
      return jsonb_build_object('ok',false,'error','invalid_request');
    end if;
    select coalesce(sum(points),0) into v_balance
    from public.community_points_ledger
    where organization_id=p_organization_id and community_id=v_existing.community_id and member_id=v_existing.member_id;
    return jsonb_build_object(
      'ok',true,'duplicate',true,'redemptionId',v_existing.id,'status',v_existing.status,
      'pointsSpent',v_existing.points_cost,'balanceAfter',v_balance
    );
  end if;

  select exists (
    select 1
    from public.community_spaces s
    join public.channels c on c.id=s.channel_id and c.organization_id=s.organization_id
    where s.id=p_community_id and s.organization_id=p_organization_id
      and s.status='active' and c.status='connected' and c.channel_type='telegram'
  ) into v_community_available;
  if not v_community_available then
    return jsonb_build_object('ok',false,'error','community_unavailable');
  end if;

  select * into v_member from public.community_members
  where id=p_member_id and organization_id=p_organization_id and community_id=p_community_id
  for update;
  if not found then return jsonb_build_object('ok',false,'error','member_not_found'); end if;

  select coalesce(bool_or(enabled and award_points),false) into v_rewards_enabled
  from public.community_channel_policies
  where organization_id=p_organization_id and community_id=p_community_id;
  if not v_rewards_enabled then
    return jsonb_build_object('ok',false,'error','rewards_disabled');
  end if;

  select * into v_reward from public.community_rewards
  where id=p_reward_id and organization_id=p_organization_id and community_id=p_community_id
  for update;
  if not found or v_reward.status <> 'active' then
    return jsonb_build_object('ok',false,'error','reward_unavailable');
  end if;

  select coalesce(sum(points),0) into v_balance
  from public.community_points_ledger
  where organization_id=p_organization_id and community_id=p_community_id and member_id=p_member_id;

  if v_balance < v_reward.points_cost then
    return jsonb_build_object('ok',false,'error','insufficient_points','balance',v_balance,'pointsRequired',v_reward.points_cost);
  end if;

  select count(*) into v_member_claims
  from public.community_reward_redemptions
  where reward_id=p_reward_id and member_id=p_member_id
    and status in ('pending_review','approved','fulfilled');
  if v_member_claims >= v_reward.max_per_member then
    return jsonb_build_object('ok',false,'error','member_limit_reached','balance',v_balance);
  end if;

  select count(*) into v_total_claims
  from public.community_reward_redemptions
  where reward_id=p_reward_id and status in ('pending_review','approved','fulfilled');
  if v_reward.inventory_limit is not null and v_total_claims >= v_reward.inventory_limit then
    return jsonb_build_object('ok',false,'error','out_of_stock','balance',v_balance);
  end if;

  insert into public.community_reward_redemptions(
    organization_id,community_id,reward_id,member_id,points_cost,status,idempotency_key,request_note
  ) values (
    p_organization_id,p_community_id,p_reward_id,p_member_id,v_reward.points_cost,
    'pending_review',p_idempotency_key,left(coalesce(p_request_note,''),500)
  ) returning id into v_redemption_id;

  insert into public.community_points_ledger(
    organization_id,community_id,member_id,points,reason,idempotency_key
  ) values (
    p_organization_id,p_community_id,p_member_id,-v_reward.points_cost,
    'Reward redemption: ' || left(v_reward.title,180),
    'reward-redemption:' || v_redemption_id::text
  );

  return jsonb_build_object(
    'ok',true,'duplicate',false,'redemptionId',v_redemption_id,'status','pending_review',
    'pointsSpent',v_reward.points_cost,'balanceAfter',v_balance-v_reward.points_cost
  );
end;
$$;

-- Rejections refund points exactly once. Approval reserves no extra points; fulfillment
-- records delivery after the administrator confirms the reward was supplied.
create or replace function public.agentflow_review_community_reward_redemption(
  p_organization_id uuid,
  p_redemption_id uuid,
  p_decision text,
  p_reviewer_id uuid,
  p_review_note text default null
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_redemption public.community_reward_redemptions%rowtype;
  v_refund_inserted integer := 0;
  v_balance bigint := 0;
begin
  if p_decision not in ('approve','reject','fulfill') then
    return jsonb_build_object('ok',false,'error','invalid_decision');
  end if;

  select * into v_redemption
  from public.community_reward_redemptions
  where id=p_redemption_id and organization_id=p_organization_id
  for update;
  if not found then return jsonb_build_object('ok',false,'error','redemption_not_found'); end if;

  if p_decision='approve' then
    if v_redemption.status <> 'pending_review' then
      return jsonb_build_object('ok',false,'error','redemption_already_reviewed','status',v_redemption.status);
    end if;
    update public.community_reward_redemptions
      set status='approved',reviewed_by=p_reviewer_id,reviewed_at=now(),
          review_note=nullif(left(coalesce(p_review_note,''),500),'')
      where id=p_redemption_id and organization_id=p_organization_id;
  elsif p_decision='fulfill' then
    if v_redemption.status <> 'approved' then
      return jsonb_build_object('ok',false,'error','redemption_not_approved','status',v_redemption.status);
    end if;
    update public.community_reward_redemptions
      set status='fulfilled',fulfilled_at=now(),
          review_note=coalesce(nullif(left(coalesce(p_review_note,''),500),''),review_note)
      where id=p_redemption_id and organization_id=p_organization_id;
  else
    if v_redemption.status not in ('pending_review','approved') then
      return jsonb_build_object('ok',false,'error','redemption_already_reviewed','status',v_redemption.status);
    end if;
    update public.community_reward_redemptions
      set status='rejected',reviewed_by=p_reviewer_id,reviewed_at=now(),
          review_note=nullif(left(coalesce(p_review_note,'Redemption rejected.'),500),'')
      where id=p_redemption_id and organization_id=p_organization_id;

    insert into public.community_points_ledger(
      organization_id,community_id,member_id,points,reason,idempotency_key,awarded_by
    ) values (
      v_redemption.organization_id,v_redemption.community_id,v_redemption.member_id,
      v_redemption.points_cost,'Refund: reward redemption rejected',
      'reward-refund:' || v_redemption.id::text,p_reviewer_id
    ) on conflict (organization_id,idempotency_key) do nothing;
    get diagnostics v_refund_inserted = row_count;
  end if;

  select coalesce(sum(points),0) into v_balance
  from public.community_points_ledger
  where organization_id=v_redemption.organization_id
    and community_id=v_redemption.community_id and member_id=v_redemption.member_id;

  return jsonb_build_object(
    'ok',true,'redemptionId',v_redemption.id,'status',
    case when p_decision='approve' then 'approved' when p_decision='fulfill' then 'fulfilled' else 'rejected' end,
    'pointsRefunded',case when v_refund_inserted>0 then v_redemption.points_cost else 0 end,
    'balanceAfter',v_balance
  );
end;
$$;

create or replace function public.agentflow_community_points_balance(
  p_organization_id uuid,p_community_id uuid,p_member_id uuid
) returns bigint
language sql stable security invoker
set search_path = public, pg_temp
as $$
  select coalesce(sum(points),0)::bigint
  from public.community_points_ledger
  where organization_id=p_organization_id and community_id=p_community_id and member_id=p_member_id;
$$;

create or replace function public.agentflow_community_leaderboard(
  p_organization_id uuid,p_community_id uuid,p_limit integer default 10
) returns table(member_id uuid,display_name text,username text,total_points bigint)
language sql stable security invoker
set search_path = public, pg_temp
as $$
  select m.id,m.display_name,m.username,sum(l.points)::bigint as total_points
  from public.community_points_ledger l
  join public.community_members m on m.id=l.member_id
    and m.organization_id=l.organization_id and m.community_id=l.community_id
  where l.organization_id=p_organization_id and l.community_id=p_community_id
  group by m.id,m.display_name,m.username
  having sum(l.points) > 0
  order by sum(l.points) desc, max(l.created_at) asc
  limit greatest(1,least(coalesce(p_limit,10),50));
$$;

revoke all on function public.agentflow_redeem_community_reward(uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.agentflow_review_community_reward_redemption(uuid,uuid,text,uuid,text) from public,anon,authenticated;
revoke all on function public.agentflow_community_points_balance(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.agentflow_community_leaderboard(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.agentflow_redeem_community_reward(uuid,uuid,uuid,uuid,text,text) to service_role;
grant execute on function public.agentflow_review_community_reward_redemption(uuid,uuid,text,uuid,text) to service_role;
grant execute on function public.agentflow_community_points_balance(uuid,uuid,uuid) to service_role;
grant execute on function public.agentflow_community_leaderboard(uuid,uuid,integer) to service_role;
