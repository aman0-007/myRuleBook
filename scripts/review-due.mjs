/**
 * review-due.mjs — Lists the entries whose legal content should be checked again
 * (run: npm run review:due). Prints Markdown, which the monthly GitHub workflow
 * posts as an issue. Prints nothing when no entry is due.
 */
import fs from 'node:fs';

const RULE_MONTHS = 12;
const GUIDE_MONTHS = 6;

const load = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));

/* An entry is due once its review date falls within the next month */
function getCutoff(months) {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() - months + 1);
  return date.toISOString().slice(0, 10);
}

const { rules } = load('rules');
const { guides } = load('guides');
const { letters } = load('letters');

const unverified = rules.filter((r) => r.verificationStatus !== 'Verified');
const oldRules = rules
  .filter((r) => r.verificationStatus === 'Verified' && r.lastVerifiedDate <= getCutoff(RULE_MONTHS))
  .sort((a, b) => a.lastVerifiedDate.localeCompare(b.lastVerifiedDate));
const isOld = (item) => item.lastReviewedDate <= getCutoff(GUIDE_MONTHS);
const describeReviewed = (item) => `- [ ] **${item.id}** ${item.title}. Last reviewed: ${item.lastReviewedDate}`;

const describeRule = (r) =>
  `- [ ] **${r.id}** ${r.title} (${r.applicableLegislation}, ${r.sectionNumber}). ` +
  `Last checked: ${r.lastVerifiedDate || 'never'}. [Official source](${r.officialSourceUrl})`;

const sections = [
  ['Not verified yet', unverified.map(describeRule)],
  [`Verified more than ${RULE_MONTHS - 1} months ago`, oldRules.map(describeRule)],
  [`Guides reviewed more than ${GUIDE_MONTHS - 1} months ago`, guides.filter(isOld).map(describeReviewed)],
  [`Letters reviewed more than ${GUIDE_MONTHS - 1} months ago`, letters.filter(isOld).map(describeReviewed)],
].filter(([, items]) => items.length > 0);

if (sections.length > 0) {
  console.log(
    [
      'Check each entry against the official text. Then update `lastVerifiedDate` (rules) or `lastReviewedDate` (guides and letters) in `data/`, and run `npm run check:data` and `npm run pages`.',
      ...sections.map(([heading, items]) => `## ${heading} (${items.length})\n\n${items.join('\n')}`),
    ].join('\n\n')
  );
}
