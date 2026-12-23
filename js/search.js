/**
 * search.js — Instant client-side legal search and multi-facet filtering engine.
 * Searches across rule titles, occupations, categories, legal sections,
 * legislation names, keywords, rights, responsibilities, and situations.
 */

import { escapeHtml, getViewCounts } from './storage.js';
import { getLanguage, t } from './i18n.js';
import { renderRuleList } from './rules.js';

export const CLASSIFICATIONS = [
  'Legal Obligation',
  'Legal Prohibition',
  'Legal Right',
  'Legal Consequence',
  'Good Practice',
];

/* Matches a term at the start of a word, so "fir" finds "FIR" but not "confirm".
   A whole-word match counts double, which ranks "FIR" above "fire". */
function makeTermMatcher(term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])${escaped}`, 'u');
  const whole = new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])${escaped}($|[^\\p{L}\\p{M}\\p{N}])`, 'u');
  return (text) => (whole.test(text) ? 2 : start.test(text) ? 1 : 0);
}

/* Readers of Hindi or Marathi can search in that language or in English */
const withTranslation = (texts) =>
  (getLanguage() === 'en' ? texts : texts.flatMap((text) => [text, t(text)])).join(' ').toLowerCase();

const searchableCache = new Map();

function getSearchableText(rule, categoriesMap) {
  const key = `${getLanguage()} ${rule.id}`;
  if (searchableCache.get(key)?.rule !== rule) {
    searchableCache.set(key, { rule, text: buildSearchableText(rule, categoriesMap) });
  }
  return searchableCache.get(key).text;
}

function buildSearchableText(rule, categoriesMap) {
  const groupNames = (rule.categoryGroupIds || [])
    .map((gid) => categoriesMap.get(gid)?.name || '');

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

export function filterAndSortRules(rules, categoriesData, options = {}) {
  const {
    query = '',
    groupId = '',
    occupation = '',
    classification = '',
    jurisdiction = '',
    verification = '',
    sortBy = 'relevance',
  } = options;

  const categoriesMap = new Map(
    (categoriesData.groups || []).map((g) => [g.id, g])
  );
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map(makeTermMatcher);

  const viewCounts = getViewCounts();

  const scored = [];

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
    if (terms.length > 0) {
      const haystack = getSearchableText(rule, categoriesMap);
      const allMatched = terms.every((match) => match(haystack));
      if (!allMatched) continue;

      const titleLower = withTranslation([rule.title]);
      const sectionLower = withTranslation([rule.sectionNumber, rule.applicableLegislation]);
      const kwLower = withTranslation(rule.keywords || []);
      const occsLower = withTranslation(rule.applicableCategories || []);

      for (const match of terms) {
        score += match(titleLower) * 10;
        score += match(sectionLower) * 8;
        score += match(kwLower) * 6;
        score += match(occsLower) * 5;
        score += match(haystack);
      }
    }

    scored.push({
      rule,
      score,
      views: (Number(viewCounts[rule.id]) || 0) + Math.max(0, 25 - (rule.priorityRank || 20)),
    });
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

  return scored.map((item) => item.rule);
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

  const results = filterAndSortRules(state.rules, state.categories, {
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
          Search by topic, role, law or section number.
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
            placeholder="Topic, role or section"
            autocomplete="off"
          />
          <button type="submit" class="search-form__submit">Search</button>
        </form>
        <div class="search-hints" aria-label="Quick search examples">
          <span>Try:</span>
          <button type="button" class="search-hint-btn" data-quick-query="Zero FIR">Zero FIR</button>
          <button type="button" class="search-hint-btn" data-quick-query="Maharashtra">Maharashtra laws</button>
          <button type="button" class="search-hint-btn" data-quick-query="Section 185">Section 185</button>
          <button type="button" class="search-hint-btn" data-quick-query="domestic workers">Domestic workers</button>
          <button type="button" class="search-hint-btn" data-quick-query="Good Samaritan">Good Samaritan</button>
          <button type="button" class="search-hint-btn" data-quick-query="corporal punishment">School rights</button>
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
          Showing <strong>${results.length}</strong> ${results.length === 1 ? 'rule' : 'rules'}${q ? ` <span>matching</span> “${escapeHtml(q)}”` : ''}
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
        ${
          results.length > 0
            ? renderRuleList(results)
            : renderEmptySearchState(q)
        }
      </div>
    </div>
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
    const matches = filterAndSortRules(state.rules, state.categories, options);
    if (countEl) {
      countEl.innerHTML = `Showing <strong>${matches.length}</strong> ${
        matches.length === 1 ? 'rule' : 'rules'
      }${options.query.trim() ? ` <span>matching</span> “${escapeHtml(options.query.trim())}”` : ''}`;
    }

    resultsList.innerHTML =
      matches.length > 0
        ? renderRuleList(matches)
        : renderEmptySearchState(options.query.trim());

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
      input.value = btn.getAttribute('data-quick-query') || '';
      runLiveUpdate();
      input.focus();
    });
  });
}
