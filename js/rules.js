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
} from './storage.js';
import { CLASSIFICATIONS } from './search.js';

export function renderRuleRow(rule) {
  const saved = isBookmarked(rule.id);
  const classMod = getClassificationModifier(rule.classification);
  const isStateLaw = String(rule.jurisdictionType || '').toLowerCase().includes('state');
  const isUnverified = rule.verificationStatus !== 'Verified';

  return `
    <article class="rule-row">
      <div class="rule-row__header">
        <div>
          <div class="meta-line">
            <span class="class-label class-label--${classMod}">${escapeHtml(rule.classification)}</span>
            <span class="meta-sep">·</span>
            <span class="jurisdiction-label ${isStateLaw ? 'jurisdiction-label--state' : ''}">${escapeHtml(rule.jurisdiction)}</span>
            <span class="meta-sep">·</span>
            <span>${escapeHtml(rule.id)}</span>
            ${
              isUnverified
                ? `<span class="meta-sep">·</span><span class="verify-flag verify-flag--required">${escapeHtml(rule.verificationStatus)}</span>`
                : `<span class="meta-sep">·</span><span class="verify-flag verify-flag--verified">Verified ${escapeHtml(formatEditorialDate(rule.lastVerifiedDate))}</span>`
            }
          </div>
          <h3 class="rule-row__title">
            <a href="#rule/${encodeURIComponent(rule.id)}">${escapeHtml(rule.title)}</a>
          </h3>
        </div>
        <button
          type="button"
          class="bookmark-inline-btn ${saved ? 'bookmark-inline-btn--saved' : ''}"
          data-bookmark-toggle="${escapeHtml(rule.id)}"
          aria-pressed="${saved}"
        >
          ${saved ? 'Saved' : 'Bookmark'}
        </button>
      </div>
      <p class="rule-row__summary">${escapeHtml(rule.shortSummary)}</p>
      <div class="meta-line">
        <span>
          <strong>Statute:</strong>
          <a href="#legislation/${encodeURIComponent(rule.legislationId)}">${escapeHtml(rule.applicableLegislation)}</a>
          — ${escapeHtml(rule.sectionNumber)}
        </span>
        <span class="meta-sep">·</span>
        <span>
          <strong>Applies to:</strong> ${escapeHtml((rule.applicableCategories || []).slice(0, 4).join(', '))}${
            (rule.applicableCategories || []).length > 4
              ? ` +${rule.applicableCategories.length - 4} more`
              : ''
          }
        </span>
      </div>
    </article>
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
        <div class="meta-line">
          <span>Complete Reference Index</span>
          <span class="meta-sep">·</span>
          <span>${state.rules.length} Published Rules</span>
          <span class="meta-sep">·</span>
          <span>${state.legislation.length} Indexed Statutes</span>
        </div>
        <h1 class="page-header__title">All Legal Rules &amp; Civic Responsibilities</h1>
        <p class="page-header__desc">
          Browse every source-verified rule in MY RULE BOOK. Each entry distinguishes clearly between Legal Obligations, Prohibitions, Rights, Consequences, and Good Practices.
        </p>
      </header>

      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1.25rem;" role="group" aria-label="Filter by legal classification">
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
          href="#rules?jurisdiction=maharashtra"
          class="util-btn"
          aria-pressed="${activeJurisdiction === 'maharashtra'}"
        >
          Maharashtra Specific (${
            state.rules.filter((r) => String(r.jurisdiction).toLowerCase().includes('maharashtra')).length
          })
        </a>
      </div>

      <div class="results-bar">
        <span>Showing <strong>${filtered.length}</strong> ${filtered.length === 1 ? 'entry' : 'entries'}</span>
        <a href="#search" class="section-action">Open Full Multi-Facet Search →</a>
      </div>

      <div>
        ${filtered.map((rule) => renderRuleRow(rule)).join('')}
      </div>

      <section class="section-block" aria-label="Source-First Legislation Catalog">
        <div class="section-header">
          <div>
            <h2 class="section-title">Indexed Indian Legislation</h2>
            <p class="section-subtitle">
              Every legal rule in this reference book is traceable directly to an official central or state statute below.
            </p>
          </div>
        </div>
        <div>
          ${state.legislation
            .map((act) => {
              const linkedCount = state.rules.filter((r) => r.legislationId === act.id).length;
              return `
                <article class="legislation-card">
                  <div class="meta-line">
                    <span>${escapeHtml(act.actNumber)}</span>
                    <span class="meta-sep">·</span>
                    <span class="jurisdiction-label ${act.jurisdictionType.includes('State') ? 'jurisdiction-label--state' : ''}">
                      ${escapeHtml(act.jurisdiction)}
                    </span>
                    <span class="meta-sep">·</span>
                    <span>${linkedCount} linked ${linkedCount === 1 ? 'rule' : 'rules'}</span>
                  </div>
                  <h3 class="legislation-card__title">
                    <a href="#legislation/${encodeURIComponent(act.id)}">${escapeHtml(act.shortTitle)}</a>
                  </h3>
                  <p class="rule-row__summary">${escapeHtml(act.summary)}</p>
                  <div class="meta-line">
                    <span><strong>Effective:</strong> ${escapeHtml(formatEditorialDate(act.effectiveDate))}</span>
                    <span class="meta-sep">·</span>
                    <span><strong>Status:</strong> ${escapeHtml(act.status)}</span>
                    <span class="meta-sep">·</span>
                    <a href="${safeExternalUrl(act.officialSourceUrl)}" target="_blank" rel="noopener noreferrer">Official Source ↗</a>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      </section>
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
          <p class="empty-state__desc">The requested rule identifier (${escapeHtml(ruleId)}) could not be located in this edition.</p>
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
              <p style="margin:0;font-size:0.93rem;">
                Operational enforcement or state-level rules for this provision depend on active government notifications. Do not rely on this entry as confirmed law without checking the official Gazette or State Labour/Government notification linked in the Statutory Dossier.
              </p>
            </div>
          `
          : ''
      }

      <div class="rule-detail-layout">
        <article class="rule-sheet">
          <header class="rule-sheet__header">
            <div class="meta-line">
              <span><strong>${escapeHtml(rule.id)}</strong></span>
              <span class="meta-sep">·</span>
              <span class="class-label class-label--${classMod}">${escapeHtml(rule.classification)}</span>
              <span class="meta-sep">·</span>
              <span class="jurisdiction-label ${isStateLaw ? 'jurisdiction-label--state' : ''}">${escapeHtml(rule.jurisdiction)}</span>
              <span class="meta-sep">·</span>
              <span class="verify-flag ${isUnverified ? 'verify-flag--required' : 'verify-flag--verified'}">
                ${isUnverified ? 'Verification Required' : `Verified ${escapeHtml(formatEditorialDate(rule.lastVerifiedDate))}`}
              </span>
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
              <button type="button" class="btn btn--subtle" id="copy-citation-btn" data-citation="${escapeHtml(`${rule.title} — ${rule.applicableLegislation}, ${rule.sectionNumber} (${rule.id})`)}">
                Copy Citation
              </button>
              <button type="button" class="btn btn--subtle" id="print-rule-btn">
                Print Reference
              </button>
            </div>
          </header>

          <section class="rule-section">
            <h2 class="rule-section__heading">Detailed Explanation</h2>
            <div class="prose">
              <p class="drop-cap">${escapeHtml(rule.detailedExplanation)}</p>
            </div>
          </section>

          <section class="rule-section">
            <h2 class="rule-section__heading">Practical Guidance: Duties &amp; Prohibitions</h2>
            <div class="guidance-grid">
              <div class="guidance-box">
                <h3 class="guidance-box__title guidance-box__title--do">What You Should Do</h3>
                <ul class="editorial-ul">
                  ${(rule.shouldDo || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
              </div>
              <div class="guidance-box">
                <h3 class="guidance-box__title guidance-box__title--dont">What You Should Not Do</h3>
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
              <p style="margin:0;">${escapeHtml(rule.practicalExample)}</p>
            </div>
          </section>

          ${
            rule.glossary && rule.glossary.length > 0
              ? `
                <section class="rule-section">
                  <h2 class="rule-section__heading">Plain-English Legal Terms</h2>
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
            <h2 class="rule-section__heading">Applicable Categories &amp; Keywords</h2>
            <div style="margin-bottom:0.85rem;">
              <span class="meta-line" style="margin-bottom:0.35rem;">Relevant Roles &amp; Occupations:</span>
              <div style="display:flex;flex-wrap:wrap;gap:0.45rem 0.8rem;">
                ${(rule.applicableCategories || [])
                  .map(
                    (cat) =>
                      `<a href="#search?occupation=${encodeURIComponent(cat)}" class="occupation-link">${escapeHtml(cat)}</a>`
                  )
                  .join('')}
              </div>
            </div>
            <div>
              <span class="meta-line" style="margin-bottom:0.35rem;">Search Keywords:</span>
              <div class="meta-line">
                ${(rule.keywords || [])
                  .map(
                    (kw) =>
                      `<a href="#search?q=${encodeURIComponent(kw)}">${escapeHtml(kw)}</a>`
                  )
                  .join(' <span class="meta-sep">·</span> ')}
              </div>
            </div>
          </section>

          <div class="editorial-note" style="margin-bottom:0;">
            <strong>Legal Disclaimer:</strong> My Rule Book is an educational and legal-awareness platform. This summary does not constitute legal advice. Always verify current statutory text via official government publications or consult a qualified advocate.
          </div>
        </article>

        <!-- Statutory Source-First Sidebar Dossier -->
        <aside aria-label="Statutory Reference Dossier">
          <div class="statute-dossier">
            <h2 class="statute-dossier__title">Statutory Reference Dossier</h2>
            <dl class="dossier-dl">
              <div class="dossier-dl__row">
                <dt>Rule ID</dt>
                <dd style="font-family:var(--font-mono);">${escapeHtml(rule.id)}</dd>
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
                <dd>${escapeHtml(rule.jurisdiction)}<br /><span style="font-size:0.84rem;color:var(--ink-secondary);">${escapeHtml(rule.applicablePersons)}</span></dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Effective Date</dt>
                <dd>${escapeHtml(formatEditorialDate(rule.effectiveDate))}</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Last Verified Date</dt>
                <dd>${escapeHtml(formatEditorialDate(rule.lastVerifiedDate))}</dd>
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
                <section style="margin-top:2rem;" aria-label="Related legal rules">
                  <p class="featured-column__kicker">Related Legal Rules</p>
                  ${relatedRules
                    .map(
                      (rel) => `
                        <div class="featured-item">
                          <div class="meta-line">
                            <span class="class-label class-label--${getClassificationModifier(rel.classification)}">${escapeHtml(rel.classification)}</span>
                            <span class="meta-sep">·</span>
                            <span>${escapeHtml(rel.sectionNumber)}</span>
                          </div>
                          <h3 class="featured-item__title" style="font-size:1.05rem;">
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
        <a href="#rules">All Rules &amp; Statutes</a>
        <span aria-hidden="true">/</span>
        <span>${escapeHtml(act.shortTitle)}</span>
      </nav>

      <header class="page-header">
        <div class="meta-line">
          <span>${escapeHtml(act.actNumber)}</span>
          <span class="meta-sep">·</span>
          <span class="jurisdiction-label ${act.jurisdictionType.includes('State') ? 'jurisdiction-label--state' : ''}">
            ${escapeHtml(act.jurisdiction)}
          </span>
          <span class="meta-sep">·</span>
          <span>Effective ${escapeHtml(formatEditorialDate(act.effectiveDate))}</span>
        </div>
        <h1 class="page-header__title">${escapeHtml(act.shortTitle)}</h1>
        <p class="page-header__desc">${escapeHtml(act.summary)}</p>
      </header>

      <div class="statute-dossier" style="margin-bottom:2rem;">
        <h2 class="statute-dossier__title">Source-First Statute Record</h2>
        <dl class="dossier-dl" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem;">
          <div class="dossier-dl__row" style="border-bottom:0;padding:0;">
            <dt>Enactment &amp; Commencement</dt>
            <dd>Enacted: ${escapeHtml(formatEditorialDate(act.enactedDate))}<br />Effective: ${escapeHtml(formatEditorialDate(act.effectiveDate))}</dd>
          </div>
          <div class="dossier-dl__row" style="border-bottom:0;padding:0;">
            <dt>Current Legal Status</dt>
            <dd>${escapeHtml(act.status)}</dd>
          </div>
          <div class="dossier-dl__row" style="border-bottom:0;padding:0;">
            <dt>Repeals / Supersedes</dt>
            <dd>${escapeHtml(act.replaces)}</dd>
          </div>
          <div class="dossier-dl__row" style="border-bottom:0;padding:0;">
            <dt>Official Government Publication</dt>
            <dd>
              <a href="${safeExternalUrl(act.officialSourceUrl)}" target="_blank" rel="noopener noreferrer">
                ${escapeHtml(act.officialSourceName)} ↗
              </a>
            </dd>
          </div>
        </dl>
      </div>

      <section aria-label="Rules traced to this statute">
        <div class="section-header">
          <h2 class="section-title">Verified Rules Linked to This Statute (${linkedRules.length})</h2>
        </div>
        ${
          linkedRules.length > 0
            ? linkedRules.map((rule) => renderRuleRow(rule)).join('')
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
              <span>${escapeHtml(article.kicker)}</span>
              <span class="meta-sep">·</span>
              <span>${escapeHtml(article.jurisdiction)}</span>
              <span class="meta-sep">·</span>
              <span>${escapeHtml(formatEditorialDate(article.publishedDate))}</span>
              <span class="meta-sep">·</span>
              <span>${escapeHtml(article.readTime)}</span>
            </div>
            <h1 class="rule-sheet__title">${escapeHtml(article.title)}</h1>
            <p class="rule-sheet__summary">${escapeHtml(article.deck)}</p>
            <div class="meta-line">
              <span>By ${escapeHtml(article.author)}</span>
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

          <div class="prose" style="margin-bottom:2rem;">
            ${(article.body || [])
              .map(
                (para, idx) =>
                  `<p class="${idx === 0 ? 'drop-cap' : ''}">${escapeHtml(para)}</p>`
              )
              .join('')}
          </div>

          <div class="editorial-note">
            <strong>Disclaimer:</strong> This explainer summarizes statutory provisions for general legal awareness and does not constitute legal advice.
          </div>
        </article>

        <aside aria-label="Referenced legal rules">
          <p class="featured-column__kicker">Referenced Statutory Rules</p>
          ${relatedRules
            .map(
              (rel) => `
                <div class="featured-item">
                  <div class="meta-line">
                    <span class="class-label class-label--${getClassificationModifier(rel.classification)}">${escapeHtml(rel.classification)}</span>
                    <span class="meta-sep">·</span>
                    <span>${escapeHtml(rel.sectionNumber)}</span>
                  </div>
                  <h3 class="featured-item__title" style="font-size:1.05rem;">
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
