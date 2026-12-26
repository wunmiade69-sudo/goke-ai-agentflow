import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Exercise the request policy without starting the Deno server or calling providers.
const source = readFileSync(new URL('../supabase/functions/agentflow-agent-chat/index.ts', import.meta.url), 'utf8');
function block(start, end) {
  const offset = source.indexOf(start);
  const stop = source.indexOf(end, offset);
  assert.ok(offset >= 0 && stop > offset);
  return source.slice(offset, stop);
}
const browse = new Function('message', 'developerProjectId', ts.transpile(
  block('function isExplicitWebBrowsingRequest', 'function providerOutputWasTruncated') +
  'const explicitWebBrowsingRequest = isExplicitWebBrowsingRequest(message);' +
  block('const webBrowsingRequested =', 'const requestedMemoryTurns =') + 'return webBrowsingRequested;'
));
test('coach keeps project follow-ups local and supports requested research', () => {
  assert.equal(browse('What is our current task?', 'project'), false);
  assert.equal(browse('What did we decide?', 'project'), false);
  assert.equal(browse('Research online before planning.', 'project'), true);
  assert.equal(browse('Search the web for Supabase docs', 'project'), true);
});

test('history cannot skip a correction and resurrect an obsolete choice', () => {
  const trim = new Function('conversationHistory', ts.transpile(block('let historyChars =', 'const provider = agent.model_provider') + 'return conversationHistory;'));
  const recent = ['a'.repeat(3500), 'b'.repeat(3500)].map(content => ({content}));
  const turns = [{content:'Use SQLite'}, {content:'Switch to Postgres'.padEnd(1200)}, ...recent];
  assert.deepEqual(trim(turns).map(t => t.content.length), [3500, 3500]);
});
test('profit report respects the selected historical month', () => {
  const month = new Function('requestedMonth', block('const monthStart =', 'const { data: report, error }') + 'return monthStart;');
  assert.equal(month('2022-02-01'), '2022-02-01');
  assert.equal(month('2022-13-01'), month(''));
});
