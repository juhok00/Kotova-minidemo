// SessionStart hook: tells Claude the current workflow state at the start of every session.
import { findPlanFile, isGitRepo, loadConfig, loadState, readStdin, relPath } from './lib.mjs';

const input = readStdin();
const cfg = loadConfig();
const state = loadState();
const lines = [];

if (state.plan) {
  const file = findPlanFile(state.plan, cfg);
  lines.push(
    `Workflow state: phase "${state.phase}", plan ${state.plan}${file ? ` (${relPath(file)})` : ''}.`,
  );
  const s = state.sessions;
  const roles = Object.entries(s)
    .filter(([, ids]) => ids.includes(input.session_id))
    .map(([r]) => r);
  lines.push(
    roles.length
      ? `This session already acted as: ${roles.join(', ')} for this plan.`
      : 'This session has not worked on this plan yet, so it may write its tests or review it.',
  );
} else {
  lines.push(`Workflow state: phase "${state.phase}", no active plan.`);
}
lines.push('Follow CLAUDE.md: new work starts with /plan, small changes use /small.');

if (!isGitRepo()) lines.push('WARNING: not a git repository, so the workflow checks in the Stop hook are disabled.');
const missing = Object.entries(cfg.commands).filter(([, c]) => !c).map(([n]) => n);
if (missing.length)
  lines.push(`Note: no ${missing.join('/')} command configured in .claude/workflow.config.json yet.`);

process.stdout.write(
  JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: lines.join('\n') } }),
);
