const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const news = [
  {
    id: 1,
    title: 'Chrome 130 ускоряет Service Worker startup',
    category: 'Браузеры',
    summary: 'Новая оптимизация сокращает время активации SW на холодном старте.'
  },
  {
    id: 2,
    title: 'Cache Storage и квоты диска: что изменилось',
    category: 'PWA',
    summary: 'Браузеры строже контролируют объём Cache API — версионируйте кэш аккуратно.'
  },
  {
    id: 3,
    title: 'Network-First vs Stale-While-Revalidate',
    category: 'Архитектура',
    summary: 'Разбор, когда свежесть важнее скорости, а когда — наоборот.'
  },
  {
    id: 4,
    title: 'Web App Manifest: display modes на практике',
    category: 'PWA',
    summary: 'standalone, minimal-ui и fullscreen — как выбрать режим для дайджеста.'
  },
  {
    id: 5,
    title: 'Offline-first UI: индикаторы сети без боли',
    category: 'UX',
    summary: 'navigator.onLine и события online/offline — минимум для честного офлайна.'
  },
  {
    id: 6,
    title: 'skipWaiting и clients.claim без сюрпризов',
    category: 'Service Worker',
    summary: 'Как безопасно активировать новую версию SW на открытых вкладках.'
  },
  {
    id: 7,
    title: 'App Shell: что прекэшировать на install',
    category: 'Performance',
    summary: 'Минимальный набор HTML/CSS/JS для мгновенного запуска без сети.'
  },
  {
    id: 8,
    title: 'Диагностика Cache Storage в DevTools',
    category: 'Инструменты',
    summary: 'Application → Cache Storage: проверка static-v1 и runtime-кэша.'
  }
];

const tips = [
  {
    id: 1,
    title: 'Клонируйте Response перед cache.put',
    body: 'Тело ответа читается один раз — всегда используйте response.clone().'
  },
  {
    id: 2,
    title: 'Кладите sw.js в корень public/',
    body: 'Scope по умолчанию ограничен папкой файла Service Worker.'
  },
  {
    id: 3,
    title: 'Не кэшируйте POST/PUT/DELETE',
    body: 'В fetch-хендлере пропускайте методы, отличные от GET.'
  },
  {
    id: 4,
    title: 'Меняйте CACHE_VERSION при обновлении shell',
    body: 'activate удалит старые кэши, если они не в списке allowedCaches.'
  },
  {
    id: 5,
    title: 'Для HTML — network + offline fallback',
    body: 'При навигации без сети отдавайте /offline.html, если страницы нет в кэше.'
  }
];

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/news', (req, res) => {
  res.json({
    items: news,
    serverTime: new Date().toISOString()
  });
});

app.get('/api/tips', (req, res) => {
  const delay = 600 + Math.floor(Math.random() * 201);
  setTimeout(() => {
    res.json({
      items: tips,
      updatedAt: new Date().toISOString()
    });
  }, delay);
});

app.listen(PORT, () => {
  console.log(`DevPulse PWA: http://localhost:${PORT}`);
});
