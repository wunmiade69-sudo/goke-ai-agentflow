-- Explicitly scope the accounting/reservation tables to server-side service_role callers.
-- Signed-in browser users and anonymous clients have no policy and no table grants.
drop policy if exists usage_periods_service_role_all on public.usage_periods;
create policy usage_periods_service_role_all on public.usage_periods
for all to service_role using (true) with check (true);

drop policy if exists usage_reservations_service_role_all on public.usage_reservations;
create policy usage_reservations_service_role_all on public.usage_reservations
for all to service_role using (true) with check (true);
