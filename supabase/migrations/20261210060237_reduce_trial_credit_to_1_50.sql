begin;

alter table public.subscriptions
  alter column trial_credit_usd set default 1.500000;

alter table private.trial_credit_grants
  alter column trial_credit_usd set default 1.500000;

create or replace function private.set_subscription_trial_window()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v_owner_user_id uuid;
  v_email_verified boolean := false;
  v_grant private.trial_credit_grants%rowtype;
  v_inserted_owner uuid;
begin
  if lower(coalesce(new.status,'')) <> 'trial' then
    return new;
  end if;

  select created_by into v_owner_user_id
  from public.organizations
  where id=new.organization_id;

  if v_owner_user_id is null then
    new.trial_credit_usd := 0;
    new.trial_started_at := coalesce(new.trial_started_at,new.current_period_start,now());
    new.trial_expires_at := now();
    new.current_period_start := coalesce(new.current_period_start,new.trial_started_at);
    new.current_period_end := new.trial_expires_at;
    return new;
  end if;

  select (email_confirmed_at is not null) into v_email_verified
  from auth.users where id=v_owner_user_id;

  if not coalesce(v_email_verified,false) then
    new.trial_credit_usd := 0;
    new.trial_started_at := coalesce(new.trial_started_at,new.current_period_start,now());
    new.trial_expires_at := now();
    new.current_period_start := coalesce(new.current_period_start,new.trial_started_at);
    new.current_period_end := new.trial_expires_at;
    return new;
  end if;

  select * into v_grant
  from private.trial_credit_grants
  where owner_user_id=v_owner_user_id;

  if found then
    if v_grant.organization_id <> new.organization_id then
      new.trial_credit_usd := 0;
      new.trial_started_at := coalesce(new.trial_started_at,now());
      new.trial_expires_at := now();
      new.current_period_start := coalesce(new.current_period_start,new.trial_started_at);
      new.current_period_end := new.trial_expires_at;
      return new;
    end if;
    new.trial_credit_usd := v_grant.trial_credit_usd;
    new.trial_started_at := v_grant.granted_at;
    new.trial_expires_at := v_grant.expires_at;
  else
    new.trial_credit_usd := coalesce(new.trial_credit_usd,1.500000);
    new.trial_started_at := coalesce(new.trial_started_at,new.current_period_start,now());
    new.trial_expires_at := coalesce(new.trial_expires_at,new.current_period_end,new.trial_started_at+interval '7 days');

    insert into private.trial_credit_grants(
      owner_user_id,organization_id,trial_credit_usd,granted_at,expires_at,email_verified_at_grant
    ) values (
      v_owner_user_id,new.organization_id,new.trial_credit_usd,
      new.trial_started_at,new.trial_expires_at,true
    )
    on conflict (owner_user_id) do nothing
    returning owner_user_id into v_inserted_owner;

    if v_inserted_owner is null then
      select * into v_grant
      from private.trial_credit_grants
      where owner_user_id=v_owner_user_id;
      if v_grant.organization_id <> new.organization_id then
        new.trial_credit_usd := 0;
        new.trial_expires_at := now();
        new.current_period_end := new.trial_expires_at;
        return new;
      end if;
      new.trial_credit_usd := v_grant.trial_credit_usd;
      new.trial_started_at := v_grant.granted_at;
      new.trial_expires_at := v_grant.expires_at;
    end if;
  end if;

  new.current_period_start := new.trial_started_at;
  new.current_period_end := new.trial_expires_at;
  return new;
end;
$function$;

-- Reduce only still-active trial grants. Historical/expired grants remain unchanged.
update private.trial_credit_grants g
set trial_credit_usd = 1.500000
where g.expires_at > now()
  and exists (
    select 1
    from public.subscriptions s
    where s.organization_id = g.organization_id
      and s.status = 'trial'
      and coalesce(s.trial_expires_at, s.current_period_end) > now()
  )
  and g.trial_credit_usd > 1.500000;

-- Lower active subscriptions too; the BEFORE trigger reads the updated grant
-- and preserves the original seven-day start/expiry timestamps.
update public.subscriptions s
set trial_credit_usd = 1.500000
where s.status = 'trial'
  and coalesce(s.trial_expires_at, s.current_period_end) > now()
  and s.trial_credit_usd > 1.500000;

commit;
