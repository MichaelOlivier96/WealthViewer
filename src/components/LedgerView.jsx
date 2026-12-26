import React, { useState, useMemo, useEffect } from 'react';
import { Plus, X, ArrowLeftRight } from 'lucide-react';
import { sqliteClient } from '../db/sqliteClient';
import { useFinanceStore } from '../store/useFinanceStore';
import { isLedgerAccount } from '../logic/wealthMath';
import { VirtualizedLedger } from './VirtualizedLedger';

export function LedgerView() {
  const transactions = useFinanceStore((s) => s.transactions);
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const loadTransactions = useFinanceStore((s) => s.loadTransactions);
  const setError = useFinanceStore((s) => s.setError);

  const ledgerAccounts = useMemo(() => {
    const ledgers = accounts.filter((a) => isLedgerAccount(a));
    return [...ledgers].sort((a, b) => {
      if (a.id === 'default_account' && b.id !== 'default_account') return 1;
      if (b.id === 'default_account' && a.id !== 'default_account') return -1;
      return a.name.localeCompare(b.name);
    });
  }, [accounts]);

  const [filterMonth, setFilterMonth] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [filterAccount, setFilterAccount] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTransaction, setNewTransaction] = useState({
    date: '',
    description: '',
    category_id: 'Uncategorized',
    account_id: 'default_account',
    amount: 0,
    is_transfer: false,
  });

  useEffect(() => {
    if (ledgerAccounts.length > 0) {
      setNewTransaction((prev) => {
        const exists = ledgerAccounts.some((a) => a.id === prev.account_id);
        const hasCustom = ledgerAccounts.some((a) => a.id !== 'default_account');
        if (!exists || (prev.account_id === 'default_account' && hasCustom)) {
          return { ...prev, account_id: ledgerAccounts[0].id };
        }
        return prev;
      });
    }
  }, [ledgerAccounts]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      let matchMonth = true;
      if (filterMonth) {
        matchMonth = String(tx.date).startsWith(filterMonth);
      }
      let matchCategory = true;
      if (filterCategory !== 'All') {
        const catName = tx.category_name || 'Uncategorized';
        matchCategory = catName === filterCategory;
      }
      let matchAccount = true;
      if (filterAccount !== 'All') {
        matchAccount = tx.account_id === filterAccount;
      }
      return matchMonth && matchCategory && matchAccount;
    });
  }, [transactions, filterMonth, filterCategory, filterAccount]);

  const resetDatabase = async () => {
    if (!confirm('This will delete all transactions in the verified ledger. Are you sure?')) {
      return;
    }
    try {
      await sqliteClient.execute('DELETE FROM transactions', [], { skipBackup: true });
      await sqliteClient.backupToDisk({ immediate: true });
      await loadTransactions();
      window.location.reload();
    } catch (err) {
      console.error('Reset Database: CRITICAL FAILURE', err);
      setError('Reset failed: ' + err.message);
    }
  };

  const handleImportDatabase = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!confirm('This will completely replace your current database with the imported one. Are you sure?')) {
      e.target.value = '';
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      await sqliteClient.importDb(buffer);
      await sqliteClient.backupToDisk({ immediate: true });
      alert('Database imported successfully!');
      window.location.reload();
    } catch (err) {
      alert('Failed to import database: ' + err.message);
      console.error(err);
    }
    e.target.value = '';
  };

  const handleAddTransaction = async () => {
    try {
      const txId = crypto.randomUUID();
      const cat = categories.find((c) => c.name === newTransaction.category_id);
      const catId = cat ? cat.id : null;

      await sqliteClient.execute(
        'INSERT INTO transactions (id, date, raw_description, amount, category_id, account_id, is_transfer) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          txId,
          newTransaction.date,
          newTransaction.description.trim(),
          Math.round(newTransaction.amount * 100),
          catId,
          newTransaction.account_id || 'default_account',
          newTransaction.is_transfer ? 1 : 0,
        ]
      );
      setShowAddModal(false);
      setNewTransaction((prev) => ({
        date: '',
        description: '',
        category_id: 'Uncategorized',
        account_id: prev.account_id,
        amount: 0,
        is_transfer: false,
      }));
      await loadTransactions();
    } catch (err) {
      alert('Failed to add transaction: ' + err.message);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex justify-between items-center mb-2">
        <div>
          <h3 className="text-xl font-bold">Transaction History</h3>
          <p className="text-slate-500 text-xs mt-1">High-performance virtualized view of your wealth</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 text-xs bg-emerald-500 text-white rounded-lg shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 transition-colors flex items-center gap-2"
          >
            <Plus size={14} /> Add Transaction
          </button>
          <button
            onClick={resetDatabase}
            className="px-4 py-2 text-xs border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
          >
            Reset DB
          </button>
          <label className="px-4 py-2 text-xs bg-sky-500 text-white rounded-lg shadow-lg shadow-sky-500/20 cursor-pointer hover:bg-sky-600 transition-colors flex items-center justify-center">
            Import DB
            <input type="file" accept=".sqlite,.db" onChange={handleImportDatabase} className="hidden" />
          </label>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 bg-slate-900/50 p-4 rounded-xl border border-slate-800">
        <div className="flex flex-col">
          <label className="text-xs text-slate-500 mb-1">Month</label>
          <input
            type="month"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white outline-none focus:border-sky-500"
          />
        </div>
        <div className="flex flex-col min-w-[180px]">
          <label className="text-xs text-slate-500 mb-1">Account</label>
          <select
            value={filterAccount}
            onChange={(e) => setFilterAccount(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white outline-none focus:border-sky-500"
          >
            <option value="All">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col min-w-[180px]">
          <label className="text-xs text-slate-500 mb-1">Category</label>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white outline-none focus:border-sky-500"
          >
            <option value="All">All Categories</option>
            <option value="Uncategorized">Uncategorized</option>
            {categories.filter((c) => c.name !== 'Uncategorized').map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col justify-end">
          <button
            onClick={() => { setFilterMonth(''); setFilterCategory('All'); setFilterAccount('All'); }}
            className="px-3 py-1.5 text-sm text-slate-400 hover:text-white transition-colors"
          >
            Clear Filters
          </button>
        </div>
      </div>

      <VirtualizedLedger transactions={filteredTransactions} onUpdate={loadTransactions} />

      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-slate-900 border border-slate-700 p-6 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-white">Add Transaction</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-500 hover:text-slate-300">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Ledger Account</label>
                <select
                  value={newTransaction.account_id}
                  onChange={(e) => setNewTransaction({ ...newTransaction, account_id: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-sm text-white outline-none"
                >
                  {ledgerAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Date</label>
                <input
                  type="date"
                  value={newTransaction.date}
                  onChange={(e) => setNewTransaction({ ...newTransaction, date: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Description</label>
                <input
                  type="text"
                  value={newTransaction.description}
                  onChange={(e) => setNewTransaction({ ...newTransaction, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-sm text-white outline-none"
                  placeholder="e.g., Grocery Store"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-1">Category</label>
                  <select
                    value={newTransaction.category_id}
                    onChange={(e) => setNewTransaction({ ...newTransaction, category_id: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-sm text-white outline-none"
                  >
                    <option value="Uncategorized">Uncategorized</option>
                    {categories.filter((c) => c.name !== 'Uncategorized').map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-1">Amount</label>
                  <input
                    type="number"
                    value={newTransaction.amount}
                    onChange={(e) => setNewTransaction({ ...newTransaction, amount: parseFloat(e.target.value || 0) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-sm text-white outline-none font-mono"
                    step="0.01"
                  />
                </div>
              </div>
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => setNewTransaction({ ...newTransaction, is_transfer: !newTransaction.is_transfer })}
                  className={`flex items-center gap-2 px-4 py-2 border rounded-xl text-xs font-bold transition-all ${newTransaction.is_transfer ? 'bg-sky-500/20 border-sky-500/50 text-sky-400' : 'bg-slate-950 border-slate-700 text-slate-500 hover:border-slate-600'}`}
                >
                  <ArrowLeftRight size={14} /> {newTransaction.is_transfer ? 'Transfer' : 'Regular'}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-slate-800">
              <button onClick={() => setShowAddModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white">Cancel</button>
              <button
                onClick={handleAddTransaction}
                disabled={!newTransaction.date || !newTransaction.description.trim()}
                className="px-6 py-2 text-sm bg-sky-500 text-white rounded-lg shadow-lg shadow-sky-500/20 hover:bg-sky-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
