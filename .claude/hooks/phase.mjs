#!/usr/bin/env node
// Workflow state CLI used by the slash commands.
//   node .claude/hooks/phase.mjs status
//   node .claude/hooks/phase.mjs next                 -> next free plan number
//   node .claude/hooks/phase.mjs set <phase> [plan]
import fs from 'node:fs';
import path from 'node:path';
import {
  PHASES,
  ROOT,
  changedFiles,
  classify,
  emptyState,
  findPlanFile,
  headCommit,
  loadConfig,
  loadState,
  saveState,
} from './lib.mjs';

const [cmd, phaseArg, planArg] = process.argv.slice(2);
const cfg = loadConfig();
const state = loadState();
const fail = (msg) => {
  console.error(`phase: ${msg}`);
  process.exit(1);
};

function nextPlanNumber() {
  let max = 0;
  try {
    for (const n of fs.readdirSync(path.join(ROOT, cfg.plansDir))) {
      const m = n.match(/^(\d{3})-/);
      if (m) max = Math.max(max, Number(m[1]));
    }
  } catch {
    /* no plans yet */
  }
  return String(max + 1).padStart(3, '0');
}

function printStatus(st) {
  const file = findPlanFile(st.plan, cfg);
  console.log(
    [
      `phase:       ${st.phase}`,
      `plan:        ${st.plan ?? '-'}${file ? `  (${path.relative(ROOT, file)})` : ''}`,
      `plan start:  ${st.planBase ?? '-'}`,
      `phase start: ${st.phaseBase ?? '-'}`,
    ].join('\n'),
  );
}

if (cmd === 'status' || !cmd) {
  printStatus(state);
} else if (cmd === 'next') {
  console.log(nextPlanNumber());
} else if (cmd === 'set') {
  const phase = phaseArg;
  if (!PHASES.includes(phase)) fail(`unknown phase "${phase}". Use one of: ${PHASES.join(', ')}`);

  let next = { ...state };
  if (phase === 'idle') {
    next = { ...emptyState(), planBase: headCommit() };
  } else {
    const plan = planArg ?? state.plan;
    if (!plan || !/^\d{3}$/.test(plan)) fail('a three-digit plan number is required, e.g. `set implement 003`');
    if (phase !== 'plan' && !findPlanFile(plan, cfg)) fail(`no plan file ${cfg.plansDir}/${plan}-*.md`);
    if (plan !== state.plan) {
      next = { ...emptyState(), plan, planBase: headCommit() };
    }
    if (phase === 'tests') {
      const dirty = changedFiles(headCommit()).filter((f) => classify(f, cfg) === 'source');
      if (dirty.length) fail(`commit the implementation first; uncommitted application files:\n  ${dirty.join('\n  ')}`);
    }
  }
  next.phase = phase;
  next.phaseBase = headCommit();
  next.lastGreen = null;
  next.stopBlocks = 0;
  saveState(next);
  printStatus(next);
} else {
  fail(`unknown command "${cmd}". Use: status | next | set <phase> [plan]`);
}
