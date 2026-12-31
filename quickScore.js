// A rough match percentage on the toolbar icon for the vacancy open in the active tab. Off until the user turns it on
// in the popup: the text of every vacancy they look at goes to Jobfitly.

const POLL_MS = 500;
const MAX_READS = 16;           // a vacancy page may render its text late
const MAX_READS_NOT_A_JOB = 4;  // other pages of a job site are given up sooner

const CAPTCHA_RED = '#EF4444';  // the global badge counts tabs waiting for a captcha in this color
const COLORS = { good: '#188038', maybe: '#B45309', weak: '#C5221F' };

/** The score is rough, so it is shown in tens; the level is that of the shown number, by the board's limits (75 / 50). */
export function scoreView(score) {
  const percent = Math.round(score / 10) * 10;
  return { percent, level: percent >= 75 ? 'good' : percent >= 50 ? 'maybe' : 'weak' };
}

export const stateKey = (tabId) => `quickScore:${tabId}`;

/**
 * readPage(tabId, url): {isJob, jobId, data} of the page as it is now, or null when the extension has no access to it.
 * jobId is the posting id in the URL: the one in `data` may come from the page, which can still be the old one.
 * requestScore(data): {score} or {code}.
 */
export function createQuickScore({ chrome, readPage, requestScore, pollMs = POLL_MS }) {
  const runs = new Map(); // tabId -> the latest run: an older one must not overwrite its result

  const isOn = async () => (await chrome.storage.local.get('autoScore')).autoScore === true;
  const getState = async (tabId) => (await chrome.storage.session.get(stateKey(tabId)))[stateKey(tabId)];

  async function setState(tabId, state) {
    await chrome.storage.session.set({ [stateKey(tabId)]: state });
    const view = state.status === 'done' ? scoreView(state.score) : null;
    const text = view ? String(view.percent) : state.status === 'loading' && state.isJob ? '…' : null;
    try {
      // null gives the tab the global badge back
      await chrome.action.setBadgeText({ tabId, text });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: view ? COLORS[view.level] : text ? '#5F6368' : CAPTCHA_RED });
    } catch { /* the tab is gone */ }
  }

  /** Waits until the vacancy's text is on the page and has stopped changing. */
  async function readVacancy(tabId, url, previous, isCurrent, onText, onJob) {
    let last = null;
    for (let read = 1; read <= MAX_READS; read++) {
      const page = await readPage(tabId, url);
      if (!isCurrent()) return null;
      if (!page) return { status: 'no_access' };
      const { description } = page.data ?? {};
      const jobKey = page.jobId ?? url;
      // The next vacancy of a list opens without a page load: its URL comes first, the old text stays for a moment
      const isOldText = description === previous?.description && jobKey !== previous?.jobKey;
      if (page.isJob && description && !isOldText) onText({ jobKey, description });
      if (page.isJob) await onJob();
      else if (read >= MAX_READS_NOT_A_JOB) return { status: 'none' };

      if (page.isJob && description && description === last?.description && !isOldText) return { data: page.data, jobKey };
      last = { description, data: page.data, jobKey };
      await new Promise((resolve) => setTimeout(resolve, pollMs));
      if (!isCurrent()) return null;
    }
    // The same text to the end is a repost of the previous vacancy
    return last?.description ? last : { status: 'none' };
  }

  /** Scores the tab unless its current URL is already scored; `retry` repeats a failed attempt. */
  async function scoreTab(tabId, { retry = false } = {}) {
    if (!(await isOn())) return;
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab?.active || !/^https?:/.test(tab.url ?? '')) return;
    const { url } = tab;
    if (runs.get(tabId)?.url === url) return;
    const interrupted = runs.get(tabId)?.seen;
    const run = { url, seen: interrupted };
    runs.set(tabId, run);
    const isCurrent = () => runs.get(tabId) === run;
    try {
      // A text already read is old for the next vacancy, even if it was left before the state knew it
      const previous = { ...await getState(tabId), ...(interrupted && { ...interrupted, score: undefined }) };
      const isFailed = ['no_access', 'none', 'error'].includes(previous.status) && previous.code !== 'not_a_vacancy';
      if (!isCurrent() || (previous.url === url && previous.status !== 'loading' && !(retry && isFailed))) return;

      const kept = { jobKey: previous.jobKey, description: previous.description, score: previous.score };
      await setState(tabId, { ...kept, url, status: 'loading' });
      let isShown = false;
      const vacancy = await readVacancy(tabId, url, kept, isCurrent, (seen) => { run.seen = seen; }, async () => {
        if (!isShown) await setState(tabId, { ...kept, url, status: 'loading', isJob: true });
        isShown = true;
      });
      if (!vacancy) return;
      if (vacancy.status) {
        await setState(tabId, { ...kept, url, status: vacancy.status });
        return;
      }
      const { data, jobKey } = vacancy;
      const seen = { url, jobKey, description: data.description };
      let result = { score: kept.score };
      if (data.description !== kept.description || kept.score == null) {
        // Saved before the answer: a vacancy opened meanwhile must know this text as old
        await setState(tabId, { ...seen, status: 'loading', isJob: true });
        result = await requestScore(data);
      }
      if (!isCurrent() || !(await isOn())) return;
      await setState(tabId, result.score != null
        ? { ...seen, status: 'done', score: result.score }
        : { ...seen, status: 'error', code: result.code });
    } catch (e) {
      // Without this the icon would show "…" for good
      if (isCurrent()) await setState(tabId, { ...await getState(tabId), url, status: 'error', isJob: false });
      throw e;
    } finally {
      if (isCurrent()) runs.delete(tabId);
    }
  }

  async function forget(tabId) {
    runs.delete(tabId);
    await chrome.storage.session.remove(stateKey(tabId));
  }

  /** The next pass scores the tab again, still knowing the text it had. */
  async function restart(tabId) {
    // A run in progress reads the live page anyway. Some sites rewrite their history all the time: starting over
    // each time would never finish
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab && runs.get(tabId)?.url === tab.url) return;
    runs.set(tabId, { seen: runs.get(tabId)?.seen });
    const state = await getState(tabId);
    if (state) await chrome.storage.session.set({ [stateKey(tabId)]: { ...state, status: 'loading' } });
  }

  async function onToggle(on) {
    if (on) {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (tab) await scoreTab(tab.id);
      return;
    }
    for (const tab of await chrome.tabs.query({})) {
      if (!(await getState(tab.id))) continue;
      await setState(tab.id, { status: 'none' });
      await forget(tab.id);
    }
  }

  function listen() {
    chrome.tabs.onUpdated.addListener(async (tabId, change) => {
      // A reload clears the badge; Chrome reports it without a URL or, sometimes, with the same one.
      // history.replaceState() looks the same, and the page then still has the old text
      const isReload = change.status === 'loading' && (!change.url || change.url === (await getState(tabId))?.url);
      if (isReload) await restart(tabId);
      if (change.url || change.status === 'complete') await scoreTab(tabId);
    });
    chrome.tabs.onActivated.addListener(({ tabId }) => scoreTab(tabId));
    chrome.tabs.onRemoved.addListener(forget);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.autoScore) onToggle(changes.autoScore.newValue === true);
    });
  }

  return { listen, scoreTab };
}
