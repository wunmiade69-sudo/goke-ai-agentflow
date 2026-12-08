-- AgentFlow multi-tenant foundation. Applied to project wfspgiuhyiopuduylrpf on 2026-12-08.
create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  status text not null default 'active' check (status in ('invited','active','suspended')),
  created_at timestamptz not null default now(),
  unique (organization_id,user_id)
);
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  description text not null default '',
  agent_type text not null default 'customer_support' check (agent_type in ('customer_support','sales','operations','custom')),
  status text not null default 'draft' check (status in ('draft','active','paused','archived')),
  autonomy_level text not null default 'balanced' check (autonomy_level in ('guarded','balanced','high')),
  model_provider text not null default 'openai' check (model_provider in ('openai','anthropic','google','custom')),
  model_name text not null default 'gpt-4.1-mini',
  system_prompt text not null default 'You are a helpful business assistant. Follow the business instructions and never claim an action was completed unless it was confirmed.',
  welcome_message text not null default 'Hello! How can I help you today?',
  settings jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.agent_tools (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  tool_key text not null,
  enabled boolean not null default false,
  approval_required boolean not null default true,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agent_id,tool_key)
);
create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid references public.agents(id) on delete cascade,
  source_type text not null check (source_type in ('text','url','file','faq')),
  title text not null,
  content text not null default '',
  source_url text,
  status text not null default 'ready' check (status in ('processing','ready','failed','archived')),
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  channel_type text not null check (channel_type in ('website','telegram','whatsapp')),
  display_name text not null,
  status text not null default 'draft' check (status in ('draft','connected','paused','error')),
  public_identifier text,
  webhook_secret_hash text,
  settings jsonb not null default '{}'::jsonb,
  connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  external_customer_id text,
  full_name text,
  email text,
  phone text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists customers_org_external_idx on public.customers(organization_id,external_customer_id) where external_customer_id is not null;
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  channel_id uuid references public.channels(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  external_conversation_id text,
  status text not null default 'open' check (status in ('open','waiting','resolved','closed')),
  subject text,
  metadata jsonb not null default '{}'::jsonb,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_org_updated_idx on public.conversations(organization_id,updated_at desc);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  direction text not null check (direction in ('inbound','outbound','internal')),
  role text not null check (role in ('user','assistant','system','tool')),
  content text not null,
  provider text,
  model_name text,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  delivery_status text not null default 'logged' check (delivery_status in ('queued','sent','delivered','failed','logged')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id,created_at asc);
create table if not exists public.tool_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  tool_key text not null,
  action_summary text not null,
  action_payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected','expired','executed','failed')),
  requested_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  expires_at timestamptz,
  execution_result jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_code text not null default 'starter' check (plan_code in ('starter','growth','business','enterprise')),
  billing_interval text not null default 'monthly' check (billing_interval in ('monthly','yearly')),
  status text not null default 'trial' check (status in ('trial','active','past_due','cancelled','suspended')),
  currency text not null default 'NGN' check (currency in ('NGN','USD')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  provider text check (provider in ('flutterwave','stripe','manual')),
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.usage_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid references public.agents(id) on delete set null,
  event_type text not null,
  quantity numeric(18,6) not null default 1 check (quantity >= 0),
  unit text not null default 'event',
  estimated_cost_minor bigint not null default 0 check (estimated_cost_minor >= 0),
  currency text not null default 'USD' check (currency in ('NGN','USD')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists usage_events_org_created_idx on public.usage_events(organization_id,created_at desc);
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  provider text not null check (provider in ('flutterwave','stripe','manual')),
  provider_reference text not null unique,
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null check (currency in ('NGN','USD')),
  status text not null default 'pending' check (status in ('pending','successful','failed','refunded')),
  verified_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_created_idx on public.audit_logs(organization_id,created_at desc);

create or replace function private.is_org_member(target_org uuid) returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists(select 1 from public.organization_members m where m.organization_id=target_org and m.user_id=(select auth.uid()) and m.status='active');
$$;
create or replace function private.has_org_role(target_org uuid, allowed_roles text[]) returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists(select 1 from public.organization_members m where m.organization_id=target_org and m.user_id=(select auth.uid()) and m.status='active' and m.role=any(allowed_roles));
$$;
create or replace function private.set_updated_at() returns trigger
language plpgsql set search_path = public as $$ begin new.updated_at=now(); return new; end; $$;
create or replace function private.add_org_creator_as_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.organization_members(organization_id,user_id,role,status) values(new.id,new.created_by,'owner','active') on conflict(organization_id,user_id) do nothing;
  insert into public.subscriptions(organization_id,plan_code,status,currency) values(new.id,'starter','trial','NGN') on conflict(organization_id) do nothing;
  return new;
end; $$;
create or replace function private.handle_new_user_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name')) on conflict(id) do nothing;
  return new;
end; $$;
revoke all on function private.is_org_member(uuid) from public,anon;
revoke all on function private.has_org_role(uuid,text[]) from public,anon;
grant execute on function private.is_org_member(uuid) to authenticated;
grant execute on function private.has_org_role(uuid,text[]) to authenticated;
revoke all on function private.set_updated_at() from public,anon,authenticated;
revoke all on function private.add_org_creator_as_owner() from public,anon,authenticated;
revoke all on function private.handle_new_user_profile() from public,anon,authenticated;
create or replace trigger organizations_add_owner after insert on public.organizations for each row execute function private.add_org_creator_as_owner();
create or replace trigger on_auth_user_created_profile after insert on auth.users for each row execute function private.handle_new_user_profile();

do $$ declare t text; begin
  foreach t in array array['profiles','organizations','organization_members','agents','agent_tools','knowledge_sources','channels','customers','conversations','messages','tool_approvals','subscriptions','usage_events','payments','audit_logs'] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

create policy profiles_select_self on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy profiles_insert_self on public.profiles for insert to authenticated with check(id=(select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy organizations_select_member on public.organizations for select to authenticated using(private.is_org_member(id));
create policy organizations_insert_creator on public.organizations for insert to authenticated with check(created_by=(select auth.uid()));
create policy organizations_update_admin on public.organizations for update to authenticated using(private.has_org_role(id,array['owner','admin'])) with check(private.has_org_role(id,array['owner','admin']));
create policy memberships_select_org on public.organization_members for select to authenticated using(user_id=(select auth.uid()) or private.has_org_role(organization_id,array['owner','admin']));
create policy agents_select_member on public.agents for select to authenticated using(private.is_org_member(organization_id));
create policy agents_insert_admin on public.agents for insert to authenticated with check(private.has_org_role(organization_id,array['owner','admin']) and (created_by is null or created_by=(select auth.uid())));
create policy agents_update_admin on public.agents for update to authenticated using(private.has_org_role(organization_id,array['owner','admin'])) with check(private.has_org_role(organization_id,array['owner','admin']));
create policy agents_delete_owner on public.agents for delete to authenticated using(private.has_org_role(organization_id,array['owner']));
create policy agent_tools_select_member on public.agent_tools for select to authenticated using(private.is_org_member(organization_id));
create policy agent_tools_insert_admin on public.agent_tools for insert to authenticated with check(private.has_org_role(organization_id,array['owner','admin']));
create policy agent_tools_update_admin on public.agent_tools for update to authenticated using(private.has_org_role(organization_id,array['owner','admin'])) with check(private.has_org_role(organization_id,array['owner','admin']));
create policy agent_tools_delete_admin on public.agent_tools for delete to authenticated using(private.has_org_role(organization_id,array['owner','admin']));
create policy knowledge_select_member on public.knowledge_sources for select to authenticated using(private.is_org_member(organization_id));
create policy knowledge_insert_admin on public.knowledge_sources for insert to authenticated with check(private.has_org_role(organization_id,array['owner','admin']));
create policy knowledge_update_admin on public.knowledge_sources for update to authenticated using(private.has_org_role(organization_id,array['owner','admin'])) with check(private.has_org_role(organization_id,array['owner','admin']));
create policy knowledge_delete_admin on public.knowledge_sources for delete to authenticated using(private.has_org_role(organization_id,array['owner','admin']));
create policy channels_select_member on public.channels for select to authenticated using(private.is_org_member(organization_id));
create policy channels_insert_admin on public.channels for insert to authenticated with check(private.has_org_role(organization_id,array['owner','admin']));
create policy channels_update_admin on public.channels for update to authenticated using(private.has_org_role(organization_id,array['owner','admin'])) with check(private.has_org_role(organization_id,array['owner','admin']));
create policy channels_delete_admin on public.channels for delete to authenticated using(private.has_org_role(organization_id,array['owner','admin']));
create policy customers_select_member on public.customers for select to authenticated using(private.is_org_member(organization_id));
create policy customers_insert_admin on public.customers for insert to authenticated with check(private.has_org_role(organization_id,array['owner','admin']));
create policy customers_update_admin on public.customers for update to authenticated using(private.has_org_role(organization_id,array['owner','admin'])) with check(private.has_org_role(organization_id,array['owner','admin']));
create policy customers_delete_admin on public.customers for delete to authenticated using(private.has_org_role(organization_id,array['owner','admin']));
create policy conversations_select_member on public.conversations for select to authenticated using(private.is_org_member(organization_id));
create policy conversations_update_member on public.conversations for update to authenticated using(private.is_org_member(organization_id)) with check(private.is_org_member(organization_id));
create policy messages_select_member on public.messages for select to authenticated using(private.is_org_member(organization_id));
create policy approvals_select_member on public.tool_approvals for select to authenticated using(private.is_org_member(organization_id));
create policy approvals_insert_member on public.tool_approvals for insert to authenticated with check(private.is_org_member(organization_id) and (requested_by is null or requested_by=(select auth.uid())));
create policy approvals_update_admin on public.tool_approvals for update to authenticated using(private.has_org_role(organization_id,array['owner','admin'])) with check(private.has_org_role(organization_id,array['owner','admin']));
create policy subscriptions_select_admin on public.subscriptions for select to authenticated using(private.has_org_role(organization_id,array['owner','admin']));
create policy usage_select_admin on public.usage_events for select to authenticated using(private.has_org_role(organization_id,array['owner','admin']));
create policy payments_select_admin on public.payments for select to authenticated using(private.has_org_role(organization_id,array['owner','admin']));
create policy audit_select_admin on public.audit_logs for select to authenticated using(private.has_org_role(organization_id,array['owner','admin']));

create trigger profiles_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger organizations_updated_at before update on public.organizations for each row execute function private.set_updated_at();
create trigger agents_updated_at before update on public.agents for each row execute function private.set_updated_at();
create trigger agent_tools_updated_at before update on public.agent_tools for each row execute function private.set_updated_at();
create trigger knowledge_sources_updated_at before update on public.knowledge_sources for each row execute function private.set_updated_at();
create trigger channels_updated_at before update on public.channels for each row execute function private.set_updated_at();
create trigger customers_updated_at before update on public.customers for each row execute function private.set_updated_at();
create trigger conversations_updated_at before update on public.conversations for each row execute function private.set_updated_at();
create trigger subscriptions_updated_at before update on public.subscriptions for each row execute function private.set_updated_at();
