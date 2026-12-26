export function planRows(phases: unknown, organizationId: string, projectId: string) {
  if (!Array.isArray(phases)) throw new Error('Missing plan phases. Try generating again.');
  const ids: string[] = [];
  const rows = phases.flatMap(phase => {
    if (!Array.isArray(phase?.tasks)) throw new Error('Missing phase tasks. Try generating again.');
    return phase.tasks.map((item: Record<string, unknown>) => {
      if (typeof item?.title !== 'string' || !item.title.trim()) throw new Error('Missing task title. Try generating again.');
      const deps = item.depends_on ?? [];
      if (!Array.isArray(deps) || deps.some(n => !Number.isInteger(n) || n < 0 || n >= ids.length)) {
        throw new Error('Invalid task dependency. Try generating again.');
      }
      const dependency_task_ids = deps.map(n => ids[n]);
      const id = crypto.randomUUID();
      ids.push(id);
      return {
        id, organization_id: organizationId, project_id: projectId, phase: Number(phase.phase) || 1,
        title: item.title.trim().slice(0, 180), description: String(item.description ?? '').slice(0, 8000),
        acceptance_criteria: Array.isArray(item.acceptance_criteria) ? item.acceptance_criteria.filter(c => typeof c === 'string') : [],
        dependency_task_ids, status: 'ready',
        priority: ['low','medium','high','critical'].includes(String(item.priority)) ? item.priority : 'medium'
      };
    });
  });
  if (!rows.length) throw new Error('Empty task plan. Try generating again.');
  return rows;
}
