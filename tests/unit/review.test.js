// The reviewer decides what gets raised, so it is tested by feeding it bad results it must reject.
const { reviewRun, loadPlans, PLATFORMS } = require('../../scripts/review');

const plans = loadPlans();

function goodRun(platform) {
  const evidence = plans.flatMap((plan) => [
    ...plan.steps.filter((step) => !step.only || step.only.includes(platform))
      .map((step) => ({ useCase: plan.id, step: step.id, actual: 'max' in step ? step.max : step.expect })),
    { useCase: plan.id, finished: true, server: JSON.parse(JSON.stringify(plan.server)) },
  ]);
  return { platform, exitCode: 0, fingerprint: 'abc', evidence };
}

const review = (change = () => {}) => {
  const runs = Object.fromEntries(PLATFORMS.map((p) => [p, goodRun(p)]));
  change(runs);
  return reviewRun({ plans, runs, currentFingerprint: 'abc' });
};
const find = (run, useCase, step) => run.evidence.find((e) => e.useCase === useCase && e.step === step);
const problems = (verdict) => verdict.rows.flatMap((row) => row.problems).join('\n');

test('approves results that match the plan on all platforms', () => {
  const verdict = review();
  expect(problems(verdict)).toBe('');
  expect(verdict.passed).toBe(true);
  expect(verdict.rows).toHaveLength(plans.length * 3);
});

test.each([
  ['a platform did not run', (r) => { delete r.ios; }, 'no results for this platform'],
  ['the test tool failed', (r) => { r.android.exitCode = 1; }, 'the test runner failed'],
  ['results are old', (r) => { r.tv.fingerprint = 'old'; }, 'different code'],
  ['a test ran nothing', (r) => { r.tv.evidence = []; }, 'no evidence was recorded'],
  ['the screen showed the wrong text', (r) => { find(r.ios, 'UC-02', 'score').actual = 'Rivers 0 - 0 Comets'; }, 'expected "Rivers 1 - 0 Comets"'],
  ['the vote appeared too late', (r) => { find(r.android, 'UC-02', 'vote-visible-ms').actual = 5001; }, 'expected at most 5000'],
  ['a test stopped early', (r) => { r.tv.evidence.pop(); }, 'did not reach its end'],
  ['a step ran twice', (r) => { r.tv.evidence.push(find(r.tv, 'UC-01', 'home-rows')); }, 'recorded 2 times'],
  ['a script checks something nobody planned', (r) => { r.tv.evidence.push({ useCase: 'UC-01', step: 'extra', actual: 'x' }); }, 'not in the plan'],
  ['the screen looked right but the vote counted twice', (r) => {
    r.ios.evidence.find((e) => e.useCase === 'UC-02' && e.finished).server.votes.Rivers = 2;
  }, 'server votes'],
])('rejects when %s', (name, change, message) => {
  const verdict = review(change);
  expect(verdict.passed).toBe(false);
  expect(problems(verdict)).toContain(message);
});
