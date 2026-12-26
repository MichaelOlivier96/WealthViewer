const WRITE_SQL_REGEX = /^\s*(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|CREATE)\b/i;

class SQLiteClient {
  constructor() {
    this.promises = new Map();
    this.messageId = 0;
    this.isReady = false;
    this.backupTimer = null;
    this.backupInFlight = null;
    this.readyPromise = new Promise((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });

    if (typeof Worker === 'undefined') {
      this.worker = null;
      return;
    }

    this.worker = new Worker(new URL('./worker.js', import.meta.url), {
      type: 'module',
    });

    this.worker.onmessage = (event) => {
      const { id, result, error, type } = event.data;

      if (type === 'ready') {
        this.isReady = true;
        this.resolveReady();
        return;
      }

      if (type === 'error') {
        this.rejectReady(new Error(error));
        return;
      }

      const promise = this.promises.get(id);
      if (promise) {
        if (error) {
          const err = new Error(error.message || error);
          err.details = error;
          promise.reject(err);
        } else {
          promise.resolve(result);
        }
        this.promises.delete(id);
      }
    };
  }

  _send(type, payload) {
    const id = this.messageId++;
    return new Promise((resolve, reject) => {
      this.promises.set(id, { resolve, reject });
      this.worker.postMessage({ type, payload, id });
    });
  }

  async execute(sql, params = [], { skipBackup = false } = {}) {
    await this.readyPromise;
    const result = await this._send('exec', { sql, params });
    if (!skipBackup && WRITE_SQL_REGEX.test(sql)) {
      this.backupToDisk();
    }
    return result;
  }

  async batch(statements = [], { skipBackup = false } = {}) {
    await this.readyPromise;
    if (statements.length === 0) return { count: 0 };
    const result = await this._send('batch', { statements });
    if (!skipBackup) {
      this.backupToDisk();
    }
    return result;
  }

  async query(sql, params = []) {
    await this.readyPromise;
    return this._send('query', { sql, params });
  }

  async exportDb() {
    await this.readyPromise;
    return this._send('export');
  }

  async importDb(buffer) {
    await this.readyPromise;
    return this._send('import', { buffer });
  }

  /**
   * Persist an exported copy of the OPFS SQLite database to disk via Electron IPC.
   * Debounced by default so rapid UI edits don't spam disk I/O; pass { immediate: true }
   * before page reloads or destructive resets.
   */
  backupToDisk({ immediate = false } = {}) {
    if (typeof window === 'undefined' || !window.electronAPI?.saveDbBackup) {
      return Promise.resolve({ skipped: true });
    }

    const runBackup = async () => {
      try {
        const buffer = await this.exportDb();
        return await window.electronAPI.saveDbBackup(buffer);
      } catch (err) {
        console.error('Automatic disk backup failed:', err);
        return { success: false, error: err.message };
      }
    };

    if (this.backupTimer) {
      clearTimeout(this.backupTimer);
      this.backupTimer = null;
    }

    if (immediate) {
      this.backupInFlight = runBackup();
      return this.backupInFlight;
    }

    return new Promise((resolve) => {
      this.backupTimer = setTimeout(async () => {
        this.backupTimer = null;
        this.backupInFlight = runBackup();
        resolve(await this.backupInFlight);
      }, 400);
    });
  }
}

export const sqliteClient = new SQLiteClient();
