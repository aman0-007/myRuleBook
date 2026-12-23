/**
 * search.js — Instant client-side legal search and multi-facet filtering engine.
 * Searches across rule titles, occupations, categories, legal sections,
 * legislation names, keywords, rights, responsibilities, and situations.
 */

import { escapeHtml, getViewCounts } from './storage.js';
import { renderRuleRow } from './rules.js';

export const CLASSIFICATIONS = [
  'Legal Obligation',
  'Legal Prohibition',
  'Legal Right',
  'Legal Consequence',
  'Good Practice',
];

function buildSearchableText(rule, categoriesMap) {
  const groupNames = (rule.categoryGroupIds || [])
    .map((gid) => categoriesMap.get(gid)?.name || '')
    .join(' ');

  return [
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
    groupNames,
    ...(rule.applicableCategories || []),
    ...(rule.keywords || []),
    ...(rule.shouldDo || []),
    ...(rule.shouldNotDo || []),
    ...(rule.rightsAndProtections || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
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
    .filter(Boolean);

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
      const haystack = buildSearchableText(rule, categoriesMap);
      const allMatched = terms.every((t) => haystack.includes(t));
      if (!allMatched) continue;

      const titleLower = rule.title.toLowerCase();
      const sectionLower = `${rule.sectionNumber} ${rule.applicableLegislation}`.toLowerCase();
      const kwLower = (rule.keywords || []).join(' ').toLowerCase();
      const occsLower = (rule.applicableCategories || []).join(' ').toLowerCase();

      for (const t of terms) {
        if (titleLower.includes(t)) score += 10;
        if (sectionLower.includes(t)) score += 8;
        if (kwLower.includes(t)) score += 6;
        if (occsLower.includes(t)) score += 5;
        score += 1;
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
      return String(b.rule.lastVerifiedDate).localeCompare(String(a.rule.lastVerifiedDate));
    }
    if (sortBy === 'popular') {
      return b.views - a.views;
    }
    if (sortBy === 'title-asc') {
      return a.rule.title.localeCompare(b.rule.title);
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
  allOccupations.sort((a, b) => a.localeCompare(b));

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
        <div class="meta-line">
          <span>Legal Encyclopedia Lookup</span>
          <span class="meta-sep">·</span>
          <span>Instant Client-Side Index</span>
          <span class="meta-sep">·</span>
          <span>${state.rules.length} Statutory &amp; Civic Entries</span>
        </div>
        <h1 class="page-header__title">Search Indian Laws, Rights &amp; Duties</h1>
        <p class="page-header__desc">
          Search instantly by rule title, occupation (e.g., Drivers, Domestic workers, Tenants), section number (e.g., Section 185, BNSS 173), legislation, keywords, or everyday situations.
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
            placeholder="Try: Zero FIR, drunk driving, Maharashtra rent, helmet, POSH, senior citizens, Section 63…"
            autocomplete="off"
          />
          <button type="submit" class="search-form__submit">Search</button>
        </form>
        <div class="search-hints" aria-label="Quick search examples">
          <span>Common lookups:</span>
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
          <label for="filter-group">Public Category</label>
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
          <label for="filter-occupation">Occupation / Role</label>
          <select id="filter-occupation" class="filter-select">
            <option value="">All Occupations &amp; Roles</option>
            ${allOccupations
              .map(
                (occ) =>
                  `<option value="${escapeHtml(occ)}" ${occupation.toLowerCase() === occ.toLowerCase() ? 'selected' : ''}>${escapeHtml(occ)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="filter-group">
          <label for="filter-classification">Legal Classification</label>
          <select id="filter-classification" class="filter-select">
            <option value="">All Classifications</option>
            ${CLASSIFICATIONS.map(
              (c) => `<option value="${escapeHtml(c)}" ${classification === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
            ).join('')}
          </select>
        </div>

        <div class="filter-group">
          <label for="filter-jurisdiction">Jurisdiction &amp; Sort</label>
          <select id="filter-jurisdiction" class="filter-select">
            <option value="" ${jurisdiction === '' ? 'selected' : ''}>All Jurisdictions (India + Maharashtra)</option>
            <option value="central" ${jurisdiction === 'central' ? 'selected' : ''}>Central — Whole of India</option>
            <option value="maharashtra" ${jurisdiction === 'maharashtra' ? 'selected' : ''}>State of Maharashtra Only</option>
            <option value="advisory" ${jurisdiction === 'advisory' ? 'selected' : ''}>Advisory Good Practice</option>
          </select>
        </div>
      </section>

      <div class="results-bar">
        <span id="search-results-count">
          Showing <strong>${results.length}</strong> ${results.length === 1 ? 'rule' : 'rules'}${q ? ` matching “${escapeHtml(q)}”` : ''}
        </span>
        <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
          <label for="filter-sort" style="font-size:0.75rem;">Sort:</label>
          <select id="filter-sort" class="filter-select" style="width:auto;min-height:34px;padding:0.25rem 0.55rem;font-size:0.82rem;">
            <option value="relevance" ${sortBy === 'relevance' ? 'selected' : ''}>Relevance / Editorial Order</option>
            <option value="verified-desc" ${sortBy === 'verified-desc' ? 'selected' : ''}>Recently Verified</option>
            <option value="popular" ${sortBy === 'popular' ? 'selected' : ''}>Most Viewed</option>
            <option value="title-asc" ${sortBy === 'title-asc' ? 'selected' : ''}>Title (A–Z)</option>
          </select>
          <button type="button" id="reset-search-filters" class="util-btn">Reset Filters</button>
        </div>
      </div>

      <div id="search-results-list">
        ${
          results.length > 0
            ? results.map((rule) => renderRuleRow(rule)).join('')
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
            ? `No verified rules matched “${escapeHtml(q)}” with the current filters. Try a broader term such as a statute name (BNS, BNSS, Motor Vehicles Act) or clear one of the active filters.`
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
      }${options.query.trim() ? ` matching “${escapeHtml(options.query.trim())}”` : ''}`;
    }

    resultsList.innerHTML =
      matches.length > 0
        ? matches.map((rule) => renderRuleRow(rule)).join('')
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
