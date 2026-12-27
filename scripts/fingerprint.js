// A short hash of everything that decides what a test run means: plans, apps, server and tests.
// It ties a set of results to the exact code that produced them, so old results cannot approve new scripts.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const INPUTS = ['plans', 'server', 'tests/tv', 'apps/tv', 'apps/android/app/src', 'apps/ios/App', 'apps/ios/UITests'];

function listFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.'))
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full) : [full];
    });
}

function fingerprint(root = ROOT) {
  const hash = crypto.createHash('sha256');
  const files = INPUTS.flatMap((dir) => listFiles(path.join(root, dir)))
    .map((file) => path.relative(root, file)).sort();
  for (const file of files) hash.update(file).update('\0').update(fs.readFileSync(path.join(root, file))).update('\0');
  return hash.digest('hex').slice(0, 16);
}

module.exports = { fingerprint, ROOT };
