import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(new URL("../supabase/migrations/20261217062611_agentflow_usage_reservation_exactly_once_and_failed_token_accounting.sql", import.meta.url), "utf8");
const reserveFunction = migration.slice(
  migration.indexOf("CREATE OR REPLACE FUNCTION private.reserve_ai_usage"),
  migration.indexOf("CREATE OR REPLACE FUNCTION private.finalize_ai_usage")
);
const finalizeFunction = migration.slice(
  migration.indexOf("CREATE OR REPLACE FUNCTION private.finalize_ai_usage")
);

test("usage events are linked to one reservation exactly once", () => {
  assert.match(migration, /add column if not exists reservation_id uuid/i);
  assert.match(migration, /foreign key \(reservation_id\)[\s\S]*references public\.usage_reservations\(id\)/i);
  assert.match(migration, /create unique index if not exists usage_events_reservation_id_uidx[\s\S]*where reservation_id is not null/i);
  assert.match(finalizeFunction, /organization_id,agent_id,reservation_id,event_type,quantity,unit/);
});

test("failed provider tokens are retained in event rows and plan token totals", () => {
  assert.match(finalizeFunction, /'input_tokens',greatest\(coalesce\(p_input_tokens,0\),0\)/);
  assert.match(finalizeFunction, /'output_tokens',greatest\(coalesce\(p_output_tokens,0\),0\)/);
  assert.match(finalizeFunction, /actual_tokens=v_total_tokens/);
  assert.match(finalizeFunction, /event_type in \('agent_message','agent_message_failed'\) and unit='token'/);
  assert.match(reserveFunction, /event_type in \('agent_message','agent_message_failed'\) and unit='token'/);
});

test("expired reservations remain budget holds and can still be finalized", () => {
  assert.match(finalizeFunction, /status not in \('reserved','expired'\)/);
  assert.match(reserveFunction, /status in \('reserved','expired'\)/);
  const inflightQuery = reserveFunction.slice(reserveFunction.indexOf("select count(*) into v_inflight"));
  assert.match(inflightQuery, /status='reserved'/);
});

test("both replaced SQL functions terminate as separate statements", () => {
  assert.equal((migration.match(/\$function\$;/g) ?? []).length, 2);
});
