/**
 * guides.js — "What do I do now?": step-by-step guides for common emergencies,
 * with the papers to keep ready, numbers to call and a WhatsApp share link.
 */

import { escapeHtml, formatEditorialDate, safeExternalUrl } from './storage.js';
import { getLanguage, t } from './i18n.js';
import { renderReportBox } from './report.js';
import { renderLetterCards } from './letters.js';
import { renderRuleRow } from './rules.js';
import { renderShareButton } from './share.js';

export function renderGuideCards(guides, headingLevel = 3) {
  const h = `h${headingLevel}`;
  return `
    <ul class="guide-cards">
      ${guides
        .map(
          (guide) => `
            <li>
              <a class="guide-card" href="#guide/${encodeURIComponent(guide.id)}">
                <${h} class="guide-card__title">${escapeHtml(guide.title)}</${h}>
                <span class="guide-card__summary">${escapeHtml(guide.summary)}</span>
                <span class="guide-card__count">${guide.steps.length} steps</span>
              </a>
            </li>
          `
        )
        .join('')}
    </ul>
  `;
}

export function renderGuidesView(state) {
  return `
    <div class="container">
      <header class="page-header">
        <h1 class="page-header__title">What do I do now?</h1>
        <p class="page-header__desc">
          Step-by-step help for common legal emergencies, with the papers to keep ready and the number to call.
        </p>
      </header>
      ${renderGuideCards(state.guides, 2)}
    </div>
  `;
}

/* Plain text for WhatsApp, in the language the reader is using */
function renderGuideShare(guide) {
  return renderShareButton(
    [
      `*${t(guide.title)}*`,
      '',
      ...guide.steps.map((step, i) => `${i + 1}. ${t(step.title)}`),
      '',
      ...guide.helplines.map((line) => `${t(line.name)}: ${line.number}`),
    ],
    `guide/${guide.id}.html`
  );
}

export function renderGuideView(state, guideId) {
  const guide = state.guides.find((g) => g.id === guideId);
  if (!guide) {
    return `
      <div class="container">
        <div class="empty-state">
          <h1 class="empty-state__title">Guide Not Found</h1>
          <p class="empty-state__desc">The requested guide could not be located in this edition.</p>
          <a href="#guides" class="btn">See All Guides</a>
        </div>
      </div>
    `;
  }

  const relatedRules = guide.relatedRuleIds
    .map((id) => state.rules.find((r) => r.id === id))
    .filter(Boolean);
  const letters = state.letters.filter((l) => guide.letterIds.includes(l.id));
  const renderList = (items) => items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  return `
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#home">Home</a>
        <span aria-hidden="true">/</span>
        <a href="#guides">Guides</a>
      </nav>

      ${
        getLanguage() === 'en'
          ? ''
          : `<div class="translation-note"><p>This is a translation, made to help you understand. If it differs from the English text, rely on the English and the official source.</p><button type="button" class="util-btn" data-set-language="en" aria-pressed="false">Read in English</button></div>`
      }

      <div class="rule-detail-layout">
        <article class="rule-sheet">
          <header class="rule-sheet__header">
            <div class="meta-line">
              <span class="kicker">Step-by-step guide</span>
              <span>${t('Last reviewed')} ${escapeHtml(formatEditorialDate(guide.lastReviewedDate))}</span>
            </div>
            <h1 class="rule-sheet__title">${escapeHtml(guide.title)}</h1>
            <p class="rule-sheet__summary">${escapeHtml(guide.summary)}</p>
            <div class="rule-sheet__actions" role="group" aria-label="Call for help">
              ${guide.helplines
                .map(
                  (line, i) => `
                    <a class="btn ${i === 0 ? 'btn--primary' : ''} guide-call" href="tel:${line.number}">
                      <strong>${line.number}</strong> <span>${escapeHtml(line.name)}</span>
                    </a>
                  `
                )
                .join('')}
              ${renderGuideShare(guide)}
            </div>
          </header>

          <section class="rule-section">
            <h2 class="rule-section__heading">What to do now</h2>
            <ol class="guide-steps">
              ${guide.steps
                .map(
                  (step, i) => `
                    <li class="guide-step">
                      <span class="guide-step__num" aria-hidden="true">${i + 1}</span>
                      <div>
                        <h3 class="guide-step__title">${escapeHtml(step.title)}</h3>
                        <p>${escapeHtml(step.detail)}</p>
                      </div>
                    </li>
                  `
                )
                .join('')}
            </ol>
          </section>

          ${
            letters.length > 0
              ? `
                <section class="rule-section">
                  <h2 class="rule-section__heading">Letters you can use</h2>
                  ${renderLetterCards(letters)}
                </section>
              `
              : ''
          }

          <div class="editorial-note">
            This guide is for general awareness and is not legal advice. In an emergency, call 112. For your own case, speak to a lawyer or call 15100 for free legal aid.
          </div>
          ${renderReportBox({
            id: `guide ${guide.id}`,
            title: guide.title,
            section: guide.legalBasis,
            checkedOn: guide.lastReviewedDate,
          })}
        </article>

        <aside class="guide-aside" aria-label="Papers to keep ready">
          <div class="guidance-box">
            <h2 class="guidance-box__title">Papers to keep ready</h2>
            <ul class="editorial-ul">${renderList(guide.documents)}</ul>
          </div>
          <div class="guidance-box guidance-box--dont">
            <h2 class="guidance-box__title">Avoid</h2>
            <ul class="editorial-ul">${renderList(guide.avoid)}</ul>
          </div>
          ${
            guide.goodToKnow
              ? `
                <div class="guidance-box">
                  <h2 class="guidance-box__title">Good to know</h2>
                  <p>${escapeHtml(guide.goodToKnow)}</p>
                </div>
              `
              : ''
          }
          ${
            guide.officialLinks.length > 0
              ? `
                <div class="guidance-box">
                  <h2 class="guidance-box__title">Official websites</h2>
                  <ul class="editorial-ul">
                    ${guide.officialLinks
                      .map(
                        (link) =>
                          `<li><a href="${safeExternalUrl(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.name)} ↗</a></li>`
                      )
                      .join('')}
                  </ul>
                </div>
              `
              : ''
          }
        </aside>
      </div>

      <section class="section-block" aria-labelledby="guide-rules-title">
        <div class="section-header">
          <div>
            <h2 class="section-title" id="guide-rules-title">Rules to read next</h2>
            <p class="section-subtitle"><span>The law behind this guide</span>: <span>${escapeHtml(guide.legalBasis)}</span></p>
          </div>
        </div>
        <div class="rule-list">${relatedRules.map((rule) => renderRuleRow(rule)).join('')}</div>
      </section>
    </div>
  `;
}
