import { useState, useEffect } from 'react';
import {
  LayoutDashboard, PlusCircle, History, ShieldCheck, Wallet, Tag, Gem, AlertTriangle
} from 'lucide-react';
import { sqliteClient } from './db/sqliteClient';
import { useFinanceStore } from './store/useFinanceStore';
import { Dashboard } from './components/Dashboard';
import { ImportView } from './components/ImportView';
import { LedgerView } from './components/LedgerView';
import { RulesManager } from './components/RulesManager';
import { AccountManager } from './components/AccountManager';
import { CategoryManager } from './components/CategoryManager';

function App() {
  const [dbStatus, setDbStatus] = useState('Initializing...');
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard, ingestion, ledger, rules, categories, accounts
  const error = useFinanceStore((s) => s.error);
  const setError = useFinanceStore((s) => s.setError);
  const loadAll = useFinanceStore((s) => s.loadAll);
  const dbReady = dbStatus === 'Ready';

  // Prevent Electron/browser from navigating to dropped files when outside the Import tab
  useEffect(() => {
    const preventDragDefaults = (e) => {
      e.preventDefault();
    };
    window.addEventListener('dragover', preventDragDefaults);
    window.addEventListener('drop', preventDragDefaults);
    return () => {
      window.removeEventListener('dragover', preventDragDefaults);
      window.removeEventListener('drop', preventDragDefaults);
    };
  }, []);

  useEffect(() => {
    async function initDb() {
      try {
        await sqliteClient.readyPromise;
        setDbStatus('Ready');

        // Persistence Hardening: Restore from Disk if OPFS is fresh
        if (window.electronAPI) {
          const [txCount, customAccounts, ruleCount] = await Promise.all([
            sqliteClient.query('SELECT count(*) as count FROM transactions'),
            sqliteClient.query("SELECT count(*) as count FROM accounts WHERE id != 'default_account'"),
            sqliteClient.query('SELECT count(*) as count FROM category_rules'),
          ]);

          const isFreshOpfs =
            txCount[0].count === 0 &&
            customAccounts[0].count === 0 &&
            ruleCount[0].count === 0;

          if (isFreshOpfs) {
            console.log('OPFS appears fresh, checking for disk backup...');
            const backup = await window.electronAPI.loadDbBackup();
            if (backup.success && backup.data && backup.data.byteLength > 0) {
              try {
                console.log(`Disk backup found (${backup.data.byteLength} bytes). Restoring to OPFS...`);
                await sqliteClient.importDb(backup.data);
                console.log('Disk backup restored to OPFS successfully.');
              } catch (restoreErr) {
                console.error('Disk backup restore failed, continuing with fresh OPFS DB:', restoreErr);
              }
            }
          }
        }

        await loadAll();
      } catch (err) {
        setDbStatus('Error');
        setError(err.message);
      }
    }
    initDb();
  }, [loadAll, setError]);

  return (
    <div className="flex min-h-screen text-slate-200">
      {/* Sidebar Navigation */}
      <nav className="w-64 glass-nav border-r border-slate-800 flex flex-col p-6 fixed h-full z-10 bg-slate-950/80 backdrop-blur-md">
        <div className="flex items-center gap-3 mb-12">
          <div className="w-10 h-10 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-xl flex items-center justify-center shadow-lg shadow-sky-500/20">
            <Gem size={22} className="text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">Local<span className="text-sky-400">Wealth</span></h1>
        </div>

        <div className="space-y-2 flex-1">
          <NavItem active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<LayoutDashboard size={20} />} label="Dashboard" />
          <NavItem active={activeTab === 'ingestion'} onClick={() => setActiveTab('ingestion')} icon={<PlusCircle size={20} />} label="Import Data" />
          <NavItem active={activeTab === 'ledger'} onClick={() => setActiveTab('ledger')} icon={<History size={20} />} label="Verified Ledger" />
          <NavItem active={activeTab === 'rules'} onClick={() => setActiveTab('rules')} icon={<ShieldCheck size={20} />} label="Rules Manager" />
          <NavItem active={activeTab === 'categories'} onClick={() => setActiveTab('categories')} icon={<Tag size={20} />} label="Categories" />
          <NavItem active={activeTab === 'accounts'} onClick={() => setActiveTab('accounts')} icon={<Wallet size={20} />} label="Accounts" />
        </div>

        <div className="pt-6 border-t border-slate-800">
          <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-800/50">
            <div className={`w-2 h-2 rounded-full ${dbReady ? 'status-ready animate-pulse' : 'status-error'}`} />
            <span className="text-xs font-medium text-slate-400 uppercase tracking-tighter">System {dbStatus}</span>
          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 ml-64 p-8 animate-slide-up">
        <header className="flex justify-between items-center mb-10">
          <div>
            <h2 className="text-3xl font-bold text-white capitalize">{activeTab}</h2>
            <p className="text-slate-500 text-sm">Managing your local wealth</p>
          </div>
          <div className="flex gap-4">
            {/* Global Actions could go here */}
          </div>
        </header>

        {error && (
          <div className="flex items-center justify-between p-4 mb-6 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-300 text-sm">
            <div className="flex items-center gap-3">
              <AlertTriangle size={18} className="text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-xs text-rose-400 hover:text-rose-200">
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && <Dashboard />}
        {activeTab === 'ingestion' && <ImportView />}
        {activeTab === 'ledger' && <LedgerView />}
        {activeTab === 'rules' && <RulesManager />}
        {activeTab === 'categories' && <CategoryManager />}
        {activeTab === 'accounts' && <AccountManager />}
      </main>
    </div>
  );
}

function NavItem({ active, icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all relative ${
        active
          ? 'bg-sky-500/10 text-sky-400'
          : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
      }`}
    >
      {icon}
      <span className="font-medium">{label}</span>
      {active && (
        <div className="absolute left-0 top-2 bottom-2 w-1 bg-sky-500 rounded-r-full" />
      )}
    </button>
  );
}

export default App;
