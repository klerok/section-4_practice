import {
  getOutbox,
  removeOp,
  updateOp,
  putTask,
  getAllTasks,
} from './db.js';

let isSyncing = false;

async function sendOperationToServer(op) {
  const headers = { 'Content-Type': 'application/json' };

  try {
    let response;

    if (op.type === 'CREATE') {
      response = await fetch('/api/tasks', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: op.payload.id,
          title: op.payload.title,
          priority: op.payload.priority,
          done: op.payload.done,
          updatedAt: op.payload.updatedAt,
        }),
      });
    } else if (op.type === 'UPDATE') {
      response = await fetch(`/api/tasks/${op.taskId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          title: op.payload.title,
          priority: op.payload.priority,
          done: op.payload.done,
          updatedAt: op.payload.updatedAt,
        }),
      });
    } else if (op.type === 'DELETE') {
      response = await fetch(`/api/tasks/${op.taskId}`, {
        method: 'DELETE',
      });
    } else {
      return { ok: false, retryable: false, status: 0 };
    }

    if (response.ok || response.status === 204) {
      return { ok: true };
    }

    // 5xx → network-ish / server error: retry later, keep FIFO
    if (response.status >= 500) {
      return { ok: false, retryable: true, status: response.status };
    }

    // 4xx (except handled idempotent cases): still remove from queue
    // to avoid blocking the rest of the outbox forever
    return { ok: false, retryable: false, status: response.status };
  } catch {
    // Offline / server down
    return { ok: false, retryable: true, status: 0 };
  }
}

async function markTaskSyncedIfIdle(taskId) {
  const queue = await getOutbox();
  const hasNewer = queue.some((op) => op.taskId === taskId);
  if (hasNewer) return;

  const tasks = await getAllTasks();
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return;

  await putTask({ ...task, syncStatus: 'synced' });
}

/**
 * FIFO outbox sync with isSyncing lock.
 * @param {(event: object) => void} [onProgress]
 * @returns {Promise<{skipped?: boolean, sent: number, errors: number}>}
 */
export async function syncOutbox(onProgress) {
  if (isSyncing || !navigator.onLine) {
    return { skipped: true, sent: 0, errors: 0 };
  }

  isSyncing = true;
  let sent = 0;
  let errors = 0;

  try {
    const queue = await getOutbox();

    for (const op of queue) {
      const result = await sendOperationToServer(op);

      if (result.ok) {
        await removeOp(op.opId);
        if (op.type !== 'DELETE') {
          await markTaskSyncedIfIdle(op.taskId);
        }
        sent += 1;
        if (onProgress) {
          onProgress({ type: 'op-ok', op, sent, errors });
        }
        continue;
      }

      if (result.retryable) {
        errors += 1;
        await updateOp({
          ...op,
          retries: (op.retries || 0) + 1,
          lastAttemptAt: Date.now(),
        });
        if (onProgress) {
          onProgress({ type: 'op-retry', op, sent, errors });
        }
        // Stop to preserve FIFO order
        break;
      }

      // Non-retryable logical error: drop op so queue is not stuck
      errors += 1;
      await removeOp(op.opId);
      if (onProgress) {
        onProgress({ type: 'op-drop', op, sent, errors, status: result.status });
      }
    }
  } finally {
    isSyncing = false;
  }

  return { sent, errors };
}

export function isSyncInProgress() {
  return isSyncing;
}
