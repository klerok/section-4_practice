const DB_NAME = 'offline-tracker-db';
const DB_VERSION = 1;

export function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('tasks')) {
        db.createObjectStore('tasks', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'opId', autoIncrement: true });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Run one IndexedDB request inside a transaction and wait for commit. */
export async function runStore(storeName, mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = action(store);

    let result;
    req.onsuccess = () => {
      result = req.result;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || req.error);
  });
}

// --- tasks ---

export function getAllTasks() {
  return runStore('tasks', 'readonly', (store) => store.getAll());
}

export function putTask(task) {
  return runStore('tasks', 'readwrite', (store) => store.put(task));
}

export function deleteTaskLocal(id) {
  return runStore('tasks', 'readwrite', (store) => store.delete(id));
}

/**
 * Merge server list into local store without wiping pending local tasks.
 * Pending tasks (and ids still sitting in outbox) stay until synced.
 */
export async function replaceAllSyncedTasks(serverTasks) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['tasks', 'outbox'], 'readwrite');
    const tasksStore = tx.objectStore('tasks');
    const outboxStore = tx.objectStore('outbox');

    const outboxReq = outboxStore.getAll();

    outboxReq.onsuccess = () => {
      const pendingIds = new Set(
        (outboxReq.result || []).map((op) => op.taskId).filter(Boolean)
      );

      const localReq = tasksStore.getAll();
      localReq.onsuccess = () => {
        const localTasks = localReq.result || [];
        const keepLocal = new Map();

        for (const task of localTasks) {
          if (task.syncStatus === 'pending' || pendingIds.has(task.id)) {
            keepLocal.set(task.id, task);
          }
        }

        const clearReq = tasksStore.clear();
        clearReq.onsuccess = () => {
          for (const serverTask of serverTasks) {
            if (keepLocal.has(serverTask.id)) continue;
            tasksStore.put({
              ...serverTask,
              syncStatus: 'synced',
            });
          }

          for (const local of keepLocal.values()) {
            tasksStore.put(local);
          }
        };
      };
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- outbox ---

export function enqueueOp(op) {
  return runStore('outbox', 'readwrite', (store) => store.add(op));
}

export function getOutbox() {
  return runStore('outbox', 'readonly', (store) => store.getAll());
}

export function removeOp(opId) {
  return runStore('outbox', 'readwrite', (store) => store.delete(opId));
}

export function updateOp(op) {
  return runStore('outbox', 'readwrite', (store) => store.put(op));
}
