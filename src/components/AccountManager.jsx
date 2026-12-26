import React, { useState, useEffect, useMemo } from 'react';
import { sqliteClient } from '../db/sqliteClient';
import { useFinanceStore } from '../store/useFinanceStore';
import {
  Wallet, Plus, Trash2, CreditCard, PiggyBank, ShieldCheck, Check, X,
  Settings, Pencil, AlertTriangle, RotateCcw, Clock
} from 'lucide-react';
import {
  isLedgerAccount,
  getLedgerAccountBalanceCents,
  getLatestManualSnapshot,
  formatMonthStr,
} from '../logic/wealthMath';

const SUBTYPES = {
  checkings: ['General', 'Joint', 'Business'],
  savings: ['CryptoCurrency', 'Long-Term', 'Short-Term', 'Other'],
  credit: ['General', 'Rewards', 'Business'],
  investment: ['CryptoCurrency', 'Property', 'Stocks', 'Long-Term', 'Short-Term', 'Other'],
  loan: ['Long-Term', 'Short-Term', 'Other']
};

export function AccountManager() {
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const snapshots = useFinanceStore((s) => s.snapshots);
  const loadAccounts = useFinanceStore((s) => s.loadAccounts);
  const loadSnapshots = useFinanceStore((s) => s.loadSnapshots);
  const upsertManualSnapshot = useFinanceStore((s) => s.upsertManualSnapshot);
  const updateLedgerOpeningBalance = useFinanceStore((s) => s.updateLedgerOpeningBalance);
  const startFreshReset = useFinanceStore((s) => s.startFreshReset);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('checkings');
  const [newSubType, setNewSubType] = useState('General');
  const [newTrackingMode, setNewTrackingMode] = useState('ledger');
  const [newOpeningBalance, setNewOpeningBalance] = useState('0');

  // Inline balance / opening-balance editing
  const [editingBalanceId, setEditingBalanceId] = useState(null);
  const [tempBalance, setTempBalance] = useState('');
  const [tempSnapshotMonth, setTempSnapshotMonth] = useState('');

  // Account details editing (Cog / Settings card)
  const [editingAccount, setEditingAccount] = useState(null);
  const [editDetails, setEditDetails] = useState({
    name: '',
    type: 'checkings',
    account_type: 'General',
    tracking_mode: 'manual',
  });

  // Safety checks
  const [accountToDelete, setAccountToDelete] = useState(null);
  const [confirmStartFresh, setConfirmStartFresh] = useState(false);

  // Default snapshot month for Accounts tab: latest transaction month (matches month-behind review), else current month
  const defaultSnapshotMonth = useMemo(() => {
    if (transactions.length > 0 && transactions[0].date) {
      return String(transactions[0].date).substring(0, 7).replace(/\//g, '-');
    }
    return formatMonthStr(new Date());
  }, [transactions]);

  useEffect(() => {
    loadAccounts();
    loadSnapshots();
  }, [loadAccounts, loadSnapshots]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setEditingAccount(null);
        setAccountToDelete(null);
        setEditingBalanceId(null);
        setConfirmStartFresh(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    setNewSubType(SUBTYPES[newType]?.[0] || 'General');
    // Sensible default tracking mode based on account type
    if (newType === 'checkings' || newType === 'credit') {
      setNewTrackingMode('ledger');
    } else {
      setNewTrackingMode('manual');
    }
  }, [newType]);

  const addAccount = async () => {
    const trimmedName = newName.trim();
    if (!trimmedName) return;
    const id = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || crypto.randomUUID();
    const openingCents = Math.round(parseFloat(newOpeningBalance || 0) * 100) || 0;

    try {
      await sqliteClient.execute(
        'INSERT INTO accounts (id, name, type, account_type, tracking_mode, opening_balance, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          trimmedName,
          newType,
          newSubType,
          newTrackingMode,
          newTrackingMode === 'ledger' ? openingCents : 0,
          defaultSnapshotMonth,
        ]
      );

      if (newTrackingMode === 'manual' && openingCents !== 0) {
        await upsertManualSnapshot(id, defaultSnapshotMonth, openingCents);
      } else {
        await loadAccounts();
      }

      setNewName('');
      setNewOpeningBalance('0');
    } catch (err) {
      alert('Failed to add account: ' + err.message);
    }
  };

  const confirmDeleteAccount = async () => {
    if (!accountToDelete) return;
    if (accountToDelete.id === 'default_account') {
      alert('Cannot delete the default account.');
      setAccountToDelete(null);
      return;
    }
    try {
      await sqliteClient.batch([
        { sql: 'UPDATE transactions SET account_id = ? WHERE account_id = ?', params: ['default_account', accountToDelete.id] },
        { sql: 'DELETE FROM account_snapshots WHERE account_id = ?', params: [accountToDelete.id] },
        { sql: 'DELETE FROM accounts WHERE id = ?', params: [accountToDelete.id] },
      ]);
      setAccountToDelete(null);
      await useFinanceStore.getState().loadAll();
    } catch (err) {
      alert('Delete failed: ' + err.message);
    }
  };

  const handleSaveBalance = async (acc) => {
    const parsed = parseFloat(tempBalance);
    if (Number.isNaN(parsed)) {
      alert('Please enter a valid number.');
      return;
    }
    const cents = Math.round(parsed * 100);
    try {
      if (isLedgerAccount(acc)) {
        await updateLedgerOpeningBalance(acc.id, cents);
      } else {
        const monthToSave = tempSnapshotMonth || defaultSnapshotMonth;
        await upsertManualSnapshot(acc.id, monthToSave, cents);
      }
      setEditingBalanceId(null);
    } catch (err) {
      alert('Update failed: ' + err.message);
    }
  };

  const startEditDetails = (acc) => {
    setEditingAccount(acc);
    setEditDetails({
      name: acc.name,
      type: acc.type,
      account_type: acc.account_type || SUBTYPES[acc.type]?.[0] || 'General',
      tracking_mode: isLedgerAccount(acc) ? 'ledger' : 'manual',
    });
  };

  const handleEditTypeChange = (e) => {
    const t = e.target.value;
    setEditDetails({ ...editDetails, type: t, account_type: SUBTYPES[t]?.[0] || 'General' });
  };

  const saveEditDetails = async () => {
    if (!editingAccount) return;
    try {
      await sqliteClient.execute(
        'UPDATE accounts SET name = ?, type = ?, account_type = ?, tracking_mode = ? WHERE id = ?',
        [
          editDetails.name.trim(),
          editDetails.type,
          editDetails.account_type,
          editDetails.tracking_mode,
          editingAccount.id,
        ]
      );
      setEditingAccount(null);
      await loadAccounts();
    } catch (err) {
      alert('Failed to save account details: ' + err.message);
    }
  };

  const handleStartFresh = async () => {
    try {
      await startFreshReset();
      setConfirmStartFresh(false);
      alert('Fresh start complete! Transactions and balance snapshots cleared; your Categories and Rules were preserved.');
    } catch (err) {
      alert('Start Fresh failed: ' + err.message);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <section className="glass-card p-8">
        <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
          <Wallet className="text-sky-400" />
          Account Management
        </h3>

        {/* Add Account Form */}
        <div className="space-y-4 mb-8 bg-slate-800/30 p-6 rounded-2xl border border-slate-800/50">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Account Name</label>
              <input
                type="text"
                placeholder="e.g. FNB Current, FNB Credit, EasyEquities"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none focus:ring-2 focus:ring-sky-500/50"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Type</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none"
              >
                <option value="checkings">Checkings</option>
                <option value="savings">Savings</option>
                <option value="credit">Credit Card</option>
                <option value="investment">Investment</option>
                <option value="loan">Loan</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Sub-Type</label>
              <select
                value={newSubType}
                onChange={(e) => setNewSubType(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none"
              >
                {(SUBTYPES[newType] || ['General']).map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-slate-800/60">
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Tracking Mode</label>
              <select
                value={newTrackingMode}
                onChange={(e) => setNewTrackingMode(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none"
              >
                <option value="ledger">Ledger (Driven by Imported Statements)</option>
                <option value="manual">Manual (Monthly Balance Snapshots)</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">
                {newTrackingMode === 'ledger' ? 'Initial Opening Balance (R)' : `Starting Balance (${defaultSnapshotMonth})`}
              </label>
              <input
                type="number"
                step="0.01"
                value={newOpeningBalance}
                onChange={(e) => setNewOpeningBalance(e.target.value)}
                placeholder="0.00"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-white font-mono outline-none focus:ring-2 focus:ring-sky-500/50"
              />
            </div>
            <div className="md:col-span-3 flex items-end">
              <button
                onClick={addAccount}
                disabled={!newName.trim()}
                className="w-full justify-center px-6 py-2 bg-sky-500 text-white rounded-xl font-bold shadow-lg shadow-sky-500/20 hover:bg-sky-600 transition-all flex items-center gap-2 disabled:opacity-50"
              >
                <Plus size={18} /> Add Account
              </button>
            </div>
          </div>
        </div>

        {/* Account List */}
        <div className="grid grid-cols-1 gap-4">
          {accounts.map((acc) => {
            const ledgerMode = isLedgerAccount(acc);
            const liveLedgerCents = ledgerMode ? getLedgerAccountBalanceCents(acc, transactions) : 0;
            const latestSnap = !ledgerMode ? getLatestManualSnapshot(acc.id, snapshots) : null;
            const manualDisplayCents = latestSnap ? latestSnap.balance : Math.round(acc.current_balance || 0);

            // Case 1: Account Settings (Cog) Form In-Place
            if (editingAccount?.id === acc.id) {
              return (
                <div
                  key={acc.id}
                  className="p-6 bg-slate-900 rounded-2xl border-2 border-sky-500/60 shadow-2xl animate-slide-up"
                >
                  <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-800">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      <Settings className="text-sky-400" size={20} />
                      Account Settings: <span className="text-sky-400 font-mono">{acc.name}</span>
                    </h3>
                    <button
                      onClick={() => setEditingAccount(null)}
                      className="text-slate-500 hover:text-slate-300 transition-colors p-1"
                      title="Close (Esc)"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Account Name</label>
                      <input
                        type="text"
                        value={editDetails.name}
                        onChange={(e) => setEditDetails({ ...editDetails, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveEditDetails();
                        }}
                        autoFocus
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:ring-2 focus:ring-sky-500/50"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Tracking Mode</label>
                      <select
                        value={editDetails.tracking_mode}
                        onChange={(e) => setEditDetails({ ...editDetails, tracking_mode: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:ring-2 focus:ring-sky-500/50"
                      >
                        <option value="ledger">Ledger (Driven by Imported Statements)</option>
                        <option value="manual">Manual (Monthly Balance Snapshots)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Type</label>
                      <select
                        value={editDetails.type}
                        onChange={handleEditTypeChange}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:ring-2 focus:ring-sky-500/50"
                      >
                        <option value="checkings">Checkings</option>
                        <option value="savings">Savings</option>
                        <option value="credit">Credit Card</option>
                        <option value="investment">Investment</option>
                        <option value="loan">Loan</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Sub-Type</label>
                      <select
                        value={editDetails.account_type}
                        onChange={(e) => setEditDetails({ ...editDetails, account_type: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:ring-2 focus:ring-sky-500/50"
                      >
                        {(SUBTYPES[editDetails.type] || ['General']).map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      onClick={() => setEditingAccount(null)}
                      className="px-5 py-2.5 text-sm text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveEditDetails}
                      className="px-5 py-2.5 text-sm bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-xl shadow-lg shadow-sky-500/20 transition-all flex items-center gap-2"
                    >
                      <Check size={16} /> Save Changes
                    </button>
                  </div>
                </div>
              );
            }

            // Case 2: Safety Confirmation (Trash) In-Place
            if (accountToDelete?.id === acc.id) {
              return (
                <div
                  key={acc.id}
                  className="p-6 bg-slate-900 rounded-2xl border-2 border-rose-500/60 shadow-2xl animate-slide-up"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center shrink-0 text-rose-400">
                        <AlertTriangle size={24} />
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white flex items-center gap-2">
                          Delete Account <span className="text-rose-400 font-mono">"{acc.name}"</span>?
                        </h4>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          Safety check: Existing transactions will remain preserved in your ledger (re-assigned to Main Account), and any snapshots for this account will be removed.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                      <button
                        onClick={() => setAccountToDelete(null)}
                        className="px-4 py-2.5 text-sm text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={confirmDeleteAccount}
                        className="px-5 py-2.5 text-sm bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl shadow-lg shadow-rose-500/20 transition-all flex items-center gap-2"
                      >
                        <Trash2 size={16} /> Delete Account
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            // Case 3: Normal Account Row
            const isDimmed = Boolean(editingAccount || accountToDelete);
            return (
              <div
                key={acc.id}
                className={`p-6 bg-slate-950/50 rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-4 hover:border-slate-700 transition-all group ${
                  isDimmed ? 'opacity-40 pointer-events-none' : ''
                }`}
              >
                {/* Account Identity */}
                <div className="flex items-center gap-4 flex-1 min-w-[200px]">
                  <div className="w-12 h-12 rounded-xl bg-slate-900 flex items-center justify-center text-sky-400 group-hover:bg-sky-500/10 transition-colors shrink-0">
                    {acc.type === 'credit' ? <CreditCard size={24} /> : <PiggyBank size={24} />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-base">{acc.name}</span>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        ledgerMode
                          ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                          : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      }`}>
                        {ledgerMode ? 'Ledger' : 'Manual'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 uppercase tracking-widest mt-0.5">
                      {acc.type} • {acc.account_type || 'General'}
                    </div>
                    {!ledgerMode && latestSnap && (
                      <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-1">
                        <Clock size={11} />
                        <span>Latest snapshot: {latestSnap.month} (updated {latestSnap.updated_at})</span>
                      </div>
                    )}
                    {ledgerMode && (
                      <div className="text-[11px] text-slate-500 mt-1 font-mono">
                        Calculated balance: <span className="text-slate-300 font-bold">R{(liveLedgerCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Balance / Opening Balance & Action Buttons */}
                <div className="flex items-center gap-5 px-6 border-l border-slate-800">
                  <div className="text-right">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      {ledgerMode ? 'Opening Balance' : 'Latest Value'}
                    </div>
                    {editingBalanceId === acc.id ? (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {!ledgerMode && (
                          <input
                            type="month"
                            value={tempSnapshotMonth}
                            onChange={(e) => setTempSnapshotMonth(e.target.value)}
                            className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-sky-500"
                            title="Snapshot month"
                          />
                        )}
                        <span className="text-slate-400 text-sm font-mono font-bold">R</span>
                        <input
                          type="number"
                          step="0.01"
                          autoFocus
                          value={tempBalance}
                          onChange={(e) => setTempBalance(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveBalance(acc);
                            if (e.key === 'Escape') setEditingBalanceId(null);
                          }}
                          className="w-32 bg-slate-900 border border-sky-500 rounded-xl px-3 py-1.5 text-base font-mono text-white outline-none focus:ring-2 focus:ring-sky-500/50 shadow-inner"
                        />
                        <button
                          onClick={() => handleSaveBalance(acc)}
                          title="Save (Enter)"
                          className="p-2 bg-emerald-500 text-white rounded-xl hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
                        >
                          <Check size={16} />
                        </button>
                        <button
                          onClick={() => setEditingBalanceId(null)}
                          title="Cancel (Esc)"
                          className="p-2 bg-slate-800 text-slate-400 hover:text-white rounded-xl hover:bg-slate-700 transition-all"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div
                        onClick={() => {
                          setEditingBalanceId(acc.id);
                          setTempBalance(((ledgerMode ? (acc.opening_balance || 0) : manualDisplayCents) / 100).toFixed(2));
                          setTempSnapshotMonth(defaultSnapshotMonth);
                        }}
                        className="text-lg font-mono font-bold text-sky-400 cursor-pointer hover:text-sky-300 transition-colors"
                        title={ledgerMode ? 'Click to edit initial opening balance' : 'Click to record monthly snapshot'}
                      >
                        R{((ledgerMode ? (acc.opening_balance || 0) : manualDisplayCents) / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1 border-l border-slate-800/80 pl-4">
                    <button
                      onClick={() => {
                        setEditingBalanceId(acc.id);
                        setTempBalance(((ledgerMode ? (acc.opening_balance || 0) : manualDisplayCents) / 100).toFixed(2));
                        setTempSnapshotMonth(defaultSnapshotMonth);
                      }}
                      className={`p-2 rounded-xl transition-colors ${
                        editingBalanceId === acc.id
                          ? 'text-sky-400 bg-sky-500/10'
                          : 'text-slate-500 hover:text-sky-400 hover:bg-slate-800'
                      }`}
                      title={ledgerMode ? 'Edit initial opening balance' : 'Record monthly balance snapshot'}
                    >
                      <Pencil size={18} />
                    </button>

                    {acc.id !== 'default_account' && (
                      <button
                        onClick={() => startEditDetails(acc)}
                        className="p-2 text-slate-500 hover:text-sky-400 hover:bg-slate-800 rounded-xl transition-colors"
                        title="Account settings (Name, Type, Tracking Mode)"
                      >
                        <Settings size={18} />
                      </button>
                    )}

                    {acc.id !== 'default_account' && (
                      <button
                        onClick={() => setAccountToDelete(acc)}
                        className="p-2 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-xl transition-colors"
                        title="Delete account"
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Portability & Fresh Start Section */}
      <section className="glass-card p-8 space-y-6">
        <div>
          <h3 className="text-xl font-bold mb-2 flex items-center gap-2">
            <ShieldCheck className="text-emerald-400" />
            Data Portability & Maintenance
          </h3>
          <p className="text-slate-500 text-sm">
            Your data is stored locally in this app. Export a backup before starting fresh or migrating to another machine.
          </p>
        </div>

        <div className="flex flex-wrap gap-4">
          <button
            onClick={async () => {
              const buffer = await sqliteClient.exportDb();
              if (window.electronAPI) {
                await window.electronAPI.exportDbManual(buffer);
              } else {
                const blob = new Blob([buffer], { type: 'application/x-sqlite3' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'budget_backup.sqlite';
                a.click();
              }
            }}
            className="px-6 py-3 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-xl font-bold hover:bg-emerald-500/20 transition-all flex items-center gap-2"
          >
            <ShieldCheck size={18} /> Export SQLite Database
          </button>

          <button
            onClick={() => setConfirmStartFresh(true)}
            className="px-6 py-3 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-xl font-bold hover:bg-amber-500/20 transition-all flex items-center gap-2"
          >
            <RotateCcw size={18} /> Start Fresh (Keep Categories & Rules)
          </button>
        </div>

        {confirmStartFresh && (
          <div className="p-6 bg-slate-900 rounded-2xl border-2 border-amber-500/60 shadow-2xl animate-slide-up">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0 text-amber-400">
                  <AlertTriangle size={24} />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">Start Fresh on Transactions & Balances?</h4>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    This clears all imported transactions and monthly balance snapshots and resets account balances to R0.00.
                    Your <strong className="text-slate-200">Categories</strong>, <strong className="text-slate-200">Keyword Rules</strong>, and <strong className="text-slate-200">Account list</strong> stay intact.
                    We recommend clicking <em>Export SQLite Database</em> first.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                <button
                  onClick={() => setConfirmStartFresh(false)}
                  className="px-4 py-2.5 text-sm text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleStartFresh}
                  className="px-5 py-2.5 text-sm bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center gap-2"
                >
                  <RotateCcw size={16} /> Confirm Fresh Start
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
