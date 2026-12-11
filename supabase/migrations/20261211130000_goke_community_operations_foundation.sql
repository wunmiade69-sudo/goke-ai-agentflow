-- Phase 1: Goke Community Operations foundation.
-- This migration is intentionally additive. Platform adapters and UI are delivered in later phases.

create table if not exists public.community_spaces (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  platform_space_id text,
  space_type text not null default 'group'
    check (space_type in ('group','supergroup','channel','whatsapp_group','x_account','website_community')),
  display_name text not null check (char_length(display_name) between 1 and 160),
  status text not null default 'pending_setup'
    check (status in ('pending_setup','active','paused','error','disconnected')),
  tracking_enabled boolean not null default true,
  settings jsonb not null default '{}'::jsonb,
  connected_at timestamptz,
  last_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (channel_id, platform_space_id),
  unique (id, organization_id)
);

create table if not exists public.community_channel_policies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null unique references public.community_spaces(id) on delete cascade,
  enabled boolean not null default true,
  track_members boolean not null default true,
  welcome_new_members boolean not null default false,
  publish_posts boolean not null default false,
  reply_comments boolean not null default false,
  detect_spam boolean not null default true,
  delete_spam boolean not null default false,
  restrict_members boolean not null default false,
  create_campaigns boolean not null default false,
  award_points boolean not null default false,
  approval_required_actions text[] not null default array[
    'publish_post','reply_comment','delete_spam','restrict_member','create_campaign','award_reward'
  ]::text[],
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.community_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  external_member_id text not null check (char_length(external_member_id) between 1 and 200),
  username text,
  display_name text,
  membership_status text not null default 'observed'
    check (membership_status in ('observed','member','administrator','restricted','left','banned','unknown')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_activity_at timestamptz,
  activity_count bigint not null default 0 check (activity_count >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (community_id, external_member_id),
  unique (id, organization_id)
);

create table if not exists public.community_member_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  member_id uuid references public.community_members(id) on delete set null,
  platform_event_id text,
  event_type text not null check (event_type in (
    'member_joined','member_left','member_promoted','member_restricted','member_unrestricted',
    'message_observed','comment_observed','reaction_observed','task_started','task_completed',
    'referral_recorded','poll_answered','other'
  )),
  occurred_at timestamptz not null default now(),
  source text not null default 'platform_webhook',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (community_id, platform_event_id)
);

create table if not exists public.community_campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  agent_id uuid references public.agents(id) on delete set null,
  title text not null check (char_length(title) between 3 and 180),
  description text not null default '',
  campaign_type text not null default 'challenge'
    check (campaign_type in ('challenge','daily_check_in','quiz','referral','survey','announcement','custom')),
  status text not null default 'draft'
    check (status in ('draft','pending_approval','scheduled','active','paused','completed','cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  rules jsonb not null default '{}'::jsonb,
  reward_description text,
  max_participants integer check (max_participants is null or max_participants > 0),
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  unique (id, organization_id)
);

create table if not exists public.community_tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null references public.community_campaigns(id) on delete cascade,
  task_key text not null check (char_length(task_key) between 1 and 80),
  title text not null check (char_length(title) between 2 and 180),
  description text not null default '',
  task_type text not null
    check (task_type in ('check_in','quiz','referral','join_channel','answer','submit_proof','survey','custom')),
  verification_method text not null default 'manual'
    check (verification_method in ('manual','platform_event','answer_match','admin_review','integration')),
  points integer not null default 0 check (points between 0 and 1000000),
  is_required boolean not null default true,
  position integer not null default 0,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, task_key),
  unique (id, organization_id),
  unique (id, campaign_id, organization_id)
);

create table if not exists public.community_participations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null references public.community_campaigns(id) on delete cascade,
  task_id uuid not null references public.community_tasks(id) on delete cascade,
  member_id uuid not null references public.community_members(id) on delete cascade,
  status text not null default 'started'
    check (status in ('started','submitted','pending_review','verified','rejected','expired')),
  submission jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (task_id, member_id),
  unique (id, organization_id)
);

create table if not exists public.community_points_ledger (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  member_id uuid not null references public.community_members(id) on delete cascade,
  campaign_id uuid references public.community_campaigns(id) on delete set null,
  task_id uuid references public.community_tasks(id) on delete set null,
  participation_id uuid references public.community_participations(id) on delete set null,
  points integer not null check (points <> 0 and points between -1000000 and 1000000),
  reason text not null check (char_length(reason) between 2 and 240),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  awarded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, idempotency_key)
);

create table if not exists public.community_moderation_cases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  member_id uuid references public.community_members(id) on delete set null,
  platform_event_id text,
  content_excerpt text,
  detection_type text not null
    check (detection_type in ('spam','scam','phishing','harassment','abuse','flooding','suspicious_link','other')),
  confidence numeric(5,4) check (confidence is null or confidence between 0 and 1),
  status text not null default 'open'
    check (status in ('open','needs_review','approved','dismissed','action_queued','actioned','failed')),
  recommended_action text
    check (recommended_action is null or recommended_action in ('warn','delete_message','mute_member','restrict_member','ban_member','no_action')),
  action_result jsonb not null default '{}'::jsonb,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.community_action_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  requested_by uuid references auth.users(id) on delete set null,
  requested_by_agent_id uuid references public.agents(id) on delete set null,
  action_type text not null
    check (action_type in ('publish_post','reply_comment','delete_message','warn_member','mute_member','restrict_member','ban_member','welcome_member','send_task','publish_poll')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending_approval'
    check (status in ('pending_approval','approved','queued','processing','succeeded','failed','cancelled','rejected')),
  approval_required boolean not null default true,
  approval_id uuid references public.tool_approvals(id) on delete set null,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  platform_result jsonb,
  error_message text,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  executed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, idempotency_key)
);

create index if not exists community_spaces_org_idx
  on public.community_spaces(organization_id, created_at desc);
create index if not exists community_members_org_activity_idx
  on public.community_members(organization_id, last_activity_at desc nulls last);
create index if not exists community_members_community_status_idx
  on public.community_members(community_id, membership_status, last_seen_at desc);
create index if not exists community_events_community_occurred_idx
  on public.community_member_events(community_id, occurred_at desc);
create index if not exists community_events_member_occurred_idx
  on public.community_member_events(member_id, occurred_at desc);
create index if not exists community_campaigns_org_status_idx
  on public.community_campaigns(organization_id, status, created_at desc);
create index if not exists community_tasks_campaign_position_idx
  on public.community_tasks(campaign_id, position);
create index if not exists community_participations_org_status_idx
  on public.community_participations(organization_id, status, created_at desc);
create index if not exists community_points_member_created_idx
  on public.community_points_ledger(member_id, created_at desc);
create index if not exists community_moderation_org_status_idx
  on public.community_moderation_cases(organization_id, status, created_at desc);
create index if not exists community_action_jobs_org_status_idx
  on public.community_action_jobs(organization_id, status, created_at desc);

-- Composite foreign keys prevent an admin in one tenant from attaching a row
-- to another tenant's channel, community, campaign, task or member.
alter table public.channels
  add constraint channels_id_org_uidx unique (id, organization_id);
alter table public.agents
  add constraint agents_id_org_uidx unique (id, organization_id);
alter table public.tool_approvals
  add constraint tool_approvals_id_org_uidx unique (id, organization_id);

alter table public.community_spaces
  add constraint community_spaces_channel_org_fk
  foreign key (channel_id, organization_id) references public.channels(id, organization_id)
  on delete cascade;

alter table public.community_channel_policies
  add constraint community_policies_community_org_fk
  foreign key (community_id, organization_id) references public.community_spaces(id, organization_id)
  on delete cascade;

alter table public.community_members
  add constraint community_members_community_org_fk
  foreign key (community_id, organization_id) references public.community_spaces(id, organization_id)
  on delete cascade;

alter table public.community_member_events
  add constraint community_events_community_org_fk
  foreign key (community_id, organization_id) references public.community_spaces(id, organization_id)
  on delete cascade,
  add constraint community_events_member_org_fk
  foreign key (member_id, organization_id) references public.community_members(id, organization_id);

alter table public.community_campaigns
  add constraint community_campaigns_community_org_fk
  foreign key (community_id, organization_id) references public.community_spaces(id, organization_id)
  on delete cascade,
  add constraint community_campaigns_agent_org_fk
  foreign key (agent_id, organization_id) references public.agents(id, organization_id);

alter table public.community_tasks
  add constraint community_tasks_campaign_org_fk
  foreign key (campaign_id, organization_id) references public.community_campaigns(id, organization_id)
  on delete cascade;

alter table public.community_participations
  add constraint community_participations_campaign_org_fk
  foreign key (campaign_id, organization_id) references public.community_campaigns(id, organization_id)
  on delete cascade,
  add constraint community_participations_task_org_fk
  foreign key (task_id, organization_id) references public.community_tasks(id, organization_id)
  on delete cascade,
  add constraint community_participations_task_campaign_org_fk
  foreign key (task_id, campaign_id, organization_id) references public.community_tasks(id, campaign_id, organization_id)
  on delete cascade,
  add constraint community_participations_member_org_fk
  foreign key (member_id, organization_id) references public.community_members(id, organization_id)
  on delete cascade;

alter table public.community_points_ledger
  add constraint community_points_community_org_fk
  foreign key (community_id, organization_id) references public.community_spaces(id, organization_id)
  on delete cascade,
  add constraint community_points_member_org_fk
  foreign key (member_id, organization_id) references public.community_members(id, organization_id)
  on delete cascade,
  add constraint community_points_campaign_org_fk
  foreign key (campaign_id, organization_id) references public.community_campaigns(id, organization_id),
  add constraint community_points_task_org_fk
  foreign key (task_id, organization_id) references public.community_tasks(id, organization_id),
  add constraint community_points_participation_org_fk
  foreign key (participation_id, organization_id) references public.community_participations(id, organization_id);

alter table public.community_moderation_cases
  add constraint community_moderation_community_org_fk
  foreign key (community_id, organization_id) references public.community_spaces(id, organization_id)
  on delete cascade,
  add constraint community_moderation_member_org_fk
  foreign key (member_id, organization_id) references public.community_members(id, organization_id);

alter table public.community_action_jobs
  add constraint community_actions_community_org_fk
  foreign key (community_id, organization_id) references public.community_spaces(id, organization_id)
  on delete cascade,
  add constraint community_actions_agent_org_fk
  foreign key (requested_by_agent_id, organization_id) references public.agents(id, organization_id),
  add constraint community_actions_approval_org_fk
  foreign key (approval_id, organization_id) references public.tool_approvals(id, organization_id);

-- Every community table is tenant-scoped and protected by RLS.
alter table public.community_spaces enable row level security;
alter table public.community_channel_policies enable row level security;
alter table public.community_members enable row level security;
alter table public.community_member_events enable row level security;
alter table public.community_campaigns enable row level security;
alter table public.community_tasks enable row level security;
alter table public.community_participations enable row level security;
alter table public.community_points_ledger enable row level security;
alter table public.community_moderation_cases enable row level security;
alter table public.community_action_jobs enable row level security;

create policy community_spaces_select_member on public.community_spaces
  for select to authenticated using (private.is_org_member(organization_id));
create policy community_spaces_insert_admin on public.community_spaces
  for insert to authenticated with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_spaces_update_admin on public.community_spaces
  for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
  with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_spaces_delete_admin on public.community_spaces
  for delete to authenticated using (private.has_org_role(organization_id, array['owner','admin']));

create policy community_policies_select_admin on public.community_channel_policies
  for select to authenticated using (private.has_org_role(organization_id, array['owner','admin']));
create policy community_policies_insert_admin on public.community_channel_policies
  for insert to authenticated with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_policies_update_admin on public.community_channel_policies
  for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
  with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_policies_delete_admin on public.community_channel_policies
  for delete to authenticated using (private.has_org_role(organization_id, array['owner','admin']));

-- Member identities, event payloads, evidence, and moderation data are admin-only.
create policy community_members_select_admin on public.community_members
  for select to authenticated using (private.has_org_role(organization_id, array['owner','admin']));
create policy community_events_select_admin on public.community_member_events
  for select to authenticated using (private.has_org_role(organization_id, array['owner','admin']));
create policy community_campaigns_select_member on public.community_campaigns
  for select to authenticated using (private.is_org_member(organization_id));
create policy community_campaigns_insert_admin on public.community_campaigns
  for insert to authenticated with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_campaigns_update_admin on public.community_campaigns
  for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
  with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_campaigns_delete_admin on public.community_campaigns
  for delete to authenticated using (private.has_org_role(organization_id, array['owner','admin']));

create policy community_tasks_select_member on public.community_tasks
  for select to authenticated using (
    exists (select 1 from public.community_campaigns c
      where c.id = community_tasks.campaign_id
        and c.organization_id = community_tasks.organization_id
        and private.is_org_member(c.organization_id))
  );
create policy community_tasks_insert_admin on public.community_tasks
  for insert to authenticated with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_tasks_update_admin on public.community_tasks
  for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
  with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_tasks_delete_admin on public.community_tasks
  for delete to authenticated using (private.has_org_role(organization_id, array['owner','admin']));

create policy community_participations_select_admin on public.community_participations
  for select to authenticated using (private.has_org_role(organization_id, array['owner','admin']));
create policy community_points_select_admin on public.community_points_ledger
  for select to authenticated using (private.has_org_role(organization_id, array['owner','admin']));
create policy community_moderation_select_admin on public.community_moderation_cases
  for select to authenticated using (private.has_org_role(organization_id, array['owner','admin']));
create policy community_moderation_update_admin on public.community_moderation_cases
  for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
  with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_actions_select_admin on public.community_action_jobs
  for select to authenticated using (private.has_org_role(organization_id, array['owner','admin']));
create policy community_actions_insert_admin on public.community_action_jobs
  for insert to authenticated with check (private.has_org_role(organization_id, array['owner','admin']));
create policy community_actions_update_admin on public.community_action_jobs
  for update to authenticated using (private.has_org_role(organization_id, array['owner','admin']))
  with check (private.has_org_role(organization_id, array['owner','admin']));

-- Restrict the Data API explicitly; no anonymous access to community records.
revoke all on public.community_spaces, public.community_channel_policies, public.community_members,
  public.community_member_events, public.community_campaigns, public.community_tasks,
  public.community_participations, public.community_points_ledger, public.community_moderation_cases,
  public.community_action_jobs from anon, authenticated;
grant select, insert, update, delete on public.community_spaces, public.community_channel_policies,
  public.community_members, public.community_member_events, public.community_campaigns,
  public.community_tasks, public.community_participations, public.community_points_ledger,
  public.community_moderation_cases, public.community_action_jobs to authenticated;
grant all on public.community_spaces, public.community_channel_policies, public.community_members,
  public.community_member_events, public.community_campaigns, public.community_tasks,
  public.community_participations, public.community_points_ledger, public.community_moderation_cases,
  public.community_action_jobs to service_role;

create trigger community_spaces_updated_at before update on public.community_spaces
  for each row execute function private.set_updated_at();
create trigger community_policies_updated_at before update on public.community_channel_policies
  for each row execute function private.set_updated_at();
create trigger community_members_updated_at before update on public.community_members
  for each row execute function private.set_updated_at();
create trigger community_campaigns_updated_at before update on public.community_campaigns
  for each row execute function private.set_updated_at();
create trigger community_tasks_updated_at before update on public.community_tasks
  for each row execute function private.set_updated_at();
create trigger community_participations_updated_at before update on public.community_participations
  for each row execute function private.set_updated_at();
create trigger community_moderation_updated_at before update on public.community_moderation_cases
  for each row execute function private.set_updated_at();
create trigger community_action_jobs_updated_at before update on public.community_action_jobs
  for each row execute function private.set_updated_at();

-- No public or authenticated client may execute privileged ingestion/action RPCs.
