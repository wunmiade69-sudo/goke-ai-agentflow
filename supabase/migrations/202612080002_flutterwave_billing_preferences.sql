-- Store a business-level Flutterwave currency preference.
-- Currency support reflects Flutterwave's published card-collection list;
-- the available method/currency combination still depends on merchant country and account.

create table if not exists public.organization_billing_preferences (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  currency text not null default 'NGN'
    check (currency in ('NGN','USD','GBP','EUR','CAD','GHS','KES','ZAR','XAF','XOF','UGX','TZS','RWF','SLL','ZMW','EGP','COP')),
  payment_provider text not null default 'flutterwave'
    check (payment_provider = 'flutterwave'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.organization_billing_preferences enable row level security;
grant select, insert, update on public.organization_billing_preferences to authenticated;

create policy organization_billing_preferences_select_admin
  on public.organization_billing_preferences
  for select to authenticated
  using (private.has_org_role(organization_id, array['owner','admin']::text[]));

create policy organization_billing_preferences_insert_admin
  on public.organization_billing_preferences
  for insert to authenticated
  with check (private.has_org_role(organization_id, array['owner','admin']::text[]));

create policy organization_billing_preferences_update_admin
  on public.organization_billing_preferences
  for update to authenticated
  using (private.has_org_role(organization_id, array['owner','admin']::text[]))
  with check (private.has_org_role(organization_id, array['owner','admin']::text[]));

-- Expand the payment/subscription currency fields for Flutterwave card collections.
alter table public.subscriptions drop constraint if exists subscriptions_currency_check;
alter table public.subscriptions
  add constraint subscriptions_currency_check
  check (currency in ('NGN','USD','GBP','EUR','CAD','GHS','KES','ZAR','XAF','XOF','UGX','TZS','RWF','SLL','ZMW','EGP','COP'));

alter table public.payments drop constraint if exists payments_currency_check;
alter table public.payments
  add constraint payments_currency_check
  check (currency in ('NGN','USD','GBP','EUR','CAD','GHS','KES','ZAR','XAF','XOF','UGX','TZS','RWF','SLL','ZMW','EGP','COP'));

-- Keep the subscription's currency and provider in sync with the protected preference record.
create or replace function private.sync_business_billing_preference()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.subscriptions
    set currency = new.currency,
        provider = new.payment_provider,
        updated_at = now()
  where organization_id = new.organization_id;
  return new;
end;
$$;

revoke all on function private.sync_business_billing_preference() from public, anon, authenticated;

drop trigger if exists organization_billing_preferences_sync_subscription
  on public.organization_billing_preferences;
create trigger organization_billing_preferences_sync_subscription
  after insert or update of currency, payment_provider
  on public.organization_billing_preferences
  for each row execute function private.sync_business_billing_preference();

create trigger organization_billing_preferences_set_updated_at
  before update on public.organization_billing_preferences
  for each row execute function private.set_updated_at();

-- Seed existing businesses and keep new business accounts provisioned through the creator trigger.
insert into public.organization_billing_preferences (organization_id, currency, payment_provider)
select o.id,
       case when s.currency in ('NGN','USD','GBP','EUR','CAD','GHS','KES','ZAR','XAF','XOF','UGX','TZS','RWF','SLL','ZMW','EGP','COP')
            then s.currency else 'NGN' end,
       'flutterwave'
from public.organizations o
left join public.subscriptions s on s.organization_id = o.id
on conflict (organization_id) do nothing;

create or replace function private.add_org_creator_as_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.organization_members(organization_id,user_id,role,status)
  values(new.id,new.created_by,'owner','active')
  on conflict(organization_id,user_id) do nothing;

  insert into public.subscriptions(organization_id,plan_code,status,currency)
  values(new.id,'starter','trial','NGN')
  on conflict(organization_id) do nothing;

  insert into public.organization_billing_preferences(organization_id,currency,payment_provider)
  values(new.id,'NGN','flutterwave')
  on conflict(organization_id) do nothing;

  return new;
end;
$$;
