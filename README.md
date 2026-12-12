# SUBAYBAY — Barangay Report Monitoring System

DILG Municipal Office of **Talisay, Camarines Norte**. Barangay secretaries submit
required reports, barangay captains approve them, and the DILG office confirms them,
scores each barangay, and publishes announcements and rankings.

| Layer    | Technology                                                       |
| -------- | ---------------------------------------------------------------- |
| Frontend | Plain HTML + CSS + JavaScript (no build step)                    |
| Backend  | **Plain PHP 7.4+** (PDO, no framework, no Composer)              |
| Database | **MySQL** (viewable in phpMyAdmin)                     |
| Hosting  | XAMPP for development, **InfinityFree** (free tier) for production |

> **What changed from the previous version:** Node.js + Express + SQLite were replaced by PHP + MySQL.
> All mock/hardcoded data was removed. Every number, table row, dropdown and announcement now
> comes from the database. Credentials and report records are never stored in browser storage.
> A non-sensitive session-change timestamp is used to notify other open tabs after sign-in or sign-out.

## Latest database upgrade (existing installations)

Select the existing `subaybay_db` in phpMyAdmin and import `database/recurrence_end_date_migration.sql`.
This adds the nullable `activities.recurrence_end_date` column without deleting records. The migration is safe to rerun.
New recurring activities require an inclusive ending date; existing schedules retain their prior behavior until edited.
The next scheduled occurrence is generated on a subsequent system request after the previous cut-off, only if its deadline is within the ending date.
Fresh installations already have this column in `database/schema.sql`. **Do not reimport schema.sql over an existing database.**
Keep `database/account_requests_migration.sql` for installations that have not applied the previous account-request upgrade.
The Secretary account-creation control is removed; previous requests are retained for Super Admin review.

---

## Table of contents

1. [Roles and what each can do](#1-roles-and-what-each-can-do)
2. [How a report moves through the system](#2-how-a-report-moves-through-the-system)
3. [Scoring and ranking rules](#3-scoring-and-ranking-rules)
4. [Project structure](#4-project-structure)
5. [Run it locally with XAMPP](#5-run-it-locally-with-xampp)
6. [Starter accounts](#6-starter-accounts)
7. [Testing guide](#7-testing-guide)
8. [Deploy to InfinityFree](#8-deploy-to-infinityfree)
9. [Configuration reference](#9-configuration-reference)
10. [Database overview](#10-database-overview)
11. [API reference](#11-api-reference)
12. [Security notes](#12-security-notes)
13. [Troubleshooting](#13-troubleshooting)
14. [Known limitations](#14-known-limitations)

---

## 1. Roles and what each can do

| Role (username pattern)        | Can do                                                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Super Admin** `superadmin`   | Create/edit/close/delete activities and assign barangays. Confirm or deny reports. See rankings and printable reports. Publish announcements (barangays and/or public). Manage barangay accounts (activate, deactivate, reset password). |
| **Barangay Captain** `captain_<barangay>`   | See the requirements assigned to the barangay. Approve a secretary's report (sends it to DILG) or return it with instructions. Track every report's timeline. View the roster, compliance score and announcements. |
| **Barangay Secretary** `secretary_<barangay>` | Upload reports (PDF, DOC/DOCX, XLS/XLSX, JPG, PNG up to 5 MB). Resubmit returned/denied reports. Manage the barangay's officials roster. View compliance and announcements. |
| **Public viewer** (no login)   | `viewer/viewer.html`: officials roster by term, public announcements, monthly rankings.                                                                      |

A barangay user can only ever see **their own barangay's** data. This is enforced on the server, not just hidden in the page.

## 2. How a report moves through the system

```
Secretary uploads ──► For Captain Review ──► Captain approves ──► Pending DILG Review ──► Confirmed by DILG
                            │                                              │
                     Captain returns                                 DILG denies
                            ▼                                              ▼
                  Returned for Revision                           Denied by DILG
                            └──────────── Secretary resubmits ◄───────────┘
```

* **First submission** is only accepted while the activity is open and before its **hard cut-off**.
* A returned/denied report can still be resubmitted after the cut-off (it was already submitted in time).
* Timeliness is always judged by the time of the **first** submission, so a revision never turns an on-time report into a late one.
* Every step is logged (who, when, remarks) and shown as the timeline in **Captain → Report Tracking**.

## 3. Scoring and ranking rules

Each activity has an **on-time deadline** and a later **hard cut-off**.

| Outcome for one barangay and one activity                         | Points |
| ----------------------------------------------------------------- | ------ |
| Confirmed by DILG, first submitted **on or before the deadline**  | **1.0** |
| Confirmed by DILG, first submitted **after the deadline** (late)  | **0.5** |
| Denied by DILG                                                    | 0      |
| Nothing submitted and the cut-off passed (or activity was closed) | 0      |
| Still open, or waiting for captain / DILG review                  | *not scored yet* |

**Compliance %** = points earned ÷ possible points, where only scored items count as possible.
Barangays are ranked by compliance %, then points; ties share a rank (1, 2, 2, 4…).
Barangays with nothing scored yet are listed last with no rank.
The same rules (`api/lib/scoring.php`) drive the Rankings page, Compliance pages, Reports and the public rankings, so they can never disagree.

---

## 4. Project structure

```
subaybay/
├── index.html                 Public Viewer entry point
├── login.html                 Staff sign-in page
├── .htaccess                  Basic hardening (no directory listing, blocks .sql/.md)
├── README.md
├── api/                       ── PHP backend ──
│   ├── index.php              Front controller: api/index.php?r=<route>
│   ├── config.php             ★ Database + environment settings (edit this)
│   ├── lib/                   bootstrap (DB, sessions, helpers), scoring, files, formatters
│   ├── routes/                one file per feature: auth, activities, submissions, updates, ...
│   └── storage/uploads/       Uploaded reports (closed to the web by .htaccess)
├── database/
│   ├── schema.sql             Tables + the 15 barangays
│   ├── seed_accounts.sql      Super admin + 30 barangay accounts
│   └── seed_demo.sql          OPTIONAL sample data for testing (never on the live site)
├── assets/ css, img, js       core.js (API client + helpers), pages/<role>.js, viewer.js, auth.js
├── super-admin/  captain/  secretary/   Role pages (HTML shells filled from the API)
├── viewer/viewer.html         Public page
└── tests/                     Developer-only automated tests (do not upload)
```

---

## 5. Run it locally with XAMPP

### Requirements
* **XAMPP** with PHP 7.4 or newer (current XAMPP ships PHP 8.x) — <https://www.apachefriends.org>

### Steps

1. **Start the services.** Open the XAMPP Control Panel and click **Start** next to **Apache** and **MySQL**. Both should turn green.
2. **Copy the project.** Put this whole folder in XAMPP's web root so the path is:
   `C:\xampp\htdocs\subaybay\` (macOS/Linux: `/opt/lampp/htdocs/subaybay/`)
3. **Create a new, empty database.** Open <http://localhost/phpmyadmin> → **New** → name it `subaybay_db`,
   collation **`utf8mb4_unicode_ci`** → **Create**.
4. **Import the ZIP database files in order.** The schema drops and recreates its tables, so use it only on an empty database or one you intend to reset. Select the `subaybay_db` database → **Import** → choose file → **Import**:
   1. `database/schema.sql`
   2. `database/seed_accounts.sql`
   3. `database/seed_demo.sql` *(optional but recommended for testing — gives you realistic data)*
5. **Check the local MySQL settings.** The app defaults to `127.0.0.1:3306`, user `root`, and an empty password. Set `SUBAYBAY_DB_HOST`, `SUBAYBAY_DB_PORT`, `SUBAYBAY_DB_USER`, or `SUBAYBAY_DB_PASSWORD` in the PHP environment if your local settings differ.
6. **Open the site:** <http://localhost/subaybay/> to open the public Viewer. Select **Sign in** to use a [starter account](#6-starter-accounts).

You can browse every table in phpMyAdmin while you use the app (e.g. watch the `submissions` and `submission_events` tables change as you approve a report).

**To reset to a clean slate:** drop the tables (or the database) and import the three SQL files again. Uploaded files live in `api/storage/uploads/`; delete the contents (keep `.htaccess` and `index.php`) when you reset.

---

## 6. Starter accounts

All accounts start with the password **`ChangeMe@2026`**.

| Username                     | Role             | Example                                       |
| ---------------------------- | ---------------- | --------------------------------------------- |
| `superadmin`                 | Super Admin      |                                               |
| `captain_<barangay>`         | Barangay Captain | `captain_binanuaan`, `captain_poblacion`      |
| `secretary_<barangay>`       | Barangay Secretary | `secretary_binanuaan`, `secretary_santonino` |

`<barangay>` is the barangay name in lowercase without spaces or accents:
`binanuaan caawigan cahabaan calintaan delcarmen gabon itomang poblacion sanfrancisco sanisidro sanjose sannicolas santacruz santaelena santonino`.

Every account has `must_change_password = 1`. With `'env' => 'production'` the user is forced to choose a new password on first login (see [§8](#8-deploy-to-infinityfree)). With `'env' => 'local'` this prompt is skipped so testing is quicker.

---

## 7. Testing guide

### 7.1 What the demo data contains

`seed_demo.sql` creates (dates are relative to the moment you import, so it never looks stale):

| Activity                          | State                          | Notes |
| --------------------------------- | ------------------------------ | ----- |
| Monthly Accomplishment Report (last month) | **Ended**             | Every outcome: confirmed on time, confirmed **late** (Caawigan), **denied** (Cahabaan), pending DILG (Calintaan), and many with **no submission** |
| Clean-up Drive Report (2 months ago) | **Ended**                   | Binanuaan, Poblacion, Caawigan confirmed on time |
| Waste Collection Report (this month) | Open, due in 5 days         | Binanuaan *for captain review*, Poblacion *pending DILG*, Gabon *returned* |
| Peace and Order Council Minutes   | **Past deadline, cut-off still open** | Reports now are accepted but will be marked **Late** |
| Quarterly Financial Utilization   | Open, assigned to 10 barangays | Nothing submitted yet |

Also: full councils for Binanuaan and Poblacion, a captain for every barangay for 2023–2026 and 2018–2023, and 5 announcements (public, all-barangays, targeted at Binanuaan + Poblacion, one draft). All names are fictional.

Demo reports have **no real file attached**, so clicking their file link says the file is missing. Upload a real file as a secretary to test real downloads.

### 7.2 End-to-end walkthrough (≈15 minutes)

Use two browsers (or one normal + one private window) so you can be signed in as two roles at once.

**A. Secretary submits** — sign in as `secretary_binanuaan`
1. Dashboard shows *Pending* and *Submitted* counts. Open **Requirements**.
2. Find **Peace and Order Council Minutes** (Pending). Click **Submit Report**.
   Expect a yellow warning that the report **will be marked Late**.
3. Click **Submit** with no file → rejected. Attach a PDF and submit.
   Expected: status becomes **For Captain Review**.
4. Try uploading a `.exe`, or a text file renamed to `.pdf`, or a file over 5 MB → all rejected with a message.

**B. Captain reviews** — sign in as `captain_binanuaan`
1. Dashboard → *Awaiting My Approval* is 2. Open **Report Approvals**.
2. Open the Peace and Order report: you can open the attached file and read the secretary's note.
3. Click **Return for Revision** with the remarks box empty → blocked. Add instructions and return it.
4. Back as the secretary: the requirement shows **Returned for Revision** with the captain's remarks; click **Resubmit** with a new file.
5. As captain: **Approve & Transmit**. Open **Report Tracking → View Timeline**: you should see *submitted → returned → resubmitted → approved*.

**C. DILG confirms** — sign in as `superadmin`
1. Dashboard shows the report under **pending review** with a **Late** tag. **Submissions → Review**: eligible points show **0.5 pt (late)**.
2. Try **Deny** without a reason → blocked. Then **Confirm**.
3. **Rankings** now count that report. **Reports** → generate each of the 3 report types, then **Print** or **Download PDF** (both open the browser print dialog; choose *Save as PDF* as the destination).

**D. Announcements** — as `superadmin` → **Updates** → **New Announcement**
1. Tick **Public viewers** only, attach a PDF, **Publish** → open `viewer/viewer.html` (no login): it appears under Announcements with the attachment.
2. Create one for **barangay accounts → specific barangays** (pick Binanuaan only) → only Binanuaan's captain/secretary see it; sign in as `captain_poblacion` to confirm they don't.
3. **Save as Draft** → nobody but the Super Admin sees it.

**E. Accounts** — `superadmin` → **Account**
1. **View** a barangay account → **Reset Password**: a temporary password is shown once. Sign in with it.
2. **Deactivate** an account → that user can no longer sign in (and is signed out immediately if already signed in).

**F. Roster** — `secretary_binanuaan` → **Barangay Roster**
Add an official; try adding a second *Barangay Captain* for the same term (rejected) and a duplicate Kagawad rank (rejected). Then open the public page → roster by barangay and term.

### 7.3 Expected values on a fresh demo import

Before you change anything, the Super Admin **Rankings** page should show roughly:

| Rank | Barangay   | On time | Late | Missing | Points | Compliance |
| ---- | ---------- | ------- | ---- | ------- | ------ | ---------- |
| 1    | Binanuaan  | 2       | 0    | 0       | 2.0 / 2.0 | 100% |
| 1    | Poblacion  | 2       | 0    | 0       | 2.0 / 2.0 | 100% |
| 3    | Caawigan   | 1       | 2    | 0       | 2.0 / 3.0 | 66.7% |
| 4    | Gabon      | 1       | 0    | 1       | 1.0 / 2.0 | 50% |
| 5    | Cahabaan   | 0       | 0    | 1 (+1 denied) | 0 / 2.0 | 0% |

### 7.4 Negative / security checks worth trying

* Open `http://localhost/subaybay/super-admin/dashboard.html` while signed in as a **captain** → you are redirected to the captain portal.
* Sign out, press the browser Back button → pages show no data and send you to the login page.
* Enter a wrong password 5 times → further attempts are blocked for 15 minutes (even with the right password).
* While signed in as one barangay, edit a request URL to another barangay's report id (e.g. `api/index.php?r=submissions/1`) → **404**.
* Browse to `http://localhost/subaybay/api/storage/uploads/` and to `database/schema.sql` → both **403 Forbidden**.
* Open the API route directly without the app: `api/index.php?r=activities` → `401 Please sign in`.

### 7.5 Automated tests (optional, developers)

`tests/` contains the suites used to verify this project (**336 checks**): 137 API checks, 115 page-load checks across all 23 staff pages, and 84 click-through UI checks (a browser simulation that runs the real page scripts).

```bash
# 1. Start from a FRESH database (schema + seed_accounts + seed_demo, env = local)
# 2. API tests (Python 3, no packages needed)
SUBAYBAY_URL=http://localhost/subaybay python3 tests/api_test.py
# 3. Browser-simulation tests (Node 18+)
cd tests && npm install
SUBAYBAY_URL=http://localhost/subaybay npm run pages
SUBAYBAY_URL=http://localhost/subaybay npm run flows
```

The tests create/delete records, change one password and trip the login throttle. **Re-import the three SQL files before each run**, and never run them against the live site. Do not upload `tests/` to InfinityFree.

---

## 8. Deploy to InfinityFree

> InfinityFree's panel wording changes from time to time; the steps below describe each action so you can find it even if a label differs slightly.

### 8.1 Before you start
* Do **not** import `seed_demo.sql` on the live site (it contains fictional people and test data).
* Decide who will be the live Super Admin: you will change that password first.

### 8.2 Create the hosting account and site
1. Sign up at <https://www.infinityfree.com> and create a **hosting account** with a free subdomain (or connect your own domain).
2. In the hosting account's **Control Panel**, enable the **free SSL certificate** for your domain (look under *Free SSL Certificates* in the client area). The app works over `http`, but passwords should travel over **https**.
3. If the panel lets you choose a PHP version, pick **8.1 or newer** (the code needs 7.4+).

### 8.3 Create the MySQL database
1. Control Panel → **MySQL Databases** → create a database (e.g. `subaybay`). InfinityFree prefixes the name, e.g. **`if0_12345678_subaybay`**.
2. Note these four values shown on that page: **MySQL host name** (like `sql123.infinityfree.com`), **database name**, **MySQL user name** (like `if0_12345678`), and your **MySQL password** (the account/vPanel password).
3. Click **phpMyAdmin** for that database, select it in the left sidebar, then **Import** these two files in order:
   `database/schema.sql` then `database/seed_accounts.sql`.
   (The files do **not** create a database, so they import cleanly into the one InfinityFree made for you.)

### 8.4 Configure the hosted database

Set the server-side `DATABASE_URL` environment variable to `mysql://USER:PASSWORD@HOST:3306/DATABASE`. URL-encode special characters in the username or password. Setting this variable enables production mode.

### 8.5 Upload the files
1. Use **FileZilla** (FTP details are in the account page: host `ftpupload.net`, your `if0_…` username, your account password) or the **Online File Manager**.
2. Upload the *contents* of the project into the **`htdocs`** folder, so that `htdocs/index.html` and `htdocs/api/index.php` exist.
   **Upload:** `index.html`, `index.php`, `login.html`, `.htaccess`, `api/`, `assets/`, `super-admin/`, `captain/`, `secretary/`, `viewer/`.
   **Do not upload:** `tests/`, `database/`, `README.md` (the SQL files are only needed for the import).
   Make sure the hidden **`.htaccess`** files came across (turn on "show hidden files" in your FTP client): the ones in `api/storage/` protect uploaded reports.
3. Delete the default `index2.html` / "Welcome" page that InfinityFree places in `htdocs`, if present.
4. The **`assets/img`** folder is ~8 MB, so the first upload takes a while. Optionally compress the large PNG/JPG files first.

### 8.6 First sign-in (important)
1. Visit your site and sign in as **`superadmin`** / **`ChangeMe@2026`**. Because `env` is `production`, you are immediately asked to choose a new password. Do it.
2. Open **Account → My Profile** and enter the real name and email.
3. Open **Account → Barangay Accounts**. Until you do this, every barangay account still has the shared starting password `ChangeMe@2026` (it will force a change on first use, but a stranger who guesses it could claim an account first). For each barangay: **View → Reset Password**, copy the temporary password shown, and give it to the captain/secretary privately. **Deactivate** accounts you don't need yet.
4. Create the real activities (**Activities → New Activity**) and let secretaries fill in the roster.

### 8.7 Post-deployment checklist
- [ ] Site loads over **https** and login works
- [ ] `superadmin` password changed; every barangay account reset or deactivated
- [ ] `https://yoursite/database/schema.sql` and `https://yoursite/api/storage/uploads/` give **403/404** (or the files simply aren't there)
- [ ] Upload a test report as a secretary, approve it, confirm it, download it
- [ ] Upload a ~4 MB file to confirm your host accepts it (see [§13](#13-troubleshooting))
- [ ] Public page `viewer/viewer.html` loads and shows data

### 8.8 Free-tier things to know
* **Hit limits and bot check.** The free plan limits daily hits, and each page here makes a few API calls. A small municipality is fine, but a surge (e.g. everyone submitting on deadline day) can hit the limit. InfinityFree may also show a one-time "browser check" page; open the site normally in a browser first.
* **No cron or e-mail.** The system does not send e-mail; password resets are handed out by the Super Admin.
* **Backups are your job.** In phpMyAdmin use **Export → Quick → SQL** regularly, and download `api/storage/uploads/` via FTP (the uploaded reports are not in the database dump).
* **Inactive accounts** on free hosting may be suspended if the site is not visited for a long time.

---

## 9. Configuration reference

Everything configurable is in `api/config.php`:

| Key                       | Default            | Meaning |
| ------------------------- | ------------------ | ------- |
| `env`                     | `local`            | `production` forces new passwords on first login and hides technical error details |
| `db.*`                    | XAMPP defaults     | Host, port, database name, user, password |
| `timezone`                | `Asia/Manila`      | Used for all dates, deadlines and "late" decisions |
| `max_upload_bytes`        | 5 MB               | Largest report/attachment. Must be ≤ the host's PHP `upload_max_filesize` / `post_max_size` |
| `login_max_attempts`      | 5                  | Wrong passwords allowed per username + IP… |
| `login_window_minutes`    | 15                 | …within this many minutes before sign-in is blocked |
| `session_idle_minutes`    | 120                | Idle time before automatic sign-out |

---

## 10. Database overview

Open phpMyAdmin → `subaybay_db` to see these tables.

| Table                | Holds                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| `barangays`          | The 15 barangays                                                                                |
| `users`              | Accounts: role, barangay, status (active/inactive), password hash, `must_change_password`        |
| `login_attempts`     | Recent failed sign-ins (for the throttle)                                                       |
| `officials`          | Barangay + SK officials: position, kagawad rank, committee, term, optional public phone/email    |
| `activities`         | Reporting requirements: frequency, period, **deadline**, **cut-off**, open/closed               |
| `activity_barangays` | Which barangays must report on which activity                                                   |
| `submissions`        | One report per (activity, barangay): file, notes, status, remarks, timestamps                   |
| `submission_events`  | Full history of each report (submitted, returned, approved, confirmed, denied…)                 |
| `updates`            | Announcements (draft/published; for barangays and/or public; optional attachment)               |
| `update_recipients`  | When an announcement targets specific barangays (no rows = all barangays)                       |

Submission `status` values: `pending_captain`, `returned`, `pending_dilg`, `confirmed`, `denied`.
Dates are stored in Philippine time. Passwords are stored only as bcrypt hashes.

---

## 11. API reference

All calls go to `api/index.php?r=<route>` and return JSON. Writes use `POST` (browsers send `PUT`/`DELETE` as `POST` + an `X-HTTP-Method-Override` header, because some free hosts block those verbs) and must carry the header `X-Requested-With: SubayBay` (a CSRF defence).

| Route | Methods | Who | Purpose |
| ----- | ------- | --- | ------- |
| `login`, `logout`, `me` | POST, POST, GET | all | Session |
| `password` | PUT | signed-in | Change own password |
| `profile` | PUT | super admin | Own name and email |
| `accounts`, `accounts/:id/status`, `accounts/:id/reset-password` | GET, PUT, POST | super admin | Manage barangay accounts |
| `activities`, `activities/:id` | GET, POST, PUT, DELETE | super admin | Reporting activities |
| `requirements` | GET | captain, secretary | Activities assigned to my barangay + my report status |
| `submissions` | GET, POST | role-scoped / secretary | List; upload or resubmit |
| `submissions/:id`, `/:id/review`, `/:id/file` | GET, PUT, GET | scoped | Detail + timeline, captain/DILG decision, download |
| `updates`, `updates/:id`, `/:id/file` | GET, POST, PUT, DELETE | see rules | Announcements |
| `officials`, `officials/:id` | GET, POST, PUT, DELETE | read: all staff · write: secretary | Roster |
| `rankings`, `reports` | GET | super admin | Scores and printable reports |
| `compliance` | GET | captain, secretary | My barangay's score breakdown |
| `dashboard` | GET | all staff | KPIs for the signed-in role |
| `barangays`, `public/roster`, `public/updates`, `public/rankings` | GET | **anyone** | Public viewer data |

---

## 12. Security notes

* Passwords: bcrypt hashes, 8+ characters with a letter and a number, forced change on first use in production.
* Sign-in throttle, session id regenerated on login, `HttpOnly` + `SameSite=Lax` cookie (+ `Secure` on https), idle timeout.
* Every query is a prepared statement (no SQL injection); output is HTML-escaped in the browser (no stored XSS).
* Authorization is checked **on the server** for every request, including file downloads. Other barangays' records return 404.
* Uploads: extension allow-list **and** file-signature check, 5 MB cap, random file names without extension, stored in a folder blocked by `.htaccess`, served only through the API with `nosniff`.
* The HTML pages themselves are public static files; the role check in the browser only decides which page to *show*. No data is in them: all data requires a valid session.
* The public viewer shows officials' phone/email only if the secretary entered them (the form says "shown publicly").

---

## 13. Troubleshooting

| Symptom | Likely cause and fix |
| ------- | -------------------- |
| *"Cannot connect to the database"* | Wrong values in `api/config.php`, or MySQL not started (XAMPP) / wrong host name (InfinityFree uses `sqlNNN.infinityfree.com`, **not** `localhost`). |
| Login says *"Cannot reach the server"* | Apache not running, or you opened the HTML file by double-clicking (`file://…`). Use `http://localhost/subaybay/`. |
| Login works but pages bounce back to login | Browser blocks cookies, or the site was opened on both `http` and `https`/different hostnames. Use one address consistently. |
| Blank tables / "Something went wrong" toast | Open the browser DevTools → Network → click the red `index.php?r=…` call and read its response. In `env = local` the JSON includes a `detail` message. |
| *"Request blocked (missing security header)"* | A browser extension or proxy stripped `X-Requested-With`, or you are calling the API by hand without it. |
| Upload fails with *"larger than the server allows"* | Host PHP limit is below 5 MB. Lower `max_upload_bytes` and tell users the new limit. (XAMPP: raise `upload_max_filesize` and `post_max_size` in `php.ini`.) |
| Upload fails *"server could not save the file"* | `api/storage/uploads/` is not writable. XAMPP/Linux: make it writable by the web user. InfinityFree: set the folder permission to 755/775 in the file manager. |
| **HTTP 500** on every page right after uploading to InfinityFree | The root `.htaccess` was rejected. Delete the line `Options -Indexes` (the rest is optional hardening), or delete `.htaccess` and re-add pieces one at a time. |
| JSON replaced by an HTML "browser check" / "requires JavaScript" page on InfinityFree | The host's bot-protection page. Open the site normally in the same browser (it sets a cookie) and reload; avoid calling the API from scripts. |
| Dates look 8 hours off | The PHP/MySQL timezone setting; keep `'timezone' => 'Asia/Manila'`. The app sets the MySQL session timezone itself. |
| Locked out after wrong passwords | Wait 15 minutes, or in phpMyAdmin run `DELETE FROM login_attempts;`. |
| Forgot the Super Admin password | In phpMyAdmin, `users` table → edit `superadmin` → paste a new bcrypt hash into `password_hash` (generate one with `php -r "echo password_hash('NewPass123', PASSWORD_DEFAULT);"`), set `must_change_password` to 1. |

---

## 14. Known limitations

* Free hosting has no scheduled jobs: nothing is emailed, and "closing" an activity happens automatically only by its cut-off time (or manually by the Super Admin).
* A change of term (e.g. the 2026–2029 term) is handled by adding officials with the new term range; the public page lists terms found in the data, newest first.
* Officials have no photo upload; the public roster shows name, position and the optional contact details.
* Reports that were deleted together with their activity are gone permanently (including the stored files).
