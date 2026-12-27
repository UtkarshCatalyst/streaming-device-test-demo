const { Tv, post } = require('./tv');

jest.setTimeout(60000);

describe('TV', () => {
  let tv;
  beforeEach(async () => { await post('/test/reset'); tv = await Tv.start(); });
  afterEach(() => tv?.stop());

  test('UC-01 find a title and save it to My List', async () => {
    const uc = 'UC-01';
    await tv.open();
    await tv.check(uc, 'home-rows', await tv.rowTitles(), 'Live now | Popular films | New series');
    await tv.check(uc, 'first-focus', await tv.focused(), 'tile-cup-final');

    await tv.press('ArrowDown', 'ArrowRight', 'Enter');
    await tv.check(uc, 'details-title', await tv.text('details-title'), 'Harbor Lights');

    await tv.press('Enter');
    await tv.check(uc, 'saved-label', await tv.textBecomes('mylist-button', 'Remove from My List'), 'Remove from My List');

    await tv.press('Escape');
    await tv.rowTitles();
    await tv.check(uc, 'focus-returns', await tv.focused(), 'tile-harbor-lights');
    await post('/test/finish', { useCase: uc });
  });

  test('UC-02 join a live event and vote', async () => {
    const uc = 'UC-02';
    await tv.open();
    await tv.focused();
    await tv.press('Enter');
    await tv.check(uc, 'before-start', await tv.textBecomes('live-status', 'UPCOMING'), 'UPCOMING');

    await post('/test/live', { status: 'LIVE' });
    await tv.check(uc, 'goes-live', await tv.textBecomes('live-status', 'LIVE'), 'LIVE');

    await post('/test/live', { homeScore: 1 });
    await tv.check(uc, 'score', await tv.textBecomes('live-score', 'Rivers 1 - 0 Comets'), 'Rivers 1 - 0 Comets');

    const opened = Date.now();
    await post('/test/live', { poll: { question: 'Who wins tonight?', options: ['Rivers', 'Comets'] } });
    const question = await tv.text('vote-question');
    const visibleMs = Date.now() - opened;
    await tv.check(uc, 'vote-question', question, 'Who wins tonight?');
    await tv.check(uc, 'vote-visible-ms', visibleMs);
    expect(visibleMs).toBeLessThanOrEqual(5000);

    await tv.press('Enter');
    await tv.check(uc, 'vote-result', await tv.text('vote-result'), 'Thanks, your vote is in');

    await post('/test/live', { status: 'ENDED', poll: null });
    await tv.check(uc, 'ended', await tv.textBecomes('live-status', 'ENDED'), 'ENDED');
    await post('/test/finish', { useCase: uc });
  });

  test('UC-03 recover when the home screen fails to load', async () => {
    const uc = 'UC-03';
    await post('/test/fail-home', { times: 1 });
    await tv.open();
    await tv.check(uc, 'error-message', await tv.text('error-message'), 'We could not load the home screen');

    await tv.press('Enter');
    await tv.check(uc, 'after-retry', await tv.rowTitles(), 'Live now | Popular films | New series');
    await post('/test/finish', { useCase: uc });
  });
});
