/**
 * Everyday questions must lead to the right rule or guide (run: npm test).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { composeLetter } from '../js/letters.js';
import { findGuides, findLetters, searchRules } from '../js/search.js';

const load = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const state = {
  categories: load('categories'),
  rules: load('rules').rules,
  guides: load('guides').guides,
  letters: load('letters').letters,
  searchWords: load('search-words'),
};

const guideFor = {
  'police took my bike': 'traffic-stop',
  chalan: 'traffic-stop',
  'पोलिसांनी माझी गाडी नेली': 'traffic-stop',
  'someone hit my car and ran away': 'road-accident',
  'lost money upi scam': 'online-fraud',
  'landlord not returning deposit': 'deposit-dispute',
  'landlord not returing depositt': 'deposit-dispute',
  'मकान मालिक डिपॉजिट नहीं लौटा रहा': 'deposit-dispute',
  'police arrested my brother': 'arrest',
  'salary not paid': 'unpaid-salary',
  'पगार मिळाला नाही': 'unpaid-salary',
  'police refusing to register fir': 'fir-refused',
  'पुलिस FIR दर्ज नहीं कर रही': 'fir-refused',
  'husband beating me': 'home-violence',
};
for (const [query, id] of Object.entries(guideFor)) {
  test(`"${query}" suggests the ${id} guide`, () => {
    assert.equal(findGuides(state, query)[0]?.id, id);
  });
}

for (const [query, id] of Object.entries({
  'rti application format': 'rti-application',
  'deposit return letter': 'deposit-refund',
  'defective product complaint': 'consumer-complaint',
})) {
  test(`"${query}" suggests the ${id} letter`, () => {
    assert.equal(findLetters(state, query)[0]?.id, id);
  });
}

test('a letter fills in values, marks blanks and drops empty optional lines', () => {
  const letter = state.letters.find((l) => l.id === 'deposit-refund');
  const options = { translate: (text) => text, locale: 'en-IN', date: '1 January 2027', fillBlank: (f) => (f.optional ? null : '____') };
  const text = composeLetter(letter, { amount: '1,50000', paidDate: '2026-04-05', name: '$& {amount}' }, options);
  assert.match(text, /deposit of ₹1,50,000 on 5 April 2026/);
  assert.match(text, /\$& \{amount\}/);
  assert.match(text, /rented ____ from you/);
  assert.doesNotMatch(text, /Bank details|Phone:|undefined|null/);
});

/* The expected rule must be among the first three */
const ruleFor = {
  kiraya: 'MRB-MH-RENT-55',
  helmat: 'MRB-MV-129',
  'my boss did not pay my salary': 'MRB-WAGE-005',
  'पगार मिळाला नाही': 'MRB-WAGE-005',
  'husband beating me': 'MRB-DV-012',
  dahej: 'MRB-DOWRY-003',
  'neighbour playing loud music at night': 'MRB-NOISE-005',
  'bribe rishwat': 'MRB-PCA-007',
  'police not taking complaint': 'MRB-BNSS-173-4',
  'Section 185': 'MRB-MV-185',
  'drnk driving': 'MRB-MV-185',
};
for (const [query, id] of Object.entries(ruleFor)) {
  test(`"${query}" finds ${id}`, () => {
    const found = searchRules(state, { query }).rules.slice(0, 3).map((rule) => rule.id);
    assert.ok(found.includes(id), `found ${found.join(', ') || 'nothing'}`);
  });
}

test('an empty search returns every rule', () => {
  assert.equal(searchRules(state, {}).rules.length, state.rules.length);
});

test('nonsense returns nothing instead of a guess', () => {
  assert.deepEqual(searchRules(state, { query: 'qwertyzxcv' }).rules, []);
  assert.deepEqual(findGuides(state, 'qwertyzxcv'), []);
});

test('rules that miss a word are labelled as the closest ones', () => {
  assert.equal(searchRules(state, { query: 'helmet xyzzyq' }).closest, true);
  assert.equal(searchRules(state, { query: 'helmet' }).closest, false);
});
