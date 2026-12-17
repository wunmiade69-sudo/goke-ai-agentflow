import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261217090000_agentflow_platform_admin_operating_cost_organization_picker.sql", import.meta.url), "utf8");

test("platform organization picker remains restricted by the platform-admin RLS predicate", () => {
  assert.match(migration, /organizations_select_platform_admin/i);
  assert.match(migration, /private\.is_platform_admin\(\(select auth\.uid\(\)\)\)/i);
  assert.match(app, /supabase\.from\('organizations'\)\.select\('id,name'\)/);
});

test("operating-cost entry writes only the supported categories and USD ledger fields", () => {
  assert.match(app, /supabase\.from\('organization_operating_cost_events'\)\.insert/);
  assert.match(app, /organization_id:\s*operatingCostDraft\.organizationId/);
  assert.match(app, /period_start:\s*operatingCostDraft\.periodStart/);
  assert.match(app, /amount_usd:\s*amount/);
  assert.match(app, /payment_processing/);
  assert.match(app, /allocation/);
});

test("operating-cost UI is visible only in the platform-admin finance report", () => {
  assert.match(app, /monthlyUsage\?\.isPlatformAdmin && <section className="panel platform-finance-panel">/);
  assert.match(app, /Operating-cost ledger/);
  assert.match(app, /unrecorded costs are not included/i);
});
