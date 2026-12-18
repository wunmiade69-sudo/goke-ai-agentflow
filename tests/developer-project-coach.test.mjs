import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Developer Studio requires and persists a subscribed Goke project coach", async () => {
  const ui = await read("src/DeveloperStudio.tsx");
  assert.match(ui, /goke_agent_id\?: string \| null/);
  assert.match(ui, /const coachAgentId = plannerAgentId \|\| agents\[0\]\?\.id \|\| ""/);
  assert.match(ui, /goke_agent_id: coachAgentId/);
  assert.match(ui, /generateProjectPlan\(saved, coachAgentId\)/);
  assert.match(ui, /DeveloperCoachPanel/);
  assert.match(ui, /Goke Coach/);
});

test("project coach panel persists agent assignment and conversation messages", async () => {
  const panel = await read("src/DeveloperCoachPanel.tsx");
  assert.match(panel, /developer_projects/);
  assert.match(panel, /goke_agent_id/);
  assert.match(panel, /coach_conversation_id/);
  assert.match(panel, /from\("messages"\)/);
  assert.match(panel, /agentflow-agent-chat/);
  assert.match(panel, /developerProjectId: project\.id/);
});

test("agent chat requires the saved project coach and keeps project chat history", async () => {
  const chat = await read("supabase/functions/agentflow-agent-chat/index.ts");
  assert.match(chat, /project\.goke_agent_id !== agentId/);
  assert.match(chat, /project\.coach_conversation_id !== conversationId/);
  assert.match(chat, /conversationMemoryEnabled = Boolean\(developerProjectId\)/);
  assert.match(chat, /source: developerProjectId \? 'developer_studio'/);
  assert.match(chat, /GOKE DEVELOPER PROJECT COACH/);
  assert.match(chat, /selected coding agent/);
});

test("developer coach chat never receives the business CRM action tools", async () => {
  const chat = await read("supabase/functions/agentflow-agent-chat/index.ts");
  assert.match(chat, /new Set<string>\(developerProjectId \? \[\]/);
});

test("project coach migration links the assigned agent and saved conversation", async () => {
  const migration = await read("supabase/migrations/20261218202000_goke_developer_project_coach.sql");
  assert.match(migration, /add column if not exists goke_agent_id uuid/);
  assert.match(migration, /add column if not exists coach_conversation_id uuid/);
});
