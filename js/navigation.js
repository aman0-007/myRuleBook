/**
 * navigation.js — Client-side hash router, active nav highlighting,
 * responsive mobile navigation toggle, and accessibility announcements.
 */

/* Malformed percent-encoding (e.g. "#rule/%") must not crash the router. */
function safeDecode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function parseRoute(hashStr = window.location.hash) {
  const cleaned = (hashStr || '#home').replace(/^#\/?/, '');
  if (!cleaned) {
    return { view: 'home', param: '', query: {} };
  }

  const [pathPart, queryPart] = cleaned.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const view = segments[0] || 'home';
  const param = segments[1] ? safeDecode(segments[1]) : '';

  const query = {};
  if (queryPart) {
    const params = new URLSearchParams(queryPart);
    for (const [k, v] of params.entries()) {
      query[k] = v;
    }
  }

  return { view, param, query };
}

export function navigateTo(hash) {
  const normalized = hash.startsWith('#') ? hash : `#${hash}`;
  if (window.location.hash === normalized) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = normalized;
  }
}

export function updateActiveNav(view, param = '') {
  const mappedView =
    view === 'rule' || view === 'legislation' || view === 'laws'
      ? 'rules'
      : view === 'article'
      ? 'home'
      : view === 'guide'
      ? 'guides'
      : view === 'letter'
      ? 'letters'
      : view;

  const navLinks = document.querySelectorAll('.primary-nav__list .nav-link');
  navLinks.forEach((link) => {
    const target = link.getAttribute('data-nav');
    const isActive = target === mappedView;
    link.classList.toggle('nav-link--active', isActive);
    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  // Sync mobile bottom tab bar active state
  const mobileTabTarget =
    view === 'rules' || view === 'guides' || view === 'guide' || view === 'letters' || view === 'letter' || view === 'updates' || view === 'about' || view === 'legislation' || view === 'laws'
      ? 'more'
      : view === 'rule'
      ? 'categories'
      : view === 'article'
      ? 'home'
      : view;

  document.querySelectorAll('#mobile-tab-bar .mobile-tab').forEach((tab) => {
    const target = tab.getAttribute('data-mobile-nav');
    const isActive = target === mobileTabTarget;
    tab.classList.toggle('mobile-tab--active', isActive);
    if (tab.tagName === 'A') {
      if (isActive) {
        tab.setAttribute('aria-current', 'page');
      } else {
        tab.removeAttribute('aria-current');
      }
    }
  });

  // Sync mobile app top header (title + contextual Back button vs Brand mark)
  const headerTitle = document.getElementById('mobile-header-title');
  const backBtn = document.getElementById('mobile-back-btn');
  const brandMark = document.getElementById('mobile-brand-mark');
  const headerSearchBtn = document.getElementById('mobile-header-search-btn');

  const isSubView =
    view === 'rule' ||
    view === 'legislation' ||
    view === 'article' ||
    view === 'guides' ||
    view === 'guide' ||
    view === 'letters' ||
    view === 'letter' ||
    (view === 'categories' && Boolean(param)) ||
    view === 'rules' ||
    view === 'laws' ||
    view === 'updates' ||
    view === 'about';

  if (backBtn && brandMark) {
    backBtn.hidden = !isSubView;
    brandMark.hidden = isSubView;
  }

  if (headerSearchBtn) {
    headerSearchBtn.hidden = view === 'search';
  }

  if (headerTitle) {
    const titles = {
      home: 'MY RULE BOOK',
      categories: param ? 'Category Rules' : 'Browse Categories',
      rules: 'All Legal Rules',
      laws: 'Browse by Law',
      rule: 'Legal Reference',
      legislation: 'Statute Record',
      article: 'Legal Briefing',
      guides: 'What to Do Now',
      guide: 'Step-by-Step Guide',
      letters: 'Ready-Made Letters',
      letter: 'Ready-Made Letters',
      search: 'Search Laws',
      bookmarks: 'Saved Rules',
      updates: 'Legal Updates',
      about: 'About & Standards',
    };
    headerTitle.textContent = titles[view] || 'MY RULE BOOK';
  }
}

export function announceRoute(message) {
  const region = document.getElementById('sr-announcer');
  if (region) {
    region.textContent = '';
    window.requestAnimationFrame(() => {
      region.textContent = message;
    });
  }
}

/* The hash belongs to the router, so the skip link moves focus itself
   instead of navigating to "#main-content". */
export function initSkipLink() {
  const skipLink = document.querySelector('.skip-link');
  const main = document.getElementById('main-content');
  if (!skipLink || !main) return;

  skipLink.addEventListener('click', (e) => {
    e.preventDefault();
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start' });
  });
}

export function initResponsiveNav() {
  const toggleBtn = document.getElementById('mobile-menu-toggle');
  const navList = document.getElementById('primary-nav-list');
  if (!toggleBtn || !navList) return;

  const closeMenu = () => {
    navList.classList.remove('is-open');
    toggleBtn.setAttribute('aria-expanded', 'false');
  };

  toggleBtn.addEventListener('click', () => {
    const isOpen = navList.classList.toggle('is-open');
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
  });

  navList.addEventListener('click', (e) => {
    if (e.target.closest('a')) {
      closeMenu();
    }
  });

  window.addEventListener('hashchange', closeMenu);
}
