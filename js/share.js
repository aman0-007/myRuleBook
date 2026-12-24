/**
 * share.js — Links to the ready-made page of a rule, guide or letter in read/.
 * Unlike "#rule/…" links, those pages show their own title in WhatsApp and Google.
 */

import { escapeHtml } from './storage.js';
import { getLanguage, t } from './i18n.js';

export const getPageUrl = (path) => new URL(`./read/${getLanguage()}/${path}`, window.location.href).href;

export function renderShareButton(lines, path) {
  const text = [...lines, '', `${t('Read it here:')} ${getPageUrl(path)}`].join('\n');
  return `<a class="btn btn--subtle" href="${escapeHtml(`https://wa.me/?text=${encodeURIComponent(text)}`)}" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>`;
}
