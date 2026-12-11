-- Transactional, idempotent member task review. Called only by the owner/admin-verified Edge Function.
create or replace function public.agentflow_review_community_participation(
 p_organization_id uuid,p_participation_id uuid,p_decision text,p_reviewer_id uuid,p_review_note text default null
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_participation public.community_participations%rowtype;
 v_task public.community_tasks%rowtype;
 v_campaign public.community_campaigns%rowtype;
 v_award_enabled boolean:=false;
 v_points_awarded integer:=0;
 v_inserted integer:=0;
begin
 if p_decision not in ('verify','reject') then raise exception 'invalid decision'; end if;
 select * into v_participation from public.community_participations
 where id=p_participation_id and organization_id=p_organization_id for update;
 if not found then raise exception 'participation not found'; end if;
 if v_participation.status<>'pending_review' then raise exception 'participation already reviewed'; end if;
 select * into v_task from public.community_tasks where id=v_participation.task_id and organization_id=p_organization_id;
 select * into v_campaign from public.community_campaigns where id=v_participation.campaign_id and organization_id=p_organization_id;
 if v_task.id is null or v_campaign.id is null then raise exception 'participation task or campaign not found'; end if;
 if p_decision='verify' then
  update public.community_participations set status='verified',reviewed_by=p_reviewer_id,reviewed_at=now(),
   review_note=nullif(left(coalesce(p_review_note,''),500),''),updated_at=now()
  where id=p_participation_id and organization_id=p_organization_id;
  select coalesce(p.award_points,false) into v_award_enabled from public.community_channel_policies p
  where p.organization_id=p_organization_id and p.community_id=v_campaign.community_id and p.enabled=true;
  if coalesce(v_award_enabled,false) and v_task.points>0 then
   insert into public.community_points_ledger(organization_id,community_id,member_id,campaign_id,task_id,participation_id,points,reason,idempotency_key,awarded_by)
   values(p_organization_id,v_campaign.community_id,v_participation.member_id,v_campaign.id,v_task.id,v_participation.id,v_task.points,
    'Verified community task: '||left(v_task.title,180),'community-participation:'||v_participation.id::text,p_reviewer_id)
   on conflict(organization_id,idempotency_key) do nothing;
   get diagnostics v_inserted=row_count;
   if v_inserted>0 then v_points_awarded:=v_task.points; end if;
  end if;
 else
  update public.community_participations set status='rejected',reviewed_by=p_reviewer_id,reviewed_at=now(),
   review_note=nullif(left(coalesce(p_review_note,'Submission did not meet the task requirements.'),500),''),updated_at=now()
  where id=p_participation_id and organization_id=p_organization_id;
 end if;
 return jsonb_build_object('participationId',p_participation_id,'status',case when p_decision='verify' then 'verified' else 'rejected' end,'pointsAwarded',v_points_awarded);
end; $$;
revoke all on function public.agentflow_review_community_participation(uuid,uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.agentflow_review_community_participation(uuid,uuid,text,uuid,text) to service_role;
