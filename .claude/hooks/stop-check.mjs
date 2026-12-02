// Stop hook: before Claude finishes a turn that changed code, require that
//  - lint, typecheck and tests pass (commands from .claude/workflow.config.json),
//  - CHANGELOG.md was updated when application code changed,
//  - in the tests phase, application code is identical to the implementation commit
//    (catches mutation checks that were not reverted).
// Exit code 2 sends the message back to Claude and makes it continue working.
import { spawnSync } from 'node:child_process';
import {
  ROOT,
  changedFiles,
  classify,
  isGitRepo,
  loadConfig,
  loadState,
  readStdin,
  updateState,
  treeFingerprint,
} from './lib.mjs';

readStdin();
if (!isGitRepo()) process.exit(0);

const cfg = loadConfig();
const state = loadState();
if (state.phase === 'plan' || state.phase === 'review') process.exit(0); // no code changes allowed there

const changed = changedFiles(state.planBase);
const kinds = changed.map((f) => ({ f, kind: classify(f, cfg) }));
const codeChanged = kinds.some((k) => k.kind !== 'doc');
if (!codeChanged) process.exit(0);

const fingerprint = treeFingerprint();
if (state.lastGreen === fingerprint) process.exit(0);

const problems = [];

if (state.phase === 'tests' && state.phaseBase) {
  const touched = changedFiles(state.phaseBase).filter((f) => classify(f, cfg) === 'source');
  if (touched.length)
    problems.push(
      `Application code differs from the implementation commit ${state.phaseBase.slice(0, 8)} ` +
        `(a mutation check was probably not reverted). Restore with ` +
        `\`git checkout ${state.phaseBase.slice(0, 8)} -- <file>\` and confirm \`git diff --exit-code\` is clean:\n  - ` +
        touched.join('\n  - '),
    );
}

const sourceChanged = kinds.some((k) => k.kind === 'source');
if (['implement', 'fix', 'idle'].includes(state.phase) && sourceChanged && !changed.includes(cfg.changelog))
  problems.push(`Application code changed but ${cfg.changelog} was not updated. Add an entry under "## [Unreleased]".`);

const missing = [];
for (const name of ['lint', 'typecheck', 'test']) {
  const cmd = cfg.commands[name];
  if (!cmd) {
    missing.push(name);
    continue;
  }
  const r = spawnSync(cmd, {
    cwd: ROOT,
    shell: true,
    encoding: 'utf8',
    timeout: cfg.commandTimeoutSeconds * 1000,
    env: { ...process.env, CI: 'true' },
  });
  if (r.status !== 0) {
    const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim().split('\n').slice(-40).join('\n');
    problems.push(`\`${cmd}\` failed (${r.error ? r.error.message : `exit ${r.status}`}):\n${out}`);
  }
}

// The checks above can take minutes, and another session may change the phase meanwhile.
// Save only this hook's own fields, on a fresh copy, and only when the phase it checked is
// still the current one (a result for an old phase must not land on a new one).
function saveResult(fields) {
  return updateState((fresh) => {
    if (fresh.phase !== state.phase || fresh.plan !== state.plan || fresh.phaseBase !== state.phaseBase)
      return false;
    Object.assign(fresh, fields);
  });
}

if (problems.length === 0) {
  saveResult({ lastGreen: fingerprint, stopBlocks: 0 });
  if (missing.length)
    process.stdout.write(
      JSON.stringify({
        systemMessage: `Workflow: no ${missing.join('/')} command set in .claude/workflow.config.json, so those checks were skipped.`,
      }),
    );
  process.exit(0);
}

const attempt = loadState().stopBlocks + 1;
if (attempt > cfg.maxConsecutiveStopBlocks) {
  saveResult({ stopBlocks: 0 });
  process.stdout.write(
    JSON.stringify({
      systemMessage: `Workflow checks still failing after ${cfg.maxConsecutiveStopBlocks} attempts; stopping so you can decide:\n\n${problems.join('\n\n')}`,
    }),
  );
  process.exit(0);
}
saveResult({ stopBlocks: attempt });
process.stderr.write(
  `[workflow] Checks failed. Fix these before finishing (attempt ${attempt}/${cfg.maxConsecutiveStopBlocks}):\n\n` +
    problems.join('\n\n'),
);
process.exit(2);
