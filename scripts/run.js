// Runs the tests for one platform: node scripts/run.js tv|android|ios
// Starts the mock server, clears old results, runs the platform's own test tool, then writes run.json.
const { spawnSync, spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { fingerprint, ROOT } = require('./fingerprint');

const PORT = 4600;

function iosSimulator() {
  if (process.env.IOS_SIMULATOR) return process.env.IOS_SIMULATOR;
  const { devices } = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '--json'], { encoding: 'utf8' }));
  const version = (runtime) => (runtime.match(/iOS-(\d+)-(\d+)/) || []).slice(1).map(Number);
  const runtimes = Object.keys(devices).filter((name) => /iOS-\d/.test(name) && devices[name].some((d) => d.name.startsWith('iPhone')))
    .sort((a, b) => version(b)[0] - version(a)[0] || version(b)[1] - version(a)[1]);
  if (!runtimes.length) throw new Error('No iPhone simulator found. Add one in Xcode, Settings, Components.');
  return devices[runtimes[0]].find((d) => d.name.startsWith('iPhone')).udid;
}

const COMMANDS = {
  tv: () => ['npx', ['jest', 'tests/tv', '--runInBand'], ROOT],
  android: () => ['./gradlew', ['connectedDebugAndroidTest', '--console=plain'], path.join(ROOT, 'apps/android')],
  ios: () => {
    const cwd = path.join(ROOT, 'apps/ios');
    execFileSync('xcodegen', ['generate'], { cwd, stdio: 'inherit' });
    const simulator = iosSimulator();
    if (process.env.OLD_START) return ['xcodebuild', ['test', '-project', 'DemoStream.xcodeproj', '-scheme', 'DemoStream', '-destination', `id=${simulator}`, '-derivedDataPath', 'build', 'CODE_SIGNING_ALLOWED=NO'], cwd];
    const options = ['-project', 'DemoStream.xcodeproj', '-scheme', 'DemoStream',
      '-destination', `id=${simulator}`, '-derivedDataPath', 'build', 'CODE_SIGNING_ALLOWED=NO'];
    // Build first, then wait until the simulator has finished starting. A tap sent while the computer is
    // still busy with either one can be lost, and the test then fails although the app is fine.
    execFileSync('xcodebuild', ['build-for-testing', ...options], { cwd, stdio: 'inherit' });
    execFileSync('xcrun', ['simctl', 'bootstatus', simulator, '-b'], { stdio: 'inherit' });
    return ['xcodebuild', ['test-without-building', ...options], cwd];
  },
};

async function healthy() {
  try { return (await fetch(`http://localhost:${PORT}/test/health`)).ok; } catch { return false; }
}

async function main() {
  const platform = process.argv[2];
  if (!Object.hasOwn(COMMANDS, platform)) {
    console.error('Usage: node scripts/run.js tv|android|ios');
    process.exit(2);
  }
  if (await healthy()) throw new Error(`Port ${PORT} is in use. Stop the other mock server first, so results come from a clean one.`);

  const dir = path.join(ROOT, 'results', platform);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  const server = spawn('node', ['server/server.js'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, PORT: String(PORT) } });
  let exitCode = 1;
  try {
    for (let i = 0; i < 50 && !(await healthy()); i += 1) await new Promise((r) => setTimeout(r, 100));
    const codeUnderTest = fingerprint();
    const [command, args, cwd] = COMMANDS[platform]();
    const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
    if (result.error) console.error(result.error.message);
    exitCode = result.status ?? 1;
    fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ platform, exitCode, fingerprint: codeUnderTest, finishedAt: new Date().toISOString() }, null, 2));
  } finally {
    server.kill();
  }
  process.exit(exitCode);
}

main().catch((error) => { console.error(error.message); process.exit(1); });
