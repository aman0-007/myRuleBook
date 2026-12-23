/**
 * report.js — "Report a mistake" box shown on every rule and guide.
 *
 * Reports open as pre-filled issues in the project's public GitHub repository.
 * To receive them by email instead, set REPORT_EMAIL to an address you are
 * happy to publish, since anyone can read this file.
 */

import { escapeHtml } from './storage.js';
import { getLanguage } from './i18n.js';

const REPORT_EMAIL = '';
const ISSUES_URL = 'https://github.com/aman0-007/myRuleBook/issues/new';

/* Written in English whatever the reader's language, so that every report
   names the entry the same way as the data files do. */
function getReportUrl({ id, title, section, checkedOn }) {
  const subject = `Mistake in ${id}: ${title}`;
  const body = [
    'What is wrong, and what should it say?',
    '',
    '',
    'Where did you read the correct information? (link, Act or section)',
    '',
    '',
    '---',
    `Entry: ${id}`,
    `Law: ${section}`,
    `Last checked: ${checkedOn || 'never'}`,
    `Language: ${getLanguage()}`,
  ].join('\n');
  return REPORT_EMAIL
    ? `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : `${ISSUES_URL}?title=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function renderReportBox(entry) {
  return `
    <div class="report-box">
      <div>
        <h2 class="report-box__title">Found a mistake?</h2>
        <p>${
          REPORT_EMAIL
            ? 'Tell us if something is wrong or out of date. This opens your email app.'
            : 'Tell us if something is wrong or out of date. You need a GitHub account, and reports are public, so leave out personal details.'
        }</p>
      </div>
      <a class="btn" href="${escapeHtml(getReportUrl(entry))}" target="_blank" rel="noopener noreferrer">Report a mistake</a>
    </div>
  `;
}
