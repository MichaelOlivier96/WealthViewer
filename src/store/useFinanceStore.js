import { create } from 'zustand';
import { sqliteClient } from '../db/sqliteClient';
import { categorizationEngine } from '../logic/categorizationEngine';
import { getTodayIsoDate } from '../logic/wealthMath';

export const useFinanceStore = create((set, get) => ({
  transactions: [],
  accounts: [],
  snapshots: [],
  categories: [],
  rules: [],
  error: null,

  setError: (error) => set({ error }),

  loadTransactions: async () => {
    try {
      const rows = await sqliteClient.query(`
        SELECT t.*, c.name as category_name, a.name as account_name 
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        LEFT JOIN accounts a ON t.account_id = a.id
        ORDER BY t.date DESC
      `);
      set({ transactions: rows });
    } catch (err) {
      console.error('Failed to load transactions:', err);
      set({ error: 'Query failed: ' + err.message });
    }
  },

  loadAccounts: async () => {
    try {
      const rows = await sqliteClient.query('SELECT * FROM accounts ORDER BY name ASC');
      set({ accounts: rows });
    } catch (err) {
      console.error('Failed to load accounts:', err);
    }
  },

  loadSnapshots: async () => {
    try {
      const rows = await sqliteClient.query(
        'SELECT * FROM account_snapshots ORDER BY month ASC, account_id ASC'
      );
      set({ snapshots: rows });
    } catch (err) {
      console.error('Failed to load account snapshots:', err);
    }
  },

  loadCategories: async () => {
    try {
      const rows = await sqliteClient.query('SELECT * FROM categories ORDER BY name ASC');
      set({ categories: rows });
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  },

  loadRules: async () => {
    try {
      const rows = await sqliteClient.query(`
        SELECT r.id, r.keyword, c.name as category_name 
        FROM category_rules r
        JOIN categories c ON r.category_id = c.id
        ORDER BY r.keyword ASC
      `);
      set({ rules: rows });
      categorizationEngine.setRules(rows);
    } catch (err) {
      console.error('Failed to load rules:', err);
    }
  },

  loadAll: async () => {
    const state = get();
    await Promise.all([
      state.loadTransactions(),
      state.loadAccounts(),
      state.loadSnapshots(),
      state.loadCategories(),
      state.loadRules(),
    ]);
  },

  /**
   * Upsert a manual account's balance snapshot for a specific ISO month (YYYY-MM).
   * Also keeps accounts.current_balance / last_updated in sync with the latest snapshot
   * so simple SQL queries (e.g. from a local LLM) always see up-to-date numbers.
   */
  upsertManualSnapshot: async (accountId, monthStr, balanceCents) => {
    const cleanMonth = String(monthStr).replace(/\//g, '-').substring(0, 7);
    const updatedAt = getTodayIsoDate();
    const roundedCents = Math.round(balanceCents);

    await sqliteClient.execute(
      `INSERT INTO account_snapshots (account_id, month, balance, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(account_id, month) DO UPDATE SET
         balance = excluded.balance,
         updated_at = excluded.updated_at`,
      [accountId, cleanMonth, roundedCents, updatedAt]
    );

    // Sync latest snapshot onto accounts table for convenience & backward compatibility
    const latestRows = await sqliteClient.query(
      'SELECT month, balance FROM account_snapshots WHERE account_id = ? ORDER BY month DESC LIMIT 2',
      [accountId]
    );
    if (latestRows.length > 0) {
      const latest = latestRows[0];
      const prior = latestRows[1];
      await sqliteClient.execute(
        'UPDATE accounts SET current_balance = ?, previous_balance = ?, last_updated = ? WHERE id = ?',
        [latest.balance, prior ? prior.balance : 0, latest.month, accountId]
      );
    }

    await Promise.all([get().loadSnapshots(), get().loadAccounts()]);
  },

  /**
   * Update a Ledger Account's one-time initial opening balance (in cents).
   */
  updateLedgerOpeningBalance: async (accountId, openingCents) => {
    const roundedCents = Math.round(openingCents);
    await sqliteClient.execute(
      'UPDATE accounts SET opening_balance = ? WHERE id = ?',
      [roundedCents, accountId]
    );
    await get().loadAccounts();
  },

  /**
   * Clean fresh-start reset: clears all transactions and balance snapshots and resets
   * account balances to 0 while preserving all Categories and Categorization Rules.
   */
  startFreshReset: async () => {
    await sqliteClient.batch(
      [
        { sql: 'DELETE FROM transactions', params: [] },
        { sql: 'DELETE FROM account_snapshots', params: [] },
        { sql: 'UPDATE accounts SET current_balance = 0, previous_balance = 0, opening_balance = 0', params: [] },
      ],
      { skipBackup: true }
    );
    await sqliteClient.backupToDisk({ immediate: true });
    await get().loadAll();
  },
}));
