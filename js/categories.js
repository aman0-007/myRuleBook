/**
 * categories.js — Public Categories & Occupations directory (Groups A–F).
 * Designed dynamically from data/categories.json so new categories and
 * occupations can be added without changing application code.
 */

import { escapeHtml } from './storage.js';
import { t } from './i18n.js';
import { renderRuleList } from './rules.js';

export function countRulesForGroup(rules, groupId) {
  return rules.filter((r) => (r.categoryGroupIds || []).includes(groupId)).length;
}

export function countRulesForOccupation(rules, occupationName) {
  const lower = occupationName.toLowerCase();
  return rules.filter((r) =>
    (r.applicableCategories || []).some((c) => c.toLowerCase() === lower)
  ).length;
}

/* Distinct roles: some (e.g. Employers) are listed in more than one group. */
export function countDistinctRoles(categoriesData) {
  const names = (categoriesData.groups || []).flatMap((g) =>
    g.occupations.map((o) => o.name.toLowerCase())
  );
  return new Set(names).size;
}

const ICON_PATHS = {
  'general-public':
    '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/>',
  transportation:
    '<path d="M4 16.5v-4l2-5.5h12l2 5.5v4z"/><path d="M4 12.5h16"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/>',
  education:
    '<path d="M12 5 2.5 9.5 12 14l9.5-4.5z"/><path d="M6.5 11.5V16c1.5 1.7 3.3 2.5 5.5 2.5s4-.8 5.5-2.5v-4.5"/><path d="M21.5 9.5v5"/>',
  'household-domestic': '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5.5h4V20"/>',
  'professional-business':
    '<rect x="3.5" y="7.5" width="17" height="12" rx="1.5"/><path d="M9 7.5V5h6v2.5"/><path d="M3.5 13h17"/>',
  'public-social':
    '<path d="M3.5 9 12 4l8.5 5z"/><path d="M6 9v8M10 9v8M14 9v8M18 9v8"/><path d="M3.5 20h17"/>',
};

function renderGroupIcon(groupId) {
  const paths = ICON_PATHS[groupId];
  if (!paths) return '';
  return `
    <span class="category-column__icon" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>
    </span>
  `;
}

/* `compact` leaves out the role links; used on the home page. */
export function renderCategoryGrid(categoriesData, rules, { compact = false } = {}) {
  const groups = categoriesData.groups || [];
  return `
    <div class="category-grid ${compact ? 'category-grid--compact' : ''}">
      ${groups
        .map((group) => {
          const ruleCount = countRulesForGroup(rules, group.id);
          return `
            <article class="category-column">
              <div class="category-column__head">
                ${renderGroupIcon(group.id)}
                <div>
                  <h3 class="category-column__title">
                    <a href="#categories/${encodeURIComponent(group.id)}">${escapeHtml(group.name)}</a>
                  </h3>
                  <span class="category-column__count">${ruleCount} ${ruleCount === 1 ? 'rule' : 'rules'}</span>
                </div>
              </div>
              <p class="category-column__desc">${escapeHtml(group.summary)}</p>
              ${compact ? '' : `<ul class="occupation-list" aria-label="${escapeHtml(t(group.name))}">
                ${group.occupations
                  .map((occ) => {
                    const occCount = countRulesForOccupation(rules, occ.name);
                    return `
                      <li>
                        <a
                          href="#search?occupation=${encodeURIComponent(occ.name)}"
                          class="occupation-link"
                          title="${escapeHtml(`${t('Rules for')} ${t(occ.name)}`)}"
                        >${escapeHtml(occ.name)}${occCount > 0 ? ` (${occCount})` : ''}</a>
                      </li>
                    `;
                  })
                  .join('')}
              </ul>`}
            </article>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderCategoriesView(state, selectedGroupId = '') {
  const groups = state.categories.groups || [];
  const selectedGroup = selectedGroupId
    ? groups.find((g) => g.id === selectedGroupId)
    : null;

  if (selectedGroup) {
    const groupRules = state.rules.filter((r) =>
      (r.categoryGroupIds || []).includes(selectedGroup.id)
    );

    return `
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="#home">Home</a>
          <span aria-hidden="true">/</span>
          <a href="#categories">Categories</a>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(selectedGroup.code)}. ${escapeHtml(selectedGroup.name)}</span>
        </nav>

        <header class="page-header">
          <h1 class="page-header__title">${escapeHtml(selectedGroup.name)}</h1>
          <p class="page-header__desc">${escapeHtml(selectedGroup.summary)}</p>
        </header>

        <section aria-label="Filter by occupation">
          <p class="tag-group__label">Narrow to a role</p>
          <div class="filter-chips">
            <a href="#categories/${encodeURIComponent(selectedGroup.id)}" class="util-btn" aria-pressed="true">
              ${t('All in')} ${escapeHtml(t(selectedGroup.name))} (${groupRules.length})
            </a>
            ${selectedGroup.occupations
              .map((occ) => {
                const c = countRulesForOccupation(state.rules, occ.name);
                return `
                  <a href="#search?occupation=${encodeURIComponent(occ.name)}" class="util-btn">
                    ${escapeHtml(occ.name)} (${c})
                  </a>
                `;
              })
              .join('')}
          </div>
        </section>

        <section aria-label="Applicable rules">
          <div class="section-header">
            <h2 class="section-title">Applicable Legal Rules</h2>
            <a href="#categories" class="section-action">All ${groups.length} Category Groups →</a>
          </div>
          ${
            groupRules.length > 0
              ? renderRuleList(groupRules)
              : `
                <div class="empty-state">
                  <h3 class="empty-state__title">Verified rules are being added</h3>
                  <p class="empty-state__desc">Every rule published in MY RULE BOOK undergoes statutory verification before release.</p>
                </div>
              `
          }
        </section>

        <div class="editorial-note">
          <strong>Scope Note:</strong> ${escapeHtml(state.categories.editorialNote)}
        </div>
      </div>
    `;
  }

  return `
    <div class="container">
      <header class="page-header">
        <h1 class="page-header__title">Browse by Category</h1>
        <p class="page-header__desc">
          Pick a category, or go straight to a role to see the rules that apply.
        </p>
      </header>

      ${renderCategoryGrid(state.categories, state.rules)}

      <div class="editorial-note">
        <strong>Editorial Classification Note:</strong> ${escapeHtml(state.categories.editorialNote)}
      </div>
    </div>
  `;
}
