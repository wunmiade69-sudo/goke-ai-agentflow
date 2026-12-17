-- Allow platform administrators to select organization names for the protected cost ledger UI.
-- Organization data remains unavailable to ordinary authenticated users.

drop policy if exists organizations_select_platform_admin on public.organizations;
create policy organizations_select_platform_admin
  on public.organizations
  for select to authenticated
  using (private.is_platform_admin((select auth.uid())));
