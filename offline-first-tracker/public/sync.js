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
      response = await fetch(`/api/tasks/${op.taskId}`, { method: 'DELETE' });
    } else {
      return { ok: false, retryable: false, status: 0 };
    }

    if (response.ok || response.status === 204) {
      return { ok: true };
    }

    return {
      ok: false,
      retryable: response.status >= 500,
      status: response.status,
    };
  } catch {
    return { ok: false, retryable: true, status: 0 };
  }
}

async function markTaskSyncedIfIdle(taskId) {
  const queue = await getOutbox();
  if (queue.some((op) => op.taskId === taskId)) return;

  const tasks = await getAllTasks();
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return;

  await putTask({ ...task, syncStatus: 'synced' });
}

export async function syncOutbox(onProgress) {
  if (isSyncing || !navigator.onLine) {
    return { skipped: true, sent: 0, errors: 0 };
  }

  isSyncing = true;
  let sent = 0;
  let errors = 0;

  try {
    for (const op of await getOutbox()) {
      const result = await sendOperationToServer(op);

      if (result.ok) {
        await removeOp(op.opId);
        if (op.type !== 'DELETE') {
          await markTaskSyncedIfIdle(op.taskId);
        }
        sent += 1;
        onProgress?.({ type: 'op-ok', op, sent, errors });
        continue;
      }

      errors += 1;

      if (result.retryable) {
        await updateOp({
          ...op,
          retries: (op.retries || 0) + 1,
          lastAttemptAt: Date.now(),
        });
        onProgress?.({ type: 'op-retry', op, sent, errors });
        break;
      }

      await removeOp(op.opId);
      onProgress?.({ type: 'op-drop', op, sent, errors, status: result.status });
    }
  } finally {
    isSyncing = false;
  }

  return { sent, errors };
}
