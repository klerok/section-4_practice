(() => {
  const newsList = document.getElementById('newsList');
  const tipsList = document.getElementById('tipsList');
  const newsTime = document.getElementById('newsTime');
  const tipsTime = document.getElementById('tipsTime');
  const networkChip = document.getElementById('networkChip');
  const networkStatus = document.getElementById('networkStatus');
  const swStatus = document.getElementById('swStatus');
  const installBtn = document.getElementById('installBtn');
  const refreshBtn = document.getElementById('refreshBtn');
  const reloadBtn = document.getElementById('reloadBtn');

  let deferredPrompt = null;

  function formatTime(iso) {
    if (!iso) return 'нет данных';
    try {
      return new Date(iso).toLocaleString('ru-RU');
    } catch {
      return iso;
    }
  }

  function setNetworkStatus(online) {
    networkChip.classList.toggle('online', online);
    networkChip.classList.toggle('offline', !online);
    networkStatus.textContent = online ? 'Онлайн' : 'Вы офлайн';
  }

  function renderNews(payload) {
    const items = payload?.items || [];
    if (payload?.offline && items.length === 0) {
      newsList.innerHTML = '<li class="error">Нет сети и нет кэша новостей (503).</li>';
      newsTime.textContent = 'офлайн · пусто';
      return;
    }

    if (!items.length) {
      newsList.innerHTML = '<li class="empty">Новостей пока нет.</li>';
    } else {
      newsList.innerHTML = items
        .map(
          (item) => `
        <li class="card">
          <span class="badge">${item.category}</span>
          <h3>${item.title}</h3>
          <p>${item.summary}</p>
        </li>`
        )
        .join('');
    }

    newsTime.textContent = `serverTime: ${formatTime(payload?.serverTime)}`;
  }

  function renderTips(payload) {
    const items = payload?.items || [];
    if (!items.length) {
      tipsList.innerHTML = '<li class="empty">Советов пока нет.</li>';
    } else {
      tipsList.innerHTML = items
        .map(
          (item) => `
        <li class="card">
          <h3>${item.title}</h3>
          <p>${item.body}</p>
        </li>`
        )
        .join('');
    }

    tipsTime.textContent = `updatedAt: ${formatTime(payload?.updatedAt)}`;
  }

  async function loadNews() {
    try {
      const res = await fetch('/api/news');
      const data = await res.json();
      renderNews(data);
    } catch (err) {
      newsList.innerHTML = `<li class="error">Ошибка загрузки новостей: ${err.message}</li>`;
      newsTime.textContent = 'ошибка';
    }
  }

  async function loadTips() {
    try {
      const res = await fetch('/api/tips');
      const data = await res.json();
      renderTips(data);
    } catch (err) {
      tipsList.innerHTML = `<li class="error">Ошибка загрузки советов: ${err.message}</li>`;
      tipsTime.textContent = 'ошибка';
    }
  }

  async function refreshData() {
    refreshBtn.disabled = true;
    refreshBtn.textContent = 'Обновление…';
    try {
      await Promise.all([loadNews(), loadTips()]);
    } finally {
      refreshBtn.disabled = false;
      refreshBtn.textContent = 'Обновить данные';
    }
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      swStatus.textContent = 'Не поддерживается';
      return;
    }

    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      console.log('SW зарегистрирован, scope:', reg.scope);

      const state =
        reg.active?.state ||
        reg.installing?.state ||
        reg.waiting?.state ||
        'registered';

      swStatus.textContent = `OK · ${state}`;

      const worker = reg.installing || reg.waiting || reg.active;
      if (worker) {
        worker.addEventListener('statechange', () => {
          swStatus.textContent = `OK · ${worker.state}`;
        });
      }

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        swStatus.textContent = 'OK · controlling';
      });
    } catch (err) {
      console.error('Ошибка регистрации SW:', err);
      swStatus.textContent = `Ошибка: ${err.message}`;
    }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installBtn.hidden = true;
    console.log('PWA установлено');
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    console.log('Выбор установки:', choice.outcome);
    deferredPrompt = null;
    installBtn.hidden = true;
  });

  refreshBtn.addEventListener('click', () => {
    refreshData();
  });

  reloadBtn.addEventListener('click', () => {
    location.reload();
  });

  window.addEventListener('online', () => setNetworkStatus(true));
  window.addEventListener('offline', () => setNetworkStatus(false));

  setNetworkStatus(navigator.onLine);

  window.addEventListener('load', () => {
    registerServiceWorker();
    refreshData();
  });
})();
