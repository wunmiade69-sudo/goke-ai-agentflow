import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
const js = ts.transpile(readFileSync(new URL('../src/planRows.ts', import.meta.url), 'utf8'), {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022});
const { planRows } = await import('data:text/javascript,' + encodeURIComponent(js));
const phases = dep => [{phase:1,tasks:[{title:'Schema'}]}, {phase:2,tasks:[{title:'Form',depends_on:[dep]}]}];
test('cross-phase dependencies resolve to the batch IDs', () => {
  const rows = planRows(phases(0), 'org', 'project');
  assert.deepEqual(rows[1].dependency_task_ids, [rows[0].id]);
  assert.notEqual(rows[0].id,rows[1].id);
  assert.equal(rows[1].project_id,'project');
});
test('invalid dependencies never silently turn into unblocked tasks', () => {
  for (const dep of [1,2,-1,null,0.5]) assert.throws(() => planRows(phases(dep),'org','project'), /dependency/);
});
