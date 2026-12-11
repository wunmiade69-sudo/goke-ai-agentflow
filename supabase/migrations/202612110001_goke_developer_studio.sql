-- Goke AI AgentFlow Developer Studio
-- Project-scoped coordination records for OpenCode, Codex, Claude Code and other MCP clients.
create table if not exists public.developer_projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 2 and 140),
  repository_url text not null check (repository_url ~ '^https://(github.com|gitlab.com|bitbucket.org)/[^/]+/[^/]+'),
  default_branch text not null default 'main',
  brief text not null,
  instructions text not null default '',
  status text not null default 'planning'
    check (status in ('planning','ready','building','blocked','awaiting_review','budget_paused','completed','archived')),
  budget_limit_usd numeric(12,4) not null default 25 check (budget_limit_usd > 0),
  goke_spend_usd numeric(12,6) not null default 0 check (goke_spend_usd >= 0),
  reported_external_spend_usd numeric(12,6) not null default 0 check (reported_external_spend_usd >= 0),
  auto_accept_safe_results boolean not null default true,
  require_human_merge boolean not null default true,
  enabled_skills text[] not null default ARRAY['project-planning','web-research','supabase-engineering','vercel-deployments','cloudflare-engineering','testing-qa','security-review','website-audit','api-integrations','cost-management','browser-automation','github-workflows'],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.developer_tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  phase integer not null default 1 check (phase between 1 and 100),
  title text not null check (char_length(title) between 2 and 180),
  description text not null default '',
  acceptance_criteria jsonb not null default '[]'::jsonb,
  dependency_task_ids uuid[] not null default '{}',
  priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  status text not null default 'ready'
    check (status in ('backlog','ready','in_progress','blocked','review_pending','accepted','needs_human_review','rejected')),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  assigned_agent text,
  agent_session_id text,
  branch_name text,
  commit_sha text,
  pull_request_url text,
  tests_passed boolean,
  test_summary text,
  changed_files text[] not null default '{}',
  risk_flags text[] not null default '{}',
  result_summary text,
  reported_external_cost_usd numeric(12,6) not null default 0 check (reported_external_cost_usd >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.developer_project_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  task_id uuid references public.developer_tasks(id) on delete set null,
  actor_type text not null check (actor_type in ('user','goke','coding_agent','system')),
  actor_label text not null default '',
  event_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.developer_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  task_id uuid references public.developer_tasks(id) on delete set null,
  approval_type text not null check (approval_type in ('plan_change','risky_code','budget_overrun','production_release','manual_review')),
  title text not null,
  summary text not null,
  payload jsonb not null default '{}'::jsonb,
  risk_level text not null default 'medium' check (risk_level in ('low','medium','high','critical')),
  status text not null default 'pending' check (status in ('pending','approved','rejected','changes_requested')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  decision_notes text
);

-- Store only a SHA-256 digest. The raw connector token is shown once at creation and is never persisted.
create table if not exists public.developer_project_integrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  integration_key text not null,
  display_name text not null,
  integration_type text not null check (integration_type in ('mcp','plugin','skill_source')),
  endpoint_url text,
  auth_mode text not null default 'oauth' check (auth_mode in ('oauth','project_token','local_env','none')),
  status text not null default 'configured' check (status in ('configured','connected','needs_auth','disabled','error')),
  scopes text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id, integration_key)
);

create table if not exists public.developer_agent_tokens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.developer_projects(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  label text not null default 'Coding agent',
  provider text not null check (provider in ('opencode','codex','claude_code','other')),
  token_prefix text not null,
  token_hash text not null unique,
  scopes jsonb not null default '["project:read","tasks:write","events:write"]'::jsonb,
  last_used_at timestamptz,
  expires_at timestamptz not null default (now() + interval '90 days'),
  rate_window_started_at timestamptz not null default now(),
  rate_request_count integer not null default 0 check (rate_request_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists developer_projects_org_created_idx on public.developer_projects(organization_id, created_at desc);
create index if not exists developer_tasks_project_status_idx on public.developer_tasks(project_id, status, phase, created_at);
create index if not exists developer_events_project_created_idx on public.developer_project_events(project_id, created_at desc);
create index if not exists developer_approvals_project_status_idx on public.developer_approvals(project_id, status, requested_at desc);
create index if not exists developer_tokens_project_active_idx on public.developer_agent_tokens(project_id, revoked_at);

alter table public.developer_projects enable row level security;
alter table public.developer_tasks enable row level security;
alter table public.developer_project_events enable row level security;
alter table public.developer_approvals enable row level security;
alter table public.developer_agent_tokens enable row level security;
alter table public.developer_project_integrations enable row level security;

drop policy if exists developer_projects_select_member on public.developer_projects;
create policy developer_projects_select_member on public.developer_projects
for select to authenticated using (private.is_org_member(organization_id));
drop policy if exists developer_projects_insert_admin on public.developer_projects;
create policy developer_projects_insert_admin on public.developer_projects
for insert to authenticated with check (private.has_org_role(organization_id, array['owner','admin']) and (created_by is null or created_by = auth.uid()));
drop policy if exists developer_projects_update_admin on public.developer_projects;
create policy developer_projects_update_admin on public.developer_projects
for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
with check (private.has_org_role(organization_id, array['owner','admin']));
drop policy if exists developer_projects_delete_admin on public.developer_projects;
create policy developer_projects_delete_admin on public.developer_projects
for delete to authenticated using (private.has_org_role(organization_id, array['owner','admin']));

drop policy if exists developer_tasks_select_member on public.developer_tasks;
create policy developer_tasks_select_member on public.developer_tasks
for select to authenticated using (private.is_org_member(organization_id));
drop policy if exists developer_tasks_insert_admin on public.developer_tasks;
create policy developer_tasks_insert_admin on public.developer_tasks
for insert to authenticated with check (private.has_org_role(organization_id, array['owner','admin']));
drop policy if exists developer_tasks_update_admin on public.developer_tasks;
create policy developer_tasks_update_admin on public.developer_tasks
for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
with check (private.has_org_role(organization_id, array['owner','admin']));
drop policy if exists developer_tasks_delete_admin on public.developer_tasks;
create policy developer_tasks_delete_admin on public.developer_tasks
for delete to authenticated using (private.has_org_role(organization_id, array['owner','admin']));

drop policy if exists developer_integrations_select_member on public.developer_project_integrations;
create policy developer_integrations_select_member on public.developer_project_integrations
for select to authenticated using (private.is_org_member(organization_id));
drop policy if exists developer_integrations_manage_admin on public.developer_project_integrations;
create policy developer_integrations_manage_admin on public.developer_project_integrations
for all to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
with check (private.has_org_role(organization_id, array['owner','admin']));

drop policy if exists developer_events_select_member on public.developer_project_events;
create policy developer_events_select_member on public.developer_project_events
for select to authenticated using (private.is_org_member(organization_id));

drop policy if exists developer_approvals_select_member on public.developer_approvals;
create policy developer_approvals_select_member on public.developer_approvals
for select to authenticated using (private.is_org_member(organization_id));
drop policy if exists developer_approvals_update_admin on public.developer_approvals;
create policy developer_approvals_update_admin on public.developer_approvals
for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
with check (private.has_org_role(organization_id, array['owner','admin']));

-- Token hashes and event/approval writes are server-side only.
revoke all on public.developer_agent_tokens from anon, authenticated;
revoke all on public.developer_project_events from anon, authenticated;
grant all on public.developer_projects, public.developer_tasks, public.developer_approvals, public.developer_project_integrations to authenticated;
grant select on public.developer_project_events to authenticated;
grant all on public.developer_projects, public.developer_tasks, public.developer_project_events, public.developer_approvals, public.developer_agent_tokens, public.developer_project_integrations to service_role;

-- Automatically release the next dependent task when all prerequisites are accepted.
create or replace function public.agentflow_promote_developer_tasks()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.developer_tasks as task
  set status = 'ready', updated_at = now()
  where task.project_id = new.project_id
    and task.organization_id = new.organization_id
    and task.status = 'backlog'
    and not exists (
      select 1
      from unnest(task.dependency_task_ids) as dep(dependency_id)
      left join public.developer_tasks as dependency
        on dependency.id = dep.dependency_id
       and dependency.project_id = task.project_id
       and dependency.organization_id = task.organization_id
      where dependency.id is null
         or dependency.status <> 'accepted'
    );
  return new;
end;
$$;

revoke all on function public.agentflow_promote_developer_tasks() from public, anon, authenticated;

drop trigger if exists developer_tasks_promote_dependencies on public.developer_tasks;
create trigger developer_tasks_promote_dependencies
after update of status on public.developer_tasks
for each row
when (new.status = 'accepted' and old.status is distinct from new.status)
execute function public.agentflow_promote_developer_tasks();

-- Atomically account for Goke's own estimated model inference against the project budget.
create or replace function public.agentflow_add_developer_goke_spend(
  p_project_id uuid,
  p_organization_id uuid,
  p_amount_usd numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_amount_usd is null or p_amount_usd < 0 then
    raise exception 'p_amount_usd must be non-negative';
  end if;

  update public.developer_projects as project
  set goke_spend_usd = project.goke_spend_usd + p_amount_usd,
      status = case
        when project.goke_spend_usd + p_amount_usd + project.reported_external_spend_usd >= project.budget_limit_usd
          then 'budget_paused'
        else project.status
      end,
      updated_at = now()
  where project.id = p_project_id
    and project.organization_id = p_organization_id;

  if not found then
    raise exception 'developer project not found in organisation';
  end if;
end;
$$;

revoke all on function public.agentflow_add_developer_goke_spend(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.agentflow_add_developer_goke_spend(uuid, uuid, numeric) to service_role;

-- Atomically accumulate the externally reported coding-agent spend.
create or replace function public.agentflow_increment_developer_external_spend(
  p_project_id uuid,
  p_organization_id uuid,
  p_amount_usd numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_project public.developer_projects%rowtype;
begin
  if p_amount_usd is null or p_amount_usd < 0 then
    raise exception 'p_amount_usd must be non-negative';
  end if;

  update public.developer_projects as project
  set reported_external_spend_usd = project.reported_external_spend_usd + p_amount_usd,
      status = case
        when project.reported_external_spend_usd + p_amount_usd + project.goke_spend_usd >= project.budget_limit_usd
          then 'budget_paused'
        else project.status
      end,
      updated_at = now()
  where project.id = p_project_id
    and project.organization_id = p_organization_id
  returning * into updated_project;

  if not found then
    raise exception 'developer project not found in organisation';
  end if;

  return jsonb_build_object(
    'reported_external_spend_usd', updated_project.reported_external_spend_usd,
    'goke_spend_usd', updated_project.goke_spend_usd,
    'combined_spend_usd', updated_project.reported_external_spend_usd + updated_project.goke_spend_usd,
    'budget_limit_usd', updated_project.budget_limit_usd,
    'project_status', updated_project.status
  );
end;
$$;

revoke all on function public.agentflow_increment_developer_external_spend(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.agentflow_increment_developer_external_spend(uuid, uuid, numeric) to service_role;


-- Enforce a per-project-token request budget and expiry atomically.
create or replace function public.agentflow_consume_developer_token_request(
  p_token_id uuid,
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
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'p_limit must be between 1 and 1000';
  end if;

  update public.developer_agent_tokens
  set
    rate_request_count = case
      when rate_window_started_at <= now() - interval '1 minute' then 1
      else rate_request_count + 1
    end,
    rate_window_started_at = case
      when rate_window_started_at <= now() - interval '1 minute' then now()
      else rate_window_started_at
    end
  where id = p_token_id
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

revoke all on function public.agentflow_consume_developer_token_request(uuid, integer) from public, anon, authenticated;
grant execute on function public.agentflow_consume_developer_token_request(uuid, integer) to service_role;
