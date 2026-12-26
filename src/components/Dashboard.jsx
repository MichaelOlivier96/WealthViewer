import React, { useMemo, useState, useEffect } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell
} from 'recharts';
import {
  TrendingUp, Wallet, Landmark, ChevronLeft, ChevronRight, Calendar,
  MoveUpRight, MoveDownRight, Pencil, Check, X, Clock
} from 'lucide-react';
import { useFinanceStore } from '../store/useFinanceStore';
import {
  parseLocalDate,
  formatMonthStr,
  calculateMonthlyWealthSummary,
  buildNetWorthTrendSeries,
} from '../logic/wealthMath';

export function Dashboard({ transactions: propTransactions, accounts: propAccounts, snapshots: propSnapshots }) {
  const storeTransactions = useFinanceStore((s) => s.transactions);
  const storeAccounts = useFinanceStore((s) => s.accounts);
  const storeSnapshots = useFinanceStore((s) => s.snapshots);
  const upsertManualSnapshot = useFinanceStore((s) => s.upsertManualSnapshot);

  const transactions = propTransactions ?? storeTransactions;
  const accounts = propAccounts ?? storeAccounts;
  const snapshots = propSnapshots ?? storeSnapshots;

  const [monthOffset, setMonthOffset] = useState(0);
  const [isReady, setIsReady] = useState(false);

  // Inline manual account balance editing on Dashboard (bound to selected month)
  const [editingAccountId, setEditingAccountId] = useState(null);
  const [tempBalance, setTempBalance] = useState('');
  const [isSavingBalance, setIsSavingBalance] = useState(false);

  useEffect(() => {
    // Ensuring the layout is fully painted before rendering charts
    const timer = setTimeout(() => setIsReady(true), 200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setEditingAccountId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Selected Month & Prior Month Close
  const targetDate = useMemo(() => {
    const d = new Date();
    d.setDate(1); // Prevent end-of-month rollover (e.g. Mar 31 -> Feb 31 -> Mar 3)
    d.setMonth(d.getMonth() + monthOffset);
    return d;
  }, [monthOffset]);

  const targetMonthStr = useMemo(() => formatMonthStr(targetDate), [targetDate]);
  const monthLabel = targetDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  const priorMonthCloseFormatted = useMemo(() => {
    const closeDate = new Date(targetDate.getFullYear(), targetDate.getMonth(), 0);
    return closeDate.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, [targetDate]);

  // Clear inline editor if user switches months so they don't save stale input into another month
  useEffect(() => {
    setEditingAccountId(null);
  }, [targetMonthStr]);

  // 1. Unified Monthly Wealth Summary (Ledger Accounts + Manual Account Snapshots)
  const wealthSummary = useMemo(
    () => calculateMonthlyWealthSummary(accounts, transactions, snapshots, targetMonthStr),
    [accounts, transactions, snapshots, targetMonthStr]
  );

  const viewedNetWorth = wealthSummary.netWorthCents / 100;
  const netWorthDelta = wealthSummary.netWorthDeltaCents / 100;
  const percentageChange = wealthSummary.percentageChange;
  const manualTotal = wealthSummary.manualTotalCents / 100;
  const ledgerTotal = wealthSummary.ledgerTotalCents / 100;

  // 2. Historical Net Worth Trend (Ledger cumulative + Manual snapshots)
  const chartData = useMemo(
    () => buildNetWorthTrendSeries(accounts, transactions, snapshots),
    [accounts, transactions, snapshots]
  );

  // 3. Monthly Category Spending (excludes transfers)
  const categoryData = useMemo(() => {
    const spending = transactions
      .filter((tx) => tx.amount < 0 && !tx.is_transfer && tx.date.startsWith(targetMonthStr))
      .reduce((acc, tx) => {
        const cat = tx.category_name || 'Uncategorized';
        acc[cat] = (acc[cat] || 0) + Math.abs(tx.amount / 100);
        return acc;
      }, {});

    return Object.entries(spending)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [transactions, targetMonthStr]);

  // 4. Monthly Category Income (excludes transfers)
  const incomeCategoryData = useMemo(() => {
    const income = transactions
      .filter((tx) => tx.amount > 0 && !tx.is_transfer && tx.date.startsWith(targetMonthStr))
      .reduce((acc, tx) => {
        const cat = tx.category_name || 'Uncategorized';
        acc[cat] = (acc[cat] || 0) + tx.amount / 100;
        return acc;
      }, {});

    return Object.entries(income)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [transactions, targetMonthStr]);

  const totalSpending = useMemo(() => categoryData.reduce((sum, item) => sum + item.value, 0), [categoryData]);
  const totalIncome = useMemo(() => incomeCategoryData.reduce((sum, item) => sum + item.value, 0), [incomeCategoryData]);

  // 5. Group Account Balances by Type -> Sub-Type
  const groupedAccounts = useMemo(() => {
    const groups = wealthSummary.accountMetrics.reduce((acc, account) => {
      const type = account.type || 'other';
      if (!acc[type]) acc[type] = { totalCents: 0, items: {} };

      const subType = account.account_type || 'General';
      if (!acc[type].items[subType]) acc[type].items[subType] = [];

      acc[type].items[subType].push(account);
      acc[type].totalCents += account.balanceCents;
      return acc;
    }, {});

    return Object.entries(groups)
      .map(([type, data]) => ({
        type,
        totalCents: data.totalCents,
        subTypes: Object.entries(data.items).map(([subType, accts]) => ({
          subType,
          accounts: accts,
        })),
      }))
      .sort((a, b) => b.totalCents - a.totalCents);
  }, [wealthSummary.accountMetrics]);

  const startInlineEdit = (acc) => {
    setEditingAccountId(acc.id);
    setTempBalance((acc.balanceCents / 100).toFixed(2));
  };

  const saveInlineBalance = async (accountId) => {
    const parsed = parseFloat(tempBalance);
    if (Number.isNaN(parsed)) {
      alert('Please enter a valid number.');
      return;
    }
    setIsSavingBalance(true);
    try {
      await upsertManualSnapshot(accountId, targetMonthStr, Math.round(parsed * 100));
      setEditingAccountId(null);
    } catch (err) {
      alert('Failed to update balance: ' + err.message);
    } finally {
      setIsSavingBalance(false);
    }
  };

  const COLORS = ['#0ea5e9', '#6366f1', '#8b5cf6', '#d946ef', '#f43f5e', '#f59e0b', '#10b981'];
  const INCOME_COLORS = ['#10b981', '#059669', '#047857', '#065f46', '#34d399', '#6ee7b7'];

  return (
    <div className="space-y-8 pb-12">
      {/* Top Hero Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-card p-8 col-span-1 md:col-span-2 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform">
            <TrendingUp size={120} className="text-sky-400" />
          </div>
          <div className="relative z-10">
            <p className="text-slate-400 font-medium mb-2 flex items-center gap-2">
              <Wallet size={16} /> {monthOffset === 0 ? 'Total Net Worth' : `${monthLabel} Net Worth`}
            </p>
            <div className="flex flex-wrap items-baseline gap-4">
              <h1 className="text-6xl font-black text-white tracking-tighter">
                R{viewedNetWorth.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h1>
              {netWorthDelta !== 0 ? (
                <div className={`flex items-center gap-1.5 text-sm font-bold px-3 py-1.5 rounded-full ${
                  netWorthDelta > 0
                    ? 'bg-emerald-400/10 text-emerald-400 border border-emerald-400/20'
                    : 'bg-rose-400/10 text-rose-400 border border-rose-400/20'
                }`}>
                  {netWorthDelta > 0 ? <MoveUpRight size={15} /> : <MoveDownRight size={15} />}
                  <span>
                    {netWorthDelta > 0 ? '+' : '-'}R{Math.abs(netWorthDelta).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  {percentageChange !== null && (
                    <span className="text-xs font-bold opacity-90">
                      ({percentageChange > 0 ? '+' : ''}{percentageChange.toFixed(1)}%)
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                  <span>No change</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 mt-3 text-xs text-slate-400">
              <span className="font-medium text-slate-300">
                {monthOffset === 0 ? 'Month-to-Date trajectory' : `${monthLabel} Net Change`}
              </span>
              <span className="text-slate-600">•</span>
              <span>vs. prior month close ({priorMonthCloseFormatted})</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-6">
              <span className="flex items-center gap-1 text-slate-400 text-xs font-bold bg-slate-400/10 px-3 py-1.5 rounded-full uppercase tracking-widest">
                <Landmark size={12} /> {wealthSummary.accountMetrics.length} Active Accounts
              </span>

              <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 z-10">
                <button
                  onClick={() => setMonthOffset((o) => o - 1)}
                  className="p-1 hover:text-sky-400 transition-colors text-slate-400 hover:text-white"
                  title="Previous month"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-xs font-bold text-white min-w-[110px] text-center flex items-center justify-center gap-2">
                  <Calendar size={12} className="text-sky-400" /> {monthLabel}
                </span>
                <button
                  onClick={() => setMonthOffset((o) => o + 1)}
                  className="p-1 hover:text-sky-400 transition-colors text-slate-400 hover:text-white"
                  title="Next month"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {monthOffset !== 0 && (
                <button
                  onClick={() => setMonthOffset(0)}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300 underline underline-offset-4 transition-colors"
                >
                  Current Month
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Quick Stats (Ledger + Manual = Exact Net Worth) */}
        <div className="space-y-6">
          <div className="glass-card p-6 border-l-4 border-emerald-500">
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">
              Manual Accounts ({monthLabel})
            </p>
            <p className="text-2xl font-bold text-white font-mono">
              R{manualTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="glass-card p-6 border-l-4 border-sky-500">
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">
              Ledger Accounts ({monthLabel})
            </p>
            <p className="text-2xl font-bold text-white font-mono">
              R{ledgerTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
        </div>
      </div>

      {/* Account Breakdown with Inline Manual Updates for Selected Month */}
      <section className="glass-card p-8">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <h3 className="text-xl font-bold flex items-center gap-2 text-white">
            <Landmark className="text-sky-400" size={20} />
            Account Balances
            <span className="text-xs font-semibold text-slate-400 ml-1">({monthLabel})</span>
          </h3>
          <p className="text-xs text-slate-500">
            Click any <span className="text-emerald-400 font-semibold">Manual</span> account balance to record its value for <span className="text-slate-300 font-semibold">{monthLabel}</span>
          </p>
        </div>

        {groupedAccounts.length === 0 ? (
          <div className="text-center p-8 border border-dashed border-slate-800 rounded-2xl text-slate-500 text-sm">
            No accounts configured yet. Add your Ledger and Manual accounts in the Accounts tab.
          </div>
        ) : (
          <div className="flex gap-6 overflow-x-auto pb-4 snap-x custom-scrollbar">
            {groupedAccounts.map((group) => (
              <div key={group.type} className="flex-none w-84 bg-slate-900/40 rounded-2xl p-6 border border-slate-800/50 snap-start flex flex-col">
                <div className="flex justify-between items-center mb-6 border-b border-slate-800 pb-4">
                  <h4 className="text-sm font-bold text-white uppercase tracking-widest">{group.type}</h4>
                  <span className="text-sm font-mono font-bold text-sky-400">
                    R{(group.totalCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex-1 space-y-6">
                  {group.subTypes.map((sub) => (
                    <div key={sub.subType}>
                      <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3">{sub.subType}</h5>
                      <div className="space-y-3">
                        {sub.accounts.map((acc) => {
                          const delta = acc.deltaCents / 100;
                          const isManual = acc.trackingMode === 'manual';
                          const isEditing = editingAccountId === acc.id;

                          return (
                            <div
                              key={acc.id}
                              className={`bg-slate-950/50 border rounded-xl p-4 transition-all group relative ${
                                isEditing
                                  ? 'border-sky-500/70 bg-slate-900/90'
                                  : 'border-slate-800/80 hover:border-sky-500/30'
                              }`}
                            >
                              <div className="flex justify-between items-start gap-2 mb-1">
                                <div className="flex items-center gap-2 min-w-0">
                                  <p className="text-sm font-bold text-white group-hover:text-sky-400 transition-colors truncate">
                                    {acc.name}
                                  </p>
                                  <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md shrink-0 ${
                                    isManual
                                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                      : 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                                  }`}>
                                    {isManual ? 'Manual' : 'Ledger'}
                                  </span>
                                </div>
                                {delta !== 0 && !isEditing && (
                                  <span className={`text-[10px] font-bold font-mono shrink-0 ${delta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {delta > 0 ? '+' : '-'}R{Math.abs(delta).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                )}
                              </div>

                              {isEditing ? (
                                <div className="mt-2 space-y-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-slate-400 text-xs font-mono font-bold">R</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      autoFocus
                                      value={tempBalance}
                                      onChange={(e) => setTempBalance(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') saveInlineBalance(acc.id);
                                        if (e.key === 'Escape') setEditingAccountId(null);
                                      }}
                                      className="flex-1 min-w-0 bg-slate-950 border border-sky-500 rounded-lg px-2.5 py-1 text-sm font-mono text-white outline-none focus:ring-2 focus:ring-sky-500/40"
                                    />
                                    <button
                                      onClick={() => saveInlineBalance(acc.id)}
                                      disabled={isSavingBalance}
                                      title={`Save ${monthLabel} balance (Enter)`}
                                      className="p-1.5 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors disabled:opacity-50"
                                    >
                                      <Check size={14} />
                                    </button>
                                    <button
                                      onClick={() => setEditingAccountId(null)}
                                      title="Cancel (Esc)"
                                      className="p-1.5 bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                  <p className="text-[10px] text-sky-400/90">
                                    Saving snapshot for <span className="font-bold">{monthLabel}</span>
                                  </p>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between mt-1.5">
                                  {isManual ? (
                                    <button
                                      onClick={() => startInlineEdit(acc)}
                                      className="text-sm font-mono font-bold text-slate-200 hover:text-sky-400 transition-colors text-left flex items-center gap-2"
                                      title={`Click to update balance for ${monthLabel}`}
                                    >
                                      <span>R{(acc.balanceCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                      <Pencil size={12} className="text-slate-600 group-hover:text-sky-400 transition-colors" />
                                    </button>
                                  ) : (
                                    <p className="text-sm font-mono font-bold text-slate-200">
                                      R{(acc.balanceCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* Last Updated Indicator */}
                              {!isEditing && (
                                <div className="mt-2 pt-2 border-t border-slate-800/60 flex items-center gap-1.5 text-[10px]">
                                  <Clock size={10} className="text-slate-500 shrink-0" />
                                  {isManual ? (
                                    acc.hasExactMonthSnapshot ? (
                                      <span className="text-slate-400">
                                        Updated <span className="font-mono text-slate-300">{acc.updatedAt}</span>
                                      </span>
                                    ) : acc.snapshotMonth ? (
                                      <span className="text-amber-400/80">
                                        From {acc.snapshotMonth} • Updated {acc.updatedAt}
                                      </span>
                                    ) : (
                                      <span className="text-slate-500 italic">Not recorded yet</span>
                                    )
                                  ) : acc.updatedAt ? (
                                    <span className="text-slate-500">
                                      Last tx <span className="font-mono text-slate-400">{acc.updatedAt}</span>
                                    </span>
                                  ) : (
                                    <span className="text-slate-500 italic">Opening balance only</span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-8">
        {/* Net Worth Trend */}
        <div className="glass-card p-8 min-h-[450px] flex flex-col overflow-hidden">
          <h3 className="text-lg font-bold mb-6 text-white uppercase tracking-wider text-xs">Net Worth Trend</h3>
          <div className="flex-1 w-full h-full min-h-[300px]">
            {isReady && (
              <ResponsiveContainer width="99%" height="100%" debounce={50} minWidth={100} minHeight={100}>
                <LineChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }} style={{ outline: 'none' }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#64748b"
                    fontSize={10}
                    minTickGap={30}
                    tickFormatter={(str) => {
                      const d = parseLocalDate(str);
                      return chartData.length > 365 ? d.getFullYear() : d.toLocaleString('default', { month: 'short' });
                    }}
                  />
                  <YAxis
                    stroke="#64748b"
                    fontSize={10}
                    tickFormatter={(val) => `R${(val / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '12px' }}
                    labelStyle={{ color: '#94a3b8' }}
                    formatter={(val) => [`R${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 'Net Worth']}
                  />
                  <Line
                    type="monotone"
                    dataKey="balance"
                    stroke="#0ea5e9"
                    strokeWidth={3}
                    dot={false}
                    activeDot={{ r: 8, stroke: '#0ea5e9', strokeWidth: 2, fill: '#0f172a' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Monthly Category Breakdown */}
        <div className="glass-card p-8 min-h-[500px] flex flex-col overflow-hidden">
          <div className="flex justify-between items-center mb-6 relative">
            <h3 className="text-lg font-bold text-white uppercase tracking-wider text-xs flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-rose-500"></span> Spending
            </h3>
            <div className="flex items-center gap-4 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 z-10">
              <button onClick={() => setMonthOffset((o) => o - 1)} className="p-1 hover:text-sky-400 transition-colors"><ChevronLeft size={16} /></button>
              <span className="text-xs font-bold text-white min-w-[100px] text-center flex items-center justify-center gap-2">
                <Calendar size={12} className="text-sky-400" /> {monthLabel}
              </span>
              <button onClick={() => setMonthOffset((o) => o + 1)} className="p-1 hover:text-sky-400 transition-colors"><ChevronRight size={16} /></button>
            </div>
            {categoryData.length > 0 && (
              <div className="absolute top-10 right-0 text-right">
                <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Total Spent</div>
                <div className="text-lg font-bold text-rose-400">R{totalSpending.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
              </div>
            )}
          </div>

          <div className="flex-1 w-full h-full min-h-[300px] flex items-center justify-center">
            {categoryData.length > 0 ? (
              isReady && (
                <ResponsiveContainer width="99%" height="100%" debounce={50} minWidth={100} minHeight={100}>
                  <BarChart data={categoryData} margin={{ top: 10, right: 10, left: 0, bottom: 20 }} style={{ outline: 'none' }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis
                      dataKey="name"
                      stroke="#64748b"
                      fontSize={10}
                      tick={{ fill: '#94a3b8' }}
                      angle={-45}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis
                      stroke="#64748b"
                      fontSize={10}
                      tickFormatter={(val) => `R${val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val}`}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '12px' }}
                      labelStyle={{ color: '#ffffff' }}
                      itemStyle={{ color: '#ffffff' }}
                      formatter={(value) => [`R${value.toLocaleString()}`, 'Amount']}
                      cursor={{ fill: '#1e293b' }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} style={{ outline: 'none' }} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )
            ) : (
              <div className="text-slate-500 italic text-sm text-center">
                No spending data for this month.
              </div>
            )}
          </div>
        </div>

        {/* Monthly Income Breakdown */}
        <div className="glass-card p-8 min-h-[500px] flex flex-col overflow-hidden">
          <div className="flex justify-between items-center mb-6 relative">
            <h3 className="text-lg font-bold text-white uppercase tracking-wider text-xs flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Income
            </h3>
            <div className="flex items-center gap-4 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 opacity-0 pointer-events-none z-10">
              <button className="p-1"><ChevronLeft size={16} /></button>
              <span className="text-xs font-bold min-w-[100px]">Filler</span>
              <button className="p-1"><ChevronRight size={16} /></button>
            </div>
            {incomeCategoryData.length > 0 && (
              <div className="absolute top-10 right-0 text-right">
                <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Total Earned</div>
                <div className="text-lg font-bold text-emerald-400">R{totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
              </div>
            )}
          </div>

          <div className="flex-1 w-full h-full min-h-[300px] flex items-center justify-center">
            {incomeCategoryData.length > 0 ? (
              isReady && (
                <ResponsiveContainer width="99%" height="100%" debounce={50} minWidth={100} minHeight={100}>
                  <BarChart data={incomeCategoryData} margin={{ top: 10, right: 10, left: 0, bottom: 20 }} style={{ outline: 'none' }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis
                      dataKey="name"
                      stroke="#64748b"
                      fontSize={10}
                      tick={{ fill: '#94a3b8' }}
                      angle={-45}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis
                      stroke="#64748b"
                      fontSize={10}
                      tickFormatter={(val) => `R${val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val}`}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '12px' }}
                      labelStyle={{ color: '#ffffff' }}
                      itemStyle={{ color: '#ffffff' }}
                      formatter={(value) => [`R${value.toLocaleString()}`, 'Amount']}
                      cursor={{ fill: '#1e293b' }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {incomeCategoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={INCOME_COLORS[index % INCOME_COLORS.length]} style={{ outline: 'none' }} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )
            ) : (
              <div className="text-slate-500 italic text-sm text-center">
                No income data for this month.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
