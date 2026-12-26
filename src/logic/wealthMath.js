/**
 * Pure financial & net-worth calculation helpers shared across Dashboard,
 * AccountManager, and ImportView so every view agrees to the exact cent.
 *
 * Accounting Model (Feature 4 + Feature 6):
 * - Ledger accounts: Balance(M) = opening_balance + SUM(ALL transactions in account <= end of M)
 *   (transfers INCLUDED so money physically leaves Account A and enters Account B).
 * - Manual accounts: Balance(M) = latest snapshot in account_snapshots where snapshot.month <= M.
 * - Total Net Worth(M) = SUM(all Ledger Account balances) + SUM(all Manual Account balances).
 * - Cash-Flow Charts (Spending / Income): strictly EXCLUDE is_transfer = 1.
 */

export function parseLocalDate(dateStr) {
  if (!dateStr) return new Date(NaN);
  const parts = String(dateStr).split(/[-/]/).map(Number);
  return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
}

export function formatMonthStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayIsoDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function getPriorMonthStr(monthStr) {
  const [year, month] = monthStr.split('-').map(Number);
  const d = new Date(year, month - 2, 1);
  return formatMonthStr(d);
}

export function getEndDateOfMonth(monthStr) {
  const [year, month] = monthStr.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export function isLedgerAccount(account) {
  if (!account) return false;
  if (account.tracking_mode) return account.tracking_mode === 'ledger';
  return account.id === 'default_account';
}

export function getLedgerAccountBalanceCents(account, transactions = [], upToDateStr = null) {
  const opening = Math.round(account?.opening_balance || 0);
  const txSum = transactions
    .filter((tx) => tx.account_id === account.id && (!upToDateStr || tx.date <= upToDateStr))
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  return opening + txSum;
}

export function getManualSnapshotForMonth(accountId, snapshots = [], monthStr) {
  let latest = null;
  for (const snap of snapshots) {
    if (snap.account_id !== accountId) continue;
    if (snap.month <= monthStr) {
      if (!latest || snap.month > latest.month) {
        latest = snap;
      }
    }
  }
  return latest;
}

export function getLatestManualSnapshot(accountId, snapshots = []) {
  let latest = null;
  for (const snap of snapshots) {
    if (snap.account_id !== accountId) continue;
    if (!latest || snap.month > latest.month) {
      latest = snap;
    }
  }
  return latest;
}

export function calculateMonthlyWealthSummary(accounts = [], transactions = [], snapshots = [], monthStr) {
  const priorMonthStr = getPriorMonthStr(monthStr);
  const endOfMonthDate = getEndDateOfMonth(monthStr);
  const endOfPriorMonthDate = getEndDateOfMonth(priorMonthStr);

  const hasCustomLedgerAccount = accounts.some(
    (a) => a.id !== 'default_account' && isLedgerAccount(a)
  );

  let ledgerTotalCents = 0;
  let priorLedgerTotalCents = 0;
  let manualTotalCents = 0;
  let priorManualTotalCents = 0;

  const accountMetrics = [];

  for (const acc of accounts) {
    const ledgerMode = isLedgerAccount(acc);

    if (ledgerMode) {
      const txCountForAcc = transactions.filter((t) => t.account_id === acc.id).length;
      const opening = Math.round(acc.opening_balance || 0);

      // Hide unused empty default_account once user has real Ledger Accounts
      if (acc.id === 'default_account' && hasCustomLedgerAccount && txCountForAcc === 0 && opening === 0) {
        continue;
      }

      const balanceCents = getLedgerAccountBalanceCents(acc, transactions, endOfMonthDate);
      const priorBalanceCents = getLedgerAccountBalanceCents(acc, transactions, endOfPriorMonthDate);
      const deltaCents = balanceCents - priorBalanceCents;

      // Latest transaction date for this account up to endOfMonthDate (for "last updated" context)
      const latestTx = transactions
        .filter((t) => t.account_id === acc.id && t.date <= endOfMonthDate)
        .reduce((max, t) => (!max || t.date > max ? t.date : max), null);

      ledgerTotalCents += balanceCents;
      priorLedgerTotalCents += priorBalanceCents;

      accountMetrics.push({
        ...acc,
        trackingMode: 'ledger',
        balanceCents,
        priorBalanceCents,
        deltaCents,
        snapshotMonth: latestTx ? latestTx.substring(0, 7) : null,
        updatedAt: latestTx,
        hasExactMonthSnapshot: Boolean(latestTx && latestTx.startsWith(monthStr)),
      });
    } else {
      const currentSnap = getManualSnapshotForMonth(acc.id, snapshots, monthStr);
      const priorSnap = getManualSnapshotForMonth(acc.id, snapshots, priorMonthStr);

      const balanceCents = currentSnap ? Math.round(currentSnap.balance) : 0;
      const priorBalanceCents = priorSnap ? Math.round(priorSnap.balance) : 0;
      const deltaCents = balanceCents - priorBalanceCents;

      manualTotalCents += balanceCents;
      priorManualTotalCents += priorBalanceCents;

      accountMetrics.push({
        ...acc,
        trackingMode: 'manual',
        balanceCents,
        priorBalanceCents,
        deltaCents,
        snapshotMonth: currentSnap ? currentSnap.month : null,
        updatedAt: currentSnap ? currentSnap.updated_at : null,
        hasExactMonthSnapshot: Boolean(currentSnap && currentSnap.month === monthStr),
      });
    }
  }

  const netWorthCents = ledgerTotalCents + manualTotalCents;
  const priorNetWorthCents = priorLedgerTotalCents + priorManualTotalCents;
  const netWorthDeltaCents = netWorthCents - priorNetWorthCents;

  let percentageChange = null;
  if (priorNetWorthCents > 0) {
    percentageChange = (netWorthDeltaCents / priorNetWorthCents) * 100;
  } else if (priorNetWorthCents < 0) {
    percentageChange = (netWorthDeltaCents / Math.abs(priorNetWorthCents)) * 100;
  }

  return {
    monthStr,
    priorMonthStr,
    ledgerTotalCents,
    manualTotalCents,
    netWorthCents,
    priorNetWorthCents,
    netWorthDeltaCents,
    percentageChange,
    accountMetrics,
  };
}

/**
 * Build chronological Net Worth trend combining all Ledger Account balances
 * (opening balances + cumulative transactions) and Manual Account snapshots.
 */
export function buildNetWorthTrendSeries(accounts = [], transactions = [], snapshots = []) {
  const ledgerAccounts = accounts.filter((a) => isLedgerAccount(a));
  const manualAccounts = accounts.filter((a) => !isLedgerAccount(a));
  const ledgerAccountIds = new Set(ledgerAccounts.map((a) => a.id));

  // Collect all distinct dates from transactions + end-of-month dates from manual snapshots
  const dateSet = new Set();
  const txByDate = new Map();

  for (const tx of transactions) {
    if (!ledgerAccountIds.has(tx.account_id)) continue;
    dateSet.add(tx.date);
    txByDate.set(tx.date, (txByDate.get(tx.date) || 0) + (tx.amount || 0));
  }

  for (const snap of snapshots) {
    if (snap.month && snap.month.length === 7) {
      dateSet.add(getEndDateOfMonth(snap.month));
    }
  }

  const sortedDates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));
  if (sortedDates.length === 0) return [];

  let runningLedgerCents = ledgerAccounts.reduce(
    (sum, acc) => sum + Math.round(acc.opening_balance || 0),
    0
  );

  return sortedDates.map((dateStr) => {
    runningLedgerCents += txByDate.get(dateStr) || 0;
    const monthStr = dateStr.substring(0, 7);

    const manualCents = manualAccounts.reduce((sum, acc) => {
      const snap = getManualSnapshotForMonth(acc.id, snapshots, monthStr);
      return sum + (snap ? Math.round(snap.balance) : 0);
    }, 0);

    return {
      date: dateStr,
      balance: (runningLedgerCents + manualCents) / 100,
    };
  });
}

/**
 * Check whether an imported statement's opening balance lines up with the
 * target Ledger Account's calculated balance right before the statement starts.
 */
export function checkOpeningBalanceContinuity(account, transactions = [], statementOpeningCents, pendingTransactions = []) {
  if (!account || !statementOpeningCents || pendingTransactions.length === 0) {
    return null;
  }

  const sortedPendingDates = pendingTransactions
    .map((tx) => String(tx.date || '').replace(/\//g, '-'))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));

  const firstStatementDate = sortedPendingDates[0];
  if (!firstStatementDate) return null;

  const priorTxs = transactions.filter(
    (tx) => tx.account_id === account.id && tx.date < firstStatementDate
  );

  const opening = Math.round(account.opening_balance || 0);
  const expectedOpeningCents = opening + priorTxs.reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const diffCents = statementOpeningCents - expectedOpeningCents;

  return {
    firstStatementDate,
    hasPriorHistory: priorTxs.length > 0,
    accountOpeningBalanceCents: opening,
    expectedOpeningCents,
    statementOpeningCents,
    diffCents,
    isContinuous: Math.abs(diffCents) < 100, // Within R1 tolerance
  };
}
