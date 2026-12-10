// Texts the extension shows (notifications and popup), in the browser's language. Technical reasons (HTTP statuses,
// server details, exception messages) are never shown: they go to the server log / Sentry via remoteLog.

const TEXTS = {
  ru: {
    error_title: 'Job Tracker — не получилось',
    action_title: '⚠️ Job Tracker — нужно ваше действие',
    added_to_queue: 'Добавлено в очередь: {what}',
    added: 'Добавлено: {what}',
    added_analyzing: 'Добавлено! AI анализирует вакансию…',
    extracting: 'Читаю страницу…',
    parsing: 'Разбираю вакансию…',
    sending: 'Отправляю…',
    login_required: 'Войдите в Job Tracker и попробуйте снова.',
    no_access: 'Это действие недоступно для вашего аккаунта.',
    limit_reached: 'Достигнут лимит вакансий на доске.',
    page_unreadable: 'Не удалось прочитать эту страницу. Обновите её и попробуйте снова.',
    not_a_vacancy: 'На этой странице не нашлась вакансия.',
    network: 'Нет связи с Job Tracker. Проверьте интернет и попробуйте снова.',
    unavailable: 'Job Tracker сейчас недоступен. Попробуйте через пару минут.',
    unexpected: 'Что-то пошло не так. Попробуйте ещё раз.',
    captcha: 'Сайт просит пройти проверку (капча) для:\n{what}\nНажмите, чтобы открыть вкладку.',
    ERR_SOURCE_RATE_LIMITED: 'Сайт вакансии временно ограничил загрузку страниц',
    ERR_SOURCE_UNAVAILABLE: 'Сайт вакансии не отдал страницу',
    ERR_PARSER_UNAVAILABLE: 'Сейчас не получается загрузить вакансию',
    ERR_AI_ANALYSIS_FAILED: 'AI не смог проанализировать вакансию',
    ERR_UNKNOWN: 'Не удалось обработать ссылку',
  },
  en: {
    error_title: 'Job Tracker — something went wrong',
    action_title: '⚠️ Job Tracker — action required',
    added_to_queue: 'Added to queue: {what}',
    added: 'Added: {what}',
    added_analyzing: 'Added! The AI is analysing the vacancy…',
    extracting: 'Reading the page…',
    parsing: 'Reading the vacancy…',
    sending: 'Sending…',
    login_required: 'Sign in to Job Tracker and try again.',
    no_access: 'This action is not available for your account.',
    limit_reached: 'You have reached the limit of vacancies on the board.',
    page_unreadable: 'This page could not be read. Reload it and try again.',
    not_a_vacancy: 'No vacancy was found on this page.',
    network: 'No connection to Job Tracker. Check your internet connection and try again.',
    unavailable: 'Job Tracker is unavailable right now. Try again in a couple of minutes.',
    unexpected: 'Something went wrong. Please try again.',
    captcha: 'The site asks you to pass a check (CAPTCHA) for:\n{what}\nClick to open the tab.',
    ERR_SOURCE_RATE_LIMITED: 'The vacancy site is temporarily limiting page loads',
    ERR_SOURCE_UNAVAILABLE: 'The vacancy site did not return the page',
    ERR_PARSER_UNAVAILABLE: 'The vacancy cannot be loaded right now',
    ERR_AI_ANALYSIS_FAILED: 'The AI could not analyse the vacancy',
    ERR_UNKNOWN: 'The link could not be processed',
  },
};

const LANG = (globalThis.navigator?.language || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';

export function msg(key, params = {}) {
  const text = TEXTS[LANG][key] ?? TEXTS.en[key] ?? TEXTS[LANG].unexpected;
  return text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''));
}

/** A task failure code (ERR_*) from the server in plain words; unknown codes get the generic text. */
export function taskErrorText(code) {
  return typeof code === 'string' && /^ERR_[A-Z_]+$/.test(code) && TEXTS[LANG][code] ? TEXTS[LANG][code] : msg('ERR_UNKNOWN');
}

/** What to tell the user about a failed Job Tracker request, from its status and body (`code`), never its detail. */
export async function responseErrorText(res) {
  let code = null;
  try {
    code = (await res.clone().json())?.code ?? null;
  } catch { /* not JSON */ }
  if (res.status === 401) return msg('login_required');
  if (code === 'feature_limit_reached') return msg('limit_reached');
  if (res.status === 403) return msg('no_access');
  if (res.status >= 500) return msg('unavailable');
  return msg('unexpected');
}

/** A JS error or failed fetch: "Failed to fetch" means no connection, anything else is technical. */
export function exceptionText(error) {
  if (error instanceof TypeError && /fetch/i.test(error.message)) return msg('network');
  return msg('unexpected');
}
