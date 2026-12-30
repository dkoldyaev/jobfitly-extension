import { findJsonLd, registry } from '@jobfitly/parsers';

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'PARSE_HTML') {
    const { url, html } = msg;
    registry.parse(url, html).then((result) => {
      // A vacancy page has a posting id in its URL or a schema.org JobPosting
      const isJob = registry.extractJobId(url) !== null || findJsonLd(html || '') !== null;
      sendResponse({ success: true, data: result, isJob, jobId: registry.extractJobId(url) });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
    return true; // Keep channel open for async response
  }
});
