/**
 * app.js — MY RULE BOOK main application orchestrator.
 * Loads verified JSON datasets, renders the 10-section broadsheet homepage,
 * coordinates modular views, manages reading preferences (Light/Dark + Font Size),
 * registers the PWA service worker, and manages install prompts & offline status.
 */

import {
  escapeHtml,
  safeExternalUrl,
  formatEditorialDate,
  getClassificationModifier,
  getSavedTheme,
  saveTheme,
  getSavedFontSize,
  saveFontSize,
  FONT_SIZES,
  recordRuleView,
  getViewCounts,
  setLastSyncTimestamp,
  getLastSyncTimestamp,
} from './storage.js';
import {
  parseRoute,
  navigateTo,
  updateActiveNav,
  announceRoute,
  initResponsiveNav,
  initSkipLink,
} from './navigation.js';
import { renderCategoryGrid, renderCategoriesView, countDistinctRoles } from './categories.js';
import {
  renderRuleRow,
  renderAllRulesView,
  renderRuleDetailView,
  renderLegislationDetailView,
  renderArticleView,
  bindRuleDetailActions,
} from './rules.js';
import { renderSearchView, bindSearchEvents } from './search.js';
import {
  renderBookmarksView,
  bindBookmarksPageEvents,
  syncNavBookmarkCount,
  initGlobalBookmarkDelegation,
} from './bookmarks.js';
import { renderLegalUpdatesView } from './legal-updates.js';

const appState = {
  categories: { groups: [], editorialNote: '' },
  legislation: [],
  rules: [],
  updates: [],
  articles: [],
  loadedFromCache: false,
};

let deferredInstallPrompt = null;

/* ==========================================================================
   1. Data Loading (Source-First JSON Architecture)
   ========================================================================== */
async function fetchJsonDataset(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path} (${response.status})`);
  }
  const servedFromSwCache = response.headers.get('X-MRB-Cache') === 'offline-cache';
  if (servedFromSwCache) {
    appState.loadedFromCache = true;
  }
  return response.json();
}

async function loadAllData() {
  appState.loadedFromCache = false;
  const [catRes, legRes, rulesRes, updRes, artRes] = await Promise.all([
    fetchJsonDataset('./data/categories.json'),
    fetchJsonDataset('./data/legislation.json'),
    fetchJsonDataset('./data/rules.json'),
    fetchJsonDataset('./data/updates.json'),
    fetchJsonDataset('./data/articles.json'),
  ]);

  appState.categories = catRes;
  appState.legislation = legRes.legislations || [];
  appState.rules = rulesRes.rules || [];
  appState.updates = updRes.updates || [];
  appState.articles = artRes.articles || [];

  if (navigator.onLine && !appState.loadedFromCache) {
    setLastSyncTimestamp(new Date().toISOString());
  }
}

/* ==========================================================================
   2. Homepage (All 10 Broadsheet Editorial Sections)
   ========================================================================== */
function renderHomeView(state) {
  const leadArticle = state.articles.find((a) => a.featured) || state.articles[0];
  const featuredRules = state.rules.filter((r) => r.featured).slice(0, 4);

  const keyRights = state.rules
    .filter((r) => r.classification === 'Legal Right')
    .slice(0, 4);
  const keyDuties = state.rules
    .filter(
      (r) =>
        r.classification === 'Legal Obligation' ||
        r.classification === 'Legal Prohibition'
    )
    .slice(0, 4);

  const recentlyVerified = [...state.rules]
    .filter((r) => r.verificationStatus === 'Verified')
    .sort((a, b) => String(b.lastVerifiedDate).localeCompare(String(a.lastVerifiedDate)))
    .slice(0, 5);

  const viewCounts = getViewCounts();
  const popularlyViewed = [...state.rules]
    .sort((a, b) => {
      const scoreA = (Number(viewCounts[a.id]) || 0) * 10 + (30 - (a.priorityRank || 20));
      const scoreB = (Number(viewCounts[b.id]) || 0) * 10 + (30 - (b.priorityRank || 20));
      return scoreB - scoreA;
    })
    .slice(0, 6);

  const latestUpdates = state.updates.slice(0, 4);

  return `
    <div class="container">
      <!-- 3. Prominent Editorial Search Bar -->
      <section class="search-deck" aria-label="Search legal encyclopedia">
        <form class="search-form" id="home-search-form" role="search">
          <label for="home-search-input" class="sr-only">
            Search Indian laws, rights, occupations, or legal section numbers
          </label>
          <input
            type="search"
            id="home-search-input"
            class="search-form__input"
            placeholder="Search by law, occupation, section, or situation (e.g., Zero FIR, Section 185, tenants, domestic workers)…"
            autocomplete="off"
          />
          <button type="submit" class="search-form__submit">Search Laws</button>
        </form>
        <div class="search-hints">
          <span>Quick index:</span>
          <a href="#search?q=BNS" class="search-hint-btn">BNS 2023</a>
          <a href="#search?q=Zero%20FIR" class="search-hint-btn">Zero FIR (BNSS 173)</a>
          <a href="#search?jurisdiction=maharashtra" class="search-hint-btn">Maharashtra Statutes</a>
          <a href="#search?occupation=Drivers" class="search-hint-btn">Drivers &amp; Riders</a>
          <a href="#search?occupation=Domestic%20workers" class="search-hint-btn">Domestic Workers</a>
          <a href="#search?occupation=Tenants" class="search-hint-btn">Tenants &amp; Landlords</a>
        </div>
      </section>

      <!-- 5. Front Page Hero: Lead Legal Awareness Feature + Featured Legal Rules -->
      <section class="frontpage-hero" aria-label="Lead report and featured legal rules">
        ${
          leadArticle
            ? `
              <article class="lead-feature">
                <div class="meta-line">
                  <span><strong>${escapeHtml(leadArticle.kicker)}</strong></span>
                  <span class="meta-sep">·</span>
                  <span>${escapeHtml(leadArticle.jurisdiction)}</span>
                  <span class="meta-sep">·</span>
                  <span>${escapeHtml(leadArticle.readTime)}</span>
                </div>
                <h1 class="lead-feature__headline">
                  <a href="#article/${encodeURIComponent(leadArticle.id)}">${escapeHtml(leadArticle.title)}</a>
                </h1>
                <p class="lead-feature__deck">${escapeHtml(leadArticle.deck)}</p>
                ${
                  leadArticle.imageUrl
                    ? `
                      <figure class="engraving-figure">
                        <img
                          src="${escapeHtml(leadArticle.imageUrl)}"
                          alt="${escapeHtml(leadArticle.imageCaption || leadArticle.title)}"
                          referrerPolicy="no-referrer"
                        />
                        <figcaption>${escapeHtml(leadArticle.imageCaption || '')}</figcaption>
                      </figure>
                    `
                    : ''
                }
                <div class="lead-feature__footer">
                  <span class="meta-line">
                    By ${escapeHtml(leadArticle.author)}
                    <span class="meta-sep">·</span>
                    Published ${escapeHtml(formatEditorialDate(leadArticle.publishedDate))}
                  </span>
                  <a href="#article/${encodeURIComponent(leadArticle.id)}" class="btn btn--primary">
                    Read Full Briefing
                  </a>
                </div>
              </article>
            `
            : ''
        }

        <aside class="featured-column" aria-label="Featured legal rules">
          <h2 class="featured-column__kicker">Featured Legal Rules</h2>
          ${featuredRules
            .map((rule) => {
              const mod = getClassificationModifier(rule.classification);
              return `
                <article class="featured-item">
                  <div class="meta-line">
                    <span class="class-label class-label--${mod}">${escapeHtml(rule.classification)}</span>
                    <span class="meta-sep">·</span>
                    <span>${escapeHtml(rule.sectionNumber)}</span>
                    <span class="meta-sep">·</span>
                    <span>${escapeHtml(rule.jurisdiction)}</span>
                  </div>
                  <h3 class="featured-item__title">
                    <a href="#rule/${encodeURIComponent(rule.id)}">${escapeHtml(rule.title)}</a>
                  </h3>
                  <p class="featured-item__summary">${escapeHtml(rule.shortSummary)}</p>
                  <div class="meta-line">
                    <a href="#legislation/${encodeURIComponent(rule.legislationId)}">${escapeHtml(rule.applicableLegislation)}</a>
                  </div>
                </article>
              `;
            })
            .join('')}
        </aside>
      </section>

      <!-- 4. Browse by Public Category -->
      <section class="section-block" aria-label="Browse by category">
        <div class="section-header">
          <div>
            <h2 class="section-title">Browse by Public Category &amp; Occupation</h2>
            <p class="section-subtitle">
              Discover laws organized by daily roles across India — from motorists and students to domestic workers, tenants, and shopkeepers.
            </p>
          </div>
          <a href="#categories" class="section-action">Open Full Category Directory →</a>
        </div>
        <div class="editorial-note">
          <strong>Editorial Scope:</strong> ${escapeHtml(state.categories.editorialNote)}
        </div>
        ${renderCategoryGrid(state.categories, state.rules)}
      </section>

      <!-- 6. Important Rights & Responsibilities Ledger -->
      <section class="section-block" aria-label="Important rights and responsibilities">
        <div class="section-header">
          <div>
            <h2 class="section-title">Important Rights &amp; Responsibilities</h2>
            <p class="section-subtitle">
              Core statutory protections guaranteed by law alongside binding legal duties and prohibitions.
            </p>
          </div>
          <a href="#rules" class="section-action">View All ${state.rules.length} Rules →</a>
        </div>

        <div class="rights-duties-grid">
          <div class="ledger-col">
            <h3 class="ledger-col__heading">Know Your Rights &amp; Protections</h3>
            <p class="ledger-col__sub">Statutory rights and legal shields enforceable across India and Maharashtra.</p>
            <ul class="ledger-list">
              ${keyRights
                .map(
                  (r) => `
                    <li class="ledger-list__item">
                      <div class="meta-line">
                        <span class="class-label class-label--right">${escapeHtml(r.classification)}</span>
                        <span class="meta-sep">·</span>
                        <span>${escapeHtml(r.sectionNumber)}</span>
                      </div>
                      <a href="#rule/${encodeURIComponent(r.id)}" class="ledger-list__title">${escapeHtml(r.title)}</a>
                      <p class="ledger-list__desc">${escapeHtml(r.shortSummary)}</p>
                    </li>
                  `
                )
                .join('')}
            </ul>
          </div>

          <div class="ledger-col">
            <h3 class="ledger-col__heading">Know Your Duties &amp; Prohibitions</h3>
            <p class="ledger-col__sub">Mandatory legal obligations and statutory prohibitions carrying penalties.</p>
            <ul class="ledger-list">
              ${keyDuties
                .map(
                  (r) => `
                    <li class="ledger-list__item">
                      <div class="meta-line">
                        <span class="class-label class-label--${getClassificationModifier(r.classification)}">${escapeHtml(r.classification)}</span>
                        <span class="meta-sep">·</span>
                        <span>${escapeHtml(r.sectionNumber)}</span>
                      </div>
                      <a href="#rule/${encodeURIComponent(r.id)}" class="ledger-list__title">${escapeHtml(r.title)}</a>
                      <p class="ledger-list__desc">${escapeHtml(r.shortSummary)}</p>
                    </li>
                  `
                )
                .join('')}
            </ul>
          </div>
        </div>
      </section>

      <!-- 7. Recently Added or Verified Rules & 10. Popularly Viewed Rules -->
      <section class="section-block" aria-label="Recently verified and popularly viewed rules">
        <div class="two-col-asymmetric">
          <div>
            <div class="section-header">
              <div>
                <h2 class="section-title">Recently Verified Rules</h2>
                <p class="section-subtitle">Cross-checked against India Code and Gazette commencement notices.</p>
              </div>
              <a href="#search?sort=verified-desc" class="section-action">All Verified →</a>
            </div>
            ${recentlyVerified.map((rule) => renderRuleRow(rule)).join('')}
          </div>

          <aside aria-label="Popularly viewed rules">
            <div class="section-header">
              <h2 class="section-title">Popularly Viewed</h2>
              <a href="#search?sort=popular" class="section-action">Full Ranking →</a>
            </div>
            <ol class="ranked-list">
              ${popularlyViewed
                .map(
                  (rule, index) => `
                    <li class="ranked-list__item">
                      <span class="ranked-list__num">${String(index + 1).padStart(2, '0')}</span>
                      <div>
                        <a href="#rule/${encodeURIComponent(rule.id)}" class="ranked-list__title">
                          ${escapeHtml(rule.title)}
                        </a>
                        <div class="meta-line">
                          <span class="class-label class-label--${getClassificationModifier(rule.classification)}">${escapeHtml(rule.classification)}</span>
                          <span class="meta-sep">·</span>
                          <span>${escapeHtml(rule.sectionNumber)}</span>
                        </div>
                      </div>
                    </li>
                  `
                )
                .join('')}
            </ol>
          </aside>
        </div>
      </section>

      <!-- 8. Legal Awareness Articles -->
      <section class="section-block" aria-label="Legal awareness articles">
        <div class="section-header">
          <div>
            <h2 class="section-title">Legal Awareness Briefings</h2>
            <p class="section-subtitle">
              Plain-English essays unpacking statutory reforms, state property rules, and everyday citizen rights.
            </p>
          </div>
        </div>
        <div class="articles-grid">
          ${state.articles
            .map(
              (art) => `
                <article class="article-card">
                  <div class="meta-line">
                    <span>${escapeHtml(art.kicker)}</span>
                    <span class="meta-sep">·</span>
                    <span>${escapeHtml(art.readTime)}</span>
                  </div>
                  <h3 class="article-card__title">
                    <a href="#article/${encodeURIComponent(art.id)}">${escapeHtml(art.title)}</a>
                  </h3>
                  <p class="article-card__deck">${escapeHtml(art.deck)}</p>
                  <div class="meta-line">
                    <span>${escapeHtml(art.jurisdiction)}</span>
                    <span class="meta-sep">·</span>
                    <span>${escapeHtml(formatEditorialDate(art.publishedDate))}</span>
                  </div>
                </article>
              `
            )
            .join('')}
        </div>
      </section>

      <!-- 9. Latest Legal Updates -->
      <section class="section-block" aria-label="Latest legal updates">
        <div class="section-header">
          <div>
            <h2 class="section-title">Latest Legal Updates &amp; Gazette Watch</h2>
            <p class="section-subtitle">
              Verified statutory commencements, rule revisions, and Maharashtra regulatory updates.
            </p>
          </div>
          <a href="#updates" class="section-action">All Legal Updates →</a>
        </div>
        <div>
          ${latestUpdates
            .map((u) => {
              const isUnverified = u.verificationStatus !== 'Verified';
              return `
                <article class="update-entry">
                  <div class="meta-line">
                    <span><strong>${escapeHtml(u.type)}</strong></span>
                    <span class="meta-sep">·</span>
                    <span>${escapeHtml(u.jurisdiction)}</span>
                    <span class="meta-sep">·</span>
                    <span>Effective: ${escapeHtml(formatEditorialDate(u.effectiveDate))}</span>
                    <span class="meta-sep">·</span>
                    <span class="verify-flag ${isUnverified ? 'verify-flag--required' : 'verify-flag--verified'}">
                      ${isUnverified ? 'Verification Required' : 'Verified'}
                    </span>
                  </div>
                  <h3 class="update-entry__title" style="font-size:1.18rem;">
                    <a href="#updates">${escapeHtml(u.title)}</a>
                  </h3>
                  <p class="update-entry__summary">${escapeHtml(u.summary)}</p>
                  <div class="meta-line">
                    <span>${escapeHtml(u.applicableLegislation)}</span>
                    <span class="meta-sep">·</span>
                    <a href="${safeExternalUrl(u.officialSourceUrl)}" target="_blank" rel="noopener noreferrer">Official Source ↗</a>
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

/* ==========================================================================
   3. About, Verification Workflow & Mandatory Legal Disclaimer Page
   ========================================================================== */
function renderAboutView(state) {
  const workflowSteps = [
    {
      num: 'Step 01',
      title: 'Identify the Relevant Law',
      desc: 'Determine the governing central or state statute — such as BNS 2023, BNSS 2023, BSA 2023, Motor Vehicles Act, or Maharashtra state enactments.',
    },
    {
      num: 'Step 02',
      title: 'Locate the Official Legislation',
      desc: 'Consult primary government sources including India Code (indiacode.nic.in), the Gazette of India (egazette.gov.in), and official state portals.',
    },
    {
      num: 'Step 03',
      title: 'Verify the Applicable Section',
      desc: 'Confirm the exact section number, sub-section text, statutory provisos, and territorial applicability.',
    },
    {
      num: 'Step 04',
      title: 'Verify Amendments & Commencement',
      desc: 'Check amendment Acts, rules, repealed predecessors (such as IPC/CrPC/IEA), and whether specific sub-sections are in force or kept in abeyance.',
    },
    {
      num: 'Step 05',
      title: 'Prepare a Simplified Explanation',
      desc: 'Draft clear, accessible English guidance separated strictly into Legal Obligations, Prohibitions, Rights, Consequences, or Good Practices.',
    },
    {
      num: 'Step 06',
      title: 'Cross-Check Against Statutory Text',
      desc: 'Verify that no social recommendation is misstated as a legal mandate and no penalty figures or territorial scopes are overgeneralized.',
    },
    {
      num: 'Step 07',
      title: 'Record Verification Date & Source',
      desc: 'Attach the permanent official source URL, effective date, and verification timestamp to the rule dossier.',
    },
    {
      num: 'Step 08',
      title: 'Publish Only After Verification',
      desc: 'Any provision whose active commencement or state rule cannot be confirmed is labeled “Verification Required – Do Not Treat as Confirmed Legal Information.”',
    },
  ];

  return `
    <div class="container">
      <header class="page-header">
        <div class="meta-line">
          <span>Editorial Charter &amp; Legal Accuracy Standards</span>
          <span class="meta-sep">·</span>
          <span>India &amp; Maharashtra Edition</span>
        </div>
        <h1 class="page-header__title">About MY RULE BOOK</h1>
        <p class="page-header__desc">
          “Every person should understand the laws that affect their everyday life.” MY RULE BOOK combines the clarity of a classic newspaper with the rigor of a source-verified legal encyclopedia.
        </p>
      </header>

      <div class="two-col-asymmetric">
        <div>
          <section class="rule-section">
            <h2 class="rule-section__heading">Purpose &amp; Public Mission</h2>
            <div class="prose">
              <p class="drop-cap">
                Ordinary Indian citizens interact with statutory law every single day — riding a scooter to work, signing a rental agreement in Pune or Mumbai, employing or working as domestic help, buying household appliances, or seeking help at a police station. Yet primary statutes are scattered across dense Gazette documents and specialized legal portals.
              </p>
              <p>
                MY RULE BOOK organizes verified Indian laws — anchored in the Bharatiya Nyaya Sanhita (BNS), 2023, Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023, Bharatiya Sakshya Adhiniyam (BSA), 2023, central civic statutes, and clearly demarcated Maharashtra state laws — into plain-language reference sheets grouped by occupation and everyday situation.
              </p>
            </div>
          </section>

          <section class="rule-section">
            <h2 class="rule-section__heading">Five-Part Legal Classification Standard</h2>
            <div class="prose">
              <p>Every entry is strictly classified so readers never mistake practical advice for binding law:</p>
              <ul class="editorial-ul">
                <li><strong class="class-label class-label--obligation">Legal Obligation</strong> — Something the law positively requires you to do.</li>
                <li><strong class="class-label class-label--prohibition">Legal Prohibition</strong> — Conduct expressly forbidden by statute.</li>
                <li><strong class="class-label class-label--right">Legal Right</strong> — A statutory right, entitlement, or legal protection granted by law.</li>
                <li><strong class="class-label class-label--consequence">Legal Consequence</strong> — Statutory penalties, liability, or judicial consequences upon violation.</li>
                <li><strong class="class-label class-label--practice">Good Practice</strong> — A practical safeguard recommended for safety or dispute prevention, never presented as a mandatory legal duty.</li>
              </ul>
            </div>
          </section>

          <section class="rule-section">
            <h2 class="rule-section__heading">Source-First 8-Step Verification Workflow</h2>
            <p class="prose">
              Rules are never authored without traceable statutory authority. Each entry follows an eight-step editorial verification process:
            </p>
            <ol class="workflow-list">
              ${workflowSteps
                .map(
                  (s) => `
                    <li class="workflow-step">
                      <span class="workflow-step__num">${escapeHtml(s.num)}</span>
                      <h3 class="workflow-step__title">${escapeHtml(s.title)}</h3>
                      <p class="workflow-step__desc">${escapeHtml(s.desc)}</p>
                    </li>
                  `
                )
                .join('')}
            </ol>
          </section>
        </div>

        <aside>
          <div class="statute-dossier" style="margin-bottom:1.5rem;">
            <h2 class="statute-dossier__title">Edition Coverage</h2>
            <dl class="dossier-dl">
              <div class="dossier-dl__row">
                <dt>Published Rules</dt>
                <dd>${state.rules.length} structured reference sheets</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Indexed Statutes</dt>
                <dd>${state.legislation.length} Central &amp; Maharashtra Acts</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Public Category Groups</dt>
                <dd>${(state.categories.groups || []).length} groups covering ${countDistinctRoles(state.categories)} everyday roles</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Offline Access</dt>
                <dd>Installable PWA with cached JSON datasets and local bookmark storage</dd>
              </div>
            </dl>
          </div>

          <div class="verification-warning-box">
            <h2 class="verification-warning-box__title">Official Legal Disclaimer</h2>
            <p style="margin:0;font-size:0.92rem;line-height:1.6;">
              My Rule Book is an educational and legal-awareness platform intended to simplify information about Indian laws, rights, and responsibilities. The content is provided for general informational purposes and does not constitute legal advice. Legal provisions may change through amendments, notifications, and judicial interpretations. Always refer to the latest official legislation or consult a qualified legal professional for specific legal matters.
            </p>
          </div>
        </aside>
      </div>
    </div>
  `;
}

/* ==========================================================================
   4. Router & View Renderer
   ========================================================================== */
function renderCurrentRoute() {
  const main = document.getElementById('main-content');
  if (!main) return;

  const { view, param, query } = parseRoute();
  updateActiveNav(view, param);

  let html = '';
  let pageTitle = 'MY RULE BOOK — Know the Law. Know Your Rights. Know Your Responsibilities.';

  switch (view) {
    case 'categories':
      html = renderCategoriesView(appState, param);
      pageTitle = 'Public Categories — MY RULE BOOK';
      break;
    case 'rules':
      html = renderAllRulesView(appState, query);
      pageTitle = 'All Legal Rules — MY RULE BOOK';
      break;
    case 'rule':
      {
        const found = appState.rules.find((r) => r.id === param);
        if (found) {
          recordRuleView(param);
          pageTitle = `${found.title} — MY RULE BOOK`;
        }
      }
      html = renderRuleDetailView(appState, param);
      break;
    case 'legislation':
      html = renderLegislationDetailView(appState, param);
      pageTitle = 'Legislation Reference — MY RULE BOOK';
      break;
    case 'article':
      html = renderArticleView(appState, param);
      pageTitle = 'Legal Awareness Briefing — MY RULE BOOK';
      break;
    case 'search':
      html = renderSearchView(appState, query);
      pageTitle = 'Search Indian Laws — MY RULE BOOK';
      break;
    case 'bookmarks':
      html = renderBookmarksView(appState);
      pageTitle = 'Bookmarks & Reading History — MY RULE BOOK';
      break;
    case 'updates':
      html = renderLegalUpdatesView(appState, query);
      pageTitle = 'Legal Updates & Gazette Watch — MY RULE BOOK';
      break;
    case 'about':
      html = renderAboutView(appState);
      pageTitle = 'About & Verification Standards — MY RULE BOOK';
      break;
    case 'home':
    default:
      html = renderHomeView(appState);
      break;
  }

  document.title = pageTitle;
  main.innerHTML = html;
  window.scrollTo({ top: 0, behavior: 'instant' });
  announceRoute(`Navigated to ${pageTitle}`);

  // Bind view-specific interactive handlers
  if (view === 'home' || !['categories', 'rules', 'rule', 'legislation', 'article', 'search', 'bookmarks', 'updates', 'about'].includes(view)) {
    const homeForm = document.getElementById('home-search-form');
    const homeInput = document.getElementById('home-search-input');
    if (homeForm && homeInput) {
      homeForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const term = homeInput.value.trim();
        navigateTo(term ? `#search?q=${encodeURIComponent(term)}` : '#search');
      });
    }
  } else if (view === 'search') {
    bindSearchEvents(appState);
  } else if (view === 'rule') {
    bindRuleDetailActions();
  } else if (view === 'bookmarks') {
    bindBookmarksPageEvents(() => renderCurrentRoute());
  }
}

/* ==========================================================================
   5. Reading Preferences (Light/Dark Theme & Adjustable Font Size)
   ========================================================================== */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  saveTheme(theme);

  const isDark = theme === 'dark';
  const themeButtons = [
    document.getElementById('theme-toggle-btn'),
    document.getElementById('mobile-theme-toggle-btn'),
  ].filter(Boolean);

  themeButtons.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(isDark));
    btn.textContent = isDark ? 'Newsprint' : 'Night Ink';
    btn.setAttribute(
      'aria-label',
      isDark ? 'Switch to Newsprint light reading mode' : 'Switch to Night Ink dark reading mode'
    );
  });

  const themeMeta = document.getElementById('theme-color-meta');
  if (themeMeta) {
    themeMeta.setAttribute('content', isDark ? '#161513' : '#F6F2E9');
  }
}

function applyFontSize(size) {
  const validSize = FONT_SIZES.includes(size) ? size : 'medium';
  document.documentElement.setAttribute('data-font-size', validSize);
  saveFontSize(validSize);
}

function initReadingPreferences() {
  applyTheme(getSavedTheme());
  applyFontSize(getSavedFontSize());

  const handleToggleTheme = () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  };

  const themeBtn = document.getElementById('theme-toggle-btn');
  const mobileThemeBtn = document.getElementById('mobile-theme-toggle-btn');
  if (themeBtn) themeBtn.addEventListener('click', handleToggleTheme);
  if (mobileThemeBtn) mobileThemeBtn.addEventListener('click', handleToggleTheme);

  document.querySelectorAll('[data-font-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.getAttribute('data-font-action');
      const current = document.documentElement.getAttribute('data-font-size') || 'medium';
      const idx = FONT_SIZES.indexOf(current);
      if (action === 'increase' && idx < FONT_SIZES.length - 1) {
        applyFontSize(FONT_SIZES[idx + 1]);
      } else if (action === 'decrease' && idx > 0) {
        applyFontSize(FONT_SIZES[idx - 1]);
      } else if (action === 'reset') {
        applyFontSize('medium');
      }
    });
  });
}

/* ==========================================================================
   6. PWA Service Worker, Offline Indicator & Install Prompt
   ========================================================================== */
function updateOfflineBanner() {
  const banner = document.getElementById('offline-banner');
  const tsEl = document.getElementById('cache-timestamp');
  if (!banner) return;

  const isOffline = !navigator.onLine || appState.loadedFromCache;
  banner.hidden = !isOffline;

  if (isOffline && tsEl) {
    const lastSync = getLastSyncTimestamp();
    if (lastSync) {
      const formatted = new Date(lastSync).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      tsEl.textContent = `Cached copy from ${formatted}`;
    } else {
      tsEl.textContent = 'Reading offline cached copy';
    }
  }
}

/* On reconnect, actually re-download the datasets. The sync timestamp is only
   updated by loadAllData() once fresh data has arrived. */
async function refreshAfterReconnect() {
  const snapshot = () =>
    JSON.stringify([
      appState.categories,
      appState.legislation,
      appState.rules,
      appState.updates,
      appState.articles,
    ]);
  const before = snapshot();
  try {
    await loadAllData();
    if (!routerStarted) {
      startRouter();
    } else if (snapshot() !== before) {
      renderCurrentRoute();
    }
  } catch {
    // Still unreachable: keep showing the copy already on screen, marked as cached
    appState.loadedFromCache = true;
  }
  updateOfflineBanner();
}

function initPWA() {
  // Register Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./service-worker.js', { scope: './' })
        .catch(() => {
          // Graceful degradation if service worker registration is blocked in sandboxed preview
        });
    });
  }

  // Online / Offline connectivity listeners
  window.addEventListener('online', refreshAfterReconnect);
  window.addEventListener('offline', updateOfflineBanner);
  updateOfflineBanner();

  // In-app PWA Install Prompt (Chromium / Android / Desktop + iOS Safari fallback)
  const installBtn = document.getElementById('pwa-install-btn');
  const mobileInstallRow = document.getElementById('mobile-install-row');
  const mobileInstallBtn = document.getElementById('mobile-pwa-install-btn');
  const iosModal = document.getElementById('ios-install-modal');
  const closeIosBtn = document.getElementById('close-ios-modal');

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  const setInstallVisible = (visible) => {
    if (installBtn) installBtn.hidden = !visible;
    if (mobileInstallRow) mobileInstallRow.hidden = !visible;
  };

  const triggerInstall = async () => {
    if (deferredInstallPrompt) {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        setInstallVisible(false);
      }
      deferredInstallPrompt = null;
    } else if (iosModal) {
      const sheet = document.getElementById('mobile-more-sheet');
      if (sheet) sheet.hidden = true;
      iosModal.hidden = false;
    }
  };

  if (!isStandalone) {
    if (isIOS) {
      setInstallVisible(true);
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      setInstallVisible(true);
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      setInstallVisible(false);
    });

    if (installBtn) installBtn.addEventListener('click', triggerInstall);
    if (mobileInstallBtn) mobileInstallBtn.addEventListener('click', triggerInstall);
  }

  if (closeIosBtn && iosModal) {
    closeIosBtn.addEventListener('click', () => {
      iosModal.hidden = true;
    });
    iosModal.addEventListener('click', (e) => {
      if (e.target === iosModal) iosModal.hidden = true;
    });
  }
}

/* ==========================================================================
   7. Mobile App Shell Controls, Anti-Zoom & Pull-to-Refresh Prevention
   ========================================================================== */
function initMobileAppExperience() {
  // 1. Mobile Header Back Button
  const backBtn = document.getElementById('mobile-back-btn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        navigateTo('#home');
      }
    });
  }

  // 2. Mobile Bottom Sheet (Menu & Reading Settings)
  const sheetBackdrop = document.getElementById('mobile-more-sheet');
  const moreTabBtn = document.getElementById('mobile-more-tab');
  const displayBtn = document.getElementById('mobile-display-btn');
  const closeSheetBtn = document.getElementById('close-mobile-sheet');

  const openSheet = () => {
    if (!sheetBackdrop) return;
    sheetBackdrop.hidden = false;
    if (moreTabBtn) moreTabBtn.setAttribute('aria-expanded', 'true');
  };

  const closeSheet = () => {
    if (!sheetBackdrop) return;
    sheetBackdrop.hidden = true;
    if (moreTabBtn) moreTabBtn.setAttribute('aria-expanded', 'false');
  };

  if (moreTabBtn) moreTabBtn.addEventListener('click', openSheet);
  if (displayBtn) displayBtn.addEventListener('click', openSheet);
  if (closeSheetBtn) closeSheetBtn.addEventListener('click', closeSheet);

  if (sheetBackdrop) {
    sheetBackdrop.addEventListener('click', (e) => {
      if (e.target === sheetBackdrop || e.target.closest('.mobile-sheet__link')) {
        closeSheet();
      }
    });
  }

  window.addEventListener('hashchange', closeSheet);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSheet();
  });

  // 3. Disable Pinch-Zoom & Double-Tap Zoom (iOS Safari + Android Chrome)
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evtName) => {
    document.addEventListener(
      evtName,
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
  });

  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = Date.now();
      const targetTag = (e.target && e.target.tagName) || '';
      const isFormField = ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(targetTag);
      if (!isFormField && now - lastTouchEnd <= 300) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false }
  );

  // Disable keyboard / trackpad Ctrl+Wheel zoom in PWA window
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')
    ) {
      e.preventDefault();
    }
  });

  // 4. Disable Pull-to-Refresh when pulling downward at top of page
  let touchStartY = 0;
  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 1) {
        touchStartY = e.touches[0].clientY;
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      // Block multi-touch pinch zoom
      if (e.touches.length > 1) {
        e.preventDefault();
        return;
      }

      const currentY = e.touches[0].clientY;
      const isPullingDown = currentY > touchStartY;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;

      // Allow normal downward scrolling inside open scrollable modal/sheet if scrolled past top
      const insideSheet = e.target && e.target.closest && e.target.closest('.mobile-sheet');
      if (insideSheet && insideSheet.scrollTop > 0) {
        return;
      }

      if (scrollTop <= 0 && isPullingDown) {
        e.preventDefault();
      }
    },
    { passive: false }
  );
}

/* ==========================================================================
   8. Bootstrap Application
   ========================================================================== */
function setEditionDate() {
  const el = document.getElementById('edition-date');
  if (!el) return;
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  el.textContent = `India Edition · ${today}`;
}

let routerStarted = false;

function startRouter() {
  routerStarted = true;
  window.addEventListener('hashchange', renderCurrentRoute);
  renderCurrentRoute();
}

async function initApp() {
  setEditionDate();
  initReadingPreferences();
  initResponsiveNav();
  initSkipLink();
  initMobileAppExperience();
  syncNavBookmarkCount();
  initPWA();

  initGlobalBookmarkDelegation(() => {
    const { view } = parseRoute();
    if (view === 'bookmarks') {
      renderCurrentRoute();
    }
  });

  try {
    await loadAllData();
    updateOfflineBanner();
    startRouter();
  } catch (err) {
    const main = document.getElementById('main-content');
    if (main) {
      main.innerHTML = `
        <div class="container">
          <div class="empty-state">
            <h1 class="empty-state__title">Unable to Load Legal Edition</h1>
            <p class="empty-state__desc">
              MY RULE BOOK could not fetch its legal datasets right now. Please check your connection and reload the page.
            </p>
            <button type="button" class="btn btn--primary" onclick="window.location.reload()">Reload Edition</button>
          </div>
        </div>
      `;
    }
    console.error('MY RULE BOOK initialization error:', err);
  }
}

initApp();
