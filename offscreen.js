import { findJsonLd, registry } from '@jobfitly/parsers';

// Every ad of these sites has an id in its URL, a resume too
const isOtherSection = ({ hostname, pathname }) => /(^|\.)(avito|superjob)\.ru$/.test(hostname) && !pathname.includes('/vakansii/');

// Without the vacancy pane the Indeed parser returns the text of the whole page: enough to add a vacancy, wrong to score.
// The selectors are those of the parser.
const isWholePageText = ({ hostname }, html) => /(^|\.)indeed\./.test(hostname) && findJsonLd(html) === null
  && !new DOMParser().parseFromString(html, 'text/html').querySelector('#jobDescriptionText, [data-testid="jobsearch-JobComponent-description"], .react-native-html-content, .simple-job-description-html, [data-testid="viewjob-job-content"]');

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'PARSE_HTML') {
    const { url, html } = msg;
    const page = new URL(url);
    registry.parse(url, html).then((result) => {
      // A vacancy page has a posting id in its URL or a schema.org JobPosting
      const isJob = (registry.extractJobId(url) !== null && !isOtherSection(page)) || findJsonLd(html || '') !== null;
      sendResponse({ success: true, data: result, isJob, jobId: registry.extractJobId(url), isWholePageText: isWholePageText(page, html || '') });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
    return true; // Keep channel open for async response
  }
});
