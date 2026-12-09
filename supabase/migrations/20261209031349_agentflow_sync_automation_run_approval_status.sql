-- Keep scheduled workflow history aligned with the outcome of its approval request.
alter table public.automation_runs
  drop constraint if exists automation_runs_status_check;

alter table public.automation_runs
  add constraint automation_runs_status_check
  check (status in ('processing','awaiting_approval','executed','rejected','expired','failed'));

create or replace function private.sync_automation_run_approval_status()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if new.status is distinct from old.status
     and new.status in ('executed','rejected','expired','failed') then
    update public.automation_runs
    set status = new.status
    where approval_id = new.id
      and organization_id = new.organization_id;
  end if;
  return new;
end;
$$;

revoke all on function private.sync_automation_run_approval_status() from public, anon, authenticated;

drop trigger if exists sync_automation_run_approval_status on public.tool_approvals;
create trigger sync_automation_run_approval_status
after update of status on public.tool_approvals
for each row execute function private.sync_automation_run_approval_status();
