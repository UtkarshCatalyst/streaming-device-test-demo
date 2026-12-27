// TV app. Smart TV apps for Samsung and LG are web apps like this one.
// There is no touch and no mouse: one item has focus, arrow keys move it, Enter chooses, Back leaves.
/* global moveFocus */
const session = new URLSearchParams(location.search).get('session') || 'tv';
const screenEl = document.getElementById('screen');
const BACK_KEY_CODES = [10009, 461]; // Samsung and LG remotes
const POLL_MS = 500;

let grid = [];            // rows of focusable elements on the current screen
let focus = { row: 0, col: 0 };
let homeFocus = { row: 0, col: 0 };
let onBack = null;
let timer = null;

async function api(path, body) {
  const response = await fetch(`${path}?session=${session}`, body && { method: 'POST', body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function el(tag, id, text, className) {
  const node = document.createElement(tag);
  if (id) node.dataset.testid = id;
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(id, text, onSelect, className = 'button') {
  const node = el('div', id, text, className);
  node.onSelect = onSelect;
  return node;
}

function paintFocus() {
  document.querySelectorAll('.focused').forEach((node) => node.classList.remove('focused'));
  grid[focus.row]?.[focus.col]?.classList.add('focused');
}

function show(nodes, rows, start = { row: 0, col: 0 }, back = null) {
  clearInterval(timer);
  screenEl.replaceChildren(...nodes);
  grid = rows;
  focus = start;
  onBack = back;
  paintFocus();
}

async function showHome() {
  let home;
  try {
    home = await api('/api/home');
  } catch {
    const retry = button('retry-button', 'Try again', showHome);
    show([el('div', 'error-message', 'We could not load the home screen', 'big'), retry], [[retry]]);
    return;
  }
  const nodes = [el('h1', null, 'DemoStream')];
  const rows = home.rows.map((row, r) => {
    const tiles = row.items.map((item, c) => button(`tile-${item.id}`, item.title, () => {
      homeFocus = { row: r, col: c };
      return item.live ? showLive() : showDetails(item);
    }, 'tile'));
    const line = el('div', null, null, 'row');
    line.append(...tiles);
    nodes.push(el('h2', `row-title-${r}`, row.title), line);
    return tiles;
  });
  show(nodes, rows, homeFocus);
}

async function showDetails(item) {
  let saved = (await api('/api/mylist')).ids.includes(item.id);
  const label = () => (saved ? 'Remove from My List' : 'Add to My List');
  const save = button('mylist-button', label(), async () => {
    await api('/api/mylist', { id: item.id, saved: !saved });
    saved = !saved;
    save.textContent = label();
  });
  show([el('div', 'details-title', item.title, 'big'), el('p', null, item.synopsis), save], [[save]], undefined, showHome);
}

async function showLive() {
  const status = el('span', 'live-status', '', 'badge');
  const score = el('div', 'live-score', '', 'big');
  const vote = el('div');
  show([status, score, vote], [], undefined, showHome);
  let voteShown = false;

  const refresh = async () => {
    const live = await api('/api/live');
    if (!status.isConnected) return;
    status.textContent = live.status;
    score.textContent = `${live.home} ${live.homeScore} - ${live.awayScore} ${live.away}`;
    if (live.poll && !voteShown) {
      voteShown = true;
      const options = live.poll.options.map((option, i) => button(`vote-option-${i}`, option, async () => {
        const reply = await api('/api/live/vote', { option, member: session });
        vote.replaceChildren(el('div', 'vote-result', reply.message));
        grid = [];
      }));
      vote.replaceChildren(el('div', 'vote-question', live.poll.question), ...options);
      grid = [options];
      focus = { row: 0, col: 0 };
      paintFocus();
    }
  };
  timer = setInterval(() => refresh().catch(() => {}), POLL_MS);
  await refresh();
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' || event.key === 'Backspace' || BACK_KEY_CODES.includes(event.keyCode)) {
    onBack?.();
  } else if (grid.length === 0) {
    return;
  } else if (event.key === 'Enter') {
    grid[focus.row][focus.col].onSelect();
  } else {
    focus = moveFocus(grid.map((row) => row.length), focus, event.key);
    paintFocus();
  }
});

showHome();
