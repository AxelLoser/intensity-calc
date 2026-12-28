# intensity-calc

A self-hosted **Sprint Intensity Calculator** Progressive Web App (PWA) for track & field coaches and athletes.

Enter up to four target competition times (`60m`, `100m`, `200m`, `400m`) per athlete and competition period to calculate training target times across block starts (`TS`), flying sprints (`fl.`), and standing starts (`HS`), including average target velocity (`v avg`) and five intensity zones (`I1`–`I5`, fast / mid / slow) — complete with a single-page A4 print layout.

## Features

- **Client-Side Sprint Intensity Calculation (`js/calc.js`)**: Instant calculation of 24 training distances (`30m`–`60m TS`, `30-60m`/`40-70m fl.`, `30m`–`600m HS`), `v avg (m/s)`, and intensity zones `I1`–`I5` (`100%` down to `50%`).
- **Athletes & Period History**: Manage athletes, training groups, and historical target times per competition period in MariaDB.
- **Role-Based Access Control (RBAC)**:
  - `athlete`: Read all athletes & tables; create/edit own linked athlete profile and manage own target times.
  - `coach`: Manage all athletes and target times.
  - `admin`: Full access including user management.
- **Single-Page Print View**: Dedicated `@media print` stylesheet formatting the complete intensity sheet cleanly onto one A4 landscape page.
- **Zero-Dependency PWA**: Native HTML5, CSS3, and JavaScript ES modules (no build step or frontend framework), PHP 8.2 JSON API, and MariaDB.

## Tech Stack

- **Frontend**: Native HTML, CSS, JavaScript ES Modules, Service Worker (`sw.js`), Web App Manifest (`manifest.json`)
- **Backend**: PHP 8.2 JSON API (`api/`) with PDO prepared statements and cookie-based sessions (`INTENSITY_SESS`)
- **Database**: MariaDB 10.11 (`sql/schema.sql`)
- **Testing**: Node.js built-in test runner (`node --test`) for unit tests + Playwright for end-to-end tests

## Project Structure

```text
intensity-calc/
├── api/                 # PHP JSON endpoints (auth, users, athletes & target times)
├── css/                 # Stylesheets including @media print layout
├── docs/                # Project documentation (German)
│   └── architecture.md  # Architecture, data model & security overview
├── js/                  # Frontend ES modules (calc.js, api.js, main.js, UI modules)
├── scripts/             # Developer CLI scripts (e.g. smart test runner)
├── sql/                 # MariaDB schema (sql/schema.sql)
├── tests/               # Unit tests (tests/unit/) and Playwright E2E tests (tests/e2e/)
├── docker-compose.yml   # Local PHP/Apache + MariaDB + phpMyAdmin stack
├── Dockerfile           # PHP 8.2 Apache image with pdo_mysql
├── package.json         # Test scripts and Playwright devDependency
└── playwright.config.mjs
```

## Local Development (Docker)

### Prerequisites

- Docker & Docker Compose
- Node.js (v20+ recommended for `node --test` and Playwright)

### Start the Local Stack

```bash
docker compose up -d
```

- **App**: `http://localhost:8082`
- **phpMyAdmin**: `http://localhost:8083`

The database schema in `sql/schema.sql` is automatically initialized on the first container startup.

> **Note:** For non-Docker setups (such as shared hosting), copy `api/config.example.php` to `api/config.php` and fill in your database credentials. Never commit `api/config.php` or `.env.test.local`.

## Testing

Install dev dependencies once:

```bash
npm install
npx playwright install chromium
```

Run tests:

```bash
# Fast unit tests (client-side calculation & helper logic)
npm run test:unit

# End-to-end tests against http://localhost:8082
npm run test:e2e

# Smart test selector for quick intermediate feedback
npm run test:smart
```

Playwright optionally reads local test credentials and `APP_URL` from `.env.test.local` (gitignored).

## Deployment

Designed for shared PHP/MariaDB hosting (target: IONOS webspace at `/apps/intensity-calc`) via GitHub Actions SFTP deployment. Provision `api/config.php` directly on the target server using `api/config.example.php` as a template, and import `sql/schema.sql` into your production database.

## Documentation

- Architecture, data model, calculation overview, and security conventions (German): [docs/architecture.md](docs/architecture.md)

## License

This project is licensed under the [MIT License](LICENSE).
