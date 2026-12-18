-- Persist the subscribed Goke agent assigned to each software project and its dedicated coaching conversation.
alter table public.developer_projects
  add column if not exists goke_agent_id uuid references public.agents(id) on delete set null,
  add column if not exists coach_conversation_id uuid references public.conversations(id) on delete set null;

create index if not exists developer_projects_goke_agent_id_idx
  on public.developer_projects (goke_agent_id)
  where goke_agent_id is not null;

create index if not exists developer_projects_coach_conversation_id_idx
  on public.developer_projects (coach_conversation_id)
  where coach_conversation_id is not null;

comment on column public.developer_projects.goke_agent_id is
  'The active subscribed AgentFlow agent that acts as this software project''s ongoing Goke coach.';

comment on column public.developer_projects.coach_conversation_id is
  'The persistent conversation history between the project owner and the assigned Goke project coach.';
