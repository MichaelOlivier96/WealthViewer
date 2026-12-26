# WealthViewer: Project Roadmap & Handover Status

This document tracks overall project milestones, feature roadmaps, and handover notes between asynchronous agents. All agents must update this document upon completing a task or committing changes.

---

## Latest Handover Status

| Field | Current Value |
| :--- | :--- |
| **Last Updated** | 2026-12-06 |
| **Latest Commit** | `876770e` (+ local uncommitted Phase 3A + Phase 3B Features 4 & 6 awaiting user verification before commit & push) |
| **Active Status** | Completed Phase 3A (all 8 upgrades) and combined Phase 3B Features 4 & 6 (Account-Bound Ledger, Monthly `account_snapshots`, Inline Dashboard Manual Updates, Continuity Check, Start Fresh Reset) |
| **Next Action** | User verification in Electron & Dashboard UI feedback -> Commit & push -> Feature 5 ("Once-Off" Tagging) or Feature 7 (Unified Parser) |
| **Known Blockers** | None. Vite build, Capacitor copy, Electron build, and `wealthMath` unit checks passing cleanly. |

---

## Handover History Log

* **2026-12-06 (Agent - Session 3)**:
  * Completed all 8 **Phase 3A** Resilience, Architecture & DB Hygiene upgrades:
    * **Persistence & Auto-Backup**: Rewired fresh-OPFS startup restore in [`App.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/App.jsx), fixed exact Node `Buffer` slicing in [`electron/src/index.ts`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/electron/src/index.ts), synced `Reset DB` backup, and added automatic debounced disk backup on every write/batch mutation in [`sqliteClient.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/db/sqliteClient.js).
    * **Modularized `App.jsx`**: Extracted [`ImportView.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/ImportView.jsx) and [`LedgerView.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/LedgerView.jsx), slimming [`App.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/App.jsx) from ~844 lines to ~145 lines.
    * **Drag & Drop Responsiveness**: Added `pointer-events-none` on inner dropzone elements, `dragDepthRef` counter, window-wide file drop capture while on Import tab, and immediate processing spinner before parsing starts.
    * **Centralized Shared State**: Created [`useFinanceStore.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/store/useFinanceStore.js) for `transactions`, `accounts`, `categories`, and `rules`; wired all views to share one source of truth.
    * **Transactional Batch Commits**: Added atomic `BEGIN TRANSACTION ... COMMIT` (`batch`) execution in [`worker.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/db/worker.js) and updated [`useStagingStore.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/store/useStagingStore.js) and [`CategoryManager.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/CategoryManager.jsx) to use it.
    * **Dead Code & Parser Hygiene**: Removed legacy CDN-linked `fnbProcessor.js` and `universalPdfProcessor.js`, updated `testFnbFix.js`, and fixed `absa_pdf` categorization bug in [`pdfProcessor.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/processors/pdfProcessor.js).
    * **Electron Security**: Set `nodeIntegration: false` (with `contextIsolation: true`, `sandbox: false` for Capacitor preload) in [`electron/src/setup.ts`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/electron/src/setup.ts).
    * **ISO Date Standardization (`YYYY-MM-DD`)**: Added SQLite Migration 9 converting existing dates/months to ISO hyphens, updated all parsers to emit `YYYY-MM-DD`, and made [`Dashboard.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/Dashboard.jsx) timezone-safe.
  * Verified with `npm run build && npx cap copy electron && cd electron && npm run build` and Node processor tests. Ready for user verification in Electron before commit & GitHub push.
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

---

## Phase 3A: Core Resilience, Architecture & DB Hygiene [COMPLETE — AWAITING USER VERIFICATION]

### Upgrade 1: Persistence & Backup Reliability [COMPLETE]
- [x] Rewire Disk Backup Restore Stub on fresh OPFS startup ([`App.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/App.jsx), [`electron/src/index.ts`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/electron/src/index.ts)) with safe `Buffer` slicing and `Reset DB` sync.
- [x] Trigger automatic disk backup (`saveDbBackup`) after *all* mutations (manual transaction adds/edits, account balance updates, account settings, categories, rules) via [`sqliteClient.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/db/sqliteClient.js).

### Upgrade 2: Modularize `App.jsx` [COMPLETE]
- [x] Extract Import & Staging UI (`ImportView`, `BalanceVerification`, `StagingRow`, `ImportDebugLog`) into [`ImportView.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/ImportView.jsx).
- [x] Extract Verified Ledger wrapper (filters, Add Transaction modal, DB controls) into [`LedgerView.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/LedgerView.jsx).

### Upgrade 3: Fix Drag & Drop Responsiveness & Missed Fast Drops [COMPLETE]
- [x] Add `pointer-events-none` on inner dropzone elements and use an enter/leave depth counter to prevent `isDragging` flicker.
- [x] Capture fast drops anywhere on the Import tab reliably without being swallowed by global `window` listeners.
- [x] Add an immediate loading/processing indicator while PDF/CSV parsing runs.

### Upgrade 4: Centralize Shared App State (Zustand) [COMPLETE]
- [x] Unify `transactions`, `accounts`, `categories`, and `rules` loading/refreshing in [`useFinanceStore.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/store/useFinanceStore.js) so Dashboard, Accounts, Ledger, and Rules stay immediately in sync.

### Upgrade 5: Transactional Batch Commits [COMPLETE]
- [x] Wrap `commitToDatabase()` inserts (and multi-step category deletion) in a single atomic SQLite `BEGIN TRANSACTION ... COMMIT` (with `ROLLBACK` on error).

### Upgrade 6: Dead Code Cleanup & Parser Hygiene [COMPLETE]
- [x] Remove unused legacy files (`src/processors/fnbProcessor.js`, `src/processors/universalPdfProcessor.js`) that still referenced online CDN workers.
- [x] Fix `absa_pdf` in [`pdfProcessor.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/processors/pdfProcessor.js) passing empty string `''` to `categorizationEngine.categorize()`.

### Upgrade 7: Electron Security Hygiene [COMPLETE]
- [x] Set `nodeIntegration: false` (with `contextIsolation: true` and `sandbox: false` for Capacitor preload compatibility) in [`electron/src/setup.ts`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/electron/src/setup.ts).

### Upgrade 8: SQLite Database Cleanup & ISO Date Standardization (`YYYY-MM-DD`) [COMPLETE]
- [x] Add SQLite Migration 9 converting existing transaction dates (`YYYY/MM/DD` -> `YYYY-MM-DD`) and account `last_updated` (`YYYY/MM` -> `YYYY-MM`).
- [x] Update all parsers, UI filters, Dashboard date comparisons (timezone-safe), and manual entry forms to read/write ISO `YYYY-MM-DD`.

---

## Phase 3B: Feature Backlog [NEXT UP — ALIGN ON FEATURE 4 FIRST]

### Feature 4: Account-Bound Ledger & Transfer Bookkeeping Model [COMPLETE — AWAITING USER VERIFICATION]
- [x] Add account mode (`ledger` vs `manual`) and one-time `opening_balance` field on accounts (SQLite Migration 10) so Ledger Accounts only require setting an initial opening balance once.
- [x] Compute each Ledger Account's monthly opening/closing balances automatically from `opening_balance + SUM(transactions up to month end)` (including transfers) via [`wealthMath.js`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/logic/wealthMath.js).
- [x] Allow binding imported bank statements ([`ImportView.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/ImportView.jsx)) and manual transactions ([`LedgerView.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/LedgerView.jsx)) to specific Ledger Accounts, with Account filter & inline re-assignment in [`VirtualizedLedger.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/VirtualizedLedger.jsx).
- [x] Separate Net Worth math (includes all transactions per account so Ledger->Ledger and Ledger->Manual transfers never double-count) from Spending/Income charts (excludes `is_transfer = 1`).
- [x] Added Opening Balance Continuity Check on Import Data (with one-click "Set Opening Balance" on first statement import and gap warning on subsequent months).
- [x] Added "Start Fresh (Keep Categories & Rules)" reset tool in [`AccountManager.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/AccountManager.jsx).

### Feature 5: "Once-Off" Transaction Tagging & Categorization [NEXT UP]
- [ ] Allow assigning a "Once-Off" tag/flag to any transaction.
- [ ] Ensure the tag works harmoniously with existing category hierarchies (does not replace the category, but modifies how it is analyzed).
- [ ] Add filter/toggle in analytics to include or exclude once-off items from recurring calculations.

### Feature 6: Inline Manual Account Balance Updates on Dashboard & Monthly Snapshots [COMPLETE — AWAITING USER VERIFICATION]
- [x] Add `account_snapshots` table (`account_id`, `month`, `balance`, `updated_at`) in SQLite Migration 10 so each month preserves its own balance snapshot and typo fixes never corrupt the monthly delta.
- [x] Add inline balance update controls directly in the Dashboard **Account Balances** section ([`Dashboard.jsx`](file:///home/bastion/Documents/Antigravity/Projects/BudgetApp/src/components/Dashboard.jsx)) bound to **whichever month is currently selected on the Dashboard**.
- [x] Display clear `Updated YYYY-MM-DD` (and carried-forward month) indicators on each account card.
- [x] Ensure Dashboard updates immediately refresh Net Worth, monthly deltas, and SQLite persistence.

### Feature 7: Unified Auto-Detecting Bank Statement Parser
- [ ] Replace individual bank-specific parsers (FNB Current, FNB Credit, ABSA CSV, Discovery PDF) with a single unified auto-detecting parser.
- [ ] Remove the "Statement Source" dropdown so dropping any supported PDF or CSV automatically detects format and extracts dates, descriptions, signed amounts, and opening/closing balances.

### Feature 8: Optional Built-In Local LLM Financial Chat (Qwen3 14B)
- [ ] Add an opt-in Local LLM Chat panel inside WealthViewer (disabled/optional by default so users without local LLM hardware aren't impacted).
- [ ] Connect to a local OpenAI-compatible/Ollama endpoint (targeting **Qwen3 14B** on 12GB VRAM / 32GB RAM) with read-only SQLite query execution, schema prompt, and self-correction loop.

---

## Pipeline Hardening & Polish Backlog (Lower Priority)
- [ ] Tighten release tag trigger pattern in `release.yml` with semantic versioning regex (e.g., `v[0-9]+.[0-9]+.[0-9]+`).
- [ ] Add automated SHA-256 asset checksum/hash generation to release workflow for integrity verification.
- [ ] Update `README.md` with screenshots and visual previews of the application interface.
