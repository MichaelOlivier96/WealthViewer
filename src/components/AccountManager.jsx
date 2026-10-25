import React, { useState, useEffect } from 'react';
import { sqliteClient } from '../db/sqliteClient';
import { 
  Wallet, 
  Plus, 
  Trash2, 
  CreditCard, 
  PiggyBank, 
  ShieldCheck, 
  Check, 
  X, 
  Settings, 
  Pencil, 
  AlertTriangle 
} from 'lucide-react';

const SUBTYPES = {
  checkings: ['General', 'Joint', 'Business'],
  savings: ['CryptoCurrency', 'Long-Term', 'Short-Term', 'Other'],
  credit: ['General', 'Rewards', 'Business'],
  investment: ['CryptoCurrency', 'Property', 'Stocks', 'Long-Term', 'Short-Term', 'Other'],
  loan: ['Long-Term', 'Short-Term', 'Other']
};

export function AccountManager() {
  const [accounts, setAccounts] = useState([]);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('checkings');
  const [newSubType, setNewSubType] = useState('General');
  
  // Balance editing
  const [editingBalanceId, setEditingBalanceId] = useState(null);
  const [tempBalance, setTempBalance] = useState('');
  
  // Account details editing (Cog / Settings modal)
  const [editingAccount, setEditingAccount] = useState(null);
  const [editDetails, setEditDetails] = useState({ name: '', type: 'checkings', account_type: 'General' });

  // Safety check for account deletion modal
  const [accountToDelete, setAccountToDelete] = useState(null);

  const loadAccounts = async () => {
    const rows = await sqliteClient.query('SELECT * FROM accounts ORDER BY name ASC');
    setAccounts(rows);
  };

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setEditingAccount(null);
        setAccountToDelete(null);
        setEditingBalanceId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    setNewSubType(SUBTYPES[newType]?.[0] || 'General');
  }, [newType]);

  const addAccount = async () => {
    if (!newName) return;
    const id = newName.toLowerCase().replace(/\s+/g, '_');
    try {
      await sqliteClient.execute(
        'INSERT INTO accounts (id, name, type, account_type) VALUES (?, ?, ?, ?)',
        [id, newName, newType, newSubType]
      );
      setNewName('');
      loadAccounts();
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
      await sqliteClient.execute('DELETE FROM accounts WHERE id = ?', [accountToDelete.id]);
      setAccountToDelete(null);
      loadAccounts();
    } catch (err) {
      alert('Delete failed: ' + err.message);
    }
  };

  const updateBalance = async (id, amount) => {
    try {
      // Get current balance first
      const acc = accounts.find(a => a.id === id);
      const oldCents = acc ? acc.current_balance : 0;
      
      // Store as cents
      const cents = Math.round(parseFloat(amount) * 100);

      // Automatically align with the month of the latest recorded ledger entries
      const latestTx = await sqliteClient.query('SELECT MAX(date) as maxDate FROM transactions');
      let targetMonthStr = '';
      if (latestTx?.[0]?.maxDate) {
        targetMonthStr = latestTx[0].maxDate.substring(0, 7);
      } else {
        const now = new Date();
        targetMonthStr = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
      }

      await sqliteClient.execute(
        'UPDATE accounts SET previous_balance = ?, current_balance = ?, last_updated = ? WHERE id = ?',
        [oldCents, cents, targetMonthStr, id]
      );
      setEditingBalanceId(null);
      loadAccounts();
    } catch (err) {
      alert('Update failed: ' + err.message);
    }
  };

  const startEditDetails = (acc) => {
    setEditingAccount(acc);
    setEditDetails({ 
      name: acc.name, 
      type: acc.type, 
      account_type: acc.account_type || SUBTYPES[acc.type]?.[0] || 'General' 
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
        'UPDATE accounts SET name = ?, type = ?, account_type = ? WHERE id = ?',
        [editDetails.name, editDetails.type, editDetails.account_type, editingAccount.id]
      );
      setEditingAccount(null);
      loadAccounts();
    } catch (err) {
      alert('Failed to save account details: ' + err.message);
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
        <div className="flex gap-4 mb-8 bg-slate-800/30 p-6 rounded-2xl border border-slate-800/50">
          <div className="flex-1">
            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Account Name</label>
            <input 
              type="text" 
              placeholder="e.g. Discovery Credit, FNB Savings, Investment Portfolio" 
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none focus:ring-2 focus:ring-sky-500/50"
            />
          </div>
          <div className="w-40">
            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Type</label>
            <select 
              value={newType}
              onChange={e => setNewType(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none"
            >
              <option value="checkings">Checkings</option>
              <option value="savings">Savings</option>
              <option value="credit">Credit Card</option>
              <option value="investment">Investment</option>
              <option value="loan">Loan</option>
            </select>
          </div>
          <div className="w-48">
            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Sub-Type</label>
            <select 
              value={newSubType}
              onChange={e => setNewSubType(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none"
            >
              {(SUBTYPES[newType] || ['General']).map(st => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button 
              onClick={addAccount}
              className="px-6 py-2 bg-sky-500 text-white rounded-xl font-bold shadow-lg shadow-sky-500/20 hover:bg-sky-600 transition-all flex items-center gap-2"
            >
              <Plus size={18} /> Add
            </button>
          </div>
        </div>

        {/* Account List */}
        <div className="grid grid-cols-1 gap-4">
          {accounts.map(acc => {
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
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Account Name</label>
                      <input 
                        type="text" 
                        value={editDetails.name} 
                        onChange={e => setEditDetails({...editDetails, name: e.target.value})}
                        onKeyDown={e => {
                          if (e.key === 'Enter') saveEditDetails();
                        }}
                        autoFocus
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:ring-2 focus:ring-sky-500/50"
                      />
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
                        onChange={e => setEditDetails({...editDetails, account_type: e.target.value})}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:ring-2 focus:ring-sky-500/50"
                      >
                        {(SUBTYPES[editDetails.type] || ['General']).map(st => (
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
                          Safety check: Existing transactions will remain preserved in your ledger, but will become unlinked.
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
                className={`p-6 bg-slate-950/50 rounded-2xl border border-slate-800 flex items-center justify-between hover:border-slate-700 transition-all group ${
                  isDimmed ? 'opacity-40 pointer-events-none' : ''
                }`}
              >
                {/* Account Identity */}
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-12 h-12 rounded-xl bg-slate-900 flex items-center justify-center text-sky-400 group-hover:bg-sky-500/10 transition-colors">
                    {acc.type === 'credit' ? <CreditCard size={24} /> : <PiggyBank size={24} />}
                  </div>
                  <div>
                    <div className="font-bold text-white text-base">{acc.name}</div>
                    <div className="text-xs text-slate-500 uppercase tracking-widest">{acc.type} • {acc.account_type || 'General'}</div>
                  </div>
                </div>

                {/* Balance & Action Buttons */}
                <div className="flex items-center gap-5 px-6 border-l border-slate-800">
                  {/* Manual Balance Tracking */}
                  <div className="text-right">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Current Value</div>
                    {editingBalanceId === acc.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 text-sm font-mono font-bold">R</span>
                        <input 
                          type="number"
                          step="0.01"
                          autoFocus
                          value={tempBalance}
                          onChange={e => setTempBalance(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') updateBalance(acc.id, tempBalance);
                            if (e.key === 'Escape') setEditingBalanceId(null);
                          }}
                          className="w-36 bg-slate-900 border border-sky-500 rounded-xl px-3 py-1.5 text-base font-mono text-white outline-none focus:ring-2 focus:ring-sky-500/50 shadow-inner"
                        />
                        <button 
                          onClick={() => updateBalance(acc.id, tempBalance)}
                          title="Save balance (Enter)"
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
                          setTempBalance((acc.current_balance / 100).toFixed(2));
                        }}
                        className="text-lg font-mono font-bold text-sky-400 cursor-pointer hover:text-sky-300 transition-colors"
                        title="Click to edit balance"
                      >
                        R{(acc.current_balance / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                    )}
                  </div>
                  
                  {/* Action Buttons */}
                  <div className="flex items-center gap-1 border-l border-slate-800/80 pl-4">
                    {/* Edit Amount Button (Pencil) */}
                    <button 
                      onClick={() => {
                        setEditingBalanceId(acc.id);
                        setTempBalance((acc.current_balance / 100).toFixed(2));
                      }}
                      className={`p-2 rounded-xl transition-colors ${
                        editingBalanceId === acc.id 
                          ? 'text-sky-400 bg-sky-500/10' 
                          : 'text-slate-500 hover:text-sky-400 hover:bg-slate-800'
                      }`}
                      title="Edit balance amount"
                    >
                      <Pencil size={18} />
                    </button>

                    {/* Account Settings Button (Cog) */}
                    {acc.id !== 'default_account' && (
                      <button 
                        onClick={() => startEditDetails(acc)}
                        className="p-2 text-slate-500 hover:text-sky-400 hover:bg-slate-800 rounded-xl transition-colors"
                        title="Account settings (Name, Type, Category)"
                      >
                        <Settings size={18} />
                      </button>
                    )}

                    {/* Delete Account Button with Safety Check (Trash) */}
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

      {/* Portability Section */}
      <section className="glass-card p-8">
        <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
          <ShieldCheck className="text-emerald-400" />
          Data Portability
        </h3>
        <p className="text-slate-500 text-sm mb-6">
          Your data is stored locally in this app. Use the options below to manually export your database for backup or to move it to another device.
        </p>
        <div className="flex gap-4">
          <button 
            onClick={async () => {
              const buffer = await sqliteClient.exportDb();
              if (window.electronAPI) {
                await window.electronAPI.exportDbManual(buffer);
              } else {
                // Browser fallback: Download file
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
        </div>
      </section>
    </div>
  );
}


