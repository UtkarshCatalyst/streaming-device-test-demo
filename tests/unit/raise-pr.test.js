const { whyNot } = require('../../scripts/raise-pr');

const approved = { passed: true, fingerprint: 'abc', platforms: ['ios', 'android', 'tv'] };

test('allows an approved review of the current code on all three platforms', () => {
  expect(whyNot(approved, 'abc')).toBeNull();
});

test.each([
  ['there is no review', null, 'no review yet'],
  ['the review failed', { ...approved, passed: false }, 'did not approve'],
  ['only TV was reviewed', { ...approved, platforms: ['tv'] }, 'ios, android'],
  ['a file changed after the review', { ...approved, fingerprint: 'old' }, 'changed after the review'],
])('refuses when %s', (name, verdict, message) => {
  expect(whyNot(verdict, 'abc')).toContain(message);
});
