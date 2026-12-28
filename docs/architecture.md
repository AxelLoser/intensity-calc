# Architektur — `intensity-calc`

## 1. Überblick & Zielsetzung

`intensity-calc` ist eine selbst gehostete Progressive Web App (PWA) zur Berechnung von Sprint-Trainingszeiten und Intensitätszonen für die Leichtathletik (Open Source unter MIT-Lizenz).

Auf Basis von bis zu vier eingegebenen **Zielleistungen** pro Athlet und Wettkampfperiode (`60m`, `100m`, `200m`, `400m`) berechnet die Anwendung rein clientseitig:

- Trainingsstrecken aus Tiefstart (**TS**), fliegend (**fl.**) und Hochstart (**HS**),
- die mittlere Zielgeschwindigkeit `v avg (m/s)`,
- sowie 5 Intensitätszonen (**I1–I5**) mit jeweils drei Stufen (`schnell`, `mitte`, `langsam`).

Die Architektur verzichtet bewusst auf Frontend-Frameworks, Bundler und PHP-Drittanbieter-Abhängigkeiten. Dadurch bleibt die Anwendung wartbar, direkt auf Standard-Webhosting (z. B. IONOS) deploybar und vollständig lokal über Docker testbar.

---

## 2. Systemarchitektur

```mermaid
flowchart LR
    Browser["PWA Frontend (HTML/CSS/ES-Module + sw.js)"]
    Calc["js/calc.js (Reine Rechenlogik)"]
    API["PHP JSON-API (api/*.php)"]
    DB[("MariaDB (users, athletes, target_times)")]

    Browser --> Calc
    Browser -->|"fetch + Session-Cookie"| API
    API -->|"PDO Prepared Statements"| DB
```

### Technologie-Stack

| Schicht | Technologie | Hinweise |
|---|---|---|
| Frontend | Natives HTML5, CSS3, JavaScript (ES-Module) | Kein Build-Step, kein Bundler, 2-Space-Einrückung |
| PWA | `manifest.json`, `sw.js`, App-Icons | Offline-Caching nur für statische Assets; niemals API oder Non-GET |
| Backend | PHP 8.2 (`api/*.php`) | Reine JSON-Endpunkte, 4-Space-Einrückung, strikte Typisierung |
| Datenbank | MariaDB 10.11 (`sql/schema.sql`) | InnoDB, `utf8mb4_unicode_ci`, Zugriff ausschließlich per PDO |
| Lokale Entwicklung | Docker Compose (`Dockerfile`, `docker-compose.yml`) | App auf `http://localhost:8082`, phpMyAdmin auf `http://localhost:8083` |
| Tests | Node Test Runner (`node --test`) + Playwright | Unit-Tests in `tests/unit/`, E2E-Tests in `tests/e2e/` |
| Produktion | IONOS Webspace (`/apps/intensity-calc`) | SFTP-Deployment über GitHub Actions |

---

## 3. Ziel-Verzeichnisstruktur

```text
intensity-calc/
├── index.html                  # Einstiegspunkt der PWA (inkl. Druckansicht)
├── manifest.json               # Web App Manifest
├── sw.js                       # Service Worker (statisches Asset-Caching)
├── css/
│   └── style.css               # UI-Layout, Responsive-Design & @media print
├── js/
│   ├── main.js                 # Anwendungs-Orchestrator (State, Events, Routing)
│   ├── api.js                  # Zentraler Fetch-Wrapper apiRequest()
│   ├── calc.js                 # Rein funktionale Sprint-Intensitätsberechnung
│   ├── ui.js                   # DOM-Rendering, Formatierung & escapeHtml()
│   ├── auth.js                 # Login-/Logout- und Benutzerverwaltungs-UI
│   └── athletes.js             # Athleten-, Perioden- und Zielzeiten-Verwaltung
├── api/
│   ├── config.example.php      # Vorlage für DB-Zugangsdaten (ohne Secrets)
│   ├── config.php              # Lokale/Server-Konfiguration (gitignored!)
│   ├── db.php                  # PDO-Verbindung (Env-Vars mit Fallback config.php)
│   ├── session.php             # Sichere Session INTENSITY_SESS & Auth-Guards
│   ├── auth.php                # Login, Logout, Session-Status (?action=me|login|logout)
│   ├── users.php               # Benutzerverwaltung (nur admin)
│   └── api.php                 # Fach-API für Athleten & Zielzeiten
├── sql/
│   └── schema.sql              # Datenbankschema (users, athletes, target_times)
├── scripts/
│   └── test-smart.mjs          # Selektiver Test-Runner für schnelles Feedback
├── tests/
│   ├── unit/                   # Schnelle Logik-Tests (z. B. calc.test.mjs)
│   └── e2e/                    # Playwright-Specs (Auth, Rollen, UI, Druckansicht)
├── docs/
│   └── architecture.md         # Diese Architekturdokumentation (Deutsch)
├── docker-compose.yml
├── Dockerfile
├── package.json
└── playwright.config.mjs
```

---

## 4. Datenmodell (`sql/schema.sql`)

In der Datenbank werden ausschließlich Stammdaten und eingegebene Zielleistungen gespeichert. **Berechnete Trainingszeiten werden niemals persistiert**, sondern jederzeit deterministisch aus den Zielleistungen im Browser berechnet.

```mermaid
erDiagram
    users ||--o{ athletes : "optional verknuepft (user_id)"
    athletes ||--o{ target_times : "hat Perioden/Zielzeiten"

    users {
        int id PK
        varchar username UK
        varchar display_name
        varchar password_hash
        enum role "admin | coach | athlete"
        timestamp created_at
    }

    athletes {
        int id PK
        varchar name
        varchar training_group
        int user_id FK "nullable, ON DELETE SET NULL"
        text notes
        timestamp created_at
        timestamp updated_at
    }

    target_times {
        int id PK
        int athlete_id FK "ON DELETE CASCADE"
        varchar period
        decimal t60 "DECIMAL(5,2) nullable"
        decimal t100 "DECIMAL(5,2) nullable"
        decimal t200 "DECIMAL(5,2) nullable"
        decimal t400 "DECIMAL(5,2) nullable"
        date recorded_at
        timestamp created_at
    }
```

### Tabellen-Details

- **`users`**: Authentifizierung und Rollenverwaltung (`admin`, `coach`, `athlete`). Passwörter werden ausschließlich als Bcrypt-Hash (`password_hash`) gespeichert.
- **`athletes`**: Athletenprofile mit Name, optionaler Trainingsgruppe (`training_group`), optionaler Zuordnung zu einem Benutzerkonto (`user_id`) und Notizen. Beim Löschen eines Benutzers bleibt das Athletenprofil erhalten (`ON DELETE SET NULL`).
- **`target_times`**: Historisierte Zielleistungen pro Athlet und Wettkampfperiode (`period`, `recorded_at`). Alle vier Eingabewerte (`t60`, `t100`, `t200`, `t400`) sind optional (`NULL`), sodass auch Teilberechnungen möglich sind. Beim Löschen eines Athleten werden zugehörige Zielzeiten kaskadierend entfernt (`ON DELETE CASCADE`).

---

## 5. Berechnungsmodell (`js/calc.js`)

Die gesamte Fachlogik ist als reine, seiteneffektfreie ES-Modul-Bibliothek in `js/calc.js` gekapselt (ohne DOM- oder Netzwerkzugriffe) und dadurch direkt über `node --test` verifizierbar.

### Zuordnung Eingabe → Trainingsstrecken

Gemäß der Referenz-Ausgabe ergeben die vier Zielleistungen insgesamt **24 Streckenzeilen** (4× TS, 2× fliegend, 18× HS):

| Zielleistung | Berechnete Trainingsstrecken |
|---|---|
| `60m` | `30m TS`, `40m TS`, `50m TS`, `60m TS`, `30-60m fl.`, `40-70m fl.`, `30m HS`, `40m HS`, `50m HS`, `60m HS` |
| `100m` | `80m HS`, `100m HS`, `120m HS` |
| `200m` | `150m HS`, `180m HS`, `200m HS`, `220m HS`, `250m HS` |
| `400m` | `300m HS`, `350m HS`, `400m HS`, `450m HS`, `500m HS`, `600m HS` |

### Intensitätszonen (I1–I5)

Jede Strecke weist eine mittlere Zielgeschwindigkeit `v avg (m/s)` sowie 5 Intensitätszonen mit jeweils 3 Stufen aus:

| Zone | schnell | mitte | langsam |
|---|---:|---:|---:|
| **I1** | 100 % | 97,5 % | 95 % |
| **I2** | 94 % | 92 % | 90 % |
| **I3** | 89 % | 84,5 % | 80 % |
| **I4** | 79 % | 72 % | 65 % |
| **I5** | 64 % | 57 % | 50 % |

- Für die Tiefstart-Strecken (`30m TS` bis `60m TS`) werden ausschließlich **I1** und **I2** ausgewiesen (I3–I5 bleiben leer).
- Die exakten Umrechnungsfaktoren, Rundungsregeln (2 Nachkommastellen für kurze Strecken/hohe Intensitäten, 1 Nachkommastelle für längere Strecken/niedrigere Intensitäten) und Referenzwerte werden durch Unit-Tests in `tests/unit/calc.test.mjs` gegen das Referenzblatt abgesichert.

---

## 6. Backend-API & Sicherheitskonzept

### Authentifizierung & Session-Handling

- **Session-Cookie**: `INTENSITY_SESS` (`HttpOnly`, `SameSite=Lax`, `Secure` bei HTTPS, 7 Tage Gültigkeit), initialisiert über `startSecureSession()` in `api/session.php`.
- **Session-Fixation-Schutz**: Bei erfolgreichem Login wird `session_regenerate_id(true)` ausgeführt.
- **Gemeinsame Guards**: `requireAuth()` (HTTP `401`) und `requireRole($allowedRoles, $message)` (HTTP `403`) aus `api/session.php`.

### Rollenmodell (RBAC)

Rollen werden **immer serverseitig** durchgesetzt; das Frontend blendet nicht erlaubte Aktionen zusätzlich aus.

| Rolle | Lesen (alle Athleten & Zielzeiten) | Eigene Daten (verknüpftes Profil & Zielzeiten) | Alle Athleten & Zielzeiten verwalten | Benutzerverwaltung (`api/users.php`) |
|---|---|---|---|---|
| `athlete` | Ja | Ja (anlegen/bearbeiten, eigene Zielzeiten löschen) | Nein (`403`) | Nein (`403`) |
| `coach` | Ja | Ja | Ja (inkl. Profil-Löschung) | Nein (`403`) |
| `admin` | Ja | Ja | Ja (inkl. Profil-Löschung) | Ja |

### Endpunkte (Übersicht)

- **`api/auth.php`**:
  - `GET ?action=me` — Aktuellen Anmeldestatus prüfen
  - `POST ?action=login` — Anmeldung mit `username` & `password`
  - `POST ?action=logout` — Session und Cookie zerstören
- **`api/users.php`** *(nur `admin`)*:
  - `GET ?action=list` — Alle Benutzer ohne `password_hash` auflisten
  - `POST ?action=save` — Benutzer anlegen oder aktualisieren (Schutz gegen Selbst-Entzug der Admin-Rolle)
  - `DELETE ?action=delete&id=...` — Benutzer löschen (Schutz gegen Selbstlöschung)
- **`api/api.php`** *(authentifiziert; schreibend nur `admin`, `coach`)*:
  - `GET ?action=all` — Athleten inkl. zugehöriger Zielzeiten laden
  - `POST ?action=save_athlete` — Athlet anlegen oder aktualisieren
  - `DELETE ?action=delete_athlete&id=...` — Athlet löschen (inkl. Kaskade auf `target_times`)
  - `POST ?action=save_target_time` — Zielzeit/Periode anlegen oder aktualisieren
  - `DELETE ?action=delete_target_time&id=...` — Zielzeit/Periode löschen

### Weitere Sicherheitskonventionen

- Ausschließlich PDO Prepared Statements (`PDO::ATTR_EMULATE_PREPARES => false`).
- Sämtliche Benutzereingaben im DOM werden über `escapeHtml()` maskiert (XSS-Schutz).
- Alle API-Requests im Frontend laufen über `apiRequest()` in `js/api.js` mit `credentials: 'same-origin'`.
- Serverseitige Validierung aller numerischen Zeiten (Plausibilitätsbereiche, positive Werte, `DECIMAL(5,2)`) sowie Pflichtfelder.

---

## 7. Frontend-, PWA- & Druck-Architektur

- **Orchestrator-Muster**: `js/main.js` koordiniert Authentifizierung, globalen Anwendungszustand, Athleten-/Periodenauswahl und Neuberechnung. Fachmodule (`calc.js`, `api.js`, `ui.js`, `auth.js`, `athletes.js`) bleiben klar getrennt.
- **Sofort-Rechnung / Live-Vorschau**: Änderungen an den 4 Zielleistungen aktualisieren die Tabelle unmittelbar im Client (auch für schnelle „Was-wäre-wenn“-Checks vor dem Speichern).
- **1-Seiten-Druckansicht (`@media print`)**: Ein dediziertes Print-Stylesheet formatiert Kopfzeile (Athlet, Periode, Datum, Zielleistungen) und die vollständige Intensitätstabelle kompakt im Querformat auf genau **eine DIN-A4-Seite** (ohne Navigation, Buttons oder Modals).
- **Service Worker (`sw.js`)**: Cached ausschließlich statische App-Shell-Dateien (HTML, CSS, JS, Manifest, Icons). API-Aufrufe (`/api/`) und sämtliche Non-GET-Requests werden niemals gecacht.
- **UI-Sprache**: Sichtbare UI-Texte, Toasts und benutzerbezogene API-Validierungsmeldungen sind auf Deutsch gehalten; Code, Bezeichner, Kommentare und Tests auf Englisch.

---

## 8. Teststrategie

- **Unit-Tests (`npm run test:unit`)**: `node --test tests/unit` prüft die reine Rechenlogik (`js/calc.js`) und Hilfsfunktionen schnell und ohne Browser/Datenbank.
- **E2E-Tests (`npm run test:e2e`)**: Playwright (`playwright.config.mjs`) testet gegen den laufenden lokalen Stack (`http://localhost:8082`) reale Nutzerflüsse, Persistenz, Druckansicht und strikte Rollengrenzen (`admin`, `coach`, `athlete`).
  - Jeder E2E-Test schlägt bei Browser-`console.error`- oder `pageerror`-Ereignissen fehl.
  - Angelegte oder geänderte Testdaten werden zuverlässig in `try / finally`-Blöcken bereinigt.
- **Smart-Runner (`npm run test:smart`)**: `scripts/test-smart.mjs` wählt für schnelle Zwischenprüfungen passende Tests anhand geänderter Dateien; vor Abschluss laufen immer beide vollständigen Suiten (`test:unit` + `test:e2e`).

---

## 9. Konfiguration, Deployment & Geheimhaltung

- **Lokaler Betrieb**: Zugangsdaten kommen aus Umgebungsvariablen in `docker-compose.yml` (`DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`).
- **Produktion (IONOS)**: `api/db.php` fällt automatisch auf `api/config.php` zurück, welche manuell auf dem Server aus `api/config.example.php` erstellt wird.
- **Niemals committen**: `api/config.php`, `.env.test.local`, `export/`, SQL-Dumps, Passwörter oder Hashes (abgesichert über `.gitignore` und `.aiexclude`).
