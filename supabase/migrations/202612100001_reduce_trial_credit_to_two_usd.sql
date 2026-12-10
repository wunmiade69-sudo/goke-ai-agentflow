-- Reduce the introductory AI trial allowance from $3 to $2.
-- This migration is intentionally not applied to production as part of this development task.
alter table public.subscriptions
  alter column trial_credit_usd set default 2.000000;

update public.subscriptions
set trial_credit_usd = 2.000000
where status = 'trial'
  and trial_credit_usd = 3.000000;
