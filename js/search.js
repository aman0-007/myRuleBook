/**
 * search.js — Instant client-side legal search and multi-facet filtering engine.
 * Searches across rule titles, occupations, categories, legal sections,
 * legislation names, keywords, rights, responsibilities, and situations.
 * Everyday words and spellings come from data/search-words.json.
 */

import { escapeHtml, getViewCounts } from './storage.js';
import { getLanguage, t } from './i18n.js';
import { renderRuleList } from './rules.js';
import { renderGuideCards } from './guides.js';
import { renderLetterCards } from './letters.js';

export const CLASSIFICATIONS = [
  'Legal Obligation',
  'Legal Prohibition',
  'Legal Right',
  'Legal Consequence',
  'Good Practice',
];

const QUICK_QUERIES = [
  'Police took my bike',
  'Landlord not returning deposit',
  'Salary not paid',
  'Money lost online',
  'Zero FIR',
  'Section 185',
];

/* Matches a term at the start of a word, so "fir" finds "FIR" but not "confirm".
   A whole-word match counts double, which ranks "FIR" above "fire". */
function makeWordMatcher(word) {
  const escaped = word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])${escaped}`, 'u');
  const whole = new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])${escaped}($|[^\\p{L}\\p{M}\\p{N}])`, 'u');
  return (text) => (!start.test(text) ? 0 : whole.test(text) ? 2 : 1);
}

/* A term also matches the words the rules use for it: "kiraya" finds "rent".
   The typed word itself counts more than such a match. */
function makeTermMatcher(word, meanings) {
  const typed = makeWordMatcher(word);
  const others = meanings.filter((m) => m.toLowerCase() !== word).map(makeWordMatcher);
  return (text) => {
    const direct = typed(text);
    if (direct === 2) return 2;
    return Math.max(direct, ...others.map((match) => match(text) * 0.75));
  };
}

/* Readers of Hindi or Marathi can search in that language or in English */
const withTranslation = (texts) =>
  (getLanguage() === 'en' ? texts : texts.flatMap((text) => [text, t(text)])).join(' ').toLowerCase();

/* Search text of each rule and guide, built once per language */
const searchableCache = new Map();

function getSearchable(item, build) {
  const key = `${getLanguage()} ${item.id}`;
  let entry = searchableCache.get(key);
  if (entry?.item !== item) {
    entry = { item, fields: build() };
    searchableCache.set(key, entry);
  }
  return entry.fields;
}

const getRuleFields = (rule, categories) =>
  getSearchable(rule, () => ({
    text: buildSearchableText(rule, categories),
    title: withTranslation([rule.title]),
    section: withTranslation([rule.sectionNumber, rule.applicableLegislation]),
    keywords: withTranslation(rule.keywords || []),
    roles: withTranslation(rule.applicableCategories || []),
  }));

/* Works for guides and letters */
const getHelpFields = (item) =>
  getSearchable(item, () => ({
    headline: withTranslation([item.title, item.searchWords]),
    text: withTranslation([item.title, item.summary, item.searchWords, ...(item.steps || []).map((s) => s.title)]),
  }));

function buildSearchableText(rule, categories) {
  const groupNames = (rule.categoryGroupIds || [])
    .map((gid) => categories.groups.find((group) => group.id === gid)?.name || '');

  return withTranslation([
    rule.id,
    rule.title,
    rule.shortSummary,
    rule.detailedExplanation,
    rule.applicableLegislation,
    rule.sectionNumber,
    rule.relevantProvision,
    rule.supersededProvision,
    rule.classification,
    rule.jurisdiction,
    rule.applicablePersons,
    rule.practicalExample,
    rule.possibleConsequences,
    ...groupNames,
    ...(rule.applicableCategories || []),
    ...(rule.keywords || []),
    ...(rule.shouldDo || []),
    ...(rule.shouldNotDo || []),
    ...(rule.rightsAndProtections || []),
  ].filter(Boolean));
}

/* data/search-words.json as a lookup. Entries ending in "*" match any ending. */
let preparedWords = null;

function prepareWords(searchWords) {
  if (preparedWords?.source === searchWords) return preparedWords;
  const exact = new Map();
  const prefixes = [];
  for (const { typed, means } of searchWords.groups) {
    for (const word of typed) {
      if (word.endsWith('*')) prefixes.push([word.slice(0, -1), means]);
      else exact.set(word, [...(exact.get(word) || []), ...means]);
    }
  }
  preparedWords = { source: searchWords, exact, prefixes, ignore: new Set(searchWords.ignore) };
  return preparedWords;
}

function getMeanings(word, words) {
  return [
    ...(words.exact.get(word) || []),
    ...words.prefixes.filter(([prefix]) => word.startsWith(prefix)).flatMap(([, means]) => means),
  ];
}

/* Number of letters to add, remove, replace or swap to turn a into b,
   or limit + 1 when it takes more than the limit. */
function editDistance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let beforePrevious = [];
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], beforePrevious[j - 2] + 1);
      }
    }
    if (Math.min(...row) > limit) return limit + 1;
    beforePrevious = previous;
    previous = row;
  }
  return previous[b.length];
}

/* Words that a misspelt word may be corrected to, with how often each occurs */
let vocabulary = null;

function getVocabulary(state, words) {
  const language = getLanguage();
  if (vocabulary?.rules !== state.rules || vocabulary.language !== language) {
    const counts = new Map();
    const add = (text) => {
      for (const word of text.match(/[\p{L}\p{M}]{4,}/gu) || []) {
        counts.set(word, (counts.get(word) || 0) + 1);
      }
    };
    for (const rule of state.rules) {
      add(withTranslation([rule.title, ...rule.keywords, ...rule.applicableCategories]));
    }
    for (const word of words.exact.keys()) add(word);
    vocabulary = { rules: state.rules, language, counts };
  }
  return vocabulary.counts;
}

function correctSpelling(word, candidates) {
  if (word.length < 4 || /\d/.test(word)) return word;
  const limit = word.length < 8 ? 1 : 2;
  let best = word;
  let bestDistance = limit + 1;
  let bestCount = 0;
  for (const [candidate, count] of candidates) {
    const distance = editDistance(word, candidate, limit);
    if (distance < bestDistance || (distance === bestDistance && distance <= limit && count > bestCount)) {
      best = candidate;
      bestDistance = distance;
      bestCount = count;
    }
  }
  return best;
}

/* Turns what a person typed into matchers. Words such as "my" and "the" are
   dropped, and a word found nowhere in the book is checked for a spelling slip. */
export function parseQuery(state, query) {
  const words = prepareWords(state.searchWords);
  const typed = query
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .split(/[\s,;!?।"“”]+/)
    .map((word) => word.replace(/^[.'()]+|[.'()]+$/g, ''))
    .filter(Boolean);
  const useful = typed.filter((word) => !words.ignore.has(word));

  let corrected = false;
  const terms = (useful.length > 0 ? useful : typed).map((word) => {
    let meanings = getMeanings(word, words);
    let used = word;
    if (meanings.length === 0) {
      const match = makeWordMatcher(word);
      const known =
        state.rules.some((rule) => match(getRuleFields(rule, state.categories).text)) ||
        [...state.guides, ...state.letters].some((item) => match(getHelpFields(item).text));
      if (!known) {
        used = correctSpelling(word, getVocabulary(state, words));
        if (used !== word) {
          corrected = true;
          meanings = getMeanings(used, words);
        }
      }
    }
    return { word: used, match: makeTermMatcher(used, meanings) };
  });
  return { terms, correctedTo: corrected ? terms.map((term) => term.word).join(' ') : '' };
}

/* Guides or letters that cover most of the question, best first */
function findHelp(state, items, query) {
  if (!query.trim()) return [];
  const { terms } = parseQuery(state, query);
  return items
    .map((item) => {
      const { headline, text } = getHelpFields(item);
      const matched = terms.filter((term) => term.match(headline)).length;
      const score = terms.reduce((sum, term) => sum + term.match(text) + term.match(headline), 0);
      return { item, share: matched / terms.length, score };
    })
    .filter((found) => found.share >= 0.6)
    .sort((a, b) => b.share - a.share || b.score - a.score)
    .slice(0, 2)
    .map((found) => found.item);
}

export const findGuides = (state, query) => findHelp(state, state.guides, query);
export const findLetters = (state, query) => findHelp(state, state.letters, query);

const CLOSEST_LIMIT = 10;

/* Returns the matching rules. If no rule matches every word, "closest" is true
   and the rules are those that match the most telling words. */
export function searchRules(state, options = {}) {
  const {
    query = '',
    groupId = '',
    occupation = '',
    classification = '',
    jurisdiction = '',
    verification = '',
    sortBy = 'relevance',
  } = options;
  const { rules, categories } = state;
  const { terms, correctedTo } = parseQuery(state, query);

  const viewCounts = getViewCounts();

  const candidates = [];

  for (const rule of rules) {
    if (groupId && !(rule.categoryGroupIds || []).includes(groupId)) continue;

    if (occupation) {
      const occLower = occupation.toLowerCase();
      const matchesOcc = (rule.applicableCategories || []).some(
        (c) => c.toLowerCase() === occLower
      );
      if (!matchesOcc) continue;
    }

    if (classification && rule.classification !== classification) continue;

    if (jurisdiction) {
      if (jurisdiction === 'maharashtra') {
        if (!String(rule.jurisdiction).toLowerCase().includes('maharashtra')) continue;
      } else if (jurisdiction === 'central') {
        if (!String(rule.jurisdictionType).toLowerCase().includes('central')) continue;
      } else if (jurisdiction === 'advisory') {
        if (rule.classification !== 'Good Practice') continue;
      }
    }

    if (verification === 'verified' && rule.verificationStatus !== 'Verified') continue;
    if (verification === 'required' && rule.verificationStatus === 'Verified') continue;

    let score = 0;
    let matched = terms;
    if (terms.length > 0) {
      const fields = getRuleFields(rule, categories);
      matched = terms.filter((term) => term.match(fields.text));
      if (matched.length === 0) continue;

      for (const { match } of matched) {
        score += match(fields.title) * 10;
        score += match(fields.section) * 8;
        score += match(fields.keywords) * 6;
        score += match(fields.roles) * 5;
        score += match(fields.text);
      }
    }

    candidates.push({
      rule,
      score,
      matched,
      views: (Number(viewCounts[rule.id]) || 0) + Math.max(0, 25 - (rule.priorityRank || 20)),
    });
  }

  let scored = candidates.filter((item) => item.matched.length === terms.length);
  const closest = scored.length === 0 && candidates.length > 0;
  if (closest) {
    // A word found in few rules says more about the question than a common one
    const weights = new Map(
      terms.map((term) => {
        const found = candidates.filter((item) => item.matched.includes(term)).length;
        return [term, found ? Math.log(1 + rules.length / found) : 0];
      })
    );
    const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
    for (const item of candidates) {
      item.coverage = item.matched.reduce((sum, term) => sum + weights.get(term), 0) / total;
      item.score *= item.coverage;
    }
    scored = candidates
      .filter((item) => item.coverage >= 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, CLOSEST_LIMIT);
  }

  scored.sort((a, b) => {
    if (sortBy === 'relevance' && terms.length > 0 && b.score !== a.score) {
      return b.score - a.score;
    }
    if (sortBy === 'verified-desc') {
      return String(b.rule.lastVerifiedDate || '').localeCompare(String(a.rule.lastVerifiedDate || ''));
    }
    if (sortBy === 'popular') {
      return b.views - a.views;
    }
    if (sortBy === 'title-asc') {
      return t(a.rule.title).localeCompare(t(b.rule.title), getLanguage());
    }
    // Default editorial priority
    return (a.rule.priorityRank || 99) - (b.rule.priorityRank || 99);
  });

  return { rules: scored.map((item) => item.rule), closest: closest && scored.length > 0, correctedTo };
}

export function renderSearchView(state, initialQuery = {}) {
  const q = initialQuery.q || '';
  const groupId = initialQuery.group || '';
  const occupation = initialQuery.occupation || '';
  const classification = initialQuery.classification || '';
  const jurisdiction = initialQuery.jurisdiction || '';
  const sortBy = initialQuery.sort || 'relevance';

  const groups = state.categories.groups || [];
  const allOccupations = [];
  const seenOcc = new Set();
  for (const g of groups) {
    for (const o of g.occupations) {
      if (!seenOcc.has(o.name)) {
        seenOcc.add(o.name);
        allOccupations.push(o.name);
      }
    }
  }
  allOccupations.sort((a, b) => t(a).localeCompare(t(b), getLanguage()));

  const results = searchRules(state, {
    query: q,
    groupId,
    occupation,
    classification,
    jurisdiction,
    sortBy,
  });

  return `
    <div class="container">
      <header class="page-header">
        <h1 class="page-header__title">Search the Rule Book</h1>
        <p class="page-header__desc">
          Search by topic, role, law or section number, or describe your problem.
        </p>
      </header>

      <section class="search-deck" aria-label="Legal search bar">
        <form class="search-form" id="live-search-form" role="search">
          <label for="live-search-input" class="sr-only">Search rules, laws, sections, or occupations</label>
          <input
            type="search"
            id="live-search-input"
            class="search-form__input"
            value="${escapeHtml(q)}"
            placeholder="Describe your problem"
            autocomplete="off"
          />
          <button type="submit" class="search-form__submit">Search</button>
        </form>
        <div class="search-hints" aria-label="Quick search examples">
          <span>Try:</span>
          ${QUICK_QUERIES.map(
            (text) => `<button type="button" class="search-hint-btn" data-quick-query="${text}">${text}</button>`
          ).join('\n          ')}
        </div>
      </section>

      <section class="filter-toolbar" aria-label="Search filters">
        <div class="filter-group">
          <label for="filter-group">Category</label>
          <select id="filter-group" class="filter-select">
            <option value="">All Categories</option>
            ${groups
              .map(
                (g) =>
                  `<option value="${escapeHtml(g.id)}" ${groupId === g.id ? 'selected' : ''}>${escapeHtml(g.code)}. ${escapeHtml(g.name)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="filter-group">
          <label for="filter-occupation">Role</label>
          <select id="filter-occupation" class="filter-select">
            <option value="">All Roles</option>
            ${allOccupations
              .map(
                (occ) =>
                  `<option value="${escapeHtml(occ)}" ${occupation.toLowerCase() === occ.toLowerCase() ? 'selected' : ''}>${escapeHtml(occ)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="filter-group">
          <label for="filter-classification">Type of rule</label>
          <select id="filter-classification" class="filter-select">
            <option value="">All Types</option>
            ${CLASSIFICATIONS.map(
              (c) => `<option value="${escapeHtml(c)}" ${classification === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
            ).join('')}
          </select>
        </div>

        <div class="filter-group">
          <label for="filter-jurisdiction">Jurisdiction</label>
          <select id="filter-jurisdiction" class="filter-select">
            <option value="" ${jurisdiction === '' ? 'selected' : ''}>All India and state</option>
            <option value="central" ${jurisdiction === 'central' ? 'selected' : ''}>Central — Whole of India</option>
            <option value="maharashtra" ${jurisdiction === 'maharashtra' ? 'selected' : ''}>State of Maharashtra Only</option>
            <option value="advisory" ${jurisdiction === 'advisory' ? 'selected' : ''}>Advisory Good Practice</option>
          </select>
        </div>
      </section>

      <div class="results-bar">
        <span id="search-results-count">
          ${renderResultCount(results.rules.length, q)}
        </span>
        <div class="results-bar__sort">
          <label for="filter-sort">Sort</label>
          <select id="filter-sort" class="filter-select">
            <option value="relevance" ${sortBy === 'relevance' ? 'selected' : ''}>Relevance</option>
            <option value="verified-desc" ${sortBy === 'verified-desc' ? 'selected' : ''}>Recently Verified</option>
            <option value="popular" ${sortBy === 'popular' ? 'selected' : ''}>Most Viewed</option>
            <option value="title-asc" ${sortBy === 'title-asc' ? 'selected' : ''}>Title (A–Z)</option>
          </select>
          <button type="button" id="reset-search-filters" class="util-btn">Reset</button>
        </div>
      </div>

      <div id="search-results-list">
        ${renderResults(state, results, q)}
      </div>
    </div>
  `;
}

const renderResultCount = (count, q) =>
  `Showing <strong>${count}</strong> ${count === 1 ? 'rule' : 'rules'}${
    q ? ` <span>matching</span> “${escapeHtml(q)}”` : ''
  }`;

function renderResults(state, results, q) {
  const guides = findGuides(state, q);
  const letters = findLetters(state, q);
  const notes = [
    results.correctedTo && `<span>Spelling corrected to</span> “${escapeHtml(results.correctedTo)}”`,
    results.closest && '<span>No rule matches every word. These are the closest.</span>',
  ].filter(Boolean);
  return `
    ${
      guides.length > 0
        ? `<section class="search-guides" aria-labelledby="search-guides-title">
            <h2 id="search-guides-title" class="search-guides__title">Guides that may help</h2>
            ${renderGuideCards(guides)}
          </section>`
        : ''
    }
    ${
      letters.length > 0
        ? `<section class="search-guides" aria-labelledby="search-letters-title">
            <h2 id="search-letters-title" class="search-guides__title">Letters you can use</h2>
            ${renderLetterCards(letters)}
          </section>`
        : ''
    }
    ${notes.length > 0 ? `<p class="search-note">${notes.join('<br />')}</p>` : ''}
    ${results.rules.length > 0 ? renderRuleList(results.rules) : renderEmptySearchState(q)}
  `;
}

function renderEmptySearchState(q) {
  return `
    <div class="empty-state">
      <h2 class="empty-state__title">No matching legal entries found</h2>
      <p class="empty-state__desc">
        ${
          q
            ? `<strong>“${escapeHtml(q)}”</strong> <span>was not found with the current filters. Try a broader term such as a statute name (BNS, BNSS, Motor Vehicles Act) or clear one of the active filters.</span>`
            : 'No entries match this filter combination. Try resetting your category or jurisdiction filters.'
        }
      </p>
      <button type="button" class="btn" id="empty-reset-btn">Clear Search &amp; Filters</button>
    </div>
  `;
}

/* Mirror the live search in the URL so Back, reload and sharing restore it.
   replaceState does not fire hashchange, so the view is not re-rendered. */
function syncSearchUrl(options) {
  const params = new URLSearchParams();
  if (options.query.trim()) params.set('q', options.query.trim());
  if (options.groupId) params.set('group', options.groupId);
  if (options.occupation) params.set('occupation', options.occupation);
  if (options.classification) params.set('classification', options.classification);
  if (options.jurisdiction) params.set('jurisdiction', options.jurisdiction);
  if (options.sortBy !== 'relevance') params.set('sort', options.sortBy);

  const qs = params.toString();
  try {
    window.history.replaceState(window.history.state, '', qs ? `#search?${qs}` : '#search');
  } catch {
    // Browsers may rate-limit history updates; search itself still works
  }
}

export function bindSearchEvents(state) {
  const form = document.getElementById('live-search-form');
  const input = document.getElementById('live-search-input');
  const groupSel = document.getElementById('filter-group');
  const occSel = document.getElementById('filter-occupation');
  const classSel = document.getElementById('filter-classification');
  const jurSel = document.getElementById('filter-jurisdiction');
  const sortSel = document.getElementById('filter-sort');
  const resetBtn = document.getElementById('reset-search-filters');
  const resultsList = document.getElementById('search-results-list');
  const countEl = document.getElementById('search-results-count');

  if (!input || !resultsList) return;

  const runLiveUpdate = () => {
    const options = {
      query: input.value,
      groupId: groupSel ? groupSel.value : '',
      occupation: occSel ? occSel.value : '',
      classification: classSel ? classSel.value : '',
      jurisdiction: jurSel ? jurSel.value : '',
      sortBy: sortSel ? sortSel.value : 'relevance',
    };

    syncSearchUrl(options);
    const q = options.query.trim();
    const results = searchRules(state, options);
    if (countEl) countEl.innerHTML = renderResultCount(results.rules.length, q);
    resultsList.innerHTML = renderResults(state, results, q);

    const emptyReset = document.getElementById('empty-reset-btn');
    if (emptyReset) {
      emptyReset.addEventListener('click', resetAll);
    }
  };

  const resetAll = () => {
    input.value = '';
    if (groupSel) groupSel.value = '';
    if (occSel) occSel.value = '';
    if (classSel) classSel.value = '';
    if (jurSel) jurSel.value = '';
    if (sortSel) sortSel.value = 'relevance';
    runLiveUpdate();
    input.focus();
  };

  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runLiveUpdate();
    });
  }

  input.addEventListener('input', runLiveUpdate);
  [groupSel, occSel, classSel, jurSel, sortSel].forEach((el) => {
    if (el) el.addEventListener('change', runLiveUpdate);
  });

  if (resetBtn) resetBtn.addEventListener('click', resetAll);
  const emptyResetInit = document.getElementById('empty-reset-btn');
  if (emptyResetInit) emptyResetInit.addEventListener('click', resetAll);

  document.querySelectorAll('[data-quick-query]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = t(btn.getAttribute('data-quick-query'));
      runLiveUpdate();
      input.focus();
    });
  });
}
