<div align="center">

<img src="assets/icons/icon.svg" alt="" width="96" height="96" />

# My Rule Book

**Indian and Maharashtra law, explained in plain language.**<br />
English · हिन्दी · मराठी

[![Checks](https://github.com/aman0-007/myRuleBook/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/aman0-007/myRuleBook/actions/workflows/checks.yml)
[![Live site](https://img.shields.io/website?url=https%3A%2F%2Faman0-007.github.io%2FmyRuleBook%2F&label=live%20site)](https://aman0-007.github.io/myRuleBook/)
[![License: MIT](https://img.shields.io/badge/license-MIT-1F3699)](LICENSE)
[![Last commit](https://img.shields.io/github/last-commit/aman0-007/myRuleBook)](https://github.com/aman0-007/myRuleBook/commits/main)
[![Open issues](https://img.shields.io/github/issues/aman0-007/myRuleBook)](https://github.com/aman0-007/myRuleBook/issues)
<br />
![JavaScript](https://img.shields.io/badge/JavaScript-no%20framework-F7DF1E?logo=javascript&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-works%20offline-5A0FC8?logo=pwa&logoColor=white)
![Languages](https://img.shields.io/badge/languages-3-F6B026)

### [Open the app](https://aman0-007.github.io/myRuleBook/)

<img src="docs/screenshots/desktop.png" alt="Home page with a search box titled Find the law that applies to you" width="820" />

</div>

> [!IMPORTANT]
> My Rule Book is for legal awareness. It is not legal advice. Check the official text or ask a lawyer about your own case. For free legal aid in India, call **15100**. In an emergency, call **112**.

## What it does

- **Explains the law:** 155 everyday rules from 90 Indian and Maharashtra laws, with what to do, what to avoid, the penalties and an example. Each rule links to an official source.
- **Tells you what to do now:** step-by-step guides for 8 situations, such as a road accident, an arrest, online fraud or unpaid salary.
- **Writes the letter:** fill in a short form for a deposit refund, unpaid salary, a refused FIR, an RTI application or a consumer complaint. Then print, copy or send it. The app does not upload what you type.
- **Understands everyday words:** search for “police took my bike” or “पगार मिळाला नाही”, spelling mistakes included.
- **Speaks three languages:** the whole app in English, Hindi and Marathi.
- **Works offline:** install it on a phone or computer and read it without a connection.
- **Shows what has been checked:** each rule carries the date it was last verified, and rules that are not confirmed say so.

## Screenshots

| Home | Guide | Letter | Hindi | Dark mode |
|:---:|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/home.png" alt="Home page on a phone" width="170" /> | <img src="docs/screenshots/guide.png" alt="Road accident guide with emergency numbers and numbered steps" width="170" /> | <img src="docs/screenshots/letter.png" alt="A finished letter asking for a deposit back" width="170" /> | <img src="docs/screenshots/hindi.png" alt="The helmet rule in Hindi" width="170" /> | <img src="docs/screenshots/dark.png" alt="Search in dark mode" width="170" /> |

## Run it on your computer

You need [Node.js](https://nodejs.org/) 22.12 or later.

```sh
git clone https://github.com/aman0-007/myRuleBook.git
cd myRuleBook
npm install
npm run dev         # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run build` | Makes the production files in `dist/` |
| `npm run preview` | Serves the production build |
| `npm run check:data` | Checks `data/` for broken links, invalid values and translation mistakes |
| `npm run pages` | Rebuilds `read/` and `sitemap.xml` after a change in `data/` |
| `npm run lint` | Checks types |
| `npm test` | Checks that everyday questions find the right rule, guide or letter |
| `npm run review:due` | Lists the entries due for a fresh legal check |

## Project layout

| Path | Contents |
|---|---|
| `data/` | All content: rules, laws, updates, articles and categories |
| `data/guides.json` | The step-by-step “What do I do now?” guides |
| `data/letters.json` | The ready-made letters: form fields, and text with `{blanks}` named after them |
| `data/search-words.json` | Everyday words for search: `typed` lists what people type, `means` the words the rules use, `ignore` the words to skip |
| `data/i18n/` | Hindi and Marathi translations, keyed by the English text |
| `js/` | Plain JavaScript modules; `app.js` starts the app |
| `css/` | Theme colours, main styles, responsive rules and fonts |
| `read/` | A plain page for every rule, guide and letter in each language, for search engines and link previews. Generated, so do not edit |
| `scripts/` | The data checks, page generator and review list |
| `service-worker.js` | Offline caching |

## How it stays up to date

- [`checks.yml`](.github/workflows/checks.yml) checks the data, pages, types, search and build on every push and pull request.
- [`monthly-review.yml`](.github/workflows/monthly-review.yml) opens or updates an issue on the 1st of each month. It lists unverified rules, rules last checked 11 or more months ago, and guides and letters reviewed 5 or more months ago. GitHub pauses it after 60 days without repository activity.
- Every rule, guide and letter in the app has a “Report a mistake” button, which opens a GitHub issue. `js/report.js` has a setting for receiving reports by email instead.

## Contributing

Corrections, translations and code are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), or [report a mistake in the law](https://github.com/aman0-007/myRuleBook/issues/new?template=legal-correction.yml).

## License

Released under the [MIT License](LICENSE). The bundled fonts have their own licences, in `css/fonts/`.
