# My Rule Book

An offline-capable web app that explains Indian and Maharashtra law in plain language. It is an educational reference, not legal advice.

## Run it

Requires Node.js 22.12 or later.

```sh
npm install
npm run dev         # http://localhost:3000
npm run build       # production files in dist/
npm run preview     # serve the production build
npm run check:data  # check data/*.json for broken links and invalid values
npm run lint        # type-check
npm test            # check that everyday questions find the right rule or guide
npm run pages       # rebuild read/ and sitemap.xml after changing anything in data/
npm run review:due  # list rules and guides due for a fresh legal check
```

## Layout

| Path | Contents |
|---|---|
| `data/` | All content: rules, legislation, updates, articles, categories |
| `data/guides.json` | The step-by-step “What do I do now?” guides |
| `data/letters.json` | The ready-made letters: form fields, and text with `{blanks}` named after them |
| `data/search-words.json` | Everyday words for search: `typed` lists what people type, `means` the words the rules use, `ignore` the words to skip |
| `data/i18n/` | Hindi and Marathi translations, keyed by the English text |
| `js/` | Plain JavaScript modules, one per screen; `app.js` starts the app |
| `read/` | A plain page for every rule, guide and letter in each language, for search engines and link previews. Generated, so do not edit |
| `css/` | Theme colours, main styles, responsive rules |
| `service-worker.js` | Offline caching |
| `vite.config.ts` | Build, including the generated list of files to cache offline |

## Editing legal content

1. Edit the JSON in `data/`. Every rule needs a `legislationId` that exists in `legislation.json`.
2. Set `verificationStatus` to `Verified`, and update `lastVerifiedDate`, only after checking the official text. Otherwise use `Verification Required – Do Not Treat as Confirmed Legal Information`, with `lastVerifiedDate` set to `null` if the entry has never been checked.
3. Update the translations in `data/i18n/hi.json` and `mr.json`. Each entry maps the exact English text to its translation, so a changed English text needs a new entry. Until it has one, readers see the English.
4. Run `npm run check:data`. It lists missing translations and rejects any whose numbers differ from the English.
5. Run `npm run pages` and commit the changed files in `read/`. The automatic checks fail if they are out of date.

## Automatic checks

- `.github/workflows/checks.yml` runs the data checks, type-check, tests and build on every push and pull request.
- `.github/workflows/monthly-review.yml` opens or updates a GitHub issue on the 1st of each month, listing unverified rules, rules last checked 11 or more months ago and guides reviewed 5 or more months ago. GitHub runs it only from the default branch, and pauses it after 60 days without repository activity.
- “Report a mistake” on each rule and guide opens a pre-filled GitHub issue. `js/report.js` has a setting for receiving reports by email instead.

Reading time is worked out from the rule text, so it needs no field in the JSON.
