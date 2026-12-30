// Texts the extension shows (notifications and popup), in the browser's language. Technical reasons (HTTP statuses,
// server details, exception messages) are never shown: they go to the server log / Sentry via remoteLog.

const TEXTS = {
  ru: {
    error_title: 'Jobfitly — не получилось',
    action_title: '⚠️ Jobfitly — нужно ваше действие',
    added_to_queue: 'Добавлено в очередь: {what}',
    added: 'Добавлено: {what}',
    added_analyzing: 'Добавлено! AI анализирует вакансию…',
    extracting: 'Читаю страницу…',
    parsing: 'Разбираю вакансию…',
    sending: 'Отправляю…',
    login_required: 'Войдите в Jobfitly и попробуйте снова.',
    no_access: 'Это действие недоступно для вашего аккаунта.',
    limit_reached: 'Достигнут лимит вакансий на доске.',
    page_unreadable: 'Не удалось прочитать эту страницу. Обновите её и попробуйте снова.',
    not_a_vacancy: 'На этой странице не нашлась вакансия.',
    network: 'Нет связи с Jobfitly. Проверьте интернет и попробуйте снова.',
    unavailable: 'Jobfitly сейчас недоступен. Попробуйте через пару минут.',
    unexpected: 'Что-то пошло не так. Попробуйте ещё раз.',
    captcha: 'Сайт просит пройти проверку (капча) для:\n{what}\nНажмите, чтобы открыть вкладку.',
    quick_toggle: 'Оценивать открытые вакансии',
    quick_hint: 'Процент на иконке. Текст вакансии отправляется в Jobfitly.',
    quick_loading: 'Оцениваю вакансию…',
    quick_good: '≈{percent}% — стоит прочитать',
    quick_maybe: '≈{percent}% — может подойти',
    quick_weak: '≈{percent}% — скорее мимо',
    quick_cv_required: 'Чтобы видеть оценку, добавьте CV в Jobfitly.',
    quick_limit: 'Быстрые оценки на сегодня закончились.',
    quick_not_vacancy: 'Не нашли на странице описание вакансии.',
    quick_failed: 'Не удалось оценить вакансию.',
    ERR_SOURCE_RATE_LIMITED: 'Сайт вакансии временно ограничил загрузку страниц',
    ERR_SOURCE_UNAVAILABLE: 'Сайт вакансии не отдал страницу',
    ERR_PARSER_UNAVAILABLE: 'Сейчас не получается загрузить вакансию',
    ERR_AI_ANALYSIS_FAILED: 'AI не смог проанализировать вакансию',
    ERR_UNKNOWN: 'Не удалось обработать ссылку',
  },
  en: {
    error_title: 'Jobfitly — something went wrong',
    action_title: '⚠️ Jobfitly — action required',
    added_to_queue: 'Added to queue: {what}',
    added: 'Added: {what}',
    added_analyzing: 'Added! The AI is analysing the vacancy…',
    extracting: 'Reading the page…',
    parsing: 'Reading the vacancy…',
    sending: 'Sending…',
    login_required: 'Sign in to Jobfitly and try again.',
    no_access: 'This action is not available for your account.',
    limit_reached: 'You have reached the limit of vacancies on the board.',
    page_unreadable: 'This page could not be read. Reload it and try again.',
    not_a_vacancy: 'No vacancy was found on this page.',
    network: 'No connection to Jobfitly. Check your internet connection and try again.',
    unavailable: 'Jobfitly is unavailable right now. Try again in a couple of minutes.',
    unexpected: 'Something went wrong. Please try again.',
    captcha: 'The site asks you to pass a check (CAPTCHA) for:\n{what}\nClick to open the tab.',
    quick_toggle: 'Score open vacancies',
    quick_hint: 'A percentage on the icon. The vacancy text is sent to Jobfitly.',
    quick_loading: 'Scoring the vacancy…',
    quick_good: '≈{percent}% — worth reading',
    quick_maybe: '≈{percent}% — may fit',
    quick_weak: '≈{percent}% — probably not a fit',
    quick_cv_required: 'Add your CV in Jobfitly to see the score.',
    quick_limit: 'No quick scores left for today.',
    quick_not_vacancy: 'No vacancy description found on this page.',
    quick_failed: 'The vacancy could not be scored.',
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

/** What to tell the user about a failed Jobfitly request, from its status and body (`code`), never its detail. */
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

const QUICK_SCORE_ERRORS = {
  login_required: 'login_required',
  network: 'network',
  cv_required: 'quick_cv_required',
  feature_limit_reached: 'quick_limit',
  not_a_vacancy: 'quick_not_vacancy',
};

/** Why the open vacancy has no quick score, from the server's code. */
export function quickScoreErrorText(code) {
  return msg(QUICK_SCORE_ERRORS[code] ?? 'quick_failed');
}

/** A JS error or failed fetch: "Failed to fetch" means no connection, anything else is technical. */
export function exceptionText(error) {
  if (error instanceof TypeError && /fetch/i.test(error.message)) return msg('network');
  return msg('unexpected');
}
