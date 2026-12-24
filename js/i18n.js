/**
 * i18n.js — Hindi and Marathi versions of the app.
 *
 * English is the source. Each dictionary in data/i18n/ maps an English text to
 * its translation, so when an English entry is edited its old translation stops
 * matching and the reader sees the current English instead of outdated law.
 *
 * The views keep rendering English. A MutationObserver swaps the text before
 * the browser paints it, and t() covers strings that are composed in code.
 * Numbers may be written as "#" in a dictionary: "# rules" matches "12 rules".
 */

export const LANGUAGES = [
  { code: 'en', name: 'English', locale: 'en-IN' },
  { code: 'hi', name: 'हिन्दी', locale: 'hi-IN-u-nu-latn' },
  { code: 'mr', name: 'मराठी', locale: 'mr-IN-u-nu-latn' },
];

const STORAGE_KEY = 'mrb_language_v1';
const ATTRIBUTES = ['aria-label', 'placeholder', 'title', 'alt'];
const NUMBER = /\d(?:[\d,.]*\d)?/g;

let current = 'en';
let dictionary = null;

/* Text node or element -> the English it had before translation */
const originals = new WeakMap();

const isSupported = (code) => LANGUAGES.some((l) => l.code === code);

export const getLanguage = () => current;
export const getLocale = () => LANGUAGES.find((l) => l.code === current).locale;

/* A saved choice wins. Otherwise follow the device if it is set to Hindi or Marathi. */
export function getPreferredLanguage() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isSupported(saved)) return saved;
  } catch {
    // fallback
  }
  const device = String(navigator.language || '').slice(0, 2).toLowerCase();
  return isSupported(device) ? device : 'en';
}

function lookup(text) {
  if (Object.hasOwn(dictionary, text)) return dictionary[text];

  const numbers = text.match(NUMBER);
  if (numbers) {
    const pattern = text.replace(NUMBER, '#');
    if (Object.hasOwn(dictionary, pattern)) {
      let i = 0;
      return dictionary[pattern].replace(/#/g, () => numbers[i++] ?? '');
    }
  }

  // "Drivers (12)" and "A. General Public"
  const counted = text.match(/^(.+) (\(\d+\))$/);
  if (counted) {
    const base = lookup(counted[1]);
    return base && `${base} ${counted[2]}`;
  }
  const external = text.match(/^(.+) ↗$/);
  if (external) {
    const base = lookup(external[1]);
    return base && `${base} ↗`;
  }
  const lettered = text.match(/^([A-Z]\. )(.+)$/);
  if (lettered) {
    const base = lookup(lettered[2]);
    return base && lettered[1] + base;
  }
  return undefined;
}

/* Translates into a chosen language, whatever the app itself is shown in */
export async function getTranslator(code) {
  const strings = code === current ? dictionary : await loadDictionary(code);
  return (text) => (strings && Object.hasOwn(strings, text) ? strings[text] : text);
}

/* Returns the text unchanged when there is no translation. */
export function t(text) {
  if (!dictionary || typeof text !== 'string') return text;
  const key = text.replace(/\s+/g, ' ').trim();
  if (!/[A-Za-z]/.test(key)) return text;
  const found = lookup(key);
  if (found === undefined) return text;
  return (/^\s/.test(text) ? ' ' : '') + found + (/\s$/.test(text) ? ' ' : '');
}

function translateValue(store, name, value, write) {
  const known = store[name];
  // A value we did not write ourselves is new English from a view
  const source = known && known.shown === value ? known.source : value;
  const shown = t(source);
  store[name] = { source, shown };
  if (shown !== value) write(shown);
}

function storeFor(node) {
  let store = originals.get(node);
  if (!store) originals.set(node, (store = {}));
  return store;
}

function translateTree(root) {
  if (root.nodeType === Node.TEXT_NODE) {
    const parent = root.parentElement;
    if (!parent || parent.closest('script, style, [translate="no"]')) return;
    translateValue(storeFor(root), 'text', root.nodeValue, (v) => {
      root.nodeValue = v;
    });
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;

  for (const name of ATTRIBUTES) {
    if (root.hasAttribute(name)) {
      translateValue(storeFor(root), name, root.getAttribute(name), (v) => root.setAttribute(name, v));
    }
  }
  root.childNodes.forEach(translateTree);
}

async function loadDictionary(code) {
  if (code === 'en') return null;
  const response = await fetch(`./data/i18n/${code}.json`);
  if (!response.ok) throw new Error(`Failed to load ${code} (${response.status})`);
  return (await response.json()).strings;
}

/* Resolves to false, leaving the language as it was, if the dictionary cannot be loaded. */
export async function setLanguage(code) {
  if (!isSupported(code)) return false;
  try {
    dictionary = await loadDictionary(code);
  } catch {
    return false;
  }
  current = code;
  document.documentElement.lang = code === 'en' ? 'en-IN' : code;
  document.querySelectorAll('[data-set-language]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.setLanguage === code));
  });
  translateTree(document.body);
  return true;
}

export function initLanguage(onChange) {
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'attributes') translateTree(record.target);
      else record.addedNodes.forEach(translateTree);
    }
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ATTRIBUTES,
  });

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-set-language]');
    if (!btn) return;
    const changed = await setLanguage(btn.dataset.setLanguage);
    onChange(changed);
    if (!changed) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, current);
    } catch {
      // ignore
    }
  });

  return setLanguage(getPreferredLanguage());
}

/* The language buttons, marked up once for the masthead, menu and home page */
export function renderLanguageButtons() {
  return LANGUAGES.map(
    ({ code, name }) =>
      `<button type="button" class="util-btn" data-set-language="${code}" lang="${code}" translate="no" aria-pressed="${code === current}">${name}</button>`
  ).join('');
}
