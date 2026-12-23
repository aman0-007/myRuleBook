/**
 * check-data.mjs — Integrity checks for data/*.json (run: npm run check:data).
 * Catches broken links between datasets, unknown roles and invalid values.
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

for (const role of roles) {
  if (!usedRoles.has(role)) warnings.push(`role "${role}" has no rules`);
}
if (unverified) warnings.push(`${unverified} of ${rules.length} rules have never been verified against the official text`);
if (stale) warnings.push(`${stale} of ${rules.length} rules were last verified over a year ago`);

warnings.forEach((w) => console.warn(`warning: ${w}`));
errors.forEach((e) => console.error(`error: ${e}`));
console.log(`${rules.length} rules checked: ${errors.length} errors, ${warnings.length} warnings`);
process.exitCode = errors.length ? 1 : 0;
