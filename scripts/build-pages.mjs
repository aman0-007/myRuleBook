/**
 * build-pages.mjs — Writes a plain HTML page for every rule, guide and letter in
 * each language to read/, plus sitemap.xml (run: npm run pages).
 *
 * The app itself lives at one address, so search engines and WhatsApp previews
 * see only its front page. These pages give each entry its own title, summary
 * and address. They are committed because the site is served from the repository.
 *
 * With --check it writes nothing and fails if a page is missing or out of date.
 */
import fs from 'node:fs';
import path from 'node:path';
import { composeLetter } from '../js/letters.js';
import { LANGUAGES } from '../js/i18n.js';
import { escapeHtml as esc, getClassificationModifier, safeExternalUrl } from '../js/storage.js';

const SITE = 'https://aman0-007.github.io/myRuleBook/';
const ROOT = path.resolve(import.meta.dirname, '..');
const load = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, `data/${name}.json`), 'utf8'));

const { groups } = load('categories');
const { legislations } = load('legislation');
const { rules } = load('rules');
const { guides } = load('guides');
const { letters } = load('letters');
const isVerified = (rule) => rule.verificationStatus === 'Verified';

const files = new Map();
const sitemap = [];

function buildLanguage({ code, locale }) {
  const strings = code === 'en' ? null : load(`i18n/${code}`).strings;
  const translate = (text) => {
    if (!strings) return text;
    const key = text.replace(/\s+/g, ' ').trim();
    return Object.hasOwn(strings, key) ? strings[key] : text;
  };
  const t = (text) => esc(translate(text));
  /* For this file's own labels, where a missing translation is a mistake */
  const label = (text) => {
    if (strings && !Object.hasOwn(strings, text)) throw new Error(`i18n/${code}: "${text}" is missing`);
    return t(text);
  };
  const date = (value) =>
    new Date(`${value}T00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  const list = (items) => `<ul class="editorial-ul">${items.map((item) => `<li>${t(item)}</li>`).join('')}</ul>`;
  const section = (heading, body) =>
    `<section class="rule-section">\n<h2 class="rule-section__heading">${label(heading)}</h2>\n${body}\n</section>`;
  const listSection = (heading, items) => (items?.length ? section(heading, list(items)) : '');
  const textSection = (heading, text) => (text ? section(heading, `<p>${t(text)}</p>`) : '');
  /* Links between entries. Every page is two folders below its language folder's parent. */
  const links = (kind, items) =>
    `<ul class="page-list">${items
      .map((item) => `<li><a href="../${kind}/${item.id}.html">${t(item.title)}</a></li>`)
      .join('')}</ul>`;
  const linkSection = (heading, kind, items) => (items.length ? section(heading, links(kind, items)) : '');

  function writePage({ file, title, description, appRoute, body, indexed = true }) {
    const root = '../'.repeat(file.split('/').length + 1);
    const url = (language) => `${SITE}read/${language}/${file.replace(/index\.html$/, '')}`;
    if (indexed) sitemap.push(url(code));
    files.set(
      `read/${code}/${file}`,
      `<!doctype html>
<html lang="${code === 'en' ? 'en-IN' : code}" data-theme="light" data-font-size="medium">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)} | My Rule Book</title>
<meta name="description" content="${esc(description)}" />
${indexed ? '' : '<meta name="robots" content="noindex" />\n'}<link rel="canonical" href="${url(code)}" />
${LANGUAGES.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${url(l.code)}" />`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${url('en')}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="My Rule Book" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${url(code)}" />
<meta property="og:image" content="${SITE}assets/icons/pwa-512x512.png" />
<meta name="twitter:card" content="summary" />
<meta name="theme-color" content="#15266F" />
<link rel="icon" href="${root}assets/icons/favicon.ico" sizes="48x48" />
<link rel="icon" type="image/svg+xml" href="${root}assets/icons/favicon.svg" sizes="any" />
<link rel="apple-touch-icon" href="${root}assets/icons/apple-touch-icon.png" />
<link rel="stylesheet" href="${root}css/fonts.css" />
<link rel="stylesheet" href="${root}css/themes.css" />
<link rel="stylesheet" href="${root}css/style.css" />
<script src="${root}read/page.js"></script>
</head>
<body>
<header class="page-bar">
<div class="container">
<a class="page-bar__brand" href="${root}#home"><img src="${root}assets/icons/favicon.svg" alt="" width="32" height="32" />My Rule Book</a>
<nav class="page-bar__languages" aria-label="${label('Choose a language')}">
${LANGUAGES.map(
  (l) =>
    `<a class="util-btn" lang="${l.code}" href="${root}read/${l.code}/${file.replace(/index\.html$/, '')}"${l.code === code ? ' aria-current="page"' : ''}>${l.name}</a>`
).join('\n')}
</nav>
</div>
</header>
<main class="container page-main">
${body}
<div class="rule-sheet__actions">
<a class="btn btn--primary" href="${root}#${appRoute}">${label(appRoute.startsWith('letter/') ? 'Fill in this letter in the app' : 'Open in the app')}</a>
${file === 'index.html' ? '' : `<a class="btn" href="../">${label('All rules, guides and letters')}</a>`}
</div>
<div class="editorial-note"><strong>${label('Legal Disclaimer:')}</strong> ${label('My Rule Book is an educational and legal-awareness platform. This summary does not constitute legal advice. Always verify current statutory text via official government publications or consult a qualified advocate.')}</div>
${code === 'en' ? '' : `<p class="letter-hint">${label('This is a translation, made to help you understand. If it differs from the English text, rely on the English and the official source.')}</p>\n`}</main>
</body>
</html>
`
    );
  }

  const header = (meta, item) => `<header class="rule-sheet__header">
<div class="meta-line">${meta}</div>
<h1 class="rule-sheet__title">${t(item.title)}</h1>
<p class="rule-sheet__summary">${t(item.shortSummary || item.summary)}</p>
</header>`;

  for (const rule of rules) {
    const act = legislations.find((l) => l.id === rule.legislationId);
    const verified = isVerified(rule);
    writePage({
      file: `rule/${rule.id}.html`,
      title: translate(rule.title),
      description: translate(rule.shortSummary),
      appRoute: `rule/${rule.id}`,
      indexed: verified,
      body: [
        verified
          ? ''
          : `<div class="verification-warning-box"><p class="verification-warning-box__title">${label(rule.verificationStatus)}</p><p>${label('This entry has not been checked line by line against the official text. Sections, penalties and dates may have changed. Confirm them with the official source linked on this page before you rely on it.')}</p></div>`,
        header(
          `<span class="class-label class-label--${getClassificationModifier(rule.classification)}">${label(rule.classification)}</span><span>${t(rule.jurisdiction)}</span>` +
            (verified ? `<span>${label('Verified')} ${date(rule.lastVerifiedDate)}</span>` : ''),
          rule
        ),
        section(
          'Legal Details',
          `<p><strong>${t(rule.applicableLegislation)}</strong>, ${t(rule.sectionNumber)}<br />
<a href="${safeExternalUrl(rule.officialSourceUrl)}" rel="noopener noreferrer">${t(act.officialSourceName)} ↗</a></p>`
        ),
        textSection('Detailed Explanation', rule.detailedExplanation),
        listSection('What You Should Do', rule.shouldDo),
        listSection('What You Should Not Do', rule.shouldNotDo),
        listSection('Rights & Legal Protections', rule.rightsAndProtections),
        textSection('Possible Legal Consequences & Penalties', rule.possibleConsequences),
        textSection('Practical Real-World Example', rule.practicalExample),
        linkSection('Guides that may help', 'guide', guides.filter((g) => g.relatedRuleIds.includes(rule.id))),
        linkSection('Letters you can use', 'letter', letters.filter((l) => l.relatedRuleIds.includes(rule.id))),
        linkSection('Related Rules', 'rule', rules.filter((r) => (rule.relatedRuleIds || []).includes(r.id))),
      ].filter(Boolean).join('\n'),
    });
  }

  const rulesFor = (item) => linkSection('Rules to read next', 'rule', rules.filter((r) => item.relatedRuleIds.includes(r.id)));

  for (const guide of guides) {
    writePage({
      file: `guide/${guide.id}.html`,
      title: translate(guide.title),
      description: translate(guide.summary),
      appRoute: `guide/${guide.id}`,
      body: [
        header(`<span class="kicker">${label('Step-by-step guide')}</span><span>${label('Last reviewed')} ${date(guide.lastReviewedDate)}</span>`, guide),
        `<div class="rule-sheet__actions">${guide.helplines
          .map((line) => `<a class="btn" href="tel:${line.number}"><strong>${line.number}</strong> <span>${t(line.name)}</span></a>`)
          .join('\n')}</div>`,
        section(
          'What to do now',
          `<ol class="guide-steps">${guide.steps
            .map(
              (step, i) =>
                `<li class="guide-step"><span class="guide-step__num" aria-hidden="true">${i + 1}</span><div><h3 class="guide-step__title">${t(step.title)}</h3><p>${t(step.detail)}</p></div></li>`
            )
            .join('\n')}</ol>`
        ),
        linkSection('Letters you can use', 'letter', letters.filter((l) => guide.letterIds.includes(l.id))),
        listSection('Papers to keep ready', guide.documents),
        listSection('Avoid', guide.avoid),
        textSection('Good to know', guide.goodToKnow),
        textSection('The law behind this guide', guide.legalBasis),
        rulesFor(guide),
      ].filter(Boolean).join('\n'),
    });
  }

  for (const letter of letters) {
    const sample = composeLetter(letter, {}, {
      translate,
      locale,
      date: '____________________',
      fillBlank: (field) => `[${translate(field.label)}]`,
    });
    writePage({
      file: `letter/${letter.id}.html`,
      title: `${translate(letter.title)}: ${translate('Letter format')}`,
      description: translate(letter.summary),
      appRoute: `letter/${letter.id}`,
      body: [
        header(`<span class="kicker">${label('Letter format')}</span><span>${label('Last reviewed')} ${date(letter.lastReviewedDate)}</span>`, letter),
        `<div class="letter-paper">${esc(sample)}</div>`,
        listSection('What to do with this letter', letter.nextSteps),
        linkSection('Step-by-step help for this problem', 'guide', guides.filter((g) => g.id === letter.guideId)),
        rulesFor(letter),
      ].filter(Boolean).join('\n'),
    });
  }

  const indexLinks = (kind, items) => links(kind, items).replaceAll('href="../', 'href="./');
  writePage({
    file: 'index.html',
    title: translate('All rules, guides and letters'),
    description: translate('Every rule, step-by-step guide and ready-made letter in My Rule Book, in plain language.'),
    appRoute: 'home',
    body: [
      header('', {
        title: 'All rules, guides and letters',
        summary: 'Every rule, step-by-step guide and ready-made letter in My Rule Book, in plain language.',
      }),
      section('What do I do now?', indexLinks('guide', guides)),
      section('Ready-made letters', indexLinks('letter', letters)),
      ...groups.map((group) => {
        const own = rules.filter((r) => r.categoryGroupIds[0] === group.id);
        return own.length ? section(group.name, indexLinks('rule', own)) : '';
      }),
    ].filter(Boolean).join('\n'),
  });
}

LANGUAGES.forEach(buildLanguage);
files.set(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[SITE, ...sitemap].map((url) => `<url><loc>${url}</loc></url>`).join('\n')}
</urlset>
`
);

/* Only generated .html files are compared or removed, never read/page.js */
const existing = fs.existsSync(path.join(ROOT, 'read'))
  ? fs
      .readdirSync(path.join(ROOT, 'read'), { recursive: true })
      .map((file) => `read/${file.split(path.sep).join('/')}`)
      .filter((file) => file.endsWith('.html'))
  : [];
const extra = existing.filter((file) => !files.has(file));
const changed = [...files].filter(([file, content]) => {
  const target = path.join(ROOT, file);
  return !fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content;
});

if (process.argv.includes('--check')) {
  const stale = [...extra, ...changed.map(([file]) => file)];
  if (stale.length) {
    console.error(`${stale.length} pages are out of date, such as ${stale[0]}. Run: npm run pages`);
    process.exitCode = 1;
  } else {
    console.log(`${files.size - 1} pages are up to date`);
  }
} else {
  extra.forEach((file) => fs.rmSync(path.join(ROOT, file)));
  for (const [file, content] of changed) {
    const target = path.join(ROOT, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  console.log(`${files.size - 1} pages: ${changed.length} written, ${extra.length} removed`);
}
