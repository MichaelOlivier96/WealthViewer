# WealthViewer: Project Roadmap & Handover Status

This document tracks overall project milestones, feature roadmaps, and handover notes between asynchronous agents. All agents must update this document upon completing a task or committing changes.

---

## Latest Handover Status

| Field | Current Value |
| :--- | :--- |
| **Last Updated** | 2026-10-25 |
| **Latest Commit** | Pending commit for Feature 3 & Multi-Agent Protocol |
| **Active Status** | Feature 3 (Account UI Cleanup & In-Place Modals) completed and verified |
| **Next Action** | Begin Feature 4: "Once-Off" Transaction Tagging & Categorization |
| **Known Blockers** | None. Build and Electron sync passing cleanly. |

---

## Handover History Log

* **2026-10-25 (Agent - Session 2)**:
  * Refactored [`AccountManager.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/AccountManager.jsx):
    * Enabled inline balance editing via pencil button and clicking number.
    * Moved Account Settings (Name, Type, Category) to a dedicated in-place card triggered by the Cog button.
    * Added in-place safety confirmation card for account deletion (Trash button) with explanatory ledger note.
    * Resolved off-screen spawning caused by `<main className="animate-slide-up">` transform.
    * Added <kbd>Esc</kbd> global cancel shortcut.
  * Verified in Electron; build & sync passing.
  * Established `AGENTS.md` multi-agent collaboration protocol and `TODO.md` tracking.
* **2026-10-18 (Agent - Session 1)**:
  * Implemented Feature 2: Month-over-Month Net Worth Ticker and Account Balances monthly lock-in.
  * Dynamic month alignment for balance updates to match latest transaction ledger month.
  * Committed as `79ddea6`.
* **2026-10-18 (Agent - Session 1)**:
  * Implemented Feature 1: Drag-and-drop file ingestion for bank statements with 10MB limit and format validation.
  * Committed as `142b93c`.
* **2026-10-16**:
  * Multi-platform release `v1.0.1` published on GitHub Actions (`0215188`).

---

## Phase 1: CI/CD Pipeline & GitHub Releases [COMPLETE]
- [x] Understand version tagging, GitHub Releases, and granular YAML security permissions.
- [x] Repository permissions confirmed (Least privilege: Read-only repo default + `contents: write` in workflow).
- [x] Fix npm peer dependency conflict (React 19 + `react-window`) via `.npmrc`.
- [x] Fix Debian package maintainer email requirements in `electron/package.json`.
- [x] Multi-platform release run succeeded on GitHub Actions (Linux, Windows, macOS).
- [x] Official Release Published: `v1.0.1` live on GitHub Releases with Linux (`.AppImage`, `.deb`), macOS (`.dmg`), and Windows (`.exe`) installers.

---

## Phase 2: Documentation Review [COMPLETE]
- [x] Review `README.md` structure and content.
- [x] Confirmed existing README is clear, accurate, and requires no edits.

---

## Phase 3: Feature Backlog

### Feature 1: Drag & Drop File Ingestion (Import Data) [COMPLETE]
- [x] Add a drag-and-drop dropzone to the statement import screen.
- [x] Maintain the existing manual file browser button alongside drag-and-drop.
- [x] Support visual feedback (hover highlight, drag-over state, format validation).
- [x] Add file size (10MB limit) and format validation error banner.
- [x] User verification: Confirmed drag & drop, manual picker, and error banner work as expected. (Commit `142b93c`)

### Feature 2: Month-over-Month Net Worth Ticker (Dashboard) [COMPLETE]
- [x] Adjust comparison baseline: Compare current net worth to the closing net worth of the previous calendar month instead of all-time.
- [x] Update percentage/delta badge to reflect month-to-date trajectory.
- [x] Add inline month navigation chevrons to Net Worth hero card.
- [x] Fix phantom current-month delta heuristic for zero-activity months.
- [x] Lock in Account Balances section: individual account tickers display delta based on previous month's end amount.
- [x] Dynamic month alignment: Account balance updates bind to the month of the latest recorded ledger entries instead of system clock.
- [x] User verification: Tested and verified in Electron. (Commit `79ddea6`)

### Feature 3: Inline Balance Update UI & In-Place Account Modals [COMPLETE]
- [x] Separate numerical amount editing from account details (Name, Type, Category).
- [x] Clicking the pencil icon or the numerical balance edits the amount inline with Enter/Esc shortcuts.
- [x] Added Cog button (`Settings`) to edit account name, type, and category.
- [x] Fixed modal off-screen spawning by rendering Settings and Delete Safety cards directly in-place on top of the active account.
- [x] Added deletion safety confirmation card with ledger unlinking explanation.
- [x] Added global <kbd>Esc</kbd> key handler to cleanly dismiss any active edit/delete state.
- [x] User verification: Tested and verified working as intended.

### Feature 4: "Once-Off" Transaction Tagging & Categorization [NEXT UP]
- [ ] Allow assigning a "Once-Off" tag/flag to any transaction.
- [ ] Ensure the tag works harmoniously with existing category hierarchies (does not replace the category, but modifies how it is analyzed or budgeted).
- [ ] Add filter/toggle in analytics to include or exclude once-off items from recurring budget calculations.

---

## Pipeline Hardening & Polish Backlog (Lower Priority)
- [ ] Tighten release tag trigger pattern in `release.yml` with semantic versioning regex (e.g., `v[0-9]+.[0-9]+.[0-9]+`).
- [ ] Add automated SHA-256 asset checksum/hash generation to release workflow for integrity verification.
- [ ] Update `README.md` with screenshots and visual previews of the application interface.
