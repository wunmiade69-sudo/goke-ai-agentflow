-- Historical production hotfix: the finalizer uses SELECT a.* to populate a
-- plan_usage_allowances row when joining subscriptions. The final canonical
-- function is also defined in the next migration for clean installs.
select 1;
