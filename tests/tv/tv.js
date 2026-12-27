// Helpers for driving the TV app the way a member does: with remote keys only, never clicks.
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const SERVER = 'http://localhost:4600';
const SESSION = 'tv';
const WATCH = process.env.WATCH === '1';
const VIDEOS = path.join(__dirname, '..', '..', 'videos');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function post(path, body = {}, query = '') {
  const response = await fetch(`${SERVER}${path}?session=${SESSION}${query}`, {
    method: 'POST', body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
}

const byId = (id) => `[data-testid="${id}"]`;

class Tv {
  static async start() {
    const tv = new Tv();
    tv.browser = await puppeteer.launch({
      headless: !WATCH || process.env.CI === 'true',
      defaultViewport: null,
      executablePath: process.env.CHROME_PATH || undefined,
      args: process.env.CI || process.env.CHROME_PATH ? ['--no-sandbox'] : [],
    });
    tv.page = await tv.browser.newPage();
    await tv.page.setViewport({ width: 1920, height: 1080 });
    if (WATCH) {
      fs.mkdirSync(VIDEOS, { recursive: true });
      const name = expect.getState().currentTestName.match(/UC-\d+/)[0];
      tv.recorder = await tv.page.screencast({ path: path.join(VIDEOS, `tv-${name}.webm`) })
        .catch((error) => console.warn(`No TV video, only the window. Install ffmpeg to get one. (${error.message})`));
    }
    return tv;
  }

  async stop() {
    await this.recorder?.stop();
    await this.browser.close();
  }
  open() { return this.page.goto(`${SERVER}/tv/index.html?session=${SESSION}`); }

  async press(...keys) {
    for (const key of keys) {
      await this.page.keyboard.press(key);
      if (WATCH) await pause(700);
    }
  }

  async text(id) {
    await this.page.waitForSelector(byId(id));
    return this.page.$eval(byId(id), (node) => node.textContent);
  }

  // Waits for the text, then returns what is on screen, so a wrong value is reported and not only a timeout.
  async textBecomes(id, expected) {
    await this.page.waitForFunction((selector, want) => document.querySelector(selector)?.textContent === want,
      { timeout: 10000 }, byId(id), expected).catch(() => {});
    return this.text(id);
  }

  async focused() {
    await this.page.waitForSelector('.focused');
    return this.page.$eval('.focused', (node) => node.dataset.testid);
  }

  async rowTitles() {
    await this.page.waitForSelector(byId('row-title-0'));
    return this.page.$$eval('[data-testid^="row-title-"]', (nodes) => nodes.map((n) => n.textContent).join(' | '));
  }

  // Checks a value and records it for the independent review.
  async check(useCase, step, actual, expected) {
    await post('/test/evidence', { useCase, step, actual });
    await post('/test/screenshot', Buffer.from(await this.page.screenshot()), `&name=${useCase}-${step}`);
    if (WATCH) await pause(1500);
    if (expected !== undefined) expect(actual).toBe(expected);
  }
}

module.exports = { Tv, post };
