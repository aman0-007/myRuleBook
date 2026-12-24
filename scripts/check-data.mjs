/**
 * check-data.mjs — Integrity checks for data/*.json (run: npm run check:data).
 * Catches broken links between datasets, unknown roles, invalid values, and
 * Hindi or Marathi translations that are missing or show different numbers.
 */
import fs from 'node:fs';

const load = (name) =>
  JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));

const { groups } = load('categories');
const { legislations } = load('legislation');
const { rules } = load('rules');
const { updates } = load('updates');
const { articles } = load('articles');

const CLASSIFICATIONS = [
  'Legal Obligation',
  'Legal Prohibition',
  'Legal Right',
  'Legal Consequence',
  'Good Practice',
];
const STATUSES = [
  'Verified',
  'Verification Required – Do Not Treat as Confirmed Legal Information',
];

const errors = [];
const warnings = [];

const idSet = (label, items) => {
  const ids = new Set();
  for (const { id } of items) {
    if (!id) errors.push(`${label}: entry without an id`);
    else if (ids.has(id)) errors.push(`${label}: duplicate id ${id}`);
    ids.add(id);
  }
  return ids;
};

const ruleIds = idSet('rules', rules);
const legislationIds = idSet('legislation', legislations);
const groupIds = idSet('categories', groups);
idSet('updates', updates);
idSet('articles', articles);

const roles = new Set(groups.flatMap((g) => g.occupations.map((o) => o.name)));
const usedRoles = new Set(rules.flatMap((r) => r.applicableCategories));

for (const item of [...rules, ...updates, ...articles]) {
  for (const id of item.relatedRuleIds || []) {
    if (!ruleIds.has(id)) errors.push(`${item.id}: unknown related rule ${id}`);
  }
}

for (const item of [...rules, ...updates]) {
  if (!legislationIds.has(item.legislationId)) {
    errors.push(`${item.id}: unknown legislation ${item.legislationId}`);
  }
  if (!STATUSES.includes(item.verificationStatus)) {
    errors.push(`${item.id}: unknown verificationStatus "${item.verificationStatus}"`);
  }
}

for (const item of [...rules, ...updates, ...legislations]) {
  if (!/^https:\/\//.test(item.officialSourceUrl || '')) {
    errors.push(`${item.id}: officialSourceUrl must be an https link`);
  }
}

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
let stale = 0;
let unverified = 0;
for (const rule of rules) {
  if (!CLASSIFICATIONS.includes(rule.classification)) {
    errors.push(`${rule.id}: unknown classification "${rule.classification}"`);
  }
  for (const id of rule.categoryGroupIds) {
    if (!groupIds.has(id)) errors.push(`${rule.id}: unknown category group ${id}`);
  }
  for (const role of rule.applicableCategories) {
    if (!roles.has(role)) errors.push(`${rule.id}: unknown role "${role}"`);
  }
  if (!rule.applicableCategories.length) errors.push(`${rule.id}: no roles`);
  // null means "never verified", which is only allowed on entries that say so
  if (rule.lastVerifiedDate === null && rule.verificationStatus !== 'Verified') {
    unverified += 1;
    continue;
  }
  const verified = Date.parse(rule.lastVerifiedDate);
  if (Number.isNaN(verified)) errors.push(`${rule.id}: invalid lastVerifiedDate`);
  else if (Date.now() - verified > YEAR_MS) stale += 1;
}

for (const article of articles) {
  if (article.imageUrl && !fs.existsSync(new URL(`../${article.imageUrl}`, import.meta.url))) {
    errors.push(`${article.id}: missing image ${article.imageUrl}`);
  }
}

/* Guides and everyday search words */
const guides = load('guides').guides;
const phoneNumber = /^\d{3,5}$/;
for (const guide of guides) {
  const where = `guides/${guide.id}`;
  for (const field of ['title', 'summary', 'legalBasis', 'searchWords']) {
    if (!guide[field]) errors.push(`${where}: "${field}" is empty`);
  }
  if (!guide.steps.length || guide.steps.some((s) => !s.title || !s.detail)) {
    errors.push(`${where}: every step needs a title and a detail`);
  }
  for (const line of guide.helplines) {
    if (!phoneNumber.test(line.number)) errors.push(`${where}: helpline "${line.number}" is not a short number`);
  }
  for (const id of guide.relatedRuleIds) {
    if (!rules.some((r) => r.id === id)) errors.push(`${where}: unknown rule "${id}"`);
  }
  if (Number.isNaN(Date.parse(guide.lastReviewedDate))) errors.push(`${where}: lastReviewedDate is not a date`);
}

/* Ready-made letters: every {blank} needs a form field, and every field a use */
const { letters } = load('letters');
const SENDER_BLANKS = ['name', 'address', 'phone'];
idSet('letters', letters);
idSet('guides', guides);
for (const letter of letters) {
  const where = `letters/${letter.id}`;
  for (const field of ['title', 'summary', 'subject', 'searchWords']) {
    if (!letter[field]) errors.push(`${where}: "${field}" is empty`);
  }
  const blanks = new Set([...letter.to, letter.subject, ...letter.body].join(' ').match(/(?<=\{)\w+(?=\})/g));
  const fieldIds = letter.fields.map((f) => f.id);
  for (const id of blanks) if (!fieldIds.includes(id)) errors.push(`${where}: no form field for {${id}}`);
  for (const field of letter.fields) {
    if (!blanks.has(field.id)) errors.push(`${where}: field "${field.id}" is not used`);
    if (SENDER_BLANKS.includes(field.id)) errors.push(`${where}: field id "${field.id}" is reserved`);
    if (field.type === 'select' && !field.options?.length) errors.push(`${where}: field "${field.id}" has no options`);
  }
  for (const id of letter.relatedRuleIds) if (!ruleIds.has(id)) errors.push(`${where}: unknown rule "${id}"`);
  if (letter.guideId && !guides.some((g) => g.id === letter.guideId)) errors.push(`${where}: unknown guide "${letter.guideId}"`);
  if (Number.isNaN(Date.parse(letter.lastReviewedDate))) errors.push(`${where}: lastReviewedDate is not a date`);
}
for (const guide of guides) {
  for (const id of guide.letterIds) {
    if (!letters.some((l) => l.id === id)) errors.push(`guides/${guide.id}: unknown letter "${id}"`);
  }
}

const searchWords = load('search-words');
for (const [i, group] of searchWords.groups.entries()) {
  if (!group.typed?.length || !group.means?.length) {
    errors.push(`search-words: group ${i + 1} needs both "typed" and "means"`);
  }
}

/* Translations. A text without one shows in English, so that is a warning.
   A translation with other numbers would state a wrong fine, term or section. */
const TEXT_FIELDS = {
  rules: [
    'title', 'applicablePersons', 'shortSummary', 'detailedExplanation', 'shouldDo', 'shouldNotDo',
    'rightsAndProtections', 'possibleConsequences', 'practicalExample', 'supersededProvision',
    'applicableLegislation', 'sectionNumber', 'relevantProvision', 'jurisdiction', 'keywords',
  ],
  legislation: ['shortTitle', 'summary', 'replaces', 'status', 'officialSourceName', 'jurisdiction', 'actNumber'],
  updates: ['title', 'type', 'summary', 'applicableLegislation', 'notificationRef', 'jurisdiction'],
  articles: ['title', 'kicker', 'deck', 'author', 'jurisdiction', 'imageCaption', 'body'],
};
const collect = (items, fields) => items.flatMap((item) => fields.flatMap((f) => item[f] || []));
const texts = new Set([
  ...collect(rules, TEXT_FIELDS.rules),
  ...rules.flatMap((r) => r.glossary.flatMap((g) => [g.term, g.definition])),
  ...collect(legislations, TEXT_FIELDS.legislation),
  ...collect(updates, TEXT_FIELDS.updates),
  ...collect(articles, TEXT_FIELDS.articles),
  ...collect(guides, ['title', 'summary', 'documents', 'avoid', 'goodToKnow', 'legalBasis']),
  ...guides.flatMap((g) => [
    ...g.steps.flatMap((s) => [s.title, s.detail]),
    ...g.helplines.map((line) => line.name),
    ...g.officialLinks.map((link) => link.name),
  ]),
  ...collect(letters, ['title', 'summary', 'to', 'subject', 'body', 'enclosures', 'nextSteps']),
  ...letters.flatMap((l) => l.fields.flatMap((f) => [f.label, ...(f.options || [])])),
  ...groups.flatMap((g) => [g.name, g.summary, ...g.occupations.map((o) => o.name)]),
].map((text) => text.replace(/\s+/g, ' ').trim()).filter((text) => /[A-Za-z]/.test(text.replace(/\{\w+\}/g, ''))));

const blanksIn = (text) => (text.match(/\{\w+\}/g) || []).sort().join(' ');
const numbersIn = (text) => (text.replace(/,/g, '').match(/\d+|#/g) || []).sort().join(' ');

for (const code of ['hi', 'mr']) {
  const { strings } = load(`i18n/${code}`);
  for (const [english, translation] of Object.entries(strings)) {
    if (numbersIn(english) !== numbersIn(translation)) {
      errors.push(`i18n/${code}: numbers differ for "${english.slice(0, 80)}"`);
    }
    if (blanksIn(english) !== blanksIn(translation)) {
      errors.push(`i18n/${code}: {blanks} differ for "${english.slice(0, 80)}"`);
    }
  }
  const missing = [...texts].filter((text) => !Object.hasOwn(strings, text));
  if (missing.length) {
    warnings.push(`i18n/${code}: ${missing.length} texts are not translated, such as "${missing[0].slice(0, 80)}"`);
  }
}

for (const role of roles) {
  if (!usedRoles.has(role)) warnings.push(`role "${role}" has no rules`);
}
if (unverified) warnings.push(`${unverified} of ${rules.length} rules have never been verified against the official text`);
if (stale) warnings.push(`${stale} of ${rules.length} rules were last verified over a year ago`);

warnings.forEach((w) => console.warn(`warning: ${w}`));
errors.forEach((e) => console.error(`error: ${e}`));
console.log(`${rules.length} rules checked: ${errors.length} errors, ${warnings.length} warnings`);
process.exitCode = errors.length ? 1 : 0;
