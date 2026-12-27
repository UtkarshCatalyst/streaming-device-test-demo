// Commits the reviewed test scripts and opens a pull request: node scripts/raise-pr.js <branch> "<title>"
// Refuses unless the review approved iOS, Android and TV for exactly the code that is here now.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { fingerprint, ROOT } = require('./fingerprint');
const { PLATFORMS } = require('./review');

function whyNot(verdict, currentFingerprint) {
  if (!verdict) return 'There is no review yet. Run the tests, then npm run review.';
  if (!verdict.passed) return 'The review did not approve this run. See results/review.md.';
  const missing = PLATFORMS.filter((p) => !verdict.platforms.includes(p));
  if (missing.length) return `The review did not cover: ${missing.join(', ')}.`;
  if (verdict.fingerprint !== currentFingerprint) return 'Files changed after the review. Run the tests and the review again.';
  return null;
}

module.exports = { whyNot };

if (require.main === module) {
  const [branch, title] = process.argv.slice(2);
  if (!/^tests\/[\w-]+$/.test(branch || '') || !title) {
    console.error('Usage: node scripts/raise-pr.js tests/<name> "<title>"');
    process.exit(2);
  }
  const verdictFile = path.join(ROOT, 'results', 'verdict.json');
  const verdict = fs.existsSync(verdictFile) ? JSON.parse(fs.readFileSync(verdictFile, 'utf8')) : null;
  const reason = whyNot(verdict, fingerprint());
  if (reason) {
    console.error(`No pull request raised. ${reason}`);
    process.exit(1);
  }

  const run = (command, ...args) => execFileSync(command, args, { cwd: ROOT, encoding: 'utf8' }).trim();
  const repo = run('git', 'remote', 'get-url', 'origin').match(/([\w.-]+\/[\w.-]+?)(\.git)?$/)[1];
  if (run('git', 'branch', '--show-current') !== branch) run('git', 'switch', '-c', branch);
  // Only plans, apps and tests are checked in. Anything else in the folder is left alone.
  run('git', 'add', 'plans', 'apps', 'tests');
  if (run('git', 'diff', '--cached', '--name-only')) run('git', 'commit', '-m', title);
  run('git', 'push', '-u', 'origin', branch);
  const report = fs.readFileSync(path.join(ROOT, 'results', 'review.md'), 'utf8');
  console.log(run('gh', 'api', `repos/${repo}/pulls`, '-f', `title=${title}`, '-f', `head=${branch}`, '-f', 'base=main', '-f', `body=${report}`, '--jq', '.html_url'));
}
