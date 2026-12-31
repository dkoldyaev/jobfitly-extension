import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createQuickScore, scoreView, stateKey } from './quickScore.js';

const area = (data) => ({
  data,
  get: async (key) => ({ [key]: data[key] }),
  set: async (values) => Object.assign(data, values),
  remove: async (key) => { delete data[key]; },
});

/** pages: url -> list of successive reads (the last one repeats). */
function setup({ pages, on = true, answer = (data) => ({ score: data.score }) }) {
  const tab = { id: 1, active: true, url: Object.keys(pages)[0] };
  const badge = {};
  const requests = [];
  const session = area({});
  const listeners = {};
  const event = (name) => ({ addListener: (fn) => { listeners[name] = fn; } });
  const quickScore = createQuickScore({
    pollMs: 1,
    chrome: {
      storage: { local: area({ autoScore: on }), session, onChanged: event('changed') },
      tabs: { get: async () => ({ ...tab }), onUpdated: event('updated'), onActivated: event('activated'), onRemoved: event('removed') },
      action: {
        setBadgeText: async ({ text }) => { badge.text = text; },
        setBadgeBackgroundColor: async ({ color }) => { badge.color = color; },
      },
    },
    readPage: async (_tabId, url) => {
      const page = pages[url].length > 1 ? pages[url].shift() : pages[url][0];
      if (page instanceof Error) throw page;
      return page;
    },
    requestScore: async (data) => { requests.push(data.description); return answer(data); },
  });
  return { tab, badge, requests, quickScore, listeners, state: () => session.data[stateKey(1)] };
}

const job = (id, description, score) => ({ isJob: true, jobId: id, data: { job_id: id, description, score } });

test('a score is shown in tens with the level of the board', () => {
  assert.deepEqual([74, 75, 50, 44].map((s) => scoreView(s)), [
    { percent: 70, level: 'maybe' }, { percent: 80, level: 'good' }, { percent: 50, level: 'maybe' }, { percent: 40, level: 'weak' },
  ]);
});

test('nothing is read or sent while the feature is off', async () => {
  const t = setup({ on: false, pages: { 'https://x/1': [job('1', 'A', 90)] } });
  await t.quickScore.scoreTab(1);
  assert.deepEqual(t.requests, []);
  assert.equal(t.badge.text, undefined);
});

test('the text is sent once it has stopped changing, and once per URL', async () => {
  const t = setup({ pages: { 'https://x/1': [job('1', undefined), job('1', 'A'), job('1', 'A full', 90)] } });
  await t.quickScore.scoreTab(1);
  await t.quickScore.scoreTab(1);
  assert.deepEqual(t.requests, ['A full']);
  assert.equal(t.badge.text, '90');
});

test('the text of the previous vacancy is not scored under the next URL', async () => {
  const t = setup({ pages: {
    'https://x/1': [job('1', 'A', 90)],
    'https://x/2': [job('2', 'A', 90), job('2', 'A', 90), job('2', 'A', 90), job('2', 'B', 20)],
  } });
  await t.quickScore.scoreTab(1);
  t.tab.url = 'https://x/2';
  await t.quickScore.scoreTab(1);
  assert.deepEqual(t.requests, ['A', 'B']);
  assert.equal(t.badge.text, '20');
});

test('a page that still names the previous vacancy is not scored under the next URL', async () => {
  for (const ids of [['1', '2'], [null, null]]) { // null: the site has no posting id in its URLs
    const read = (jobId, inPage, description, score) => ({ isJob: true, jobId, data: { job_id: inPage, description, score } });
    const old = read(ids[1], '1', 'A', 90);
    const t = setup({ pages: {
      'https://x/1': [read(ids[0], '1', 'A', 90)],
      'https://x/2': [old, old, old, read(ids[1], '2', 'B', 20)],
    } });
    await t.quickScore.scoreTab(1);
    t.tab.url = 'https://x/2';
    await t.quickScore.scoreTab(1);
    assert.deepEqual([t.requests, t.badge.text], [['A', 'B'], '20']);
  }
});

test('a late answer does not replace the score of the vacancy opened after it', async () => {
  let release;
  const t = setup({
    pages: { 'https://x/1': [job('1', 'A', 90)], 'https://x/2': [job('2', 'B', 20)] },
    answer: async (data) => {
      if (data.description === 'A') await new Promise((resolve) => { release = resolve; });
      return { score: data.score };
    },
  });
  const first = t.quickScore.scoreTab(1);
  while (!release) await new Promise((resolve) => setTimeout(resolve, 1));
  t.tab.url = 'https://x/2';
  await t.quickScore.scoreTab(1);
  release();
  await first;
  assert.equal(t.badge.text, '20');
});

test('a text whose score is still awaited is not scored under the URL opened after it', async () => {
  let release;
  const t = setup({
    pages: {
      'https://x/1': [job('1', 'A', 90)],
      'https://x/2': [job('2', 'B', 20)],
      'https://x/3': [job('3', 'B', 20), job('3', 'B', 20), job('3', 'C', 60)],
    },
    answer: async (data) => {
      if (data.description === 'B') await new Promise((resolve) => { release = resolve; });
      return { score: data.score };
    },
  });
  await t.quickScore.scoreTab(1);
  t.tab.url = 'https://x/2';
  const second = t.quickScore.scoreTab(1);
  while (!release) await new Promise((resolve) => setTimeout(resolve, 1));
  t.tab.url = 'https://x/3';
  await t.quickScore.scoreTab(1);
  release();
  await second;
  assert.deepEqual([t.requests, t.badge.text], [['A', 'B', 'C'], '60']);
});

test('other pages get no badge, and a failure is repeated only on request', async () => {
  const list = setup({ pages: { 'https://x/list': [{ isJob: false, data: { description: 'list' } }] } });
  await list.quickScore.scoreTab(1);
  assert.deepEqual([list.requests, list.badge.text, list.state().status], [[], null, 'none']);

  const late = setup({ pages: { 'https://x/1': [...Array(16).fill(job('1', undefined)), job('1', 'A', 90)] } });
  await late.quickScore.scoreTab(1);
  assert.equal(late.state().status, 'none');
  await late.quickScore.scoreTab(1, { retry: true });
  assert.equal(late.badge.text, '90', 'a page that loaded too late is read again on request');

  const answers = [{ code: 'scoring_unavailable' }, { score: 60 }];
  const t = setup({ pages: { 'https://x/1': [job('1', 'A')] }, answer: () => answers.shift() });
  await t.quickScore.scoreTab(1);
  await t.quickScore.scoreTab(1);
  assert.deepEqual([t.requests.length, t.badge.text, t.state().code], [1, null, 'scoring_unavailable']);
  await t.quickScore.scoreTab(1, { retry: true });
  assert.equal(t.badge.text, '60');

  const page = setup({ pages: { 'https://x/1': [job('1', 'A')] }, answer: () => ({ code: 'not_a_vacancy' }) });
  await page.quickScore.scoreTab(1);
  await page.quickScore.scoreTab(1, { retry: true });
  assert.equal(page.requests.length, 1, 'asking again would only spend the limit');
});

test('a reload brings the badge back, whether or not Chrome names the URL', async () => {
  const url = 'https://x/1';
  for (const loading of [{ status: 'loading' }, { status: 'loading', url }]) {
    const t = setup({ pages: { [url]: [job('1', 'A', 90)] } });
    t.quickScore.listen();
    await t.quickScore.scoreTab(1);
    t.badge.text = ''; // Chrome clears it on navigation
    await Promise.all([t.listeners.updated(1, loading), t.listeners.updated(1, { status: 'complete' })]);
    assert.equal(t.badge.text, '90');
  }
});

test('a site that only updates its history does not lose the text of the previous vacancy', async () => {
  const old = job('2', 'A', 90);
  const t = setup({ pages: { 'https://x/1': [job('1', 'A', 90)], 'https://x/2': [old, old, old, old, job('2', 'B', 20)] } });
  t.quickScore.listen();
  await t.quickScore.scoreTab(1);
  t.tab.url = 'https://x/2';
  const pushed = t.listeners.updated(1, { url: 'https://x/2' });
  await t.listeners.updated(1, { status: 'loading' });
  await Promise.all([pushed, t.listeners.updated(1, { status: 'complete' })]);
  assert.deepEqual([t.requests, t.badge.text], [['A', 'B'], '20']);
});

for (const withHistoryUpdate of [false, true]) {
  test(`a vacancy left after its first read is not scored under the next URL${withHistoryUpdate ? ', history update first' : ''}`, async () => {
    const old = job('2', 'A', 90);
    const t = setup({ pages: { 'https://x/1': [job('1', 'A', 90)], 'https://x/2': [old, old, old, job('2', 'B', 20)] } });
    t.quickScore.listen();
    const first = t.quickScore.scoreTab(1);
    while (t.badge.text !== '…') await Promise.resolve();
    await Promise.resolve();
    if (withHistoryUpdate) await t.listeners.updated(1, { status: 'loading' });
    t.tab.url = 'https://x/2';
    await Promise.all([first, t.listeners.updated(1, { status: 'loading', url: 'https://x/2' })]);
    assert.deepEqual([t.requests, t.badge.text], [['B'], '20']);
  });
}

test('a site that keeps rewriting its history still gets its score, and is asked once', async () => {
  const t = setup({ pages: { 'https://x/1': [job('1', undefined), job('1', undefined), job('1', 'A', 90)] } });
  t.quickScore.listen();
  const first = t.quickScore.scoreTab(1);
  for (let i = 0; i < 20; i++) {
    await Promise.all([t.listeners.updated(1, { status: 'loading' }), t.listeners.updated(1, { status: 'complete' })]);
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  await first;
  assert.deepEqual([t.requests, t.badge.text], [['A'], '90']);
});

test('a failed read does not leave the icon waiting', async () => {
  const t = setup({ pages: { 'https://x/1': [job('1', undefined), new Error('no receiver')] } });
  await assert.rejects(t.quickScore.scoreTab(1));
  assert.deepEqual([t.badge.text, t.state().status], [null, 'error']);
});
