/**
 * app.js — MY RULE BOOK main application orchestrator.
 * Loads verified JSON datasets, renders the 10-section broadsheet homepage,
 * coordinates modular views, manages reading preferences (Light/Dark + Font Size),
 * registers the PWA service worker, and manages install prompts & offline status.
 */

import {
  escapeHtml,
  formatEditorialDate,
  getClassificationModifier,
  readingTimeLabel,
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
import { getLanguage, getLocale, initLanguage, renderLanguageButtons, t } from './i18n.js';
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
  renderRuleList,
  renderAllRulesView,
  renderLawsView,
  initShowMore,
  renderRuleDetailView,
  renderLegislationDetailView,
  renderArticleView,
  bindRuleDetailActions,
} from './rules.js';
import { renderSearchView, bindSearchEvents } from './search.js';
import { bindLetterEvents, renderLettersView, renderLetterView } from './letters.js';
import { getPageUrl } from './share.js';
import { renderGuideCards, renderGuidesView, renderGuideView } from './guides.js';
import {
  renderBookmarksView,
  bindBookmarksPageEvents,
  syncNavBookmarkCount,
  initGlobalBookmarkDelegation,
} from './bookmarks.js';
import { renderLegalUpdatesView, renderUpdateCard } from './legal-updates.js';

const appState = {
  categories: { groups: [], editorialNote: '' },
  legislation: [],
  rules: [],
  updates: [],
  articles: [],
  guides: [],
  letters: [],
  searchWords: { ignore: [], groups: [] },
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
  const [catRes, legRes, rulesRes, updRes, artRes, guideRes, letterRes, wordsRes] = await Promise.all([
    fetchJsonDataset('./data/categories.json'),
    fetchJsonDataset('./data/legislation.json'),
    fetchJsonDataset('./data/rules.json'),
    fetchJsonDataset('./data/updates.json'),
    fetchJsonDataset('./data/articles.json'),
    fetchJsonDataset('./data/guides.json'),
    fetchJsonDataset('./data/letters.json'),
    fetchJsonDataset('./data/search-words.json'),
  ]);

  appState.categories = catRes;
  appState.legislation = legRes.legislations || [];
  appState.rules = rulesRes.rules || [];
  appState.updates = updRes.updates || [];
  appState.articles = artRes.articles || [];
  appState.guides = guideRes.guides || [];
  appState.letters = letterRes.letters || [];
  appState.searchWords = wordsRes;

  if (navigator.onLine && !appState.loadedFromCache) {
    setLastSyncTimestamp(new Date().toISOString());
  }
}

/* ==========================================================================
   2. Homepage
   ========================================================================== */
function renderHomeView(state) {
  const leadArticle = state.articles.find((a) => a.featured) || state.articles[0];
  const otherArticles = state.articles.filter((a) => a !== leadArticle);

  // Each rule appears once in the editorial sections, so scrolling always
  // brings something new.
  const shown = new Set();
  const take = (list, count) => {
    const picked = list.filter((r) => !shown.has(r.id)).slice(0, count);
    picked.forEach((r) => shown.add(r.id));
    return picked;
  };

  const featuredRules = take(state.rules.filter((r) => r.featured), 3);
  const keyRights = take(
    state.rules.filter((r) => r.classification === 'Legal Right'),
    3
  );
  const keyDuties = take(
    state.rules.filter(
      (r) =>
        r.classification === 'Legal Obligation' ||
        r.classification === 'Legal Prohibition'
    ),
    3
  );
  const recentlyVerified = take(
    state.rules
      .filter((r) => r.verificationStatus === 'Verified')
      .sort((a, b) => String(b.lastVerifiedDate).localeCompare(String(a.lastVerifiedDate))),
    3
  );

  const viewCounts = getViewCounts();
  const popularityScore = (r) =>
    (Number(viewCounts[r.id]) || 0) * 10 + (30 - (r.priorityRank || 20));
  const popularlyViewed = [...state.rules]
    .sort((a, b) => popularityScore(b) - popularityScore(a))
    .slice(0, 5);

  const latestUpdates = state.updates.slice(0, 3);

  const renderRuleMeta = (rule) => `
    <div class="meta-line">
      <span class="class-label class-label--${getClassificationModifier(rule.classification)}">${escapeHtml(rule.classification)}</span>
      <span>${escapeHtml(rule.sectionNumber)}</span>
      <span class="read-time">${readingTimeLabel(rule)}</span>
    </div>
  `;

  const renderLedger = (heading, sub, modifier, rules) => `
    <div class="ledger-col ledger-col--${modifier}">
      <div class="ledger-col__head">
        <h3 class="ledger-col__heading">${heading}</h3>
        <p class="ledger-col__sub">${sub}</p>
      </div>
      <ul class="ledger-list">
        ${rules
          .map(
            (r) => `
              <li class="ledger-list__item">
                ${renderRuleMeta(r)}
                <a href="#rule/${encodeURIComponent(r.id)}" class="ledger-list__title">${escapeHtml(r.title)}</a>
                <p class="ledger-list__desc">${escapeHtml(r.shortSummary)}</p>
              </li>
            `
          )
          .join('')}
      </ul>
    </div>
  `;

  return `
    <section class="hero" aria-label="Search the rule book">
      <div class="container">
        <h1 class="hero__title">Find the law that applies to you</h1>
        <p class="hero__sub">
          ${state.rules.length} everyday rules from ${state.legislation.length} Indian and Maharashtra laws, explained in plain ${getLanguage() === 'en' ? 'English' : 'language'}.
        </p>
        <div class="language-switch" role="group" aria-label="Choose a language">${renderLanguageButtons()}</div>
        <form class="search-form" id="home-search-form" role="search">
          <label for="home-search-input" class="sr-only">
            Search Indian laws, rights, occupations, or legal section numbers
          </label>
          <input
            type="search"
            id="home-search-input"
            class="search-form__input"
            placeholder="Describe your problem"
            autocomplete="off"
          />
          <button type="submit" class="search-form__submit">Search</button>
        </form>
        <div class="search-hints">
          <a href="#search?occupation=Drivers" class="search-hint-btn">Drivers</a>
          <a href="#search?occupation=Tenants" class="search-hint-btn">Tenants</a>
          <a href="#search?occupation=Domestic%20workers" class="search-hint-btn">Domestic workers</a>
          <a href="#search?jurisdiction=maharashtra" class="search-hint-btn">Maharashtra laws</a>
        </div>
      </div>
    </section>

    <section class="band band--alt" aria-labelledby="home-guides-title">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title" id="home-guides-title">What do I do now?</h2>
            <p class="section-subtitle">Step-by-step help for common emergencies.</p>
          </div>
        </div>
        ${renderGuideCards(state.guides)}
        <div class="letters-callout">
          <div>
            <h3 class="letters-callout__title">Ready-made letters</h3>
            <p>Fill in a few details and get a letter you can print, copy or send.</p>
          </div>
          <a href="#letters" class="btn btn--primary">See All Letters</a>
        </div>
      </div>
    </section>

    <section class="band" aria-label="Lead story and key rules">
      <div class="container frontpage-hero">
        ${
          leadArticle
            ? `
              <article class="lead-feature">
                ${
                  leadArticle.imageUrl
                    ? `
                      <figure class="engraving-figure">
                        <img
                          src="${escapeHtml(leadArticle.imageUrl)}"
                          alt="${escapeHtml(leadArticle.imageCaption || leadArticle.title)}"
                          width="1376"
                          height="768"
                        />
                      </figure>
                    `
                    : ''
                }
                <div class="meta-line">
                  <span class="kicker">${escapeHtml(leadArticle.kicker)}</span>
                  <span>${escapeHtml(leadArticle.readTime)}</span>
                </div>
                <h2 class="lead-feature__headline">
                  <a href="#article/${encodeURIComponent(leadArticle.id)}">${escapeHtml(leadArticle.title)}</a>
                </h2>
                <p class="lead-feature__deck">${escapeHtml(leadArticle.deck)}</p>
                <div class="lead-feature__footer">
                  <a href="#article/${encodeURIComponent(leadArticle.id)}" class="btn btn--primary">Read the article</a>
                  <span class="meta-line">
                    <span>${escapeHtml(leadArticle.author)}</span>
                    <span>${escapeHtml(formatEditorialDate(leadArticle.publishedDate))}</span>
                  </span>
                </div>
              </article>
            `
            : ''
        }

        <aside class="featured-column" aria-label="Key rules">
          <h2 class="featured-column__kicker">Start with these rules</h2>
          ${featuredRules
            .map(
              (rule) => `
                <article class="featured-item">
                  ${renderRuleMeta(rule)}
                  <h3 class="featured-item__title">
                    <a href="#rule/${encodeURIComponent(rule.id)}">${escapeHtml(rule.title)}</a>
                  </h3>
                  <p class="featured-item__summary">${escapeHtml(rule.shortSummary)}</p>
                </article>
              `
            )
            .join('')}
        </aside>
      </div>
    </section>

    <section class="band band--alt" aria-label="Browse by category">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title">Browse by Category</h2>
            <p class="section-subtitle">Pick the part of daily life you need a rule for.</p>
          </div>
          <a href="#categories" class="section-action">See all roles →</a>
        </div>
        ${renderCategoryGrid(state.categories, state.rules, { compact: true })}
      </div>
    </section>

    <section class="band" aria-label="Rights and responsibilities">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title">Rights &amp; Responsibilities</h2>
            <p class="section-subtitle">What the law protects, and what it demands.</p>
          </div>
          <span class="section-actions">
            <a href="#laws" class="section-action">Browse by law →</a>
            <a href="#rules" class="section-action">All ${state.rules.length} rules →</a>
          </span>
        </div>
        <div class="rights-duties-grid">
          ${renderLedger('Rights', 'Protections the law gives people.', 'rights', keyRights)}
          ${renderLedger('Duties and prohibitions', 'What the law requires or forbids.', 'duties', keyDuties)}
        </div>
      </div>
    </section>

    <section class="band band--alt" aria-label="Recently verified and popular rules">
      <div class="container two-col-asymmetric">
        <div>
          <div class="section-header">
            <h2 class="section-title">Recently Verified</h2>
            <a href="#search?sort=verified-desc" class="section-action">See more →</a>
          </div>
          ${renderRuleList(recentlyVerified)}
        </div>

        <aside aria-label="Popular rules">
          <div class="section-header">
            <h2 class="section-title">Most Viewed</h2>
            <a href="#search?sort=popular" class="section-action">Full list →</a>
          </div>
          <ol class="ranked-list">
            ${popularlyViewed
              .map(
                (rule, index) => `
                  <li class="ranked-list__item">
                    <span class="ranked-list__num" aria-hidden="true">${index + 1}</span>
                    <div>
                      <a href="#rule/${encodeURIComponent(rule.id)}" class="ranked-list__title">${escapeHtml(rule.title)}</a>
                      ${renderRuleMeta(rule)}
                    </div>
                  </li>
                `
              )
              .join('')}
          </ol>
        </aside>
      </div>
    </section>

    <section class="band" aria-label="Articles">
      <div class="container">
        <div class="section-header">
          <h2 class="section-title">Law Explained</h2>
        </div>
        <div class="articles-grid">
          ${otherArticles
            .map(
              (art) => `
                <article class="article-card">
                  <div class="meta-line">
                    <span class="kicker">${escapeHtml(art.kicker)}</span>
                    <span>${escapeHtml(art.readTime)}</span>
                  </div>
                  <h3 class="article-card__title">
                    <a href="#article/${encodeURIComponent(art.id)}">${escapeHtml(art.title)}</a>
                  </h3>
                  <p class="article-card__deck">${escapeHtml(art.deck)}</p>
                  <div class="meta-line">
                    <span>${escapeHtml(formatEditorialDate(art.publishedDate))}</span>
                  </div>
                </article>
              `
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="band band--alt" aria-label="Latest legal updates">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title">Legal Updates</h2>
            <p class="section-subtitle">New laws and amendments, latest first.</p>
          </div>
          <a href="#updates" class="section-action">All updates →</a>
        </div>
        <div class="card-list">
          ${latestUpdates.map((u) => renderUpdateCard(u, state.rules, { headingLevel: 3 })).join('')}
        </div>
      </div>
    </section>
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
      desc: 'Consult primary government sources including India Code (indiacode.gov.in), the Gazette of India (egazette.gov.in), and official state portals.',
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
      desc: 'Attach the permanent official source URL, effective date, and verification timestamp to the rule dossier. “Verified” covers the section, penalties and time limits. Helplines, websites and court rulings can change, so confirm those separately.',
    },
    {
      num: 'Step 08',
      title: 'Label What Is Not Verified',
      desc: 'Any entry not yet confirmed against the official text is labeled “Verification Required – Do Not Treat as Confirmed Legal Information.”',
    },
  ];

  return `
    <div class="container">
      <header class="page-header">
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
              <p>
                Ordinary Indian citizens interact with statutory law every single day — riding a scooter to work, signing a rental agreement in Pune or Mumbai, employing or working as domestic help, buying household appliances, or seeking help at a police station. Yet primary statutes are scattered across dense Gazette documents and specialized legal portals.
              </p>
              <p>
                MY RULE BOOK organizes Indian laws — anchored in the Bharatiya Nyaya Sanhita (BNS), 2023, Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023, Bharatiya Sakshya Adhiniyam (BSA), 2023, central civic statutes, and clearly demarcated Maharashtra state laws — into plain-language reference sheets grouped by occupation and everyday situation.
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
              Each entry goes through eight steps. An entry that has not passed them all is marked “Verification required”.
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
          <div class="statute-dossier">
            <h2 class="statute-dossier__title">Edition Coverage</h2>
            <dl class="dossier-dl">
              <div class="dossier-dl__row">
                <dt>Published Rules</dt>
                <dd>${state.rules.length} structured reference sheets</dd>
              </div>
              <div class="dossier-dl__row">
                <dt>Verified Rules</dt>
                <dd>${state.rules.filter((r) => r.verificationStatus === 'Verified').length} verified, the rest marked for checking</dd>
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
            <p>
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
    case 'laws':
      html = renderLawsView(appState);
      pageTitle = 'Browse by Law — MY RULE BOOK';
      break;
    case 'rule':
      {
        const found = appState.rules.find((r) => r.id === param);
        if (found) {
          recordRuleView(param);
          pageTitle = `${t(found.title)} — MY RULE BOOK`;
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
    case 'guides':
      html = renderGuidesView(appState);
      pageTitle = 'What do I do now? — MY RULE BOOK';
      break;
    case 'guide':
      {
        const found = appState.guides.find((g) => g.id === param);
        pageTitle = `${found ? found.title : 'Guides'} — MY RULE BOOK`;
      }
      html = renderGuideView(appState, param);
      break;
    case 'letters':
      html = renderLettersView(appState);
      pageTitle = 'Ready-made letters — MY RULE BOOK';
      break;
    case 'letter':
      {
        const found = appState.letters.find((l) => l.id === param);
        pageTitle = `${found ? found.title : 'Letters'} — MY RULE BOOK`;
      }
      html = renderLetterView(appState, param);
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

  // Page names are translated; the brand after the dash is not
  pageTitle = t(pageTitle.replace(/^(.*)(?= — MY RULE BOOK$)/, (name) => t(name)));
  document.title = pageTitle;
  main.innerHTML = html;
  document.getElementById('page-list-link').href = getPageUrl('');
  window.scrollTo({ top: 0, behavior: 'instant' });
  announceRoute(`${t('Navigated to')} ${pageTitle}`);

  // Bind view-specific interactive handlers
  if (view === 'home' || !['categories', 'rules', 'laws', 'rule', 'legislation', 'article', 'guides', 'guide', 'letters', 'letter', 'search', 'bookmarks', 'updates', 'about'].includes(view)) {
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
  } else if (view === 'letter') {
    bindLetterEvents(appState, showToast);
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
    btn.textContent = isDark ? 'Light mode' : 'Dark mode';
    btn.setAttribute(
      'aria-label',
      isDark ? 'Switch to light mode' : 'Switch to dark mode'
    );
  });

  const themeMeta = document.getElementById('theme-color-meta');
  if (themeMeta) {
    themeMeta.setAttribute('content', isDark ? '#17245B' : '#15266F');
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
      const formatted = new Date(lastSync).toLocaleString(getLocale(), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      tsEl.textContent = `${t('Cached copy from')} ${formatted}`;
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
      appState.guides,
      appState.letters,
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
    const register = () => {
      navigator.serviceWorker
        .register('./service-worker.js', { scope: './' })
        .catch(() => {
          // Graceful degradation if service worker registration is blocked in sandboxed preview
        });
    };
    // Loading a Hindi or Marathi dictionary can take longer than the page itself
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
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
  const today = new Date().toLocaleDateString(getLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  el.textContent = `${t('India Edition')} · ${today}`;
}

/* A short message that removes itself */
function showToast(message) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('p');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.append(el);
  window.setTimeout(() => el.remove(), 4000);
}

let routerStarted = false;

function startRouter() {
  routerStarted = true;
  window.addEventListener('hashchange', renderCurrentRoute);
  renderCurrentRoute();
}

async function initApp() {
  document.querySelectorAll('.language-switch').forEach((el) => {
    el.innerHTML = renderLanguageButtons();
  });
  await initLanguage((changed) => {
    if (!changed) {
      showToast('This language is not available offline yet. Connect to the internet and try again.');
      return;
    }
    setEditionDate();
    updateOfflineBanner();
    if (routerStarted) renderCurrentRoute();
  });
  setEditionDate();
  initReadingPreferences();
  initResponsiveNav();
  initSkipLink();
  initShowMore();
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
