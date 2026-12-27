// Independent review of a test run.
//
// A green test only proves that the assertions someone wrote did pass. This review does not trust that. It compares:
//   1. the plan   (plans/*.json)              what should happen
//   2. evidence   (results/<platform>/...)    what each device actually showed
//   3. the server's own record                what really happened behind the screen
// Missing evidence is a failure, so a skipped or empty test cannot pass.
const fs = require('fs');
const path = require('path');
const { isDeepStrictEqual } = require('util');
const { fingerprint, ROOT } = require('./fingerprint');

const PLATFORMS = ['ios', 'android', 'tv'];

function reviewUseCase(plan, platform, evidence) {
  const problems = [];
  const mine = evidence.filter((entry) => entry.useCase === plan.id);
  const steps = plan.steps.filter((step) => !step.only || step.only.includes(platform));

  for (const step of steps) {
    const seen = mine.filter((entry) => entry.step === step.id);
    if (seen.length === 0) {
      problems.push(`${step.id}: no evidence was recorded`);
    } else if (seen.length > 1) {
      problems.push(`${step.id}: recorded ${seen.length} times, expected once`);
    } else if ('max' in step) {
      const value = seen[0].actual;
      if (typeof value !== 'number' || value < 0 || value > step.max) {
        problems.push(`${step.id}: expected at most ${step.max}, saw ${JSON.stringify(value)}`);
      }
    } else if (seen[0].actual !== step.expect) {
      problems.push(`${step.id}: expected "${step.expect}", saw "${seen[0].actual}"`);
    }
  }

  const known = new Set(steps.map((step) => step.id));
  for (const entry of mine) {
    if (entry.step && !known.has(entry.step)) problems.push(`${entry.step}: recorded, but not in the plan`);
  }

  const finish = mine.find((entry) => entry.finished);
  if (!finish) {
    problems.push('the test did not reach its end');
  } else {
    for (const [key, expected] of Object.entries(plan.server || {})) {
      if (!isDeepStrictEqual(finish.server[key], expected)) {
        problems.push(`server ${key}: expected ${JSON.stringify(expected)}, server has ${JSON.stringify(finish.server[key])}`);
      }
    }
  }
  return problems;
}

function reviewRun({ plans, runs, currentFingerprint, platforms = PLATFORMS }) {
  const rows = [];
  for (const platform of platforms) {
    const run = runs[platform];
    const runProblems = [];
    if (!run) runProblems.push('no results for this platform');
    else {
      if (run.exitCode !== 0) runProblems.push(`the test runner failed (exit code ${run.exitCode})`);
      if (run.fingerprint !== currentFingerprint) runProblems.push('results are from different code, so run the tests again');
    }
    for (const plan of plans) {
      const problems = run ? [...runProblems, ...reviewUseCase(plan, platform, run.evidence)] : runProblems;
      const speed = run?.evidence.find((entry) => entry.useCase === plan.id && entry.step === 'vote-visible-ms')?.actual;
      rows.push({ useCase: plan.id, title: plan.title, platform, passed: problems.length === 0, problems, speed });
    }
  }
  return { passed: rows.length > 0 && rows.every((row) => row.passed), fingerprint: currentFingerprint, platforms, rows };
}

function toMarkdown(verdict) {
  const useCases = [...new Map(verdict.rows.map((row) => [row.useCase, row.title]))];
  const cell = (id, platform) => {
    const row = verdict.rows.find((r) => r.useCase === id && r.platform === platform);
    return `${row.passed ? 'Pass' : '**FAIL**'}${row.speed === undefined ? '' : ` (vote visible in ${row.speed} ms)`}`;
  };
  const lines = [
    `## Review: ${verdict.passed ? 'approved' : 'not approved'}`, '',
    `| Use case | ${verdict.platforms.join(' | ')} |`,
    `|---|${verdict.platforms.map(() => '---').join('|')}|`,
    ...useCases.map(([id, title]) => `| ${id} ${title} | ${verdict.platforms.map((p) => cell(id, p)).join(' | ')} |`),
  ];
  const failed = verdict.rows.filter((row) => !row.passed);
  if (failed.length) {
    lines.push('', '### What did not match', '');
    for (const row of failed) for (const problem of row.problems) lines.push(`- ${row.useCase} on ${row.platform}: ${problem}`);
  }
  return lines.join('\n') + '\n';
}

function loadPlans(root = ROOT) {
  const dir = path.join(root, 'plans');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}

function loadRun(resultsDir, platform) {
  const dir = path.join(resultsDir, platform);
  if (!fs.existsSync(path.join(dir, 'run.json'))) return null;
  const evidenceFile = path.join(dir, 'evidence.jsonl');
  const evidence = fs.existsSync(evidenceFile)
    ? fs.readFileSync(evidenceFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
  return { ...JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8')), evidence };
}

module.exports = { reviewRun, reviewUseCase, toMarkdown, loadPlans, PLATFORMS };

if (require.main === module) {
  const only = process.argv.slice(2);
  const unknown = only.filter((name) => !PLATFORMS.includes(name));
  if (unknown.length) {
    console.error(`Unknown platform: ${unknown.join(', ')}. Use ${PLATFORMS.join(', ')}.`);
    process.exit(2);
  }
  const platforms = only.length ? only : PLATFORMS;
  const resultsDir = path.join(ROOT, 'results');
  const runs = Object.fromEntries(platforms.map((p) => [p, loadRun(resultsDir, p)]));
  const verdict = reviewRun({ plans: loadPlans(), runs, currentFingerprint: fingerprint(), platforms });
  const report = toMarkdown(verdict);
  fs.mkdirSync(resultsDir, { recursive: true });
  fs.writeFileSync(path.join(resultsDir, 'verdict.json'), JSON.stringify(verdict, null, 2));
  fs.writeFileSync(path.join(resultsDir, 'review.md'), report);
  console.log(report);
  process.exit(verdict.passed ? 0 : 1);
}
