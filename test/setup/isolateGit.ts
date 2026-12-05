/**
 * Vitest setup (vite.config.ts → test.setupFiles), run before every test file.
 *
 * Git exports GIT_DIR (and sometimes GIT_WORK_TREE, GIT_INDEX_FILE, …) to commands it runs, for
 * example `git rebase -x 'npm test'`. Tests that build throw-away repositories in temp dirs would
 * then run `git init` / `git config` / `git commit` against the outer repository instead: this once
 * set core.bare = true and a fake user in this repository's .git/config. Removing the variables
 * makes every git call in tests find its repository from its cwd, as intended.
 */
const LOCATING = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_NAMESPACE',
  'GIT_PREFIX',
  'GIT_REFLOG_ACTION',
];
for (const k of LOCATING) delete process.env[k];
