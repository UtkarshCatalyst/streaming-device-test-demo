// Mock streaming backend. Has two halves:
//   /api/...   what the three apps call
//   /test/...  what the tests call to create a moment on demand and to record evidence
// Every call carries ?session=, so iOS, Android and TV can run at the same time without sharing state.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TV_DIR = path.join(ROOT, 'apps', 'tv');
const SAFE_NAME = /^[a-z0-9-]+$/i;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const CATALOG = [
  { title: 'Live now', items: [
    { id: 'cup-final', title: 'Cup Final', synopsis: 'Rivers against Comets, live.', live: true }] },
  { title: 'Popular films', items: [
    { id: 'night-market', title: 'Night Market', synopsis: 'A cook has one night to save a family stall.' },
    { id: 'harbor-lights', title: 'Harbor Lights', synopsis: 'A lighthouse keeper finds a message meant for someone else.' },
    { id: 'paper-planets', title: 'Paper Planets', synopsis: 'Two students build a telescope from scrap.' }] },
  { title: 'New series', items: [
    { id: 'signal-room', title: 'Signal Room', synopsis: 'The overnight crew of a small radio station.' },
    { id: 'long-way-up', title: 'Long Way Up', synopsis: 'Four climbers, one mountain, one season.' }] },
];

const freshState = () => ({
  myList: [],
  live: { status: 'UPCOMING', home: 'Rivers', away: 'Comets', homeScore: 0, awayScore: 0, poll: null },
  votes: { Rivers: 0, Comets: 0 },
  voters: [],
  failHome: 0,
  homeFailuresServed: 0,
  homeLoads: 0,
});

function createServer({ resultsDir = path.join(ROOT, 'results'), seededBug = process.env.SEEDED_BUG } = {}) {
  const sessions = new Map();
  const stateFor = (id) => {
    if (!sessions.has(id)) sessions.set(id, freshState());
    return sessions.get(id);
  };

  const record = (platform, entry) => {
    const dir = path.join(resultsDir, platform);
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'evidence.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
  };

  const routes = {
    'GET /api/home': (s) => {
      if (s.failHome > 0) {
        s.failHome -= 1;
        s.homeFailuresServed += 1;
        return [503, { error: 'unavailable' }];
      }
      s.homeLoads += 1;
      return [200, { rows: CATALOG }];
    },
    'GET /api/mylist': (s) => [200, { ids: s.myList }],
    'POST /api/mylist': (s, body) => {
      s.myList = s.myList.filter((id) => id !== body.id);
      if (body.saved) s.myList.push(body.id);
      return [200, { ids: s.myList }];
    },
    'GET /api/live': (s) => [200, s.live],
    'POST /api/live/vote': (s, body) => {
      if (!s.live.poll) return [409, { error: 'vote is closed' }];
      if (!Object.hasOwn(s.votes, body.option)) return [400, { error: 'unknown option' }];
      // One vote per member, even if the app sends it twice.
      if (!s.voters.includes(body.member)) {
        s.voters.push(body.member);
        s.votes[body.option] += seededBug === 'double-vote' ? 2 : 1;
      }
      return [200, { message: 'Thanks, your vote is in' }];
    },
    'GET /test/health': () => [200, { ok: true }],
    'GET /test/home-loads': (s) => [200, { count: s.homeLoads }],
    'POST /test/reset': (s, body, session) => { sessions.set(session, freshState()); return [200, {}]; },
    'POST /test/live': (s, body) => { Object.assign(s.live, body); return [200, s.live]; },
    'POST /test/fail-home': (s, body) => { s.failHome = body.times; return [200, {}]; },
    'POST /test/evidence': (s, body, session) => { record(session, body); return [200, {}]; },
    // The server adds its own view of what happened. A test cannot supply or change it.
    'POST /test/finish': (s, body, session) => {
      const { myList, votes, homeFailuresServed } = s;
      record(session, { useCase: body.useCase, finished: true, server: { myList, votes, homeFailuresServed } });
      return [200, {}];
    },
  };

  const readBody = async (req) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    return Buffer.concat(chunks);
  };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (code, body) => {
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    try {
      if (url.pathname.startsWith('/tv/')) {
        const file = path.join(TV_DIR, path.basename(url.pathname));
        if (!fs.existsSync(file)) return send(404, { error: 'not found' });
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
        return res.end(fs.readFileSync(file));
      }
      const session = url.searchParams.get('session') || 'default';
      if (!SAFE_NAME.test(session)) return send(400, { error: 'bad session' });
      const raw = await readBody(req);

      if (req.method === 'POST' && url.pathname === '/test/screenshot') {
        const name = url.searchParams.get('name') || '';
        if (!SAFE_NAME.test(name)) return send(400, { error: 'bad name' });
        const dir = path.join(resultsDir, session);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${name}.png`), raw);
        return send(200, {});
      }
      const route = routes[`${req.method} ${url.pathname}`];
      if (!route) return send(404, { error: 'not found' });
      const [code, body] = route(stateFor(session), raw.length ? JSON.parse(raw) : {}, session);
      return send(code, body);
    } catch (error) {
      return send(400, { error: error.message });
    }
  });
}

module.exports = { createServer };

if (require.main === module) {
  const port = Number(process.env.PORT || 4600);
  createServer().listen(port, () => console.log(`Mock server on http://localhost:${port} (TV app: /tv/index.html)`));
}
