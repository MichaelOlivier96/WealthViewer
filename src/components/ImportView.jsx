import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  PlusCircle, Upload, AlertTriangle, AlertCircle, X, CheckCircle2,
  Edit2, Trash2, ArrowLeftRight, ChevronDown, ChevronUp, Loader2, Landmark
} from 'lucide-react';
import { useStagingStore } from '../store/useStagingStore';
import { useFinanceStore } from '../store/useFinanceStore';
import { pdfProcessor, specificProcessors } from '../processors/pdfProcessor.js';
import { absaProcessor } from '../processors/absaProcessor.js';
import { customCsvProcessor } from '../processors/customCsvProcessor.js';
import { isLedgerAccount, checkOpeningBalanceContinuity } from '../logic/wealthMath';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB limit

export function ImportView() {
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const updateLedgerOpeningBalance = useFinanceStore((s) => s.updateLedgerOpeningBalance);

  const ledgerAccounts = useMemo(() => {
    const ledgers = accounts.filter((a) => isLedgerAccount(a));
    // Place custom ledger accounts before default_account for convenience
    return [...ledgers].sort((a, b) => {
      if (a.id === 'default_account' && b.id !== 'default_account') return 1;
      if (b.id === 'default_account' && a.id !== 'default_account') return -1;
      return a.name.localeCompare(b.name);
    });
  }, [accounts]);

  const [selectedAccountId, setSelectedAccountId] = useState('default_account');
  const [selectedPdfType, setSelectedPdfType] = useState('fnb_current');
  const [showDebug, setShowDebug] = useState(false);
  const [fileError, setFileError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingFileName, setProcessingFileName] = useState('');

  const fileInputRef = useRef(null);
  const dragDepthRef = useRef(0);
  const isProcessingRef = useRef(false);

  // Keep selectedAccountId valid and default to first custom ledger account if available
  useEffect(() => {
    if (ledgerAccounts.length === 0) return;
    const stillExists = ledgerAccounts.some((a) => a.id === selectedAccountId);
    const hasCustom = ledgerAccounts.some((a) => a.id !== 'default_account');
    if (!stillExists || (selectedAccountId === 'default_account' && hasCustom)) {
      setSelectedAccountId(ledgerAccounts[0].id);
    }
  }, [ledgerAccounts, selectedAccountId]);

  const targetAccount = useMemo(
    () => ledgerAccounts.find((a) => a.id === selectedAccountId) || ledgerAccounts[0] || null,
    [ledgerAccounts, selectedAccountId]
  );

  const {
    pendingTransactions,
    isImporting,
    addTransactions,
    clearStaging,
    commitToDatabase,
    setBalances,
    setImportLogs,
    updateTransaction,
    removeTransaction,
  } = useStagingStore();

  const isCsvSource = selectedPdfType === 'absa_csv' || selectedPdfType === 'custom_csv';

  const processImportFile = useCallback(async (file) => {
    if (!file) return;
    setFileError(null);

    // 1. Enforce size limit (10MB)
    if (file.size > MAX_FILE_SIZE) {
      setFileError(`File size exceeds 10MB limit (${(file.size / (1024 * 1024)).toFixed(2)} MB). Please select a smaller file.`);
      return;
    }

    // 2. Prevent importing while pending transactions exist
    if (useStagingStore.getState().pendingTransactions.length > 0) {
      setFileError('Please clear or commit current pending transactions before importing a new file.');
      return;
    }

    const fileName = file.name.toLowerCase();
    const expectsCsv = selectedPdfType === 'absa_csv' || selectedPdfType === 'custom_csv';

    // 3. Format validation
    if (expectsCsv && !fileName.endsWith('.csv')) {
      setFileError('Invalid file format. The selected statement source requires a .csv file.');
      return;
    }
    if (!expectsCsv && !fileName.endsWith('.pdf')) {
      setFileError('Invalid file format. The selected statement source requires a .pdf file.');
      return;
    }

    // Show immediate visual loading state before parsing begins
    isProcessingRef.current = true;
    setIsProcessing(true);
    setProcessingFileName(file.name);
    await new Promise((resolve) => requestAnimationFrame(resolve));

    try {
      if (selectedPdfType === 'absa_csv') {
        const text = await file.text();
        const result = await absaProcessor.process(text);
        addTransactions(result.transactions);
        if (result.balances) setBalances(result.balances);
      } else if (selectedPdfType === 'custom_csv') {
        const text = await file.text();
        const result = await customCsvProcessor.process(text);
        addTransactions(result.transactions);
        if (result.balances) setBalances(result.balances);
      } else {
        setImportLogs(['⏳ File selected, reading...']);
        const arrayBuffer = await file.arrayBuffer();
        const result = await pdfProcessor.process(arrayBuffer, selectedPdfType);
        addTransactions(result.transactions);
        if (result.balances) setBalances(result.balances);
        if (result.logs) {
          setImportLogs(result.logs);
          if (result.transactions.length === 0) setShowDebug(true);
        }
      }
    } catch (err) {
      console.error('Import Error:', err);
      setImportLogs([`❌ Import Error: ${err.message}`]);
      setFileError('Import Error: ' + err.message);
      setShowDebug(true);
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
      setProcessingFileName('');
    }
  }, [selectedPdfType, addTransactions, setBalances, setImportLogs]);

  // Capture fast drags & drops anywhere across the Import view window so files are never missed
  useEffect(() => {
    const hasFiles = (e) => {
      const types = e.dataTransfer?.types;
      return types && Array.from(types).includes('Files');
    };

    const onWindowDragEnter = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDragging(true);
    };

    const onWindowDragOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      setIsDragging(true);
    };

    const onWindowDragLeave = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDragging(false);
      }
    };

    const onWindowDrop = (e) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
      const files = e.dataTransfer?.files;
      if (files && files.length > 0 && !isProcessingRef.current) {
        processImportFile(files[0]);
      }
    };

    window.addEventListener('dragenter', onWindowDragEnter);
    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('dragleave', onWindowDragLeave);
    window.addEventListener('drop', onWindowDrop);

    return () => {
      window.removeEventListener('dragenter', onWindowDragEnter);
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('dragleave', onWindowDragLeave);
      window.removeEventListener('drop', onWindowDrop);
    };
  }, [processImportFile]);

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      processImportFile(file);
      e.target.value = '';
    }
  };

  const handleCommit = async () => {
    if (pendingTransactions.length === 0) {
      alert('No transactions to commit.');
      return;
    }
    try {
      await commitToDatabase(selectedAccountId);
      alert(`Successfully committed ${pendingTransactions.length} transactions to ${targetAccount?.name || 'Ledger'}!`);
    } catch (err) {
      console.error('Commit failed:', err);
      alert('Commit failed: ' + err.message);
    }
  };

  return (
    <div className="space-y-8">
      <section className="glass-card p-8">
        <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
          <PlusCircle size={18} className="text-sky-400" />
          Add New Transactions
        </h3>

        {fileError && (
          <div className="flex items-center justify-between p-4 mb-6 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-300 text-sm animate-slide-up">
            <div className="flex items-center gap-3">
              <AlertTriangle size={18} className="text-rose-400 shrink-0" />
              <span>{fileError}</span>
            </div>
            <button
              onClick={() => setFileError(null)}
              className="p-1 hover:bg-rose-500/20 rounded-lg transition-colors text-rose-400 hover:text-rose-200"
              title="Dismiss"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="p-6 bg-slate-800/30 rounded-2xl border border-slate-800/50 hover:border-slate-700 transition-colors flex flex-col justify-between space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2 flex items-center gap-2">
                <Landmark size={14} className="text-sky-400" /> Target Ledger Account
              </label>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                disabled={isProcessing}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:ring-2 focus:ring-sky-500/50 disabled:opacity-50"
              >
                {ledgerAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.type})
                  </option>
                ))}
              </select>
              {ledgerAccounts.length === 1 && ledgerAccounts[0].id === 'default_account' && (
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Tip: Create dedicated Ledger Accounts (e.g., FNB Current, FNB Credit) in the Accounts tab.
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Statement Source</label>
              <select
                value={selectedPdfType}
                onChange={(e) => {
                  setSelectedPdfType(e.target.value);
                  setFileError(null);
                }}
                disabled={isProcessing}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-white outline-none focus:ring-2 focus:ring-sky-500/50 disabled:opacity-50"
              >
                {Object.entries(specificProcessors).map(([id, p]) => (
                  <option key={id} value={id}>{p.name}</option>
                ))}
                <option value="absa_csv">ABSA CSV</option>
                <option value="custom_csv">Custom CSV (Clean Data)</option>
              </select>
            </div>

            <div className="pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-500">
              <span>Expected format:</span>
              <span className="font-semibold text-sky-400 uppercase">
                {isCsvSource ? '.CSV' : '.PDF'}
              </span>
            </div>
          </div>

          <div
            onClick={() => !isProcessing && fileInputRef.current?.click()}
            className={`relative p-6 rounded-2xl border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center text-center group min-h-[210px] ${
              isProcessing
                ? 'border-sky-500/60 bg-sky-500/5 cursor-wait'
                : isDragging
                  ? 'border-sky-400 bg-sky-500/15 shadow-lg shadow-sky-500/15 scale-[1.01]'
                  : 'border-slate-700/70 bg-slate-800/20 hover:border-slate-600 hover:bg-slate-800/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={isCsvSource ? '.csv' : '.pdf'}
              onChange={handleFileInputChange}
              className="hidden"
            />
            {isProcessing ? (
              <div className="pointer-events-none flex flex-col items-center">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-3 bg-sky-500/20 text-sky-400">
                  <Loader2 size={24} className="animate-spin" />
                </div>
                <p className="text-sm font-medium text-sky-300 mb-1">Processing statement...</p>
                <p className="text-xs text-slate-400 truncate max-w-[260px]">{processingFileName}</p>
              </div>
            ) : (
              <div className="pointer-events-none flex flex-col items-center">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-3 transition-colors ${
                  isDragging ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-400 group-hover:text-sky-400 group-hover:bg-slate-700/50'
                }`}>
                  <Upload size={22} className={isDragging ? 'animate-bounce' : ''} />
                </div>
                <p className="text-sm font-medium text-slate-200 mb-1">
                  {isDragging ? 'Release to import statement' : 'Drag & drop bank statement anywhere'}
                </p>
                <p className="text-xs text-slate-500 mb-3">
                  or <span className="text-sky-400 underline decoration-sky-400/40 group-hover:decoration-sky-400">browse from computer</span>
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                    Max 10MB
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 uppercase">
                    {isCsvSource ? 'CSV only' : 'PDF only'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {pendingTransactions.length > 0 && (
          <div className="space-y-6">
            <BalanceVerification
              targetAccount={targetAccount}
              existingTransactions={transactions}
              onApplyOpeningBalance={(cents) =>
                targetAccount && updateLedgerOpeningBalance(targetAccount.id, cents)
              }
            />
            <div className="flex justify-between items-center">
              <h4 className="font-medium text-slate-400">
                Review Ingestion ({pendingTransactions.length} items) &rarr;{' '}
                <span className="text-sky-400 font-semibold">{targetAccount?.name || 'Main Account'}</span>
              </h4>
              <div className="flex gap-3">
                <button
                  onClick={clearStaging}
                  disabled={isImporting}
                  className="px-4 py-2 text-sm text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors disabled:opacity-50"
                >
                  Clear
                </button>
                <button
                  onClick={handleCommit}
                  disabled={isImporting}
                  className="px-6 py-2 bg-sky-500 text-white rounded-xl font-bold shadow-lg shadow-sky-500/20 hover:bg-sky-600 transition-all disabled:opacity-50"
                >
                  {isImporting ? 'Committing...' : 'Commit to DB'}
                </button>
              </div>
            </div>
            <div className="divide-y divide-slate-800 border-t border-slate-800">
              {pendingTransactions.map((tx) => (
                <StagingRow
                  key={tx.id}
                  tx={tx}
                  onUpdate={(u) => updateTransaction(tx.id, u)}
                  onRemove={() => removeTransaction(tx.id)}
                />
              ))}
            </div>
          </div>
        )}

        <ImportDebugLog show={showDebug} onToggle={() => setShowDebug(!showDebug)} />
      </section>
    </div>
  );
}

function BalanceVerification({ targetAccount, existingTransactions, onApplyOpeningBalance }) {
  const { pendingTransactions, balances } = useStagingStore();

  const netChange = pendingTransactions.reduce((sum, tx) => sum + tx.amount, 0);
  const calculatedClosing = (balances.opening || 0) + netChange;
  const statementClosing = balances.closing || 0;
  const diff = Math.abs(calculatedClosing - statementClosing);
  const isMatch = diff < 100;

  const continuity = useMemo(
    () =>
      checkOpeningBalanceContinuity(
        targetAccount,
        existingTransactions,
        balances.opening || 0,
        pendingTransactions
      ),
    [targetAccount, existingTransactions, balances.opening, pendingTransactions]
  );

  return (
    <div className="mb-8 p-6 bg-slate-950/40 rounded-2xl border border-slate-800 shadow-inner space-y-4">
      <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Balance Verification</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <div className="space-y-1">
          <div className="text-xs text-slate-500">Opening Balance</div>
          <div className="text-lg font-mono text-white">R{((balances.opening || 0) / 100).toFixed(2)}</div>
        </div>
        <div className="space-y-1">
          <div className="text-xs text-slate-500">Net Change</div>
          <div className={`text-lg font-mono ${netChange < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
            {netChange < 0 ? '-' : '+'}R{Math.abs(netChange / 100).toFixed(2)}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-xs text-slate-500">Calculated Closing</div>
          <div className="text-lg font-mono text-white">R{(calculatedClosing / 100).toFixed(2)}</div>
        </div>
        <div className="space-y-1">
          <div className="text-xs text-slate-500">Statement Closing</div>
          <div className={`text-lg font-mono ${isMatch ? 'text-emerald-400' : 'text-rose-400'}`}>
            R{(statementClosing / 100).toFixed(2)}
            {isMatch ? (
              <span className="ml-2 text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full align-middle">MATCH</span>
            ) : (
              <span className="ml-2 text-[10px] bg-rose-500/20 text-rose-400 px-1.5 py-0.5 rounded-full align-middle">MISMATCH</span>
            )}
          </div>
        </div>
      </div>

      {!isMatch && (
        <p className="text-xs text-rose-400/80 italic flex items-center gap-2">
          <AlertCircle size={12} /> The sum of transactions does not match the statement balances.
          Difference: <span className="font-bold underline">R{(diff / 100).toFixed(2)} {calculatedClosing > statementClosing ? 'extra' : 'missing'}</span>.
        </p>
      )}

      {/* Account Continuity Check */}
      {continuity && (
        <div className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
          continuity.isContinuous
            ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-300'
            : !continuity.hasPriorHistory && continuity.accountOpeningBalanceCents === 0
              ? 'bg-sky-500/10 border-sky-500/25 text-sky-200'
              : 'bg-amber-500/10 border-amber-500/25 text-amber-300'
        }`}>
          {continuity.isContinuous ? (
            <div className="flex items-center gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
              <span>
                Account continuity verified: <strong>{targetAccount?.name}</strong> prior balance (R{(continuity.expectedOpeningCents / 100).toFixed(2)}) matches this statement's opening balance.
              </span>
            </div>
          ) : !continuity.hasPriorHistory && continuity.accountOpeningBalanceCents === 0 ? (
            <>
              <div className="flex items-center gap-2">
                <AlertCircle size={14} className="text-sky-400 shrink-0" />
                <span>
                  First import for <strong>{targetAccount?.name}</strong>: set its initial Opening Balance to{' '}
                  <strong className="font-mono">R{(continuity.statementOpeningCents / 100).toFixed(2)}</strong> so account balances match your bank?
                </span>
              </div>
              <button
                onClick={() => onApplyOpeningBalance(continuity.statementOpeningCents)}
                className="px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-lg transition-colors shrink-0"
              >
                Set Opening Balance
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} className="text-amber-400 shrink-0" />
              <span>
                Continuity gap on <strong>{targetAccount?.name}</strong>: account balance before {continuity.firstStatementDate} is{' '}
                <strong className="font-mono">R{(continuity.expectedOpeningCents / 100).toFixed(2)}</strong>, but this statement opens at{' '}
                <strong className="font-mono">R{(continuity.statementOpeningCents / 100).toFixed(2)}</strong>{' '}
                (diff: R{(Math.abs(continuity.diffCents) / 100).toFixed(2)}). Check for a missing prior statement or adjust the Opening Balance.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StagingRow({ tx, onUpdate, onRemove }) {
  const [isEditing, setIsEditing] = useState(tx.is_new || false);
  const [editValues, setEditValues] = useState({ ...tx });
  const categories = useFinanceStore((s) => s.categories);

  const handleSave = (newValues = editValues) => {
    const { is_new, ...cleanTx } = newValues;
    onUpdate(cleanTx);
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div className="p-4 bg-slate-800/40 space-y-3 border-l-2 border-sky-500 animate-slide-up">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <input
            type="text"
            value={editValues.raw_description}
            onChange={(e) => setEditValues({ ...editValues, raw_description: e.target.value })}
            className="col-span-2 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white outline-none"
          />
          <input
            type="date"
            value={String(editValues.date || '').replace(/\//g, '-')}
            onChange={(e) => setEditValues({ ...editValues, date: e.target.value })}
            className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white outline-none font-mono"
          />
          <input
            type="number"
            value={editValues.amount / 100}
            onChange={(e) => setEditValues({ ...editValues, amount: Math.round(parseFloat(e.target.value || 0) * 100) })}
            className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white outline-none font-mono"
          />
        </div>
        <div className="flex justify-between items-center">
          <select
            value={editValues.category_id}
            onChange={(e) => setEditValues({ ...editValues, category_id: e.target.value })}
            className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white"
          >
            <option value="Uncategorized">Uncategorized</option>
            {categories.filter((c) => c.name !== 'Uncategorized').map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setEditValues({ ...editValues, is_transfer: !editValues.is_transfer })}
              className={`flex items-center gap-2 px-4 py-2 border rounded-xl text-xs font-bold transition-all ${editValues.is_transfer ? 'bg-sky-500/20 border-sky-500/50 text-sky-400' : 'bg-slate-900 border-slate-700 text-slate-500 hover:border-slate-600'}`}
            >
              <ArrowLeftRight size={14} /> {editValues.is_transfer ? 'Transfer' : 'Regular'}
            </button>
            <div className="flex gap-2">
              <button onClick={() => setIsEditing(false)} className="px-4 py-2 text-xs text-slate-400">Cancel</button>
              <button onClick={() => handleSave()} className="px-6 py-2 text-xs bg-sky-500 text-white rounded-xl font-bold">Apply</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 flex justify-between items-center group hover:bg-slate-800/20 transition-colors">
      <div className="space-y-1">
        <div className="text-sm font-medium text-white">{tx.raw_description}</div>
        <div className="text-xs text-slate-500 flex gap-4 items-center">
          <span className="font-mono">{tx.date}</span>
          <span className="text-[10px] uppercase tracking-wider text-sky-400/80 font-bold">{tx.category_id || 'Uncategorized'}</span>
        </div>
      </div>
      <div className="flex items-center gap-6">
        {tx.is_transfer && <ArrowLeftRight size={14} className="text-sky-400" title="Transfer" />}
        <div className={`font-mono text-sm font-bold ${tx.amount < 0 ? 'text-rose-400' : 'text-emerald-400'} ${tx.is_transfer ? 'opacity-40' : ''}`}>
          {tx.amount < 0 ? '-' : '+'}R{Math.abs(tx.amount / 100).toFixed(2)}
        </div>
        <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-all transform translate-x-2 group-hover:translate-x-0">
          <button onClick={() => setIsEditing(true)} className="p-2 text-slate-500 hover:text-sky-400 transition-colors"><Edit2 size={14} /></button>
          <button onClick={onRemove} className="p-2 text-slate-500 hover:text-rose-400 transition-colors"><Trash2 size={14} /></button>
        </div>
      </div>
    </div>
  );
}

function ImportDebugLog({ show, onToggle }) {
  const { importLogs } = useStagingStore();
  if (importLogs.length === 0) return null;

  return (
    <div className="mt-8 pt-8 border-t border-slate-800">
      <button onClick={onToggle} className="flex items-center gap-2 text-xs text-slate-500 font-bold uppercase tracking-widest hover:text-slate-300 transition-colors">
        {show ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        Import Logs ({importLogs.length})
      </button>
      {show && (
        <div className="mt-4 bg-slate-950/50 rounded-2xl p-4 font-mono text-[11px] text-slate-400 max-h-48 overflow-y-auto space-y-1.5 border border-slate-800">
          {importLogs.map((log, i) => (
            <div key={i} className="flex gap-3">
              <span className="text-slate-700">[{i + 1}]</span>
              <span className={log.includes('❌') ? 'text-rose-500' : log.includes('✅') ? 'text-emerald-500' : ''}>{log}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
