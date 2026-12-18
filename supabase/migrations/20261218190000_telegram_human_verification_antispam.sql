-- Telegram human verification and configurable anti-spam controls.
alter table public.community_channel_policies
  add column if not exists verification_enabled boolean not null default false,
  add column if not exists verification_timeout_seconds integer not null default 300,
  add column if not exists verification_max_attempts integer not null default 3,
  add column if not exists auto_delete_spam boolean not null default false,
  add column if not exists auto_restrict_spammers boolean not null default false,
  add column if not exists block_suspicious_links boolean not null default false,
  add column if not exists flood_message_limit integer not null default 8,
  add column if not exists flood_window_seconds integer not null default 30;

alter table public.community_channel_policies
  drop constraint if exists community_policy_verification_timeout_check,
  add constraint community_policy_verification_timeout_check
    check (verification_timeout_seconds between 60 and 1800),
  drop constraint if exists community_policy_verification_attempts_check,
  add constraint community_policy_verification_attempts_check
    check (verification_max_attempts between 1 and 5),
  drop constraint if exists community_policy_flood_limit_check,
  add constraint community_policy_flood_limit_check
    check (flood_message_limit between 3 and 30),
  drop constraint if exists community_policy_flood_window_check,
  add constraint community_policy_flood_window_check
    check (flood_window_seconds between 10 and 300);

create table if not exists public.community_telegram_verifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null references public.community_spaces(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  telegram_chat_id text not null,
  telegram_user_id text not null,
  challenge_type text not null check (challenge_type in ('math','reasoning','visual')),
  answer_index smallint not null check (answer_index between 0 and 3),
  attempts integer not null default 0 check (attempts between 0 and 5),
  max_attempts integer not null default 3 check (max_attempts between 1 and 5),
  expires_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','verified','failed','expired')),
  join_request boolean not null default false,
  telegram_message_id bigint,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

create index if not exists community_telegram_verifications_pending_idx
  on public.community_telegram_verifications(community_id, telegram_user_id, status, expires_at desc);
create index if not exists community_telegram_verifications_expiry_idx
  on public.community_telegram_verifications(status, expires_at);

alter table public.community_telegram_verifications enable row level security;
drop policy if exists community_telegram_verifications_select_admin on public.community_telegram_verifications;
create policy community_telegram_verifications_select_admin
  on public.community_telegram_verifications for select to authenticated
  using (public.is_org_admin(organization_id));
revoke all on public.community_telegram_verifications from anon, authenticated;
grant select on public.community_telegram_verifications to authenticated;
grant all on public.community_telegram_verifications to service_role;

comment on table public.community_telegram_verifications is
  'Server-managed Telegram join verification challenges; answer indexes are never exposed to client roles.';
