// PreToolUse hook for Edit|Write|MultiEdit|NotebookEdit.
// Enforces which files may be edited in each phase, and that tests and reviews
// come from sessions that did not write the code under test.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, classify, loadConfig, loadState, planStatus, readStdin, relPath, updateState } from './lib.mjs';

const input = readStdin();
const filePath = input.tool_input?.file_path || input.tool_input?.notebook_path;
if (!filePath) process.exit(0);

const file = relPath(filePath);
if (file.startsWith('..')) process.exit(0); // outside the project: not ours to police

const cfg = loadConfig();
const state = loadState();
const sid = input.session_id || 'unknown';
const s = state.sessions;

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `[workflow] ${reason}`,
      },
    }),
  );
  process.exit(0);
}

// Adds this session to the role on a fresh copy of the state, so a phase change made by another
// session since this hook started is never overwritten.
function record(role) {
  if (s[role].includes(sid)) return;
  updateState((fresh) => {
    if (fresh.phase !== state.phase || fresh.plan !== state.plan) return false;
    if (fresh.sessions[role].includes(sid)) return false;
    fresh.sessions[role].push(sid);
  });
}

if (file.startsWith('.claude/state/')) {
  deny('Workflow state may only be changed with `node .claude/hooks/phase.mjs`.');
}

const kind = classify(file, cfg);
const isWorkflowDoc = file.startsWith(`${cfg.plansDir}/`) || file === cfg.bugLog;
const plan = state.plan;

switch (state.phase) {
  case 'plan':
    if (!isWorkflowDoc)
      deny(`Phase 1 (plan ${plan}): only the plan file and the bug log may be edited until the user approves the plan.`);
    break;

  case 'implement': {
    const status = planStatus(plan, cfg);
    if (!isWorkflowDoc && status !== 'Approved' && status !== 'In review')
      deny(`Plan ${plan} is not approved (status: ${status ?? 'missing'}). Ask the user to approve it first.`);
    if (kind === 'test' && !fs.existsSync(path.join(ROOT, file)))
      deny('New tests are written by a separate session (/write-tests). Only update existing tests the plan deliberately changes.');
    record('implement');
    break;
  }

  case 'tests':
    if (s.implement.includes(sid) || s.fix.includes(sid))
      deny(`This session wrote code for plan ${plan}, so it must not write its tests. Ask the user to start a new session and run /write-tests ${plan}.`);
    if (s.review.includes(sid)) deny(`This session reviewed plan ${plan}; it must not write its tests.`);
    record('tests');
    break;

  case 'review':
    if ([...s.implement, ...s.tests, ...s.fix].includes(sid))
      deny(`This session wrote code or tests for plan ${plan}, so it cannot review it. Ask the user to start a new session and run /review ${plan}.`);
    if (!isWorkflowDoc) deny('The reviewer only reports findings (plan file and bug log). It does not change code.');
    record('review');
    break;

  case 'fix':
    if (s.review.includes(sid))
      deny(`This session reviewed plan ${plan}; fixes must come from a different session.`);
    if (kind === 'test' && s.implement.includes(sid))
      deny(`This session implemented plan ${plan}; test changes go through /write-tests ${plan} in a new session.`);
    record('fix');
    break;

  default: // idle: small changes, no restrictions here (the Stop hook still checks)
    break;
}

process.exit(0);
