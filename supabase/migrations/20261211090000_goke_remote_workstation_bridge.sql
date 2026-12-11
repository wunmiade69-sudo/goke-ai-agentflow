-- Goke remote workstation bridge.
-- Device credentials and command/event payloads are only accessible through
-- the service-role Edge Function. Browser clients receive owner/admin SELECT only.

create table if not exists public.developer_remote_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.developer_remote_devices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  device_name text not null,
  token_hash text not null unique,
  token_prefix text not null,
  status text not null default 'active' check (status in ('active','revoked','expired')),
  expires_at timestamptz not null default (now() + interval '30 days'),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  rate_window_started_at timestamptz not null default now(),
  rate_request_count integer not null default 0 check (rate_request_count >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.developer_remote_commands (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  device_id uuid not null references public.developer_remote_devices(id) on delete cascade,
  command_type text not null check (command_type in (
    'session.create','session.prompt','session.interrupt','permission.reply'
  )),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','claimed','completed','failed','cancelled','expired')),
  requested_by uuid not null references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 minutes'),
  claimed_at timestamptz,
  completed_at timestamptz,
  result jsonb not null default '{}'::jsonb
);

create table if not exists public.developer_remote_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  device_id uuid not null references public.developer_remote_devices(id) on delete cascade,
  event_key text not null,
  session_id text,
  event_type text not null,
  summary text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(device_id,event_key)
);

create table if not exists public.developer_remote_snapshots (
  device_id uuid primary key references public.developer_remote_devices(id) on delete cascade,
  organization_id uuid not null,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  workspace_label text not null default 'OpenCode workspace',
  sessions jsonb not null default '[]'::jsonb,
  pending_permissions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists developer_remote_pair_codes_lookup_idx
  on public.developer_remote_pairing_codes(code_hash,expires_at)
  where consumed_at is null;
create index if not exists developer_remote_devices_project_idx
  on public.developer_remote_devices(organization_id,project_id,status,created_at desc);
create index if not exists developer_remote_commands_poll_idx
  on public.developer_remote_commands(device_id,status,requested_at)
  where status = 'queued';
create index if not exists developer_remote_events_feed_idx
  on public.developer_remote_events(project_id,device_id,created_at desc);
create index if not exists developer_remote_events_session_idx
  on public.developer_remote_events(device_id,session_id,created_at desc);

alter table public.developer_remote_pairing_codes enable row level security;
alter table public.developer_remote_devices enable row level security;
alter table public.developer_remote_commands enable row level security;
alter table public.developer_remote_events enable row level security;
alter table public.developer_remote_snapshots enable row level security;

drop policy if exists developer_remote_devices_select_admin on public.developer_remote_devices;
create policy developer_remote_devices_select_admin on public.developer_remote_devices
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin']));

drop policy if exists developer_remote_commands_select_admin on public.developer_remote_commands;
create policy developer_remote_commands_select_admin on public.developer_remote_commands
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin']));

drop policy if exists developer_remote_events_select_admin on public.developer_remote_events;
create policy developer_remote_events_select_admin on public.developer_remote_events
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin']));

drop policy if exists developer_remote_snapshots_select_admin on public.developer_remote_snapshots;
create policy developer_remote_snapshots_select_admin on public.developer_remote_snapshots
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin']));

-- Pairing codes have no direct browser SELECT policy. Only the server can consume them.
-- None of the remote tables allow direct browser writes.

create or replace function public.agentflow_consume_remote_device_request(
  p_device_id uuid,
  p_limit integer default 120
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  affected integer;
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'p_limit must be between 1 and 500';
  end if;

  update public.developer_remote_devices
  set
    rate_request_count = case
      when rate_window_started_at <= now() - interval '1 minute' then 1
      else rate_request_count + 1
    end,
    rate_window_started_at = case
      when rate_window_started_at <= now() - interval '1 minute' then now()
      else rate_window_started_at
    end
  where id = p_device_id
    and status = 'active'
    and revoked_at is null
    and expires_at > now()
    and (
      rate_window_started_at <= now() - interval '1 minute'
      or rate_request_count < p_limit
    );

  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;

create or replace function public.agentflow_claim_remote_commands(
  p_device_id uuid,
  p_limit integer default 10
)
returns setof public.developer_remote_commands
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 20 then
    raise exception 'p_limit must be between 1 and 20';
  end if;

  return query
  with candidates as (
    select id
    from public.developer_remote_commands
    where device_id = p_device_id
      and status = 'queued'
      and expires_at > now()
    order by requested_at asc
    for update skip locked
    limit p_limit
  )
  update public.developer_remote_commands command
  set status = 'claimed', claimed_at = now()
  from candidates
  where command.id = candidates.id
  returning command.*;
end;
$$;

revoke all on function public.agentflow_consume_remote_device_request(uuid,integer) from public,anon,authenticated;
revoke all on function public.agentflow_claim_remote_commands(uuid,integer) from public,anon,authenticated;
grant execute on function public.agentflow_consume_remote_device_request(uuid,integer) to service_role;
grant execute on function public.agentflow_claim_remote_commands(uuid,integer) to service_role;


-- Explicitly deny all direct client access to unconsumed pairing codes.
drop policy if exists developer_remote_pair_codes_no_client_access on public.developer_remote_pairing_codes;
create policy developer_remote_pair_codes_no_client_access on public.developer_remote_pairing_codes
for all to anon, authenticated
using (false)
with check (false);
