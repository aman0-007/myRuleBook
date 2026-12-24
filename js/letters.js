/**
 * letters.js — Ready-made letters: a short form, and the finished letter to
 * print, copy or send, in the language of the office it goes to.
 *
 * What people type stays in sessionStorage, so it never leaves the device and
 * is gone when the app is closed.
 */

import { escapeHtml, formatEditorialDate } from './storage.js';
import { getLanguage, getTranslator, LANGUAGES, t } from './i18n.js';
import { renderReportBox } from './report.js';
import { renderRuleRow } from './rules.js';

export const SENDER_FIELDS = [
  { id: 'name', label: 'Your name', type: 'text' },
  { id: 'address', label: 'Your address', type: 'textarea' },
  { id: 'phone', label: 'Your phone number', type: 'tel', optional: true },
];

function formatValue(field, value, translate, locale) {
  if (field.type === 'money') {
    const amount = Number(value.replace(/[₹,\s]/g, ''));
    return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : value;
  }
  if (field.type === 'date') {
    return new Date(`${value}T00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  }
  return field.type === 'select' ? translate(value) : value;
}

/* The letter as plain text. fillBlank() says what to show for an empty required
   field. A line that depends on an empty optional field is left out, unless
   fillBlank returns text for that one too. */
export function composeLetter(letter, values, { translate, locale, fillBlank, date }) {
  const fields = new Map([...letter.fields, ...SENDER_FIELDS].map((f) => [f.id, f]));
  const context = { date, subject: '' };

  const fill = (template) => {
    let dropped = false;
    const text = translate(template).replace(/\{(\w+)\}/g, (_, id) => {
      if (id in context) return context[id];
      const field = fields.get(id);
      const value = (values[id] || '').trim();
      if (value) return formatValue(field, value, translate, locale);
      const blank = fillBlank(field);
      if (blank === null) dropped = true;
      return blank;
    });
    return dropped ? null : text;
  };
  const fillAll = (templates) => templates.map(fill).filter((line) => line !== null);

  context.subject = fill(letter.subject);
  return [
    fill('Date: {date}'),
    [translate('To,'), ...fillAll(letter.to)].join('\n'),
    fill('Subject: {subject}'),
    translate('Sir or Madam,'),
    ...fillAll(letter.body),
    [translate('Yours faithfully,'), '', translate('Signature: ____________________')].join('\n'),
    fillAll(['{name}', '{address}', 'Phone: {phone}']).join('\n'),
    [translate('Enclosed:'), ...letter.enclosures.map((item, i) => `${i + 1}. ${translate(item)}`)].join('\n'),
  ].join('\n\n');
}

const draftKey = (id) => `mrb_letter_${id}`;

function readDraft(id) {
  try {
    return JSON.parse(window.sessionStorage.getItem(draftKey(id))) || {};
  } catch {
    return {};
  }
}

function saveDraft(id, values) {
  try {
    window.sessionStorage.setItem(draftKey(id), JSON.stringify(values));
  } catch {
    // The letter still works, but is not kept when the page changes
  }
}

export function renderLetterCards(letters, headingLevel = 3) {
  const h = `h${headingLevel}`;
  return `
    <ul class="guide-cards">
      ${letters
        .map(
          (letter) => `
            <li>
              <a class="guide-card" href="#letter/${encodeURIComponent(letter.id)}">
                <${h} class="guide-card__title">${escapeHtml(letter.title)}</${h}>
                <span class="guide-card__summary">${escapeHtml(letter.summary)}</span>
                <span class="guide-card__count">Write this letter</span>
              </a>
            </li>
          `
        )
        .join('')}
    </ul>
  `;
}

export function renderLettersView(state) {
  return `
    <div class="container">
      <header class="page-header">
        <h1 class="page-header__title">Ready-made letters</h1>
        <p class="page-header__desc">Fill in a few details and get a letter you can print, copy or send.</p>
      </header>
      ${renderLetterCards(state.letters, 2)}
    </div>
  `;
}

function renderField(field, value) {
  const id = `letter-${field.id}`;
  const attributes = `id="${id}" name="${field.id}" class="letter-input" autocomplete="off"`;
  const inputTypes = { money: 'type="text" inputmode="numeric"', date: 'type="date"', tel: 'type="tel"' };
  let control;
  if (field.type === 'textarea') {
    control = `<textarea ${attributes} rows="3" translate="no">${escapeHtml(value)}</textarea>`;
  } else if (field.type === 'select') {
    control = `
      <select ${attributes}>
        <option value="">Choose one</option>
        ${field.options
          .map((o) => `<option value="${escapeHtml(o)}"${o === value ? ' selected' : ''}>${escapeHtml(o)}</option>`)
          .join('')}
      </select>`;
  } else {
    control = `<input ${attributes} ${inputTypes[field.type] || 'type="text"'} value="${escapeHtml(value)}" />`;
  }
  return `
    <div class="letter-field">
      <label for="${id}"><span>${escapeHtml(field.label)}</span>${field.optional ? ' <span class="letter-field__optional">(optional)</span>' : ''}</label>
      ${control}
    </div>
  `;
}

export function renderLetterView(state, letterId) {
  const letter = state.letters.find((l) => l.id === letterId);
  if (!letter) {
    return `
      <div class="container">
        <div class="empty-state">
          <h1 class="empty-state__title">Letter Not Found</h1>
          <p class="empty-state__desc">The requested letter could not be located in this edition.</p>
          <a href="#letters" class="btn">See All Letters</a>
        </div>
      </div>
    `;
  }

  const values = { ...readDraft('sender'), ...readDraft(letter.id) };
  const guide = state.guides.find((g) => g.id === letter.guideId);
  const rules = letter.relatedRuleIds.map((id) => state.rules.find((r) => r.id === id)).filter(Boolean);
  const renderFields = (fields) => fields.map((f) => renderField(f, values[f.id] || '')).join('');

  return `
    <div class="container letter-page">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#home">Home</a>
        <span aria-hidden="true">/</span>
        <a href="#letters">Letters</a>
      </nav>
      <header class="page-header">
        <h1 class="page-header__title">${escapeHtml(letter.title)}</h1>
        <p class="page-header__desc">${escapeHtml(letter.summary)}</p>
      </header>

      <div class="letter-layout">
        <form class="letter-form" id="letter-form" data-letter="${escapeHtml(letter.id)}">
          <h2 class="letter-heading">Fill in the details</h2>
          <p class="letter-hint">What you type stays on this device and is cleared when you close the app. Leave a box empty to fill it in by hand.</p>
          ${renderFields(letter.fields)}
          <fieldset class="letter-fieldset">
            <legend>Your details</legend>
            ${renderFields(SENDER_FIELDS)}
          </fieldset>
          <button type="reset" class="btn btn--subtle">Clear what I typed</button>
        </form>

        <section class="letter-result" aria-labelledby="letter-result-title">
          <div class="letter-result__head">
            <h2 class="letter-heading" id="letter-result-title">Your letter</h2>
            <div class="letter-language">
              <label for="letter-language">Language of the letter</label>
              <select id="letter-language" class="letter-input" translate="no">
                ${LANGUAGES.map(
                  ({ code, name }) =>
                    `<option value="${code}" lang="${code}"${code === getLanguage() ? ' selected' : ''}>${name}</option>`
                ).join('')}
              </select>
            </div>
          </div>
          <div class="letter-paper" id="letter-paper" translate="no"></div>
          <div class="letter-actions">
            <button type="button" class="btn btn--primary" id="letter-print">Print or save as PDF</button>
            <button type="button" class="btn" id="letter-copy">Copy the letter</button>
            <a class="btn" id="letter-share" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
          </div>
          <div class="editorial-note">
            Read this letter carefully. If something does not fit your case, copy the letter and change it before you send it. It is a starting point, not legal advice.
          </div>
        </section>
      </div>

      <section class="section-block letter-more" aria-labelledby="letter-next-title">
        <h2 class="section-title" id="letter-next-title">What to do with this letter</h2>
        <ol class="editorial-ol letter-next">
          ${letter.nextSteps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}
        </ol>
        ${
          guide
            ? `<p><span>Step-by-step help for this problem</span>: <a href="#guide/${encodeURIComponent(guide.id)}">${escapeHtml(guide.title)}</a></p>`
            : ''
        }
      </section>

      <section class="section-block letter-more" aria-labelledby="letter-rules-title">
        <div class="section-header"><h2 class="section-title" id="letter-rules-title">Rules to read next</h2></div>
        <div class="rule-list">${rules.map((rule) => renderRuleRow(rule)).join('')}</div>
        <p class="letter-hint">${t('Last reviewed')} ${escapeHtml(formatEditorialDate(letter.lastReviewedDate))}</p>
        ${renderReportBox({
          id: `letter ${letter.id}`,
          title: letter.title,
          section: rules.map((r) => `${r.applicableLegislation}, ${r.sectionNumber}`).join('; '),
          checkedOn: letter.lastReviewedDate,
        })}
      </section>
    </div>
  `;
}

export function bindLetterEvents(state, showToast) {
  const form = document.getElementById('letter-form');
  if (!form) return;
  const letter = state.letters.find((l) => l.id === form.dataset.letter);
  const paper = document.getElementById('letter-paper');
  const language = document.getElementById('letter-language');
  const share = document.getElementById('letter-share');
  const senderIds = new Set(SENDER_FIELDS.map((f) => f.id));
  let shownLanguage = language.value;
  let latest = 0;

  const update = async () => {
    const entries = [...new FormData(form)].filter(([, value]) => value);
    saveDraft('sender', Object.fromEntries(entries.filter(([id]) => senderIds.has(id))));
    saveDraft(letter.id, Object.fromEntries(entries.filter(([id]) => !senderIds.has(id))));

    const code = language.value;
    const request = ++latest;
    let translate;
    try {
      translate = await getTranslator(code);
    } catch {
      language.value = shownLanguage;
      showToast('This language is not available offline yet. Connect to the internet and try again.');
      return;
    }
    if (request !== latest) return; // Something newer was typed meanwhile
    shownLanguage = code;

    const { locale } = LANGUAGES.find((l) => l.code === code);
    const today = new Date().toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
    paper.lang = code;
    paper.textContent = composeLetter(letter, Object.fromEntries(entries), {
      translate,
      locale,
      date: today,
      fillBlank: (field) => (field.optional ? null : '____________________'),
    });
    share.href = `https://wa.me/?text=${encodeURIComponent(paper.textContent)}`;
  };

  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('reset', (e) => {
    // A native reset would bring back the saved draft, not empty boxes
    e.preventDefault();
    for (const { id } of [...letter.fields, ...SENDER_FIELDS]) form.elements[id].value = '';
    update();
  });
  language.addEventListener('change', update);
  document.getElementById('letter-print').addEventListener('click', () => window.print());
  document.getElementById('letter-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(paper.textContent);
      showToast('Letter copied');
    } catch {
      showToast('Copy Unavailable');
    }
  });
  update();
}
