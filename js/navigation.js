/**
 * navigation.js — Client-side hash router, active nav highlighting,
 * responsive mobile navigation toggle, and accessibility announcements.
 */

export function parseRoute(hashStr = window.location.hash) {
  const cleaned = (hashStr || '#home').replace(/^#\/?/, '');
  if (!cleaned) {
    return { view: 'home', param: '', query: {} };
  }

  const [pathPart, queryPart] = cleaned.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const view = segments[0] || 'home';
  const param = segments[1] ? decodeURIComponent(segments[1]) : '';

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

export function updateActiveNav(view) {
  const mappedView =
    view === 'rule' || view === 'legislation'
      ? 'rules'
      : view === 'article'
      ? 'home'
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
