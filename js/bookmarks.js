/**
 * bookmarks.js — Saved bookmarks page, recently viewed rules shelf,
 * and global bookmark toggle delegation backed by localStorage.
 */

import {
  getBookmarks,
  getRecentlyViewed,
  toggleBookmark,
  clearRecentlyViewed,
} from './storage.js';
import { renderRuleList } from './rules.js';

export function syncNavBookmarkCount() {
  const count = getBookmarks().length;

  const badge = document.getElementById('nav-bookmark-count');
  if (badge) {
    badge.textContent = count > 0 ? `(${count})` : '';
  }

  const mobileBadge = document.getElementById('mobile-bookmark-count');
  if (mobileBadge) {
    mobileBadge.textContent = count > 99 ? '99+' : String(count);
    mobileBadge.hidden = count === 0;
  }
}

export function renderBookmarksView(state) {
  const savedIds = getBookmarks();
  const recentIds = getRecentlyViewed();

  const savedRules = savedIds
    .map((id) => state.rules.find((r) => r.id === id))
    .filter(Boolean);

  const recentRules = recentIds
    .map((id) => state.rules.find((r) => r.id === id))
    .filter(Boolean);

  return `
    <div class="container">
      <header class="page-header">
        <h1 class="page-header__title">Bookmarks &amp; Reading History</h1>
        <p class="page-header__desc">
          Rules you save stay on this device and open without internet.
        </p>
      </header>

      <section aria-label="Bookmarked legal rules">
        <div class="section-header">
          <div>
            <h2 class="section-title">Saved Rules (${savedRules.length})</h2>
            <p class="section-subtitle">Your pinned everyday legal references.</p>
          </div>
          <a href="#rules" class="section-action">Browse All Rules →</a>
        </div>

        ${
          savedRules.length > 0
            ? renderRuleList(savedRules)
            : `
              <div class="empty-state">
                <h3 class="empty-state__title">No rules bookmarked yet</h3>
                <p class="empty-state__desc">
                  Tap “Save” on any rule — such as Zero FIR rights, Section 185 traffic rules, or Maharashtra Rent Control registration — to keep it pinned here for instant offline access.
                </p>
                <a href="#rules" class="btn btn--primary">Explore Verified Rules</a>
              </div>
            `
        }
      </section>

      <section class="section-block" aria-label="Recently viewed rules">
        <div class="section-header">
          <div>
            <h2 class="section-title">Recently Viewed (${recentRules.length})</h2>
            <p class="section-subtitle">Rules you recently opened in this browser.</p>
          </div>
          ${
            recentRules.length > 0
              ? `<button type="button" id="clear-history-btn" class="util-btn">Clear History</button>`
              : ''
          }
        </div>

        ${
          recentRules.length > 0
            ? renderRuleList(recentRules)
            : `<p>You have not opened any individual rule sheets yet.</p>`
        }
      </section>
    </div>
  `;
}

export function bindBookmarksPageEvents(onRerender) {
  const clearBtn = document.getElementById('clear-history-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      clearRecentlyViewed();
      if (typeof onRerender === 'function') onRerender();
    });
  }
}

export function initGlobalBookmarkDelegation(onBookmarksChanged) {
  document.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-bookmark-toggle]');
    if (!btn) return;

    const ruleId = btn.getAttribute('data-bookmark-toggle');
    if (!ruleId) return;

    const { saved } = toggleBookmark(ruleId);
    syncNavBookmarkCount();

    // Update all matching buttons currently rendered on the page
    document
      .querySelectorAll(`[data-bookmark-toggle="${CSS.escape(ruleId)}"]`)
      .forEach((el) => {
        el.setAttribute('aria-pressed', String(saved));
        if (el.classList.contains('bookmark-inline-btn')) {
          el.classList.toggle('bookmark-inline-btn--saved', saved);
          el.querySelector('.bookmark-inline-btn__label').textContent = saved ? 'Saved' : 'Save';
        } else {
          el.classList.toggle('btn--saved', saved);
          el.classList.toggle('btn--primary', !saved);
          el.textContent = saved ? 'Bookmarked for Offline Reading' : 'Bookmark Rule';
        }
      });

    if (typeof onBookmarksChanged === 'function') {
      onBookmarksChanged(ruleId, saved);
    }
  });
}
