import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Business Knowledge explains expired plans and directs owners to billing", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /trial_expires_at\?\: string \| null/);
  assert.match(app, /current_period_end,trial_expires_at/);
  assert.match(app, /plan has expired\|subscription\.\*expired\|trial\.\*expired/i);
  assert.match(app, /setKnowledgeFormError\(\x27Your \x27 \+ pretty\(subscription\?\.plan_code/);
  assert.match(app, /Renew or upgrade your plan in Plan & billing/);
  assert.match(app, /Open Plan &amp; billing/);
  assert.match(app, /setPage\('usage'\)/);
});

test("Business Knowledge explains allowance exhaustion without exposing raw database errors", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /knowledge source limit\|max_knowledge_sources\|knowledge\.\*limit/i);
  assert.match(app, /reached the business-knowledge allowance/);
  assert.match(app, /Remove an unused source or upgrade in Plan & billing/);
});
