/* wmkrix app — избранное, прямые загрузки и ZIP. Vanilla JS + JSZip. */
(() => {
  'use strict';
  if (document.getElementById('wmk-fav-panel')) return;

  const STORAGE_KEY = 'wmkrix-favorites-v1';
  const DOWNLOAD_DELAY = 950;
  const JSZIP_CDN = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
  const JSZIP_LOCAL = new URL('jszip.min.js', document.currentScript?.src || document.baseURI).href;
  // Необязательно: URL собственного развёрнутого zip-proxy.mjs, без параметров.
  // Пример: 'https://wmkrix-zip.example.workers.dev/'
  const ZIP_PROXY = 'https://wmkrix-zip.kirill590kuragin590.workers.dev';
  const MAIN_ATTRS = ['data-primary-url', 'data-primary-href', 'data-main-url',
    'data-main-href', 'data-download-url', 'data-download-href'];
  const LINK_ATTRS = ['href', 'data-href', 'data-url', ...MAIN_ATTRS,
    'data-link', 'data-download', 'data-src'];
  const cards = new Map();
  const stars = new Map();
  const normal = text => text.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase();
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  let selected = new Set();
  let dismissed = false;
  let lastStar = null;
  let job = null;
  let zipLoader = null;
  let storageAvailable = true;

  function fileURL(raw) {
    if (typeof raw !== 'string') return null;
    const value = raw.trim();
    if (!value || /^(?:#|true|false|null|undefined|none|n\/a|-)$/i.test(value) || value.startsWith('#')) return null;
    try {
      const url = new URL(value, document.baseURI);
      return /^https?:$/.test(url.protocol) ? url : null;
    } catch (_) { return null; }
  }

  // НИКОГДА не ищем ссылку среди .backup. #, пустые/отсутствующие URL игнорируются.
  // Поддерживаются защищённые ссылки (WeakMap), data-атрибуты и относительные URL.
  function getPrimary(card) {
    for (const link of card.querySelectorAll('.download:not(.backup), [data-primary-download]:not(.backup)')) {
      if (link.closest('.backup')) continue;
      const raw = window.WmkrixLinkProtection?.getRaw(link);
      const url = fileURL(raw) || LINK_ATTRS.map(attr => fileURL(link.getAttribute(attr))).find(Boolean);
      if (url) return { url, filename: link.getAttribute('download') || '' };
    }
    for (const attr of MAIN_ATTRS) {
      const url = fileURL(card.getAttribute(attr));
      if (url) return { url, filename: '' };
    }
    return null;
  }

  function readSelection(raw) {
    try {
      const ids = JSON.parse(raw || '[]');
      return new Set(Array.isArray(ids) ? ids.filter(id => typeof id === 'string' && cards.has(id)) : []);
    } catch (_) { return new Set(); }
  }

  function saveSelection() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...selected])); storageAvailable = true; }
    catch (_) { storageAvailable = false; }
  }

  function snapshot() {
    return [...selected].flatMap(id => {
      const record = cards.get(id);
      if (!record) return [];
      const primary = getPrimary(record.card);
      return primary ? [{ ...primary, name: record.name, platform: record.platform }] : [];
    });
  }

  const panel = document.createElement('aside');
  panel.id = 'wmk-fav-panel';
  panel.setAttribute('aria-label', 'Избранные приложения');
  panel.setAttribute('aria-hidden', 'true');
  panel.inert = true;
  panel.innerHTML = `
    <div class="wmk-fav-head">
      <div class="wmk-fav-title"><strong>Избранное</strong><span class="wmk-fav-count" aria-live="polite">Выбрано: 0</span></div>
      <button type="button" class="wmk-fav-close" aria-label="Закрыть панель избранного" title="Закрыть">✕</button>
    </div>
    <div class="wmk-fav-actions">
      <button type="button" class="wmk-fav-action wmk-fav-direct"><span>Скачать</span></button>
      <button type="button" class="wmk-fav-action wmk-fav-zip" hidden><span>Скачать ZIP</span><span class="wmk-fav-sub">Скачать всё</span></button>
    </div>
    <p class="wmk-fav-status" role="status" aria-live="polite"></p>`;
  const count = panel.querySelector('.wmk-fav-count');
  const close = panel.querySelector('.wmk-fav-close');
  const direct = panel.querySelector('.wmk-fav-direct');
  const zipButton = panel.querySelector('.wmk-fav-zip');
  const directLabel = direct.firstElementChild;
  const zipLabel = zipButton.firstElementChild;
  const status = panel.querySelector('.wmk-fav-status');
  const setStatus = text => { status.textContent = text; };

  function setVisible(visible) {
    if (!visible && panel.contains(document.activeElement)) {
      if (lastStar && lastStar.getClientRects().length && !lastStar.closest('[inert]')) lastStar.focus({ preventScroll: true });
      else document.activeElement.blur();
    }
    panel.classList.toggle('wmk-fav-visible', visible);
    panel.inert = !visible;
    panel.setAttribute('aria-hidden', String(!visible));
    for (const button of [close, direct, zipButton]) button.tabIndex = visible ? 0 : -1;
  }

  function render() {
    const n = selected.size;
    count.textContent = `Выбрано: ${n}`;
    zipButton.hidden = n < 2;
    direct.disabled = Boolean(job);
    zipButton.disabled = Boolean(job);
    direct.setAttribute('aria-busy', String(job?.type === 'direct'));
    zipButton.setAttribute('aria-busy', String(job?.type === 'zip'));
    directLabel.textContent = job?.type === 'direct' ? job.label : n === 1 ? 'Скачать' : 'Скачать всё';
    zipLabel.textContent = job?.type === 'zip' ? job.label : 'Скачать ZIP';
    direct.style.setProperty('--wmk-fav-progress', `${job?.type === 'direct' ? job.percent : 0}%`);
    zipButton.style.setProperty('--wmk-fav-progress', `${job?.type === 'zip' ? job.percent : 0}%`);
    for (const [id, star] of stars) {
      const active = selected.has(id);
      star.setAttribute('aria-pressed', String(active));
      star.title = active ? 'Убрать из избранного' : 'В избранное';
      star.setAttribute('aria-label', `${star.title}: ${cards.get(id).name}`);
    }
    setVisible(n > 0 && !dismissed);
  }

  function toggle(id, star) {
    lastStar = star;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    dismissed = false;
    saveSelection();
    if (!job) setStatus(storageAvailable ? '' : 'Хранилище браузера недоступно: выбор сохранён только до перезагрузки.');
    render();
  }

  function progress(label, percent) {
    if (!job) return;
    job.label = label;
    job.percent = Math.max(job.percent || 0, Math.min(100, Math.round(percent)));
    const button = job.type === 'zip' ? zipButton : direct;
    button.firstElementChild.textContent = label;
    button.style.setProperty('--wmk-fav-progress', `${job.percent}%`);
    // Если при скачивании убрали звёздочки и ZIP-кнопка скрылась, ход виден в статусе.
    if (job.type === 'zip' && zipButton.hidden) setStatus(label);
  }

  function safeName(value) {
    return String(value || '').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_').trim().replace(/[. ]+$/, '').slice(0, 180) || 'file';
  }
  function decoded(value) { try { return decodeURIComponent(value); } catch (_) { return value; } }
  function filenameFromURL(url) {
    const tail = decoded(url.pathname.split('/').pop() || '');
    return /\.[a-z\d]{1,8}$/i.test(tail) ? tail : '';
  }
  function knownFile(item) {
    return Boolean(item.filename || filenameFromURL(item.url) || /\/releases\/download\//.test(item.url.pathname));
  }
  function temporaryLink(url, filename, target) {
    const a = document.createElement('a');
    a.setAttribute('data-wmkrix-link-ignore', '');
    a.href = url;
    if (filename !== null) a.setAttribute('download', filename);
    if (target) a.target = target;
    if (target === '_blank') a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.append(a);
    try { a.click(); } finally { a.remove(); }
  }
  let frameId = 0;
  function requestDownload(item) {
    if (!knownFile(item)) {
      // Ссылка на облачный сервис может вести к странице подтверждения, а не к бинарному файлу.
      temporaryLink(item.url.href, null, '_blank');
      return;
    }
    // Не уводим посетителя со страницы при последовательном скачивании.
    const frame = document.createElement('iframe');
    frame.name = `wmk-fav-download-${Date.now()}-${++frameId}`;
    frame.hidden = true;
    frame.title = 'Загрузка файла';
    frame.setAttribute('aria-hidden', 'true');
    document.body.append(frame);
    temporaryLink(item.url.href, safeName(item.filename || filenameFromURL(item.url) || item.name), frame.name);
    setTimeout(() => frame.remove(), 10 * 60 * 1000);
  }

  async function downloadDirect() {
    if (job) return;
    const items = snapshot();
    if (!items.length) return; // Нет основных ссылок: тихо пропускаем.
    job = { type: 'direct', label: 'Скачивание…', percent: 0 };
    setStatus('');
    render();
    let launched = 0;
    try {
      for (let i = 0; i < items.length; i++) {
        if (i) await delay(DOWNLOAD_DELAY);
        try { requestDownload(items[i]); launched++; } catch (_) { /* Следующий основной файл. */ }
        progress(`Запуск: ${i + 1}/${items.length}`, 100 * (i + 1) / items.length);
      }
      if (launched !== items.length) setStatus(`Запущено: ${launched} из ${items.length}. Повторите остальные из карточек.`);
      else if (items.length > 1) setStatus('Запросы на загрузку отправлены. Если браузер спросит — разрешите скачивание нескольких файлов.');
    } finally { job = null; render(); }
  }

  function loadScript(src, timeout) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      let settled = false;
      let timer;
      const finish = error => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        script.onload = script.onerror = null;
        if (error) { script.remove(); reject(error); } else resolve();
      };
      script.src = src;
      script.async = true;
      script.onload = () => finish(typeof window.JSZip === 'function' ? null : new Error('JSZip не найден'));
      script.onerror = () => finish(new Error('JSZip не загрузился'));
      timer = setTimeout(() => finish(new Error('Время загрузки JSZip истекло')), timeout);
      document.head.append(script);
    });
  }
  function ensureZip() {
    if (typeof window.JSZip === 'function') return Promise.resolve(window.JSZip);
    if (!zipLoader) {
      zipLoader = loadScript(JSZIP_CDN, 5500)
        .catch(() => loadScript(JSZIP_LOCAL, 8000))
        .then(() => window.JSZip)
        .catch(error => { zipLoader = null; throw error; });
    }
    return zipLoader;
  }

  function proxyURL(url) {
    if (!ZIP_PROXY || url.protocol !== 'https:' || url.hostname !== 'github.com' ||
        !/^\/WMKrix\/wmkrix\.github\.io\/releases\/download\//i.test(url.pathname)) return null;
    const proxy = new URL(ZIP_PROXY, document.baseURI);
    if (!/^https?:$/.test(proxy.protocol)) return null;
    proxy.searchParams.set('url', url.href);
    return proxy.href;
  }

  function headerFilename(value) {
    if (!value) return '';
    const extended = /filename\*\s*=\s*([^;]+)/i.exec(value);
    if (extended) {
      const raw = extended[1].trim().replace(/^"|"$/g, '');
      const match = /^[^']*'[^']*'(.*)$/.exec(raw);
      if (match) return decoded(match[1]);
    }
    const plain = /filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/i.exec(value);
    return plain ? (plain[1] || plain[2] || '').trim() : '';
  }
  function responseFilename(item, response, mime) {
    const inferred = { 'application/vnd.android.package-archive': '.apk', 'application/zip': '.zip',
      'application/x-zip-compressed': '.zip', 'application/x-rar-compressed': '.rar',
      'application/vnd.rar': '.rar', 'application/x-7z-compressed': '.7z',
      'application/x-msdownload': '.exe', 'application/x-msi': '.msi' }[mime] || '';
    let finalURL = null;
    try { finalURL = response.url ? new URL(response.url) : null; } catch (_) {}
    return safeName(headerFilename(response.headers.get('content-disposition')) || item.filename ||
      filenameFromURL(item.url) || (finalURL && filenameFromURL(finalURL)) || item.name + inferred);
  }
  function uniqueName(name, used) {
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let result = name;
    let n = 2;
    while (used.has(result.toLowerCase())) result = `${base} (${n++})${ext}`;
    used.add(result.toLowerCase());
    return result;
  }

  async function readFile(href, item, onProgress) {
    const controller = new AbortController();
    // Таймер ожидания заголовков и простоя потока, а не лимит на размер файла.
    let timer;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), 90000);
    };
    resetTimer();
    try {
      const response = await fetch(href, { mode: 'cors', credentials: 'same-origin', redirect: 'follow', signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const isFile = !/^(?:text\/html|application\/xhtml\+xml|application\/json|application\/problem\+json)$/.test(mime);
      if (!isFile) throw new Error('Сервис вернул веб-страницу вместо файла');
      const length = Number(response.headers.get('content-length')) || 0;
      let blob;
      if (response.body?.getReader) {
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
          resetTimer();
          const { value, done } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          if (length) onProgress(Math.min(.99, received / length));
        }
        blob = new Blob(chunks, { type: mime || 'application/octet-stream' });
      } else {
        resetTimer();
        blob = await response.blob();
      }
      if (!blob.size) throw new Error('Пустой файл');
      const prefix = await blob.slice(0, 256).text();
      if (/^\s*(?:<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>])/i.test(prefix)) throw new Error('Вместо файла получен HTML');
      onProgress(1);
      return { blob, name: responseFilename(item, response, mime) };
    } catch (error) {
      controller.abort();
      throw error;
    } finally { clearTimeout(timer); }
  }

  async function fetchPrimary(item, onProgress) {
    try { return await readFile(item.url.href, item, onProgress); }
    catch (firstError) {
      const proxy = proxyURL(item.url);
      if (!proxy) throw firstError;
      // Это тот же основной URL через свой прокси, не резервная ссылка карточки.
      return readFile(proxy, item, onProgress);
    }
  }

  function saveArchive(blob) {
    const url = URL.createObjectURL(blob);
    const date = new Date();
    const stamp = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(v => String(v).padStart(2, '0')).join('-');
    try { temporaryLink(url, `wmkrix-favorites-${stamp}.zip`, null); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 120000); }
  }

  async function downloadZIP() {
    if (job || selected.size < 2) return;
    const items = snapshot();
    if (!items.length) return;
    job = { type: 'zip', label: 'Скачать ZIP · 0%', percent: 0 };
    setStatus('');
    render();
    const failed = [];
    let added = 0;
    const report = text => progress(`Скачать ZIP · ${Math.round(text)}%`, text);
    try {
      const JSZip = await ensureZip();
      const zip = new JSZip();
      const used = new Set();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        try {
          const file = await fetchPrimary(item, fraction => report(80 * (i + fraction) / items.length));
          zip.file(uniqueName(file.name, used), file.blob);
          added++;
        } catch (_) { failed.push(item.name); }
        report(80 * (i + 1) / items.length);
      }
      if (!added) {
        setStatus('Не удалось получить основные файлы для ZIP (CORS, сеть или страница облачного сервиса). Используйте «Скачать всё».');
        return;
      }
      // APK/ZIP/RAR уже сжаты; STORE экономит время и память на телефоне.
      const archive = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, meta => report(80 + 20 * meta.percent / 100));
      report(100);
      saveArchive(archive);
      setStatus(failed.length
        ? `ZIP: ${added} из ${items.length}. Не получено: ${failed.join(', ')}. Остальные скачайте напрямую по основным ссылкам.`
        : `ZIP готов: ${added} файл(ов).`);
    } catch (_) {
      setStatus('Не удалось создать ZIP. Проверьте доступ к JSZip и свободную память устройства; можно скачать файлы напрямую.');
    } finally { job = null; render(); }
  }

  function init() {
    const existingIds = new Set();
    document.querySelectorAll('.catalog .app-grid .app').forEach(card => {
      const name = card.querySelector('h3')?.textContent.trim() || 'Приложение';
      const platform = card.querySelector('.os')?.textContent.trim() || card.closest('.catalog')?.querySelector('h2')?.textContent.trim() || '';
      const base = card.dataset.appId || card.id || `${normal(platform)}::${normal(name)}`;
      let id = base;
      let suffix = 2;
      while (existingIds.has(id)) id = `${base}::${suffix++}`;
      existingIds.add(id);
      cards.set(id, { card, name, platform });
      const star = document.createElement('button');
      star.type = 'button';
      star.className = 'wmk-fav-star';
      // Глиф рисуется CSS: он не попадает в textContent существующего поиска.
      star.addEventListener('click', event => { event.stopPropagation(); toggle(id, star); });
      star.addEventListener('contextmenu', event => event.preventDefault());
      card.append(star);
      stars.set(id, star);
    });
    if (!cards.size) return;
    try { selected = readSelection(localStorage.getItem(STORAGE_KEY)); }
    catch (_) { storageAvailable = false; }
    document.body.append(panel);
    close.addEventListener('click', () => { dismissed = true; render(); });
    direct.addEventListener('click', downloadDirect);
    zipButton.addEventListener('click', downloadZIP);
    panel.addEventListener('contextmenu', event => event.preventDefault());
    window.addEventListener('storage', event => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      const next = readSelection(event.newValue);
      if (next.size === selected.size && [...next].every(id => selected.has(id))) return;
      selected = next;
      dismissed = false;
      if (!job) setStatus('');
      render();
    });
    render();
  }
  if (document.body && document.querySelector('.catalog .app')) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
})();
