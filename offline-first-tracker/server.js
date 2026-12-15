const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'tasks.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function ensureDataFile() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, '[]', 'utf8');
  }
}

function readTasks() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeTasks(tasks) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2), 'utf8');
}

app.get('/api/tasks', (req, res) => {
  res.json(readTasks());
});

app.post('/api/tasks', (req, res) => {
  const { id, title, priority, done, updatedAt } = req.body || {};

  if (!id || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'id and title are required' });
  }

  const tasks = readTasks();
  const existing = tasks.find((t) => t.id === id);

  // Idempotency: same client id → return existing, no duplicate
  if (existing) {
    return res.status(200).json(existing);
  }

  const task = {
    id,
    title: title.trim(),
    priority: priority || 'medium',
    done: Boolean(done),
    updatedAt: updatedAt || new Date().toISOString(),
  };

  tasks.push(task);
  writeTasks(tasks);
  res.status(201).json(task);
});

app.patch('/api/tasks/:id', (req, res) => {
  const tasks = readTasks();
  const index = tasks.findIndex((t) => t.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const { title, done, priority, updatedAt } = req.body || {};
  const current = tasks[index];

  if (title !== undefined) current.title = String(title).trim();
  if (done !== undefined) current.done = Boolean(done);
  if (priority !== undefined) current.priority = priority;
  current.updatedAt = updatedAt || new Date().toISOString();

  tasks[index] = current;
  writeTasks(tasks);
  res.json(current);
});

app.delete('/api/tasks/:id', (req, res) => {
  const tasks = readTasks();
  const index = tasks.findIndex((t) => t.id === req.params.id);

  // Idempotent delete: already gone → still OK
  if (index === -1) {
    return res.status(204).end();
  }

  tasks.splice(index, 1);
  writeTasks(tasks);
  res.status(204).end();
});

app.listen(PORT, () => {
  ensureDataFile();
  console.log(`Offline-first tracker: http://localhost:${PORT}`);
});
