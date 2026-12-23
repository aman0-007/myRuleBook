/**
 * storage.js — Persistent localStorage preferences, bookmarks, reading history,
 * popularity view counters, and safe HTML/URL utilities for MY RULE BOOK.
 */

import { getLocale, t } from './i18n.js';

const STORAGE_KEYS = {
  BOOKMARKS: 'mrb_bookmarks_v1',
  RECENTLY_VIEWED: 'mrb_recently_viewed_v1',
  VIEW_COUNTS: 'mrb_view_counts_v1',
  THEME: 'mrb_theme_v1',
  FONT_SIZE: 'mrb_font_size_v1',
  LAST_SYNC: 'mrb_last_sync_v1',
};

export const FONT_SIZES = ['small', 'medium', 'large', 'xlarge'];

function safeReadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restrictions gracefully
  }
}

/* Safe HTML escaping & URL validation */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeExternalUrl(url) {
  if (!url || typeof url !== 'string') return '#';
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '#';
  } catch {
    return '#';
  }
}

/* Bookmarks */
export function getBookmarks() {
  const list = safeReadJson(STORAGE_KEYS.BOOKMARKS, []);
  return Array.isArray(list) ? list : [];
}

export function isBookmarked(ruleId) {
  return getBookmarks().includes(ruleId);
}

export function toggleBookmark(ruleId) {
  const list = getBookmarks();
  const idx = list.indexOf(ruleId);
  let saved;
  if (idx >= 0) {
    list.splice(idx, 1);
    saved = false;
  } else {
    list.unshift(ruleId);
    saved = true;
  }
  safeWriteJson(STORAGE_KEYS.BOOKMARKS, list);
  return { saved, count: list.length };
}

/* Recently Viewed Rules */
export function getRecentlyViewed() {
  const list = safeReadJson(STORAGE_KEYS.RECENTLY_VIEWED, []);
  return Array.isArray(list) ? list : [];
}

export function recordRuleView(ruleId) {
  if (!ruleId) return;
  // Update recently viewed (most recent first, max 12)
  const recent = getRecentlyViewed().filter((id) => id !== ruleId);
  recent.unshift(ruleId);
  safeWriteJson(STORAGE_KEYS.RECENTLY_VIEWED, recent.slice(0, 12));

  // Increment local view counter for Popularly Viewed Rules ranking
  const counts = safeReadJson(STORAGE_KEYS.VIEW_COUNTS, {});
  counts[ruleId] = (Number(counts[ruleId]) || 0) + 1;
  safeWriteJson(STORAGE_KEYS.VIEW_COUNTS, counts);
}

export function clearRecentlyViewed() {
  safeWriteJson(STORAGE_KEYS.RECENTLY_VIEWED, []);
}

export function getViewCounts() {
  return safeReadJson(STORAGE_KEYS.VIEW_COUNTS, {});
}

/* Reading Theme (Light / Dark) */
export function getSavedTheme() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.THEME);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // fallback
  }
  return 'light';
}

export function saveTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch {
    // ignore
  }
}

/* Font Size Preference */
export function getSavedFontSize() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.FONT_SIZE);
    if (FONT_SIZES.includes(saved)) return saved;
  } catch {
    // fallback
  }
  return 'medium';
}

export function saveFontSize(size) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.FONT_SIZE, size);
  } catch {
    // ignore
  }
}

/* Cache Sync Timestamp */
export function setLastSyncTimestamp(isoString) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.LAST_SYNC, isoString);
  } catch {
    // ignore
  }
}

export function getLastSyncTimestamp() {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.LAST_SYNC) || null;
  } catch {
    return null;
  }
}

/* Editorial Date Formatter */
export function formatEditorialDate(dateStr) {
  if (!dateStr) return t('Not specified');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString(getLocale(), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/* Reading time, counted from the text a reader actually reads on the rule page */
const WORDS_PER_MINUTE = 200;

export function readingTimeLabel(rule) {
  const text = [
    rule.title,
    rule.shortSummary,
    rule.detailedExplanation,
    ...(rule.shouldDo || []),
    ...(rule.shouldNotDo || []),
    ...(rule.rightsAndProtections || []),
    rule.possibleConsequences,
    rule.practicalExample,
    ...(rule.glossary || []).flatMap((g) => [g.term, g.definition]),
  ]
    .filter(Boolean)
    .join(' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))} min read`;
}

/* Classification CSS modifier lookup */
export function getClassificationModifier(classification) {
  switch (classification) {
    case 'Legal Prohibition':
      return 'prohibition';
    case 'Legal Right':
      return 'right';
    case 'Legal Obligation':
      return 'obligation';
    case 'Legal Consequence':
      return 'consequence';
    case 'Good Practice':
      return 'practice';
    default:
      return 'obligation';
  }
}
