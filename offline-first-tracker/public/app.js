import {
  getAllTasks,
  putTask,
  deleteTaskLocal,
  enqueueOp,
  getOutbox,
  replaceAllSyncedTasks,
} from './db.js';
import { syncOutbox } from './sync.js';

const els = {
  networkStatus: document.getElementById('network-status'),
  queueCount: document.getElementById('queue-count'),
  syncNow: document.getElementById('sync-now'),
  form: document.getElementById('task-form'),
  title: document.getElementById('task-title'),
  priority: document.getElementById('task-priority'),
  list: document.getElementById('task-list'),
  empty: document.getElementById('empty-state'),
  log: document.getElementById('sync-log'),
};

const MAX_LOG = 40;

function formatTime(date = new Date()) {
  return date.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function addLog(message) {
  if (!els.log) return;
  const line = document.createElement('li');
  line.textContent = `${formatTime()} — ${message}`;
  els.log.prepend(line);
  while (els.log.children.length > MAX_LOG) {
    els.log.removeChild(els.log.lastChild);
  }
}

function updateNetworkUI() {
  const online = navigator.onLine;
  els.networkStatus.textContent = online ? 'Онлайн' : 'Офлайн';
  els.networkStatus.classList.toggle('is-online', online);
  els.networkStatus.classList.toggle('is-offline', !online);
}

async function updateQueueCount() {
  const queue = await getOutbox();
  els.queueCount.textContent = String(queue.length);
  return queue.length;
}

function priorityLabel(priority) {
  if (priority === 'high') return 'Высокий';
  if (priority === 'low') return 'Низкий';
  return 'Средний';
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderTasks(tasks) {
  els.list.innerHTML = '';

  const sorted = [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });

  els.empty.hidden = sorted.length > 0;

  for (const task of sorted) {
    const li = document.createElement('li');
    const pending = task.syncStatus === 'pending';
    li.className = `task-item${task.done ? ' is-done' : ''}`;
    li.dataset.id = task.id;
    li.innerHTML = `
      <label class="task-check">
        <input type="checkbox" data-action="toggle" ${task.done ? 'checked' : ''} />
        <span class="task-title">${escapeHtml(task.title)}</span>
      </label>
      <div class="task-meta">
        <span class="priority priority-${task.priority}">${priorityLabel(task.priority)}</span>
        <span class="badge ${pending ? 'badge-pending' : 'badge-synced'}">${
          pending ? 'Ожидает отправки' : 'Синхронизировано'
        }</span>
        <button type="button" class="btn-danger" data-action="delete" aria-label="Удалить">Удалить</button>
      </div>
    `;
    els.list.appendChild(li);
  }
}

async function refreshUI() {
  renderTasks(await getAllTasks());
  await updateQueueCount();
  updateNetworkUI();
}

async function pullFromServer() {
  try {
    const response = await fetch('/api/tasks');
    if (!response.ok) return;
    await replaceAllSyncedTasks(await response.json());
  } catch {
    addLog('Не удалось получить список с сервера');
  }
}

async function runSync(reason) {
  if (!navigator.onLine) {
    addLog(`Офлайн: синхронизация отложена (${reason})`);
    await refreshUI();
    return;
  }

  const before = await getOutbox();
  if (before.length === 0 && reason !== 'startup-pull') {
    addLog(`Сеть доступна (${reason}): очередь пуста`);
  }

  const result = await syncOutbox((event) => {
    if (event.type === 'op-ok') {
      addLog(`Отправлена операция ${event.op.type} (${event.op.taskId.slice(0, 8)}…)`);
    } else if (event.type === 'op-retry') {
      addLog(`Сбой сети при ${event.op.type}: повтор позже (попытка ${event.op.retries + 1})`);
    } else if (event.type === 'op-drop') {
      addLog(`Операция ${event.op.type} снята с очереди (HTTP ${event.status})`);
    }
  });

  if (!result.skipped && (result.sent > 0 || result.errors > 0 || before.length > 0)) {
    addLog(
      `Синхронизация (${reason}): отправлено ${result.sent}, ошибок ${result.errors}`
    );
  }

  if (navigator.onLine) {
    await pullFromServer();
  }

  await refreshUI();
}

async function enqueueAndMaybeSync(type, taskId, payload, reason, onlineMsg, offlineMsg) {
  await enqueueOp({
    type,
    taskId,
    payload,
    createdAt: Date.now(),
    retries: 0,
  });
  addLog(navigator.onLine ? onlineMsg : offlineMsg);
  await refreshUI();
  if (navigator.onLine) await runSync(reason);
}

async function createTask(title, priority) {
  const task = {
    id: crypto.randomUUID(),
    title: title.trim(),
    priority,
    done: false,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };

  await putTask(task);
  await enqueueAndMaybeSync(
    'CREATE',
    task.id,
    task,
    'after-create',
    `CREATE добавлен в очередь: «${task.title}»`,
    'Офлайн: операция CREATE добавлена в очередь'
  );
}

async function toggleTask(id) {
  const tasks = await getAllTasks();
  const task = tasks.find((t) => t.id === id);
  if (!task) return;

  const updated = {
    ...task,
    done: !task.done,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };

  await putTask(updated);
  await enqueueAndMaybeSync(
    'UPDATE',
    updated.id,
    updated,
    'after-update',
    `UPDATE добавлен в очередь: «${updated.title}»`,
    'Офлайн: операция UPDATE добавлена в очередь'
  );
}

async function removeTask(id) {
  await deleteTaskLocal(id);
  await enqueueAndMaybeSync(
    'DELETE',
    id,
    { id },
    'after-delete',
    `DELETE добавлен в очередь (${id.slice(0, 8)}…)`,
    'Офлайн: операция DELETE добавлена в очередь'
  );
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch((err) => {
    console.warn('SW registration failed', err);
  });
}

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = els.title.value;
  if (!title.trim()) return;
  const priority = els.priority.value;
  els.title.value = '';
  await createTask(title, priority);
});

els.list.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action="delete"]');
  if (!button) return;
  const item = button.closest('.task-item');
  if (!item) return;
  await removeTask(item.dataset.id);
});

els.list.addEventListener('change', async (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.dataset.action !== 'toggle') return;
  const item = input.closest('.task-item');
  if (!item) return;
  await toggleTask(item.dataset.id);
});

els.syncNow.addEventListener('click', async () => {
  addLog('Ручной запуск: «Синхронизировать сейчас»');
  await runSync('manual');
});

window.addEventListener('online', async () => {
  updateNetworkUI();
  addLog('Сеть восстановлена: запускаем синхронизацию очереди');
  await runSync('online-event');
});

window.addEventListener('offline', () => {
  updateNetworkUI();
  addLog('Соединение потеряно: работаем из IndexedDB');
});

async function bootstrap() {
  registerSW();
  updateNetworkUI();
  await refreshUI();
  addLog('Загружены локальные задачи из IndexedDB');

  if (navigator.onLine) {
    await runSync('startup');
  } else {
    addLog('Старт в офлайне: сервер не вызываем');
  }
}

bootstrap();
