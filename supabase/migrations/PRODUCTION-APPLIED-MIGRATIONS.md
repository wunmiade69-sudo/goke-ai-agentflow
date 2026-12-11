# Production migration inventory — verified 11 December 2026

Supabase project: `wfspgiuhyiopuduylrpf`

The production migration registry currently reports 29 applied migrations. This is a state inventory only; it is **not** a replay script. A tracked migration filename is identified separately from the production registry version because some preserved source files use a different timestamp.

| # | Production version | Production migration name | Source coverage in repository |
|---:|---|---|---|
| 1 | `20261208074039` | `agentflow_multitenant_foundation` | Earlier archived foundation SQL exists, not confirmed identical |
| 2 | `20261208074140` | `agentflow_harden_rls_functions` | Exact source not currently tracked |
| 3 | `20261208132647` | `add_flutterwave_billing_preferences` | Earlier archived billing-preferences SQL exists, not confirmed identical |
| 4 | `20261208150548` | `atomic_flutterwave_subscription_activation` | Exact source not currently tracked |
| 5 | `20261208150607` | `expose_atomic_flutterwave_activation_to_service_role` | Exact source not currently tracked |
| 6 | `20261209030627` | `agentflow_smarter_agents_and_automation` | Source tracked: `20261209030627_agentflow_smarter_agents_and_automation.sql` |
| 7 | `20261209030827` | `agentflow_automation_timezone_safe_recurrence` | Source tracked: `20261209030827_agentflow_automation_timezone_safe_recurrence.sql` |
| 8 | `20261209031349` | `agentflow_sync_automation_run_approval_status` | Source tracked: `20261209031349_agentflow_sync_automation_run_approval_status.sql` |
| 9 | `20261209034726` | `agentflow_configurable_usage_allowances_and_safe_enforcement` | Source tracked: `20261209034726_agentflow_configurable_usage_allowances_and_safe_enforcement.sql` |
| 10 | `20261209034750` | `agentflow_finalize_usage_plan_lookup_fix` | Source tracked: `20261209034750_agentflow_finalize_usage_plan_lookup_fix.sql` |
| 11 | `20261209035302` | `agentflow_post_finalize_alerts_respect_business_overrides` | Source tracked: `20261209035302_agentflow_post_finalize_alerts_respect_business_overrides.sql` |
| 12 | `20261209035627` | `agentflow_service_role_only_usage_accounting_policies` | Source tracked: `20261209035627_agentflow_service_role_only_usage_accounting_policies.sql` |
| 13 | `20261209042010` | `agentflow_trial_credits_and_tier_rate_limits` | Exact source not currently tracked |
| 14 | `20261209042312` | `agentflow_one_verified_trial_credit_per_owner` | Exact source not currently tracked |
| 15 | `20261209042625` | `agentflow_platform_profit_reporting` | Exact source not currently tracked |
| 16 | `20261209042657` | `agentflow_fix_decimal_cost_reservation_reporting` | Exact source not currently tracked |
| 17 | `20261209042951` | `agentflow_platform_profit_token_accounting` | Exact source not currently tracked |
| 18 | `20261209051050` | `agentflow_resource_entitlements_and_enforcement` | Exact source not currently tracked |
| 19 | `20261209125226` | `agentflow_phase51_plan_allowances_continuation_and_revenue_cap` | Exact source not currently tracked; production function/schema confirms live allowances |
| 20 | `20261209135124` | `agentflow_live_channels_credentials_webhook_security` | Exact source not currently tracked |
| 21 | `20261209141353` | `agentflow_x_oauth_channel_support` | Exact source not currently tracked |
| 22 | `20261209141503` | `agentflow_x_oauth_state_service_rpcs` | Exact source not currently tracked |
| 23 | `20261210081819` | `reduce_trial_credit_to_1_50` | Source tracked: `20261210060237_reduce_trial_credit_to_1_50.sql` (timestamp differs) |
| 24 | `20261211021257` | `goke_developer_studio` | Source tracked: `202612110001_goke_developer_studio.sql` (timestamp differs) |
| 25 | `20261211021613` | `developer_studio_policy_indexes` | Source tracked: `202612110002_developer_studio_policy_indexes.sql` (timestamp differs) |
| 26 | `20261211051026` | `goke_remote_workstation_bridge` | Source tracked: `20261211090000_goke_remote_workstation_bridge.sql` (timestamp differs) |
| 27 | `20261211073202` | `goke_community_operations_foundation` | Source tracked: `20261211130000_goke_community_operations_foundation.sql` (timestamp differs) |
| 28 | `20261211073206` | `goke_community_review_rpc` | Source tracked: `20261211150000_goke_community_review_rpc.sql` (timestamp differs) |
| 29 | `20261211083509` | `goke_community_missions_rewards` | Source tracked: `20261211160000_goke_community_missions_rewards.sql` (timestamp differs) |

## Pending Phase 6 migration

The following migration is present in the merged GitHub main branch but is **not applied** to production:

- `20261211170000_goke_x_community_engagement.sql`
- Intended migration name: `goke_x_community_engagement`

Do not deploy the Phase 6 gateway implementation without reviewing and applying its matching migration first. Run its X test checklist against a non-customer account.

## Historical source recovery

The following source files are not confirmed exact copies of their production registry entries: foundation hardening, billing activation/grants, trial allowance/accounting, profit reporting, resource entitlements, paid usage caps and earlier channel/X OAuth foundations. Keep this list current as the original migration files are recovered.

**Never** run `supabase db push`, reset production, or replay an already-applied SQL change using this incomplete source inventory.
