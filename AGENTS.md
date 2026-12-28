# Agent Instructions

## Collaboration & Execution Rules

- **Chat Language:** Always respond in German (explanations, plans, summaries, and questions).
- **Green-to-Green Testing:** After every code or test change, run `npm run test:unit` and `npm run test:e2e` yourself in the terminal (do not merely suggest it) and report the actual result. Use `npm run test:smart` for fast intermediate feedback loops. If a test fails, fix the cause and rerun until the full suite is green.
- **Git & Destructive Actions:** Never run `git commit`, `git push`, or destructive git/database commands without explicit user approval.
- **Pre-Completion Check:** Before finishing a task, summarize your changes and inspect `git status` and `git diff` to confirm no secrets, local configs, or test artifacts are modified or untracked.

## Coding & Language Guidelines

- **English (Engineering & Code):** Write all source code, identifiers, code comments, unit/E2E test descriptions (`describe`/`it`/`test`) and test comments, developer CLI scripts/outputs (`scripts/`), `README.md`, and git commit messages in English.
- **German (End-User UI & Project Docs):** Keep visible end-user UI copy (`index.html`, UI toasts/labels, user-facing API validation messages) in German until a dedicated i18n layer is introduced. E2E assertions checking visible UI strings continue to match the active UI language. Project documentation in `docs/*.md` remains in German.
- **Formatting:** Use 2-space indentation and semicolons for JavaScript/CSS/HTML, and 4-space indentation for PHP. Avoid introducing external dependencies or build steps unless explicitly requested.

## Project Context

- Read `README.md` and `docs/architecture.md` before broader architectural changes.
- Self-hosted sprint intensity calculator PWA (`intensity-calc`): native HTML/CSS/JavaScript ES modules (no bundler/framework), PHP JSON endpoints (`api/`), and MariaDB (`sql/schema.sql`).
- Local Docker stack: `docker compose up -d` (App: `http://localhost:8082`, phpMyAdmin: `http://localhost:8083`).
- Production target: IONOS webspace at `/apps/intensity-calc` via GitHub Actions SFTP deploy.

## Architecture & Security Conventions

- **Frontend:** Keep `js/main.js` as orchestrator, reuse `apiRequest()` in `js/api.js` (preserving `credentials: 'same-origin'`), keep all sprint intensity calculations (24 distances TS/HS/fl., `v avg`, zones I1–I5) strictly client-side in `js/calc.js`, and escape untrusted DOM output with `escapeHtml()`. Do not cache API or non-GET requests in `sw.js`.
- **Backend & DB:** Keep JSON headers and shared auth guards from `api/session.php`. Always enforce roles server-side (`athlete` = read all + manage own linked profile & target times, `coach` = manage all athletes & target times, `admin` = full access + user management). Use PDO prepared statements only.
- **Privacy & Secrets:** Never read, print, log, or commit `.env.test.local`, `api/config.php`, SQL dumps, passwords, or hashes. Never commit files in `export/`.
- **Tests:** Keep fast logic tests in `tests/unit/*.test.mjs` (`node --test`) and Playwright specs in `tests/e2e/*.spec.mjs`. Always clean up created/modified test data in `try / finally`, fail on browser console/page errors, and cover role boundaries (`athlete`/`coach`/`admin`) when permissions change.