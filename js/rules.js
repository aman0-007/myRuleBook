/**
 * rules.js — Rule row renderer, All Rules index, full Rule Detail Reference Sheet,
 * Legislation source-first detail page, and Legal Awareness Article reader.
 */

import {
  escapeHtml,
  safeExternalUrl,
  isBookmarked,
  formatEditorialDate,
  getClassificationModifier,
  readingTimeLabel,
} from './storage.js';
import { getLanguage, t } from './i18n.js';
import { renderReportBox } from './report.js';
import { CLASSIFICATIONS } from './search.js';
import { renderShareButton } from './share.js';

export function renderRuleRow(rule, hidden = false) {
  const saved = isBookmarked(rule.id);
  const classMod = getClassificationModifier(rule.classification);
  const isStateLaw = String(rule.jurisdictionType || '').toLowerCase().includes('state');
  const isUnverified = rule.verificationStatus !== 'Verified';
  const roles = rule.applicableCategories || [];
  const moreRoles = roles.length > 3 ? ` ${t(`and ${roles.length - 3} more`)}` : '';

  return `
    <article class="rule-row"${hidden ? ' hidden' : ''}>
      <div class="rule-row__header">
        <div class="meta-line">
          <span class="class-label class-label--${classMod}">${escapeHtml(rule.classification)}</span>
          ${isStateLaw ? '<span class="jurisdiction-label jurisdiction-label--state">Maharashtra only</span>' : ''}
          ${isUnverified ? '<span class="verify-flag verify-flag--required">Verification required</span>' : ''}
          <span class="read-time">${readingTimeLabel(rule)}</span>
        </div>
        <button
          type="button"
          class="bookmark-inline-btn ${saved ? 'bookmark-inline-btn--saved' : ''}"
          data-bookmark-toggle="${escapeHtml(rule.id)}"
          aria-pressed="${saved}"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
          <span class="bookmark-inline-btn__label">${saved ? 'Saved' : 'Save'}</span>
        </button>
      </div>
      <h3 class="rule-row__title">
        <a href="#rule/${encodeURIComponent(rule.id)}">${escapeHtml(rule.title)}</a>
      </h3>
      <p class="rule-row__summary">${escapeHtml(rule.shortSummary)}</p>
      <div class="rule-row__foot">
        <span>
          <strong>${escapeHtml(rule.sectionNumber)}</strong>,
          <a href="#legislation/${encodeURIComponent(rule.legislationId)}">${escapeHtml(rule.applicableLegislation)}</a>
        </span>
        <span><strong>For:</strong> ${escapeHtml(roles.slice(0, 3).map(t).join(', '))}${moreRoles}</span>
      </div>
    </article>
  `;
}

const PAGE_SIZE = 20;

/* How far each long list was opened, so Back returns to the same place. */
const openedCounts = new Map();

/* Long lists show the first 20 rules and a button that reveals the next 20. */
export function renderRuleList(rules) {
  const limit = openedCounts.get(window.location.hash) || PAGE_SIZE;
  const remaining = rules.length - limit;
  return `
    <div class="rule-list">${rules.map((rule, i) => renderRuleRow(rule, i >= limit)).join('')}</div>
    ${
      remaining > 0
        ? `<button type="button" class="btn show-more-btn" data-show-more>Show more rules (${remaining} left)</button>`
        : ''
    }
  `;
}

export function initShowMore() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-show-more]');
    if (!btn) return;
    const list = btn.previousElementSibling;
    const next = [...list.querySelectorAll('.rule-row[hidden]')];
    const batch = next.slice(0, PAGE_SIZE);
    batch.forEach((row) => row.removeAttribute('hidden'));
    openedCounts.set(window.location.hash, list.querySelectorAll('.rule-row:not([hidden])').length);
    batch[0]?.querySelector('.rule-row__title a')?.focus({ preventScroll: true });
    const left = next.length - batch.length;
    if (left > 0) btn.textContent = `Show more rules (${left} left)`;
    else btn.remove();
  });
}

/* Index of every law, state laws first, as a compact list */
export function renderLawsView(state) {
  const isState = (act) => act.jurisdictionType.includes('State');
  const renderGroup = (title, subtitle, acts) => `
    <section class="section-block">
      <div class="section-header">
        <div>
          <h2 class="section-title">${title} (${acts.length})</h2>
          <p class="section-subtitle">${subtitle}</p>
        </div>
      </div>
      <ul class="law-index">
        ${[...acts]
          .sort((a, b) => t(a.shortTitle).localeCompare(t(b.shortTitle), getLanguage()))
          .map((act) => {
            const count = state.rules.filter((r) => r.legislationId === act.id).length;
            return `
              <li>
                <a class="law-index__link" href="#legislation/${encodeURIComponent(act.id)}">
                  <span class="law-index__title">${escapeHtml(act.shortTitle)}</span>
                  <span class="law-index__summary">${escapeHtml(act.summary)}</span>
                  <span class="law-index__count">${count} ${count === 1 ? 'rule' : 'rules'}</span>
                </a>
              </li>
            `;
          })
          .join('')}
      </ul>
    </section>
  `;

  return `
    <div class="container">
      <header class="page-header">
        <h1 class="page-header__title">Browse by Law</h1>
        <p class="page-header__desc">
          The ${state.legislation.length} laws behind the rules in this book. Open one to see its rules.
        </p>
      </header>
      ${renderGroup('Maharashtra laws', 'These apply only in Maharashtra.', state.legislation.filter(isState))}
      ${renderGroup('All-India laws', 'These apply across the country.', state.legislation.filter((a) => !isState(a)))}
    </div>
  `;
}

export function renderAllRulesView(state, query = {}) {
  const activeClass = query.classification || '';
  const activeJurisdiction = query.jurisdiction || '';

  const filtered = state.rules.filter((rule) => {
    if (activeClass && rule.classification !== activeClass) return false;
    if (activeJurisdiction === 'maharashtra') {
      if (!String(rule.jurisdiction).toLowerCase().includes('maharashtra')) return false;
    } else if (activeJurisdiction === 'central') {
      if (!String(rule.jurisdictionType).toLowerCase().includes('central')) return false;
    }
    return true;
  });

  return `
    <div class="container">
      <header class="page-header">
        <h1 class="page-header__title">All Rules</h1>
        <p class="page-header__desc">
          Every rule in the book, marked as an obligation, prohibition, right, consequence or good practice.
        </p>
      </header>

      <div class="filter-chips" role="group" aria-label="Filter by legal classification">
        <a href="#rules" class="util-btn" aria-pressed="${activeClass === '' && activeJurisdiction === ''}">
          All Rules (${state.rules.length})
        </a>
        ${CLASSIFICATIONS.map((cls) => {
          const count = state.rules.filter((r) => r.classification === cls).length;
          return `
            <a
              href="#rules?classification=${encodeURIComponent(cls)}"
              class="util-btn"
              aria-pressed="${activeClass === cls}"
            >
              ${escapeHtml(cls)} (${count})
            </a>
          `;
        }).join('')}
        <a
          href="#rules?jurisdiction=central"
          class="util-btn"
          aria-pressed="${activeJurisdiction === 'central'}"
        >
          All-India laws (${
            state.rules.filter((r) => String(r.jurisdictionType).toLowerCase().includes('central')).length
          })
        </a>
        <a
          href="#rules?jurisdiction=maharashtra"
          class="util-btn"
          aria-pressed="${activeJurisdiction === 'maharashtra'}"
        >
          Maharashtra laws (${
            state.rules.filter((r) => String(r.jurisdiction).toLowerCase().includes('maharashtra')).length
          })
        </a>
      </div>

      <div class="results-bar">
        <span>Showing <strong>${filtered.length}</strong> ${filtered.length === 1 ? 'entry' : 'entries'}</span>
        <a href="#laws" class="section-action">Browse by law (${state.legislation.length}) →</a>
      </div>

      ${renderRuleList(filtered)}
    </div>
  `;
}

export function renderRuleDetailView(state, ruleId) {
  const rule = state.rules.find((r) => r.id === ruleId);
  if (!rule) {
    return `
      <div class="container">
        <div class="empty-state">
          <h1 class="empty-state__title">Legal Rule Not Found</h1>
          <p class="empty-state__desc">The requested rule could not be located in this edition.</p>
          <a href="#rules" class="btn">Return to All Rules</a>
        </div>
      </div>
    `;
  }

  const saved = isBookmarked(rule.id);
  const classMod = getClassificationModifier(rule.classification);
  const isStateLaw = String(rule.jurisdictionType || '').toLowerCase().includes('state');
  const isUnverified = rule.verificationStatus !== 'Verified';
  const legislation = state.legislation.find((l) => l.id === rule.legislationId);
  const relatedRules = (rule.relatedRuleIds || [])
    .map((id) => state.rules.find((r) => r.id === id))
    .filter(Boolean);

  return `
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#home">Home</a>
        <span aria-hidden="true">/</span>
        <a href="#rules">All Rules</a>
        <span aria-hidden="true">/</span>
        <span>${escapeHtml(rule.id)}</span>
      </nav>

      ${
        isUnverified
          ? `
            <div class="verification-warning-box" role="alert">
              <p class="verification-warning-box__title">${escapeHtml(rule.verificationStatus)}</p>
              <p>
                This entry has not been checked line by line against the official text. Sections, penalties and dates may have changed. Confirm them with the official source linked on this page before you rely on it.
              </p>
            </div>
          `
          : ''
      }

      ${
        getLanguage() === 'en'
          ? ''
          : `<div class="translation-note"><p>This is a translation, made to help you understand. If it differs from the English text, rely on the English and the official source.</p><button type="button" class="util-btn" data-set-language="en" aria-pressed="false">Read in English</button></div>`
      }

      <div class="rule-detail-layout">
        <article class="rule-sheet">
          <header class="rule-sheet__header">
            <div class="meta-line">
              <span class="class-label class-label--${classMod}">${escapeHtml(rule.classification)}</span>
              <span class="jurisdiction-label ${isStateLaw ? 'jurisdiction-label--state' : ''}">${escapeHtml(rule.jurisdiction)}</span>
              <span class="verify-flag ${isUnverified ? 'verify-flag--required' : 'verify-flag--verified'}">
                ${isUnverified ? 'Verification Required' : `${t('Verified')} ${escapeHtml(formatEditorialDate(rule.lastVerifiedDate))}`}
              </span>
              <span class="read-time">${readingTimeLabel(rule)}</span>
            </div>

            <h1 class="rule-sheet__title">${escapeHtml(rule.title)}</h1>
            <p class="rule-sheet__summary">${escapeHtml(rule.shortSummary)}</p>

            <div class="rule-sheet__actions">
              <button
                type="button"
                class="btn ${saved ? 'btn--saved' : 'btn--primary'}"
                data-bookmark-toggle="${escapeHtml(rule.id)}"
                aria-pressed="${saved}"
              >
                ${saved ? 'Bookmarked for Offline Reading' : 'Bookmark Rule'}
              </button>
              <button type="button" class="btn btn--subtle" id="copy-citation-btn" data-citation="${escapeHtml(`${t(rule.title)} — ${t(rule.applicableLegislation)}, ${t(rule.sectionNumber)} (${rule.id})`)}">
                Copy Citation
              </button>
              <button type="button" class="btn btn--subtle" id="print-rule-btn">
                Print Reference
              </button>
              ${renderShareButton([`*${t(rule.title)}*`, '', t(rule.shortSummary)], `rule/${encodeURIComponent(rule.id)}.html`)}
            </div>
          </header>

          <section class="rule-section">
            <h2 class="rule-section__heading">Detailed Explanation</h2>
            <div class="prose">
              <p>${escapeHtml(rule.detailedExplanation)}</p>
            </div>
          </section>

          <section class="rule-section">
            <h2 class="rule-section__heading">Practical Guidance</h2>
            <div class="guidance-grid">
              <div class="guidance-box">
                <h3 class="guidance-box__title">What You Should Do</h3>
                <ul class="editorial-ul">
                  ${(rule.shouldDo || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
              </div>
              <div class="guidance-box guidance-box--dont">
                <h3 class="guidance-box__title">What You Should Not Do</h3>
                <ul class="editorial-ul">
                  ${(rule.shouldNotDo || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
              </div>
            </div>
          </section>

          ${
            rule.rightsAndProtections && rule.rightsAndProtections.length > 0
              ? `
                <section class="rule-section">
                  <h2 class="rule-section__heading">Rights &amp; Legal Protections</h2>
                  <div class="prose">
                    <ul class="editorial-ul">
                      ${rule.rightsAndProtections.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
                    </ul>
                  </div>
                </section>
              `
              : ''
          }

          <section class="rule-section">
            <h2 class="rule-section__heading">Possible Legal Consequences &amp; Penalties</h2>
            <div class="prose">
              <p>${escapeHtml(rule.possibleConsequences)}</p>
            </div>
          </section>

          <section class="rule-section">
            <h2 class="rule-section__heading">Practical Real-World Example</h2>
            <div class="example-box">
              <p class="example-box__label">Everyday Indian Scenario</p>
              <p>${escapeHtml(rule.practicalExample)}</p>
            </div>
          </section>

          ${
            rule.glossary && rule.glossary.length > 0
              ? `
                <section class="rule-section">
                  <h2 class="rule-section__heading">Legal Terms Explained</h2>
                  <dl class="glossary-dl">
                    ${rule.glossary
                      .map(
                        (g) => `
                          <div>
                            <dt>${escapeHtml(g.term)}</dt>
                            <dd>${escapeHtml(g.definition)}</dd>
                          </div>
                        `
                      )
                      .join('')}
                  </dl>
                </section>
              `
              : ''
          }

          <section class="rule-section">
            <h2 class="rule-section__heading">Who and What This Covers</h2>
            <div class="tag-group">
              <p class="tag-group__label">Roles</p>
              <div class="tag-group__items">
                ${(rule.applicableCategories || [])
                  .map(
                    (cat) =>
                      `<a href="#search?occupation=${encodeURIComponent(cat)}" class="occupation-link">${escapeHtml(cat)}</a>`
                  )
                  .join('')}
              </div>
            </div>
            <div class="tag-group">
              <p class="tag-group__label">Keywords</p>
              <div class="tag-group__items">
                ${(rule.keywords || [])
                  .map(
                    (kw) =>
                      `<a href="#search?q=${encodeURIComponent(kw)}" class="occupation-link">${escapeHtml(kw)}</a>`
                  )
                  .join('')}
              </div>
            </div>
          </section>

          <div class="editorial-note">
            <strong>Legal Disclaimer:</strong> My Rule Book is an educational and legal-awareness platform. This summary does not constitute legal advice. Always verify current statutory text via official government publications or consult a qualified advocate.
          </div>
          ${renderReportBox({
            id: rule.id,
            title: rule.title,
            section: `${rule.applicableLegislation}, ${rule.sectionNumber}`,
            checkedOn: rule.lastVerifiedDate,
          })}
        </article>

        <!-- Statutory Source-First Sidebar Dossier -->
        <aside aria-label="Statutory Reference Dossier">
          <div class="statute-dossier">
            <h2 class="statute-dossier__title">Legal Details</h2>
            <dl class="dossier-dl">
              <div class="dossier-dl__row">
                <dt>Rule ID</dt>
                <dd>${escapeHtml(rule.id)}</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Legal Classification</dt>
                <dd>
                  <span class="class-label class-label--${classMod}">${escapeHtml(rule.classification)}</span>
                </dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Applicable Legislation</dt>
                <dd>
                  <a href="#legislation/${encodeURIComponent(rule.legislationId)}">
                    ${escapeHtml(rule.applicableLegislation)}
                  </a>
                </dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Section / Provision</dt>
                <dd><strong>${escapeHtml(rule.sectionNumber)}</strong><br />${escapeHtml(rule.relevantProvision)}</dd>
              </div>
              ${
                rule.supersededProvision
                  ? `
                    <div class="dossier-dl__row">
                      <dt>Legislative History / Superseded Law</dt>
                      <dd>${escapeHtml(rule.supersededProvision)}</dd>
                    </div>
                  `
                  : ''
              }
              <div class="dossier-dl__row">
                <dt>Jurisdiction &amp; Applicability</dt>
                <dd>${escapeHtml(rule.jurisdiction)}<br />${escapeHtml(rule.applicablePersons)}</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Effective Date</dt>
                <dd>${escapeHtml(formatEditorialDate(rule.effectiveDate))}</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Last Verified Date</dt>
                <dd>${rule.lastVerifiedDate ? escapeHtml(formatEditorialDate(rule.lastVerifiedDate)) : 'Not yet verified'}</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Verification Status</dt>
                <dd>
                  <span class="verify-flag ${isUnverified ? 'verify-flag--required' : 'verify-flag--verified'}">
                    ${escapeHtml(rule.verificationStatus)}
                  </span>
                </dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Official Government Source</dt>
                <dd>
                  <a href="${safeExternalUrl(rule.officialSourceUrl)}" target="_blank" rel="noopener noreferrer">
                    ${escapeHtml(legislation ? legislation.officialSourceName : 'India Code / Official Gazette')} ↗
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          ${
            relatedRules.length > 0
              ? `
                <section class="related-rules" aria-label="Related legal rules">
                  <h2 class="featured-column__kicker">Related Rules</h2>
                  ${relatedRules
                    .map(
                      (rel) => `
                        <div class="featured-item">
                          <div class="meta-line">
                            <span class="class-label class-label--${getClassificationModifier(rel.classification)}">${escapeHtml(rel.classification)}</span>
                            <span>${escapeHtml(rel.sectionNumber)}</span>
                          </div>
                          <h3 class="featured-item__title">
                            <a href="#rule/${encodeURIComponent(rel.id)}">${escapeHtml(rel.title)}</a>
                          </h3>
                        </div>
                      `
                    )
                    .join('')}
                </section>
              `
              : ''
          }
        </aside>
      </div>
    </div>
  `;
}

export function renderLegislationDetailView(state, legislationId) {
  const act = state.legislation.find((l) => l.id === legislationId);
  if (!act) {
    return `
      <div class="container">
        <div class="empty-state">
          <h1 class="empty-state__title">Legislation Record Not Found</h1>
          <p class="empty-state__desc">The requested statute could not be located in this edition.</p>
          <a href="#rules" class="btn">View All Indexed Legislation</a>
        </div>
      </div>
    `;
  }

  const linkedRules = state.rules.filter((r) => r.legislationId === act.id);

  return `
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#home">Home</a>
        <span aria-hidden="true">/</span>
        <a href="#laws">All Laws</a>
        <span aria-hidden="true">/</span>
        <span>${escapeHtml(act.shortTitle)}</span>
      </nav>

      <header class="page-header">
        <div class="meta-line">
          <span>${escapeHtml(act.actNumber)}</span>
          <span class="jurisdiction-label ${act.jurisdictionType.includes('State') ? 'jurisdiction-label--state' : ''}">
            ${escapeHtml(act.jurisdiction)}
          </span>
          <span>${t('Effective')} ${escapeHtml(formatEditorialDate(act.effectiveDate))}</span>
        </div>
        <h1 class="page-header__title">${escapeHtml(act.shortTitle)}</h1>
        <p class="page-header__desc">${escapeHtml(act.summary)}</p>
      </header>

      <div class="statute-dossier">
        <h2 class="statute-dossier__title">Source-First Statute Record</h2>
        <dl class="dossier-dl dossier-dl--wide">
          <div class="dossier-dl__row">
            <dt>Enactment &amp; Commencement</dt>
            <dd>${t('Enacted:')} ${escapeHtml(formatEditorialDate(act.enactedDate))}<br />${t('Effective:')} ${escapeHtml(formatEditorialDate(act.effectiveDate))}</dd>
          </div>
          <div class="dossier-dl__row">
            <dt>Current Legal Status</dt>
            <dd>${escapeHtml(act.status)}</dd>
          </div>
          <div class="dossier-dl__row">
            <dt>Repeals / Supersedes</dt>
            <dd>${escapeHtml(act.replaces)}</dd>
          </div>
          <div class="dossier-dl__row">
            <dt>Official Government Publication</dt>
            <dd>
              <a href="${safeExternalUrl(act.officialSourceUrl)}" target="_blank" rel="noopener noreferrer">
                ${escapeHtml(act.officialSourceName)} ↗
              </a>
            </dd>
          </div>
        </dl>
      </div>

      <section class="section-block" aria-label="Rules traced to this statute">
        <div class="section-header">
          <h2 class="section-title">Rules under this law (${linkedRules.length})</h2>
        </div>
        ${
          linkedRules.length > 0
            ? renderRuleList(linkedRules)
            : `<p>No citizen rules are currently published under this statute.</p>`
        }
      </section>
    </div>
  `;
}

export function renderArticleView(state, articleId) {
  const article = state.articles.find((a) => a.id === articleId);
  if (!article) {
    return `
      <div class="container">
        <div class="empty-state">
          <h1 class="empty-state__title">Article Not Found</h1>
          <a href="#home" class="btn">Return to Front Page</a>
        </div>
      </div>
    `;
  }

  const relatedRules = (article.relatedRuleIds || [])
    .map((id) => state.rules.find((r) => r.id === id))
    .filter(Boolean);

  return `
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#home">Home</a>
        <span aria-hidden="true">/</span>
        <span>Legal Awareness</span>
        <span aria-hidden="true">/</span>
        <span>${escapeHtml(article.kicker)}</span>
      </nav>

      <div class="rule-detail-layout">
        <article>
          <header class="rule-sheet__header">
            <div class="meta-line">
              <span class="kicker">${escapeHtml(article.kicker)}</span>
              <span>${escapeHtml(article.jurisdiction)}</span>
              <span>${escapeHtml(formatEditorialDate(article.publishedDate))}</span>
              <span>${escapeHtml(article.readTime)}</span>
            </div>
            <h1 class="rule-sheet__title">${escapeHtml(article.title)}</h1>
            <p class="rule-sheet__summary">${escapeHtml(article.deck)}</p>
            <div class="meta-line">
              <span>${t('By')} ${escapeHtml(t(article.author))}</span>
            </div>
          </header>

          ${
            article.imageUrl
              ? `
                <figure class="engraving-figure">
                  <img src="${escapeHtml(article.imageUrl)}" alt="${escapeHtml(article.imageCaption || article.title)}" referrerPolicy="no-referrer" />
                  <figcaption>${escapeHtml(article.imageCaption || '')}</figcaption>
                </figure>
              `
              : ''
          }

          <div class="prose prose--article">
            ${(article.body || [])
              .map(
                (para, idx) =>
                  `<p${idx === 0 ? ' class="drop-cap"' : ''}>${escapeHtml(para)}</p>`
              )
              .join('')}
          </div>

          <div class="editorial-note">
            <strong>Disclaimer:</strong> This explainer summarizes statutory provisions for general legal awareness and does not constitute legal advice.
          </div>
        </article>

        <aside aria-label="Referenced legal rules">
          <h2 class="featured-column__kicker">Rules in This Article</h2>
          ${relatedRules
            .map(
              (rel) => `
                <div class="featured-item">
                  <div class="meta-line">
                    <span class="class-label class-label--${getClassificationModifier(rel.classification)}">${escapeHtml(rel.classification)}</span>
                    <span>${escapeHtml(rel.sectionNumber)}</span>
                  </div>
                  <h3 class="featured-item__title">
                    <a href="#rule/${encodeURIComponent(rel.id)}">${escapeHtml(rel.title)}</a>
                  </h3>
                  <p class="featured-item__summary">${escapeHtml(rel.shortSummary)}</p>
                </div>
              `
            )
            .join('')}
        </aside>
      </div>
    </div>
  `;
}

export function bindRuleDetailActions() {
  const copyBtn = document.getElementById('copy-citation-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const text = copyBtn.getAttribute('data-citation') || '';
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = 'Citation Copied';
        window.setTimeout(() => {
          copyBtn.textContent = 'Copy Citation';
        }, 1800);
      } catch {
        copyBtn.textContent = 'Copy Unavailable';
      }
    });
  }

  const printBtn = document.getElementById('print-rule-btn');
  if (printBtn) {
    printBtn.addEventListener('click', () => {
      window.print();
    });
  }
}
