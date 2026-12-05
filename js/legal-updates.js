/**
 * legal-updates.js — Dedicated Legal Updates ledger for statutory amendments,
 * commencement notifications, and state-specific regulatory developments.
 */

import { escapeHtml, safeExternalUrl, formatEditorialDate } from './storage.js';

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
        <div class="meta-line">
          <span>Statutory Gazette &amp; Amendments Desk</span>
          <span class="meta-sep">·</span>
          <span>Source-Verified Entries Only</span>
        </div>
        <h1 class="page-header__title">Legal Updates &amp; Gazette Notifications</h1>
        <p class="page-header__desc">
          Track newly enforced statutes, commencement notifications, revised pecuniary thresholds, and Maharashtra-specific legal developments. Unconfirmed or pending rules are explicitly flagged rather than published as settled law.
        </p>
      </header>

      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1.5rem;" role="group" aria-label="Filter updates by scope">
        <a href="#updates" class="util-btn" aria-pressed="${scope === 'all'}">All Updates (${state.updates.length})</a>
        <a href="#updates?scope=central" class="util-btn" aria-pressed="${scope === 'central'}">Central Legislation</a>
        <a href="#updates?scope=maharashtra" class="util-btn" aria-pressed="${scope === 'maharashtra'}">Maharashtra Specific</a>
        <a href="#updates?scope=watch" class="util-btn" aria-pressed="${scope === 'watch'}">Verification Watch</a>
      </div>

      <div>
        ${updates
          .map((u) => {
            const isUnverified = u.verificationStatus !== 'Verified';
            const isState = String(u.jurisdiction).toLowerCase().includes('maharashtra');
            const relatedRules = (u.relatedRuleIds || [])
              .map((id) => state.rules.find((r) => r.id === id))
              .filter(Boolean);

            return `
              <article class="update-entry">
                <div class="meta-line">
                  <span><strong>${escapeHtml(u.type)}</strong></span>
                  <span class="meta-sep">·</span>
                  <span class="jurisdiction-label ${isState ? 'jurisdiction-label--state' : ''}">${escapeHtml(u.jurisdiction)}</span>
                  <span class="meta-sep">·</span>
                  <span class="verify-flag ${isUnverified ? 'verify-flag--required' : 'verify-flag--verified'}">
                    ${escapeHtml(u.verificationStatus)}
                  </span>
                </div>

                <h2 class="update-entry__title">${escapeHtml(u.title)}</h2>
                <p class="update-entry__summary">${escapeHtml(u.summary)}</p>

                <div class="meta-line" style="margin-bottom:0.65rem;">
                  <span>
                    <strong>Legislation:</strong>
                    <a href="#legislation/${encodeURIComponent(u.legislationId)}">${escapeHtml(u.applicableLegislation)}</a>
                  </span>
                  <span class="meta-sep">·</span>
                  <span><strong>Notification Ref:</strong> ${escapeHtml(u.notificationRef)}</span>
                </div>

                <div class="meta-line" style="margin-bottom:0.75rem;">
                  <span><strong>Notified / Published:</strong> ${escapeHtml(formatEditorialDate(u.publicationDate))}</span>
                  <span class="meta-sep">·</span>
                  <span><strong>Effective Date:</strong> ${escapeHtml(formatEditorialDate(u.effectiveDate))}</span>
                  <span class="meta-sep">·</span>
                  <a href="${safeExternalUrl(u.officialSourceUrl)}" target="_blank" rel="noopener noreferrer">Official Gazette / Source ↗</a>
                </div>

                ${
                  relatedRules.length > 0
                    ? `
                      <div class="meta-line">
                        <span><strong>Affected Rules:</strong></span>
                        ${relatedRules
                          .map(
                            (r) =>
                              `<a href="#rule/${encodeURIComponent(r.id)}">${escapeHtml(r.id)} (${escapeHtml(r.sectionNumber)})</a>`
                          )
                          .join(' <span class="meta-sep">·</span> ')}
                      </div>
                    `
                    : ''
                }
              </article>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}
