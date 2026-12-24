# Contributing

Corrections to the law, better translations and code fixes are all welcome.

## Report a mistake in the law

Open a [legal correction](https://github.com/aman0-007/myRuleBook/issues/new?template=legal-correction.yml) and include a link to the official text. Issues are public, so leave out personal details about your own case.

## Change the content

All content is in `data/`, and `js/` only displays it.

1. Edit the JSON in `data/`. Every rule needs a `legislationId` that exists in `legislation.json`.
2. Set `verificationStatus` to `Verified`, and update `lastVerifiedDate`, only after checking the official text. Otherwise use `Verification Required – Do Not Treat as Confirmed Legal Information`, with `lastVerifiedDate` set to `null` if the entry has never been checked.
3. Update the translations in `data/i18n/hi.json` and `mr.json`. Each entry maps the exact English text to its translation, so a changed English text needs a new entry. Until it has one, readers see the English.
4. Run `npm run check:data`. It lists missing translations and rejects any whose numbers differ from the English.
5. Run `npm run pages` and commit the changed files in `read/`. The automatic checks fail if they are out of date.

Write short, plain sentences that someone without legal training can follow. Reading time is worked out from the rule text, so it needs no field in the JSON.

## Change the code

```sh
npm install
npm run dev
```

The app uses plain JavaScript modules with no framework. The live site serves the files in this repository directly, so the app must work without a build step. When you add or rename a file the app loads, update the lists in `service-worker.js` and raise its `CACHE_VERSION`.

Before you open a pull request, run:

```sh
npm run check:data && npm run pages:check && npm run lint && npm test && npm run build
```

By contributing, you agree that your work is shared under the [MIT License](LICENSE).
