-- Phase 6: X community mention activity.
-- Records observed mentions atomically and idempotently. It never sends or moderates posts.

create or replace function public.agentflow_record_x_community_mention(
  p_organization_id uuid,
  p_community_id uuid,
  p_external_member_id text,
  p_username text,
  p_display_name text,
  p_tweet_id text,
  p_content text,
  p_occurred_at timestamptz default now()
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
  v_member_id uuid;
begin
  if p_organization_id is null or p_community_id is null
     or nullif(btrim(coalesce(p_external_member_id,'')), '') is null
     or nullif(btrim(coalesce(p_tweet_id,'')), '') is null
     or length(p_external_member_id) > 100 or length(p_tweet_id) > 100 then
    return jsonb_build_object('ok',false,'error','invalid_request');
  end if;

  if not exists (
    select 1
    from public.community_spaces s
    join public.channels c
      on c.id=s.channel_id and c.organization_id=s.organization_id
    where s.id=p_community_id
      and s.organization_id=p_organization_id
      and s.space_type='x_account'
      and s.status='active'
      and c.channel_type='x'
      and c.status='connected'
  ) then
    return jsonb_build_object('ok',false,'error','community_unavailable');
  end if;

  -- Claim the platform event first. A duplicate tweet must not inflate member activity.
  insert into public.community_member_events(
    organization_id, community_id, member_id, platform_event_id,
    event_type, occurred_at, source, metadata
  ) values (
    p_organization_id, p_community_id, null, 'x:' || p_tweet_id,
    'comment_observed', coalesce(p_occurred_at,now()), 'x_api',
    jsonb_build_object(
      'platform','x',
      'external_member_id',p_external_member_id,
      'username',nullif(left(coalesce(p_username,''),100),''),
      'display_name',nullif(left(coalesce(p_display_name,''),160),''),
      'content_excerpt',left(coalesce(p_content,''),500)
    )
  )
  on conflict (community_id, platform_event_id) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return jsonb_build_object('ok',true,'duplicate',true);
  end if;

  insert into public.community_members(
    organization_id, community_id, external_member_id, username,
    display_name, membership_status, first_seen_at, last_seen_at,
    last_activity_at, activity_count, metadata
  ) values (
    p_organization_id, p_community_id, p_external_member_id,
    nullif(left(coalesce(p_username,''),100),''),
    nullif(left(coalesce(p_display_name,''),160),''),
    'observed', coalesce(p_occurred_at,now()), coalesce(p_occurred_at,now()),
    coalesce(p_occurred_at,now()), 1, jsonb_build_object('platform','x')
  )
  on conflict (community_id, external_member_id) do update set
    username=coalesce(excluded.username, community_members.username),
    display_name=coalesce(excluded.display_name, community_members.display_name),
    last_seen_at=greatest(community_members.last_seen_at, excluded.last_seen_at),
    last_activity_at=greatest(coalesce(community_members.last_activity_at,excluded.last_activity_at),excluded.last_activity_at),
    activity_count=community_members.activity_count+1,
    metadata=community_members.metadata || excluded.metadata
  returning id into v_member_id;

  update public.community_member_events
    set member_id=v_member_id
    where id=v_event_id and organization_id=p_organization_id;

  return jsonb_build_object('ok',true,'duplicate',false,'memberId',v_member_id,'eventId',v_event_id);
end;
$$;

revoke all on function public.agentflow_record_x_community_mention(uuid,uuid,text,text,text,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.agentflow_record_x_community_mention(uuid,uuid,text,text,text,text,text,timestamptz) to service_role;
