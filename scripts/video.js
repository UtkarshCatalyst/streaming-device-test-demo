// Records the phone screen while the tests run. record() starts and returns the function that stops and saves.
// TV videos are recorded by the browser itself, in tests/tv/tv.js.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT } = require('./fingerprint');

const VIDEOS = path.join(ROOT, 'videos');

function adbPath() {
  const sdk = process.env.ANDROID_HOME || path.join(os.homedir(), 'Library/Android/sdk');
  const adb = path.join(sdk, 'platform-tools', 'adb');
  return fs.existsSync(adb) ? adb : 'adb';
}

const closed = (child) => new Promise((resolve) => {
  if (child.exitCode !== null || child.signalCode !== null) resolve();
  else child.once('close', resolve);
});

const RECORDERS = {
  ios: (file, simulator) => {
    const child = spawn('xcrun', ['simctl', 'io', simulator, 'recordVideo', '--codec=h264', '--force', file], { stdio: 'inherit' });
    return async () => {
      child.kill('SIGINT'); // the file is only complete after a clean stop
      await closed(child);
    };
  },
  android: (file) => {
    const adb = adbPath();
    const onDevice = '/sdcard/demostream-run.mp4';
    const child = spawn(adb, ['shell', 'screenrecord', onDevice], { stdio: 'inherit' }); // Android stops it after 3 minutes
    return async () => {
      try { execFileSync(adb, ['shell', 'pkill', '-2', 'screenrecord']); } catch { /* it had already stopped */ }
      await closed(child);
      execFileSync(adb, ['pull', onDevice, file], { stdio: 'inherit' });
      execFileSync(adb, ['shell', 'rm', onDevice]);
    };
  },
};

async function record(platform, device) {
  if (!RECORDERS[platform]) return async () => {};
  fs.mkdirSync(VIDEOS, { recursive: true });
  const file = path.join(VIDEOS, `${platform}.mp4`);
  const stop = RECORDERS[platform](file, device);
  return async () => {
    // A failed recording must not change the test result.
    try { await stop(); console.log(`Video saved: ${file}`); } catch (error) { console.warn(`No video: ${error.message}`); }
  };
}

module.exports = { record };
