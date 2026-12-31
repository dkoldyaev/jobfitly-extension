import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom'; // comes with @jobfitly/parsers

let listener;
globalThis.DOMParser = new JSDOM('').window.DOMParser;
globalThis.chrome = { runtime: { onMessage: { addListener: (fn) => { listener = fn; } } } };
await import('./offscreen.js');
const parse = (url, html) => new Promise((resolve) => listener({ type: 'PARSE_HTML', url, html }, null, resolve));

test('only vacancies count as jobs', async () => {
  const posting = '<script type="application/ld+json">{"@type":"JobPosting","title":"PHP"}</script>';
  for (const [url, html, isJob] of [
    ['https://www.avito.ru/moskva/vakansii/x_1234567890', '', true],
    ['https://www.avito.ru/moskva/kvartiry/x_1234567890', '', false],
    ['https://www.superjob.ru/vakansii/x-12345678.html', '', true],
    ['https://www.superjob.ru/resume/x-12345678.html', '', false],
    ['https://spb.hh.ru/vacancy/140630375?query=php', '', true],
    ['https://hh.ru/search/vacancy?text=php', '', false],
    ['https://hh.ru/resume/0123456789abcdef', '', false],
    ['https://habr.com/ru/articles/1/', '<p>How to write a JobPosting</p>', false],
    ['https://example.com/careers/php', posting, true],
  ]) assert.equal((await parse(url, html)).isJob, isJob, url);
});

test('an Indeed page without the vacancy pane has only the text of the whole page', async () => {
  const url = 'https://www.indeed.com/jobs?q=a&vjk=0123456789abcdef';
  assert.equal((await parse(url, '<p>list</p>')).isWholePageText, true);
  assert.equal((await parse(url, '<p>list</p><div id="jobDescriptionText">job</div>')).isWholePageText, false);
});
