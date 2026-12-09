# Production migration inventory — 9 December 2026

The production Supabase migration registry listed the following 22 applied migrations when this source package was assembled. The archive does not contain the exact SQL file for every registry entry. This inventory distinguishes exact source matches from missing source files; a similar historical filename is not treated as an exact match.

| # | Production version | Production migration name | Exact SQL in this package? |
|---:|---|---|---|
| 1 | `20261208074039` | `agentflow_multitenant_foundation` | No — only an earlier archived foundation source is retained (`202612080001_agentflow_foundation.sql`); not confirmed identical |
| 2 | `20261208074140` | `agentflow_harden_rls_functions` | No |
| 3 | `20261208132647` | `add_flutterwave_billing_preferences` | No — an earlier archived billing-preferences SQL file is retained (`202612080002_flutterwave_billing_preferences.sql`); not confirmed identical |
| 4 | `20261208150548` | `atomic_flutterwave_subscription_activation` | No |
| 5 | `20261208150607` | `expose_atomic_flutterwave_activation_to_service_role` | No |
| 6 | `20261209030627` | `agentflow_smarter_agents_and_automation` | Yes |
| 7 | `20261209030827` | `agentflow_automation_timezone_safe_recurrence` | Yes |
| 8 | `20261209031349` | `agentflow_sync_automation_run_approval_status` | Yes |
| 9 | `20261209034726` | `agentflow_configurable_usage_allowances_and_safe_enforcement` | Yes |
| 10 | `20261209034750` | `agentflow_finalize_usage_plan_lookup_fix` | Yes |
| 11 | `20261209035302` | `agentflow_post_finalize_alerts_respect_business_overrides` | Yes |
| 12 | `20261209035627` | `agentflow_service_role_only_usage_accounting_policies` | Yes |
| 13 | `20261209042010` | `agentflow_trial_credits_and_tier_rate_limits` | No |
| 14 | `20261209042312` | `agentflow_one_verified_trial_credit_per_owner` | No |
| 15 | `20261209042625` | `agentflow_platform_profit_reporting` | No |
| 16 | `20261209042657` | `agentflow_fix_decimal_cost_reservation_reporting` | No |
| 17 | `20261209042951` | `agentflow_platform_profit_token_accounting` | No |
| 18 | `20261209051050` | `agentflow_resource_entitlements_and_enforcement` | No |
| 19 | `20261209125226` | `agentflow_phase51_plan_allowances_continuation_and_revenue_cap` | No |
| 20 | `20261209135124` | `agentflow_live_channels_credentials_webhook_security` | No |
| 21 | `20261209141353` | `agentflow_x_oauth_channel_support` | No |
| 22 | `20261209141503` | `agentflow_x_oauth_state_service_rpcs` | No |

## Other historical SQL source retained

`202612090001_gemini_flash_model_replacement.sql` is present from the archived source package, but it does not appear in the current 22-entry production migration registry shown at export time. It is retained as an archived source file, not represented as an applied migration in the inventory above.

## Recovery needed for an exact reproducible database history

Recover the exact SQL files for the rows marked `No` from the private GitHub repository's migration directory or its release artifacts. Do not blindly run these files against production: the migrations are already recorded as applied. Check migration history and use a separate development database when replaying or validating them.
