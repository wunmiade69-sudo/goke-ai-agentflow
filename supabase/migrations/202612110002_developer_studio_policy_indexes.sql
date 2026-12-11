-- Tune the new Developer Studio policies and add indexes for foreign-key lookups.
drop policy if exists developer_projects_insert_admin on public.developer_projects;
create policy developer_projects_insert_admin on public.developer_projects
for insert to authenticated
with check (
  (select private.has_org_role(organization_id, array['owner','admin']))
  and (created_by is null or created_by = (select auth.uid()))
);

-- Keep member read access separate from elevated write access to avoid
-- overlapping permissive SELECT policies.
drop policy if exists developer_integrations_manage_admin on public.developer_project_integrations;
drop policy if exists developer_integrations_insert_admin on public.developer_project_integrations;
drop policy if exists developer_integrations_update_admin on public.developer_project_integrations;
drop policy if exists developer_integrations_delete_admin on public.developer_project_integrations;

create policy developer_integrations_insert_admin on public.developer_project_integrations
for insert to authenticated
with check ((select private.has_org_role(organization_id, array['owner','admin'])));

create policy developer_integrations_update_admin on public.developer_project_integrations
for update to authenticated
using ((select private.has_org_role(organization_id, array['owner','admin'])))
with check ((select private.has_org_role(organization_id, array['owner','admin'])));

create policy developer_integrations_delete_admin on public.developer_project_integrations
for delete to authenticated
using ((select private.has_org_role(organization_id, array['owner','admin'])));

create index if not exists developer_projects_created_by_idx on public.developer_projects(created_by);
create index if not exists developer_tasks_organization_idx on public.developer_tasks(organization_id);
create index if not exists developer_project_events_organization_idx on public.developer_project_events(organization_id);
create index if not exists developer_project_events_task_idx on public.developer_project_events(task_id);
create index if not exists developer_approvals_organization_idx on public.developer_approvals(organization_id);
create index if not exists developer_approvals_task_idx on public.developer_approvals(task_id);
create index if not exists developer_approvals_reviewed_by_idx on public.developer_approvals(reviewed_by);
create index if not exists developer_project_integrations_organization_idx on public.developer_project_integrations(organization_id);
create index if not exists developer_project_integrations_created_by_idx on public.developer_project_integrations(created_by);
create index if not exists developer_agent_tokens_organization_idx on public.developer_agent_tokens(organization_id);
create index if not exists developer_agent_tokens_created_by_idx on public.developer_agent_tokens(created_by);
