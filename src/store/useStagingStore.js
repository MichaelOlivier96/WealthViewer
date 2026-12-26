import { create } from 'zustand';
import { sqliteClient } from '../db/sqliteClient';
import { useFinanceStore } from './useFinanceStore';

export const useStagingStore = create((set, get) => ({
  pendingTransactions: [],
  balances: { opening: 0, closing: 0 },
  importLogs: [],
  isImporting: false,

  setImportLogs: (logs) => {
    set({ importLogs: logs });
  },

  setBalances: (balances) => {
    set({ balances });
  },

  addManualTransaction: () => {
    const newTx = {
      id: crypto.randomUUID(),
      date: new Date().toISOString().split('T')[0],
      raw_description: 'Manual Transaction',
      amount: 0,
      category_id: 'Uncategorized',
      is_verified: true,
      is_transfer: false,
      is_new: true // Helper for UI to start in edit mode
    };
    set((state) => ({
      pendingTransactions: [newTx, ...state.pendingTransactions]
    }));
  },

  addTransactions: (transactions) => {
    set((state) => ({
      pendingTransactions: [...state.pendingTransactions, ...transactions]
    }));
  },

  clearStaging: () => {
    set({ pendingTransactions: [], balances: { opening: 0, closing: 0 } });
  },

  updateTransaction: (id, updates) => {
    set((state) => ({
      pendingTransactions: state.pendingTransactions.map((tx) =>
        tx.id === id ? { ...tx, ...updates } : tx
      )
    }));
  },

  removeTransaction: (id) => {
    set((state) => ({
      pendingTransactions: state.pendingTransactions.filter((tx) => tx.id !== id)
    }));
  },

  commitToDatabase: async (accountId = 'default_account') => {
    const { pendingTransactions } = get();
    const { categories, loadTransactions } = useFinanceStore.getState();
    if (pendingTransactions.length === 0) return;

    set({ isImporting: true });
    try {
      // Create a map of name -> id for fast lookup
      const categoryMap = categories.reduce((acc, cat) => {
        acc[cat.name.toLowerCase()] = cat.id;
        return acc;
      }, {});

      // Get the 'Uncategorized' ID once
      const uncategorizedId = categoryMap['uncategorized'];

      const statements = pendingTransactions.map((tx) => {
        const catName = (tx.category_id || 'Uncategorized').toLowerCase();
        const catId = categoryMap[catName] || uncategorizedId;

        if (catId === undefined) {
          console.warn(`Category mapping failed for "${tx.category_id}". Falling back to NULL.`);
        }

        // Normalize any legacy slash date to ISO YYYY-MM-DD before persisting
        const isoDate = String(tx.date || '').replace(/\//g, '-');

        return {
          sql: `
            INSERT OR IGNORE INTO transactions 
            (id, date, raw_description, amount, category_id, account_id, is_verified, is_transfer)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `,
          params: [
            tx.id,
            isoDate,
            tx.raw_description,
            tx.amount,
            catId || null,
            accountId,
            tx.is_verified ? 1 : 0,
            tx.is_transfer ? 1 : 0
          ]
        };
      });

      // Execute all inserts inside a single atomic SQLite transaction (and trigger disk backup once)
      await sqliteClient.batch(statements);
      await sqliteClient.backupToDisk({ immediate: true });

      set({ pendingTransactions: [], balances: { opening: 0, closing: 0 } });
      await Promise.all([
        loadTransactions(),
        useFinanceStore.getState().loadAccounts(),
      ]);
    } catch (error) {
      console.error('Failed to commit transactions:', error);
      throw error;
    } finally {
      set({ isImporting: false });
    }
  }
}));
