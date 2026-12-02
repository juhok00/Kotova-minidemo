// Shared helpers for the workflow hooks. No dependencies beyond Node itself.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function findRoot() {
  if (process.env.CLAUDE_PROJECT_DIR) return process.env.CLAUDE_PROJECT_DIR;
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return process.cwd();
  }
}

export const ROOT = findRoot();
const STATE_FILE = path.join(ROOT, '.claude', 'state', 'workflow.json');
const CONFIG_FILE = path.join(ROOT, '.claude', 'workflow.config.json');

export const PHASES = ['idle', 'plan', 'implement', 'tests', 'review', 'fix'];

const DEFAULT_CONFIG = {
  baseBranch: 'main',
  plansDir: 'docs/plans',
  changelog: 'CHANGELOG.md',
  bugLog: 'docs/BUGS.md',
  commands: { lint: '', typecheck: '', test: '' },
  commandTimeoutSeconds: 300,
  maxConsecutiveStopBlocks: 3,
  testFileGlobs: ['**/*.test.*', '**/*.spec.*', '**/__tests__/**', 'tests/**', 'e2e/**'],
  // Files that are neither application code nor tests (docs, tooling config for Claude).
  nonCodeGlobs: ['**/*.md', 'docs/**', '.claude/**', '.gitignore', '.env.example'],
};

export function readStdin() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function loadConfig() {
  let user = {};
  try {
    user = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch {
    /* use defaults */
  }
  return { ...DEFAULT_CONFIG, ...user, commands: { ...DEFAULT_CONFIG.commands, ...(user.commands || {}) } };
}

export function emptyState() {
  return {
    phase: 'idle',
    plan: null,
    planBase: null, // commit when the plan started (for review diffs and changelog checks)
    phaseBase: null, // commit when the current phase started (tests phase: the implementation commit)
    sessions: { implement: [], tests: [], review: [], fix: [] },
    lastGreen: null,
    stopBlocks: 0,
  };
}

export function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const base = emptyState();
    return { ...base, ...s, sessions: { ...base.sessions, ...(s.sessions || {}) } };
  } catch {
    return emptyState();
  }
}

/** Writes to a temp file and renames it, so a hook in another session never reads half a file. */
export function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  const tmp = `${STATE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n');
  fs.renameSync(tmp, STATE_FILE);
}

/**
 * Re-reads the state, applies `change` to that fresh copy and saves it. Parallel sessions share
 * one state file, so a hook must never write back a copy it read earlier: the Stop hook runs for
 * minutes, and saving its old copy undid a `phase.mjs set` made meanwhile in another session.
 * `change` may return false to skip the save.
 */
export function updateState(change) {
  const state = loadState();
  if (change(state) === false) return state;
  saveState(state);
  return state;
}

export function git(args) {
  try {
    return execFileSync('git', args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024,
    }).trimEnd();
  } catch {
    return null;
  }
}

export const isGitRepo = () => git(['rev-parse', '--is-inside-work-tree']) === 'true';
export const headCommit = () => git(['rev-parse', '--verify', '-q', 'HEAD']);

export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

export const matchesAny = (file, globs) => globs.some((g) => globToRegExp(g).test(file));

export function relPath(p) {
  const abs = path.isAbsolute(p) ? p : path.join(ROOT, p);
  return path.relative(ROOT, abs).split(path.sep).join('/');
}

export function classify(file, cfg) {
  if (matchesAny(file, cfg.testFileGlobs)) return 'test';
  if (matchesAny(file, cfg.nonCodeGlobs)) return 'doc';
  return 'source';
}

/** Files changed since `base` (committed or not), plus untracked files. */
export function changedFiles(base) {
  const files = new Set();
  const add = (out) => out && out.split('\n').filter(Boolean).forEach((f) => files.add(f));
  if (base) add(git(['diff', '--name-only', base]));
  else if (headCommit()) add(git(['diff', '--name-only', 'HEAD']));
  else add(git(['ls-files']));
  add(git(['ls-files', '--others', '--exclude-standard']));
  return [...files];
}

/** Fingerprint of the working tree, so unchanged trees are not re-checked every turn. */
export function treeFingerprint() {
  const h = createHash('sha256');
  h.update(headCommit() || 'no-head');
  h.update(git(['diff', 'HEAD']) ?? git(['diff']) ?? '');
  const untracked = (git(['ls-files', '--others', '--exclude-standard']) || '').split('\n').filter(Boolean);
  for (const f of untracked) {
    h.update(f);
    try {
      h.update(fs.readFileSync(path.join(ROOT, f)));
    } catch {
      /* ignore unreadable */
    }
  }
  return h.digest('hex');
}

export function findPlanFile(plan, cfg) {
  if (!plan) return null;
  const dir = path.join(ROOT, cfg.plansDir);
  try {
    const f = fs.readdirSync(dir).find((n) => n.startsWith(`${plan}-`) && n.endsWith('.md'));
    return f ? path.join(dir, f) : null;
  } catch {
    return null;
  }
}

export function planStatus(plan, cfg) {
  const file = findPlanFile(plan, cfg);
  if (!file) return null;
  const m = fs.readFileSync(file, 'utf8').match(/^\*\*Status:\*\*\s*([A-Za-z ]+)/m);
  return m ? m[1].trim() : null;
}
