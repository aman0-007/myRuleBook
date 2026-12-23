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
```

## Layout

| Path | Contents |
|---|---|
| `data/` | All content: rules, legislation, updates, articles, categories |
| `data/guides.json` | The step-by-step “What do I do now?” guides |
| `data/search-words.json` | Everyday words for search: `typed` lists what people type, `means` the words the rules use, `ignore` the words to skip |
| `data/i18n/` | Hindi and Marathi translations, keyed by the English text |
| `js/` | Plain JavaScript modules, one per screen; `app.js` starts the app |
| `css/` | Theme colours, main styles, responsive rules |
| `service-worker.js` | Offline caching |
| `vite.config.ts` | Build, including the generated list of files to cache offline |

## Editing legal content

1. Edit the JSON in `data/`. Every rule needs a `legislationId` that exists in `legislation.json`.
2. Set `verificationStatus` to `Verified`, and update `lastVerifiedDate`, only after checking the official text. Otherwise use `Verification Required – Do Not Treat as Confirmed Legal Information`, with `lastVerifiedDate` set to `null` if the entry has never been checked.
3. Update the translations in `data/i18n/hi.json` and `mr.json`. Each entry maps the exact English text to its translation, so a changed English text needs a new entry. Until it has one, readers see the English.
4. Run `npm run check:data`. It lists missing translations and rejects any whose numbers differ from the English.

Reading time is worked out from the rule text, so it needs no field in the JSON.
