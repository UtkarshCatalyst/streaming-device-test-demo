// Runs the tests for one platform: node scripts/run.js tv|android|ios [--watch]
// --watch shows the app on screen, pauses after each step so a person can follow, and saves a video in videos/.
// Starts the mock server, clears old results, runs the platform's own test tool, then writes run.json.
const { spawnSync, spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fingerprint, ROOT } = require('./fingerprint');
const { record } = require('./video');

const PORT = 4600;
const WATCH = process.argv.includes('--watch');

function iosSimulator() {
  if (process.env.IOS_SIMULATOR) return process.env.IOS_SIMULATOR;
  const { devices } = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '--json'], { encoding: 'utf8' }));
  const version = (runtime) => (runtime.match(/iOS-(\d+)-(\d+)/) || []).slice(1).map(Number);
  const runtimes = Object.keys(devices).filter((name) => /iOS-\d/.test(name) && devices[name].some((d) => d.name.startsWith('iPhone')))
    .sort((a, b) => version(b)[0] - version(a)[0] || version(b)[1] - version(a)[1]);
  if (!runtimes.length) throw new Error('No iPhone simulator found. Add one in Xcode, Settings, Components.');
  return devices[runtimes[0]].find((d) => d.name.startsWith('iPhone')).udid;
}

// The Android build needs Java 17. A Mac can have several versions, so pick it even when another is the default.
function java17() {
  if (process.platform !== 'darwin' || process.env.JAVA_HOME) return process.env;
  try {
    return { ...process.env, JAVA_HOME: execFileSync('/usr/libexec/java_home', ['-F', '-v', '17'], { encoding: 'utf8' }).trim() };
  } catch {
    throw new Error('Java 17 is not installed. Get it from https://adoptium.net, then try again.');
  }
}

const COMMANDS = {
  tv: () => ['npx', ['jest', 'tests/tv', '--runInBand'], ROOT],
  android: () => {
    const cwd = path.join(ROOT, 'apps/android');
    const env = java17();
    execFileSync('./gradlew', ['assembleDebug', 'assembleDebugAndroidTest', '--console=plain'], { cwd, stdio: 'inherit', env });
    const watch = WATCH ? ['-Pandroid.testInstrumentationRunnerArguments.watch=1'] : [];
    return ['./gradlew', ['connectedDebugAndroidTest', '--console=plain', ...watch], cwd, { env }];
  },
  ios: async () => {
    const cwd = path.join(ROOT, 'apps/ios');
    execFileSync('xcodegen', ['generate'], { cwd, stdio: 'inherit' });
    const simulator = iosSimulator();
    const options = ['-project', 'DemoStream.xcodeproj', '-scheme', 'DemoStream',
      '-destination', `id=${simulator}`, '-derivedDataPath', 'build', 'CODE_SIGNING_ALLOWED=NO'];
    // Build and start the simulator first, then wait until the computer has caught up. A simulator reports
    // that it has started long before it is quiet, and a tap sent in that time can be lost.
    execFileSync('xcodebuild', ['build-for-testing', ...options], { cwd, stdio: 'inherit' });
    execFileSync('xcrun', ['simctl', 'bootstatus', simulator, '-b'], { stdio: 'inherit' });
    await warmUpIos(simulator, path.join(cwd, 'build/Build/Products/Debug-iphonesimulator/DemoStream.app'));
    if (WATCH) execFileSync('open', ['-a', 'Simulator']);
    return ['xcodebuild', ['test-without-building', ...options], cwd, { simulator }];
  },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Waits until the condition is true. Says so and carries on after the limit, so the test itself gives the verdict.
async function waitUntil(what, limitMs, condition) {
  const start = Date.now();
  while (Date.now() - start < limitMs) {
    if (await condition()) {
      console.log(`${what}: ready after ${Math.round((Date.now() - start) / 1000)} s`);
      return;
    }
    await sleep(1000);
  }
  console.warn(`${what}: not ready after ${limitMs / 1000} s, carrying on`);
}

async function idleShare(ms) {
  const read = () => os.cpus().reduce((sum, { times }) => ({
    idle: sum.idle + times.idle, all: sum.all + Object.values(times).reduce((a, b) => a + b, 0),
  }), { idle: 0, all: 0 });
  const before = read();
  await sleep(ms);
  const after = read();
  return (after.idle - before.idle) / (after.all - before.all);
}

// Opens the app once, outside the tests, until it has really loaded its home screen.
async function warmUpIos(simulator, app) {
  execFileSync('xcrun', ['simctl', 'install', simulator, app], { stdio: 'inherit' });
  execFileSync('xcrun', ['simctl', 'launch', simulator, 'com.example.DemoStream'],
    { stdio: 'inherit', env: { ...process.env, SIMCTL_CHILD_SESSION: 'warmup' } });
  await waitUntil('App opened', 180000, async () => {
    const reply = await fetch(`http://localhost:${PORT}/test/home-loads?session=warmup`);
    return (await reply.json()).count > 0;
  });
  await waitUntil('Computer is quiet', 300000, async () => (await idleShare(5000)) > 0.5);
  execFileSync('xcrun', ['simctl', 'terminate', simulator, 'com.example.DemoStream'], { stdio: 'inherit' });
}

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
    for (let i = 0; i < 50 && !(await healthy()); i += 1) await sleep(100);
    const codeUnderTest = fingerprint();
    const [command, args, cwd, { simulator, env: baseEnv = process.env } = {}] = await COMMANDS[platform]();
    const stopRecording = WATCH ? await record(platform, simulator) : async () => {};
    // Xcode hands variables that start with TEST_RUNNER_ to the tests, without that prefix.
    const env = WATCH ? { ...baseEnv, WATCH: '1', TEST_RUNNER_WATCH: '1' } : baseEnv;
    const result = spawnSync(command, args, { cwd, stdio: 'inherit', env });
    await stopRecording();
    if (result.error) console.error(result.error.message);
    exitCode = result.status ?? 1;
    fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ platform, exitCode, fingerprint: codeUnderTest, finishedAt: new Date().toISOString() }, null, 2));
  } finally {
    server.kill();
  }
  process.exit(exitCode);
}

main().catch((error) => { console.error(error.message); process.exit(1); });
