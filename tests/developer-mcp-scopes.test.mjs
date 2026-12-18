import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("new project MCP tokens default to read-only and validate owner-selected scopes", async () => {
  const gateway = await read("supabase/functions/agentflow-developer-mcp/index.ts");
  assert.match(gateway, /Array\.isArray\(body\.scopes\) \? body\.scopes : \["project:read"\]/);
  assert.match(gateway, /CONNECTOR_SCOPE_ALLOWLIST = new Set\(\["project:read", "tasks:write", "events:write"\]\)/);
  assert.match(gateway, /!scopes\.includes\("project:read"\)/);
  assert.match(gateway, /scopes\.includes\("tasks:write"\) !== scopes\.includes\("events:write"\)/);
  assert.match(gateway, /scopes\s*\n\s*\}\);/);
});

test("MCP tools/list only advertises actions allowed by the connector scopes", async () => {
  const gateway = await read("supabase/functions/agentflow-developer-mcp/index.ts");
  assert.match(gateway, /const canRead = scopes\.includes\("project:read"\)/);
  assert.match(gateway, /const canWrite = scopes\.includes\("tasks:write"\) && scopes\.includes\("events:write"\)/);
  assert.match(gateway, /toolDefinitions\.filter\(\(tool\) => readOnlyTools\.has\(tool\.name\) \? canRead : canWrite\)/);
  assert.match(gateway, /requiredScopes\.some\(\(scope\) => !grantedScopes\.includes\(scope\)\)/);
});

test("Developer Studio makes write access an explicit opt-in and reports saved scopes", async () => {
  const ui = await read("src/DeveloperStudio.tsx");
  assert.match(ui, /useState\(false\);\s*\n\s*const \[newTokenScopes/);
  assert.match(ui, /Allow task and workflow writes/);
  assert.match(ui, /checked=\{connectorWriteAccess\}/);
  assert.match(ui, /connectorWriteAccess \? \["tasks:write", "events:write"\]/);
  assert.match(ui, /Permissions: \{newTokenScopes\.includes\("tasks:write"\)/);
  assert.match(ui, /item\.scopes\?\.includes\("tasks:write"\)/);
});

test("project connector inventory returns the stored scopes for each token", async () => {
  const gateway = await read("supabase/functions/agentflow-developer-mcp/index.ts");
  assert.match(gateway, /select\("id,label,provider,token_prefix,scopes,created_at,last_used_at,revoked_at"\)/);
});
