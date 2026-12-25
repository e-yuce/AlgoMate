# AlgoMate 2.0

[![CI](https://github.com/e-yuce/AlgoMate/actions/workflows/ci.yml/badge.svg?branch=v2)](https://github.com/e-yuce/AlgoMate/actions/workflows/ci.yml)

AlgoMate helps Instagram creators decide what to post next, using their own post data. It compares past posts, recommends a format with the evidence behind it, turns the recommendation into an editable draft, and tracks how the published post performed.

It runs entirely in the browser. No Instagram login, API key or database is needed.

## Features

- **Today's Plan:** pick a goal (saves, comments or shares) and the time you have, and get one recommendation with its source posts, excluded rows and limitations.
- **Draft Studio:** generate a hook, outline, caption, call to action and hashtags in English or Turkish, then edit, copy and save them. Drafts come from offline templates, not an AI model.
- **Experiments:** freeze a reference group before publishing, then compare the new post against it.
- **Data & Posts:** import a CSV with column mapping and row validation, or log posts by hand. Edit or delete saved posts in the library.
- **Settings:** set the time zone, default language and tone, back up or restore all data as one JSON file, and reset or delete local data.

A labeled demo account is included, and it is kept separate from imported data.

## Getting started

Requires npm and Node.js 22.22.2+, 24.15+ or 26+.

```bash
npm ci
npm run dev
```

Open the address shown in the terminal, usually `http://localhost:5173`.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run typecheck` | Check TypeScript types |
| `npm run test:run` | Run the tests once |
| `npm run build` | Create a production build in `dist/` |

GitHub Actions runs the type check, tests and build on every push and pull request.

## CSV format

Download a template from **Data & Posts**. Comma, semicolon and tab separators are supported.

| | Columns |
|---|---|
| Required | `account_id`, `post_id`, `published_at`, `format`, `reach` |
| Optional | `measurement_window_hours`, `topic`, `saves`, `comments`, `shares`, `title`, `caption`, `likes`, `views`, `follows`, `timezone` |

Include the column for the goal you want to compare. Empty metrics are treated as missing, not as zero.

## How recommendations work

- Each post gets a goal rate: `100 × goal count / reach`.
- Formats are compared by their median rate, within the same account.
- Differences are shown in percentage points.
- A format needs at least 3 valid posts to support a comparison. Results are exploratory and do not prove cause and effect.

## Project structure

```text
src/domain/       Types and CSV parsing
src/analytics/    Rates, comparisons, recommendations, experiments
src/generation/   Draft templates and optional LLM gateway client
src/storage/      IndexedDB persistence, backup files and demo data
src/features/     Application screens
src/app/          App root and shared UI components
src/__tests__/    Automated tests
```

## Current limitations

- Data is stored only in the current browser. Clearing site data deletes it, so download a backup from **Settings** regularly. Backup files are not encrypted.
- There is no sync between devices. Restoring a backup replaces the data in that browser instead of merging it.
- There is no Instagram API connection. Posts are added by CSV or by hand.
- The LLM gateway has client code only. No server is included.

## Credits

See [ATTRIBUTIONS.md](ATTRIBUTIONS.md).
