-- Preserve the workflow's local wall-clock time across daylight-saving changes.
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
    select * from public.automation_rules
    where enabled = true and next_run_at <= now()
      and (max_runs is null or run_count < max_runs)
    order by next_run_at
    for update skip locked limit 50
  loop
    v_scheduled_for := v_rule.next_run_at;
    insert into public.automation_runs(organization_id,rule_id,scheduled_for,status)
    values(v_rule.organization_id,v_rule.id,v_scheduled_for,'processing')
    on conflict(rule_id,scheduled_for) do nothing returning id into v_run_id;

    if v_run_id is null then
      update public.automation_rules
      set last_error='This scheduled occurrence was already processed.',
          next_run_at=case
            when schedule_type='daily' then ((next_run_at at time zone timezone)+interval '1 day') at time zone timezone
            when schedule_type='weekly' then ((next_run_at at time zone timezone)+interval '7 days') at time zone timezone
            else next_run_at end,
          enabled=case when schedule_type='once' then false else enabled end
      where id=v_rule.id;
      continue;
    end if;

    begin
      if not exists(select 1 from public.agents a where a.id=v_rule.agent_id and a.organization_id=v_rule.organization_id and a.status='active') then
        raise exception 'The assigned agent is not active.';
      end if;
      if not exists(select 1 from public.agent_tools t where t.organization_id=v_rule.organization_id and t.agent_id=v_rule.agent_id and t.tool_key='create_follow_up' and t.enabled=true and t.approval_required=true) then
        raise exception 'Enable the approved follow-up tool for this agent before this workflow runs.';
      end if;

      insert into public.tool_approvals(organization_id,agent_id,tool_key,action_summary,action_payload,status,requested_by,expires_at)
      values(v_rule.organization_id,v_rule.agent_id,'create_follow_up','Scheduled follow-up: '||v_rule.task_title,
        jsonb_build_object('title',v_rule.task_title,'description',v_rule.task_description,'due_at',''),
        'pending',v_rule.created_by,now()+interval '7 days') returning id into v_approval_id;

      update public.automation_runs set status='awaiting_approval',approval_id=v_approval_id where id=v_run_id;
      v_next_run:=case
        when v_rule.schedule_type='daily' then ((v_rule.next_run_at at time zone v_rule.timezone)+interval '1 day') at time zone v_rule.timezone
        when v_rule.schedule_type='weekly' then ((v_rule.next_run_at at time zone v_rule.timezone)+interval '7 days') at time zone v_rule.timezone
        else v_rule.next_run_at end;
      update public.automation_rules
      set last_run_at=now(),last_error=null,run_count=run_count+1,next_run_at=v_next_run,
          enabled=case when schedule_type='once' then false when max_runs is not null and run_count+1>=max_runs then false else true end
      where id=v_rule.id;
      v_processed:=v_processed+1;
    exception when others then
      update public.automation_runs set status='failed',error_message=left(sqlerrm,500) where id=v_run_id;
      update public.automation_rules set last_error=left(sqlerrm,500),enabled=false,last_run_at=now() where id=v_rule.id;
    end;
    v_run_id:=null;
    v_approval_id:=null;
  end loop;
  return v_processed;
end;
$$;
revoke all on function private.process_due_automation_rules() from public,anon,authenticated;
