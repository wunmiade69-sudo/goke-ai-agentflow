import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(
  new URL("../supabase/migrations/20261217080000_agentflow_combined_plan_cost_ceiling.sql", import.meta.url),
  "utf8"
);

test("creates an organization-scoped USD operating cost ledger with platform-admin RLS", () => {
  assert.match(migration, /create table if not exists public\.organization_operating_cost_events/i);
  assert.match(migration, /amount_usd numeric\(14,8\) not null check \(amount_usd > 0\)/i);
  assert.match(migration, /private\.is_platform_admin\(\(select auth\.uid\(\)\)\)/i);
  assert.match(migration, /shared platform expenses must be allocated per organization/i);
});

test("separates the 20% AI cap from the 30% combined cost ceiling", () => {
  assert.match(migration, /max_monthly_combined_cost_usd numeric\(14,6\)/i);
  assert.match(migration, /round\(p\.amount \* 0\.30, 6\)/i);
  assert.match(migration, /effective_paid_period_combined_cost_cap/i);
  assert.match(migration, /round\(v_paid_usd \* 0\.30, 6\)/i);
  assert.match(migration, /monthly_combined_cost_limit/);
  assert.match(migration, /The 30% combined ceiling is always hard/i);
});

test("counts allocated non-AI costs with AI reservations before allowing a request", () => {
  assert.match(migration, /sum\(amount_usd\).*organization_operating_cost_events/is);
  assert.match(migration, /v_next_combined_cost\s*>\s*v_max_combined_cost/i);
  assert.match(migration, /v_next_combined_cost := v_next_spend \+ v_used_operating_cost/i);
  assert.match(migration, /combined_cost/);
});

test("includes combined costs in final usage alerts and platform profit reporting", () => {
  assert.match(migration, /combined monthly cost ceiling/i);
  assert.match(migration, /recordedOperatingCostUsd/);
  assert.match(migration, /estimatedCombinedCostUsd/);
  assert.match(migration, /estimatedContributionAfterTrackedCostsUsd/);
  assert.match(migration, /contributionNote/i);
  assert.match(migration, /remain incomplete until recorded in the ledger/i);
});
