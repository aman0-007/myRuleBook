/**
 * legal-updates.js — Dedicated Legal Updates ledger for statutory amendments,
 * commencement notifications, and state-specific regulatory developments.
 */

import { t } from './i18n.js';
import { escapeHtml, safeExternalUrl, formatEditorialDate } from './storage.js';

export function renderUpdateCard(update, rules, { headingLevel = 2 } = {}) {
  const isUnverified = update.verificationStatus !== 'Verified';
  const isState = String(update.jurisdiction).toLowerCase().includes('maharashtra');
  const relatedRules = (update.relatedRuleIds || [])
    .map((id) => rules.find((r) => r.id === id))
    .filter(Boolean);

  return `
    <article class="update-entry">
      <div class="meta-line">
        <span class="kicker">${escapeHtml(update.type)}</span>
        <span class="jurisdiction-label ${isState ? 'jurisdiction-label--state' : ''}">${isState ? 'Maharashtra' : 'All India'}</span>
        <span class="verify-flag ${isUnverified ? 'verify-flag--required' : 'verify-flag--verified'}">${isUnverified ? 'Verification required' : 'Verified'}</span>
      </div>
      <h${headingLevel} class="update-entry__title">${escapeHtml(update.title)}</h${headingLevel}>
      <p class="update-entry__summary">${escapeHtml(update.summary)}</p>
      <div class="update-entry__foot">
        <span><strong>In effect:</strong> ${escapeHtml(formatEditorialDate(update.effectiveDate))}</span>
        <span>
          <strong>Law:</strong>
          <a href="#legislation/${encodeURIComponent(update.legislationId)}">${escapeHtml(update.applicableLegislation)}</a>
        </span>
        <span>
          <strong>Notification:</strong> ${escapeHtml(t(update.notificationRef))},
          ${t('published')} ${escapeHtml(formatEditorialDate(update.publicationDate))}.
          <a href="${safeExternalUrl(update.officialSourceUrl)}" target="_blank" rel="noopener noreferrer">Source ↗</a>
        </span>
        ${
          relatedRules.length > 0
            ? `<span><strong>Affected rules:</strong> ${relatedRules
                .map((r) => `<a href="#rule/${encodeURIComponent(r.id)}">${escapeHtml(r.title)}</a>`)
                .join('; ')}</span>`
            : ''
        }
      </div>
    </article>
  `;
}

export function renderLegalUpdatesView(state, query = {}) {
  const scope = query.scope || 'all';
  const updates = (state.updates || []).filter((u) => {
    if (scope === 'maharashtra') {
      return String(u.jurisdiction).toLowerCase().includes('maharashtra');
    }
    if (scope === 'central') {
      return String(u.jurisdiction).toLowerCase().includes('central');
    }
    if (scope === 'watch') {
      return u.verificationStatus !== 'Verified';
    }
    return true;
  });

  return `
    <div class="container">
      <header class="page-header">
        <h1 class="page-header__title">Legal Updates</h1>
        <p class="page-header__desc">
          New laws, amendments and notifications. Anything we have not confirmed against the official text is marked “Verification required”.
        </p>
      </header>

      <div class="filter-chips" role="group" aria-label="Filter updates by scope">
        <a href="#updates" class="util-btn" aria-pressed="${scope === 'all'}">All Updates (${state.updates.length})</a>
        <a href="#updates?scope=central" class="util-btn" aria-pressed="${scope === 'central'}">Central</a>
        <a href="#updates?scope=maharashtra" class="util-btn" aria-pressed="${scope === 'maharashtra'}">Maharashtra</a>
        <a href="#updates?scope=watch" class="util-btn" aria-pressed="${scope === 'watch'}">To be verified</a>
      </div>

      <div class="card-list">
        ${updates.map((u) => renderUpdateCard(u, state.rules)).join('')}
      </div>
    </div>
  `;
}
