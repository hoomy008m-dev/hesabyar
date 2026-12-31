#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '..', 'project-plan.json');
const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
const errors = [];
if (plan.schemaVersion !== 1) errors.push('Unsupported schemaVersion');
if (!Array.isArray(plan.tasks) || !Array.isArray(plan.gates)) errors.push('tasks and gates must be arrays');
const ids = new Set();
for (const task of plan.tasks || []) {
  if (!task.id || ids.has(task.id)) errors.push('Missing or duplicate task id: ' + task.id);
  ids.add(task.id);
  if (!['planned', 'in_progress', 'blocked', 'done'].includes(task.status)) errors.push('Invalid status: ' + task.id);
  if (!Array.isArray(task.dependsOn) || !Array.isArray(task.acceptance) || !task.acceptance.length) errors.push('Missing dependencies or acceptance criteria: ' + task.id);
}
for (const task of plan.tasks || []) for (const dep of task.dependsOn || []) if (!ids.has(dep)) errors.push('Unknown dependency ' + dep + ' for ' + task.id);
const visiting = new Set(), visited = new Set();
function visit(id) {
  if (visiting.has(id)) { errors.push('Dependency cycle detected at ' + id); return; }
  if (visited.has(id)) return;
  visiting.add(id);
  const task = plan.tasks.find(x => x.id === id);
  for (const dep of task?.dependsOn || []) visit(dep);
  visiting.delete(id); visited.add(id);
}
for (const id of ids) visit(id);
if (errors.length) { console.error('Project plan validation failed:\n- ' + errors.join('\n- ')); process.exit(1); }
const done = plan.tasks.filter(x => x.status === 'done').length;
console.log('Project plan valid: ' + plan.tasks.length + ' tasks, ' + plan.gates.length + ' quality gates, ' + done + ' completed.');
