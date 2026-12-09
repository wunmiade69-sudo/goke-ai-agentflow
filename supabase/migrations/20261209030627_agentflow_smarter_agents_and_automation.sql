-- Phase 3 & 4: document-backed business knowledge and scheduled follow-up workflows.
-- Applied to the hosted project wfspgiuhyiopuduylrpf on 2026-12-09.

alter table public.knowledge_sources
  add column if not exists storage_path text,
  add column if not exists file_size_bytes bigint,
  add column if not exists mime_type text,
  add column if not exists search_vector tsvector
    generated always as (to_tsvector('simple'::regconfig, coalesce(title,'') || ' ' || coalesce(content,''))) stored;

create index if not exists knowledge_sources_search_vector_idx
  on public.knowledge_sources using gin(search_vector);
create index if not exists knowledge_sources_org_agent_status_idx
  on public.knowledge_sources(organization_id, agent_id, status, created_at desc);
create unique index if not exists knowledge_sources_storage_path_uidx
  on public.knowledge_sources(storage_path) where storage_path is not null;

-- Tenant-scoped private document storage (10 MB per source).
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values (
  'agentflow-knowledge',
  'agentflow-knowledge',
  false,
  10485760,
  array[
    'application/pdf',
    'text/plain',
    'text/markdown',
    'text/csv',
    'application/json',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists agentflow_knowledge_upload_admin on storage.objects;
create policy agentflow_knowledge_upload_admin
on storage.objects for insert to authenticated
with check (
  bucket_id = 'agentflow-knowledge'
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    then private.has_org_role(((storage.foldername(name))[1])::uuid, array['owner','admin'])
    else false
  end
);

drop policy if exists agentflow_knowledge_read_members on storage.objects;
create policy agentflow_knowledge_read_members
on storage.objects for select to authenticated
using (
  bucket_id = 'agentflow-knowledge'
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    then private.is_org_member(((storage.foldername(name))[1])::uuid)
    else false
  end
);

drop policy if exists agentflow_knowledge_delete_admin on storage.objects;
create policy agentflow_knowledge_delete_admin
on storage.objects for delete to authenticated
using (
  bucket_id = 'agentflow-knowledge'
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    then private.has_org_role(((storage.foldername(name))[1])::uuid, array['owner','admin'])
    else false
  end
);

create table if not exists public.automation_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  schedule_type text not null check (schedule_type in ('once','daily','weekly')),
  timezone text not null default 'UTC',
  next_run_at timestamptz not null,
  action_type text not null default 'create_follow_up_approval'
    check (action_type = 'create_follow_up_approval'),
  task_title text not null check (char_length(task_title) between 2 and 160),
  task_description text not null default '',
  enabled boolean not null default true,
  max_runs integer check (max_runs is null or max_runs > 0),
  run_count integer not null default 0 check (run_count >= 0),
  last_run_at timestamptz,
  last_error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists automation_rules_due_idx
  on public.automation_rules(next_run_at)
  where enabled = true;
create index if not exists automation_rules_org_idx
  on public.automation_rules(organization_id, created_at desc);

create table if not exists public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rule_id uuid references public.automation_rules(id) on delete set null,
  scheduled_for timestamptz not null,
  status text not null default 'processing'
    check (status in ('processing','awaiting_approval','failed')),
  approval_id uuid references public.tool_approvals(id) on delete set null,
  error_message text,
  created_at timestamptz not null default now(),
  unique (rule_id, scheduled_for)
);

create index if not exists automation_runs_org_created_idx
  on public.automation_runs(organization_id, created_at desc);
create index if not exists automation_runs_approval_idx
  on public.automation_runs(approval_id) where approval_id is not null;

alter table public.automation_rules enable row level security;
alter table public.automation_runs enable row level security;

drop policy if exists automation_rules_select_member on public.automation_rules;
create policy automation_rules_select_member
on public.automation_rules for select to authenticated
using (private.is_org_member(organization_id));

drop policy if exists automation_rules_insert_admin on public.automation_rules;
create policy automation_rules_insert_admin
on public.automation_rules for insert to authenticated
with check (private.has_org_role(organization_id, array['owner','admin'])
  and (created_by is null or created_by = (select auth.uid())));

drop policy if exists automation_rules_update_admin on public.automation_rules;
create policy automation_rules_update_admin
on public.automation_rules for update to authenticated
using (private.has_org_role(organization_id, array['owner','admin']))
with check (private.has_org_role(organization_id, array['owner','admin']));

drop policy if exists automation_rules_delete_admin on public.automation_rules;
create policy automation_rules_delete_admin
on public.automation_rules for delete to authenticated
using (private.has_org_role(organization_id, array['owner','admin']));

drop policy if exists automation_runs_select_member on public.automation_runs;
create policy automation_runs_select_member
on public.automation_runs for select to authenticated
using (private.is_org_member(organization_id));

revoke all on public.automation_rules from anon;
revoke all on public.automation_runs from anon;
grant select, insert, update, delete on public.automation_rules to authenticated;
grant select on public.automation_runs to authenticated;
grant all on public.automation_rules to service_role;
grant all on public.automation_runs to service_role;

drop trigger if exists automation_rules_updated_at on public.automation_rules;
create trigger automation_rules_updated_at
before update on public.automation_rules
for each row execute function private.set_updated_at();

-- Scheduler only creates pending approval requests. The established review RPC is
-- still the only route that executes follow-up creation after owner/admin approval.
create or replace function private.process_due_automation_rules()
returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_rule public.automation_rules%rowtype;
  v_run_id uuid;
  v_approval_id uuid;
  v_scheduled_for timestamptz;
  v_processed integer := 0;
  v_next_run timestamptz;
begin
  for v_rule in
    select *
    from public.automation_rules
    where enabled = true
      and next_run_at <= now()
      and (max_runs is null or run_count < max_runs)
    order by next_run_at
    for update skip locked
    limit 50
  loop
    v_scheduled_for := v_rule.next_run_at;

    insert into public.automation_runs(organization_id, rule_id, scheduled_for, status)
    values (v_rule.organization_id, v_rule.id, v_scheduled_for, 'processing')
    on conflict (rule_id, scheduled_for) do nothing
    returning id into v_run_id;

    if v_run_id is null then
      update public.automation_rules
      set last_error = 'This scheduled occurrence was already processed.',
          next_run_at = case
            when schedule_type = 'daily' then ((next_run_at at time zone timezone) + interval '1 day') at time zone timezone
            when schedule_type = 'weekly' then ((next_run_at at time zone timezone) + interval '7 days') at time zone timezone
            else next_run_at
          end,
          enabled = case when schedule_type = 'once' then false else enabled end
      where id = v_rule.id;
      continue;
    end if;

    begin
      if not exists (
        select 1 from public.agents a
        where a.id = v_rule.agent_id
          and a.organization_id = v_rule.organization_id
          and a.status = 'active'
      ) then
        raise exception 'The assigned agent is not active.';
      end if;

      if not exists (
        select 1 from public.agent_tools t
        where t.organization_id = v_rule.organization_id
          and t.agent_id = v_rule.agent_id
          and t.tool_key = 'create_follow_up'
          and t.enabled = true
          and t.approval_required = true
      ) then
        raise exception 'Enable the approved follow-up tool for this agent before this workflow runs.';
      end if;

      insert into public.tool_approvals(
        organization_id, agent_id, tool_key, action_summary,
        action_payload, status, requested_by, expires_at
      ) values (
        v_rule.organization_id, v_rule.agent_id, 'create_follow_up',
        'Scheduled follow-up: ' || v_rule.task_title,
        jsonb_build_object('title', v_rule.task_title, 'description', v_rule.task_description, 'due_at', ''),
        'pending', v_rule.created_by, now() + interval '7 days'
      )
      returning id into v_approval_id;

      update public.automation_runs
      set status = 'awaiting_approval', approval_id = v_approval_id
      where id = v_run_id;

      v_next_run := case
        when v_rule.schedule_type = 'daily' then ((v_rule.next_run_at at time zone v_rule.timezone) + interval '1 day') at time zone v_rule.timezone
        when v_rule.schedule_type = 'weekly' then ((v_rule.next_run_at at time zone v_rule.timezone) + interval '7 days') at time zone v_rule.timezone
        else v_rule.next_run_at
      end;

      update public.automation_rules
      set last_run_at = now(),
          last_error = null,
          run_count = run_count + 1,
          next_run_at = v_next_run,
          enabled = case
            when schedule_type = 'once' then false
            when max_runs is not null and run_count + 1 >= max_runs then false
            else true
          end
      where id = v_rule.id;

      v_processed := v_processed + 1;
    exception when others then
      update public.automation_runs
      set status = 'failed', error_message = left(sqlerrm, 500)
      where id = v_run_id;

      update public.automation_rules
      set last_error = left(sqlerrm, 500), enabled = false, last_run_at = now()
      where id = v_rule.id;
    end;

    v_run_id := null;
    v_approval_id := null;
  end loop;

  return v_processed;
end;
$$;

revoke all on function private.process_due_automation_rules() from public, anon, authenticated;
create extension if not exists pg_cron;
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'agentflow-automation-runner') then
    perform cron.schedule('agentflow-automation-runner', '* * * * *', 'select private.process_due_automation_rules();');
  end if;
end $$;
