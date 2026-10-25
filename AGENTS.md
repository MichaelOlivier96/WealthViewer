# WealthViewer: Multi-Agent Collaboration Protocol

This document governs the asynchronous collaboration protocol between AI agents working on the **WealthViewer** codebase. All agents operating in this workspace must follow these guidelines.

---

## 1. Project Overview & Environment

* **Application**: WealthViewer (directory: `BudgetApp`) — an offline-first personal net worth and budget management desktop application.
* **Tech Stack**:
  * Frontend: React 19, Tailwind CSS, Lucide Icons, Vite.
  * Database: SQLite 3 WASM with OPFS (Origin Private File System) in the browser, persisted to user profile via Electron.
  * Desktop Shell: Capacitor with Electron platform (`/electron`).
* **Core Build Commands**:
  * Build Web Assets: `npm run build`
  * Sync to Desktop Shell: `npx cap copy electron`
  * Launch Desktop App: `npm run electron:start`
  * *Rule*: Whenever UI/client code is changed, always run `npm run build && npx cap copy electron` to ensure the desktop bundle stays in sync.

---

## 2. Multi-Agent Asynchronous Protocol

Three AI agents work asynchronously on this project across different sessions. To prevent conflicts, regressions, and lost context, follow this strict handoff procedure.

### Step 1: Taking Over (Session Start)
Before proposing or making any changes:
1. **Read `TODO.md`**: Review the "Latest Handover Status" section to see what the previous agent completed, what decisions were made, and what the designated next action is.
2. **Review Git Log & Status**: Run `git status` and `git log -n 5` to confirm the working directory is clean and to review recent commit history.
3. **Verify Build Health**: Run `npm run build` to confirm the project currently builds with zero errors before introducing new changes.

### Step 2: During Execution
1. **Respect Existing Code & Comments**: Preserve existing comments, docstrings, and established architectural patterns.
2. **Safety & Data Integrity**: Never run operations that could delete or corrupt the local SQLite database. Confirm all destructive actions in the UI with safety checks.
3. **Focus on the Active Roadmap Item**: Stick to the active item in `TODO.md` unless the user explicitly redirects priorities.

### Step 3: Handing Over (Session End / Post-Commit)
After completing work or creating a git commit:
1. **Compile & Sync**: Ensure `npm run build && npx cap copy electron` completes successfully.
2. **Update `TODO.md`**:
   * Check off completed sub-tasks.
   * Update the **Latest Handover Status** table (Commit hash, Agent summary, What was tested, Immediate next action for the incoming agent).
3. **Provide Clear Context to User & Peer Agents**: Summarize what was completed and explicitly state the next step so the next agent can resume work instantly without ambiguity.
