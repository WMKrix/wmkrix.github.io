/* =====================================================
   WMKRIX APP — Единый объединённый скрипт
   ===================================================== */

/* --- 1. ЗАЩИТА ССЫЛОК (link-protection.js) --- */
(() => {
  'use strict';
  if (window.WmkrixLinkProtection) return;

  const SELECTOR = 'a';
  const DATA_ATTRS = [
    'data-href', 'data-url', 'data-download-url', 'data-download-href',
    'data-primary-url', 'data-primary-href', 'data-main-url', 'data-main-href', 
    'data-link', 'data-download', 'data-src'
  ];
  const originals = new WeakMap();
  const protectedLinks = new WeakSet();

  function usable(raw) {
    if (typeof raw !== 'string') return false;
    const value = raw.trim();
    if (!value || /^(?:#|true|false|null|undefined|none|n\/a|-)$/i.test(value)) return false;
    try {
      return /^(?:https?|file|mailto|tel|sms|ftp|blob):$/.test(new URL(value, document.baseURI).protocol);
    } catch (_) { return false; }
  }

  function getRaw(element) {
    if (!element) return null;
    const original = element.hasAttribute('href') ? element.getAttribute('href') : originals.get(element);
    if (usable(original)) return original.trim();
    for (let i = 0; i < DATA_ATTRS.length; i++) {
      const raw = element.getAttribute(DATA_ATTRS[i]);
      if (usable(raw)) return raw.trim();
    }
    return null;
  }

  function getURL(element) {
    const raw = getRaw(element);
    return raw ? new URL(raw, document.baseURI).href : null;
  }

  function protect(element) {
    if (!element.matches(SELECTOR) || element.hasAttribute('data-wmkrix-link-ignore')) return;
    if (!element.hasAttribute('href') && !originals.has(element) && !getRaw(element)) return;
    
    if (element.hasAttribute('href')) {
      originals.set(element, element.getAttribute('href'));
      element.removeAttribute('href');
    }
    if (protectedLinks.has(element)) return;
    protectedLinks.add(element);
    
    element.classList.add('wmkrix-protected-link');
    if (!element.hasAttribute('role')) element.setAttribute('role', 'link');
    if (!element.hasAttribute('tabindex')) element.tabIndex = 0;
    element.setAttribute('draggable', 'false');
  }

  function scan(node) {
    if (node.nodeType === 1) {
      if (node.matches(SELECTOR)) protect(node);
      if (node.querySelectorAll) {
        const links = node.querySelectorAll(SELECTOR);
        for (let i = 0; i < links.length; i++) protect(links[i]);
      }
    }
  }

  function linkFrom(event) {
    const target = event.target;
    if (!target || !target.closest) return null;
    const link = target.closest('.wmkrix-protected-link');
    return link && protectedLinks.has(link) ? link : null;
  }

  function activate(link, event) {
    const url = getURL(link);
    if (!url) return;
    const a = document.createElement('a');
    a.setAttribute('data-wmkrix-link-ignore', '');
    a.href = url;
    
    const attrs = ['target', 'download', 'rel', 'referrerpolicy'];
    for (let i = 0; i < attrs.length; i++) {
      const attr = attrs[i];
      if (link.hasAttribute(attr)) a.setAttribute(attr, link.getAttribute(attr));
    }
    
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1) a.target = '_blank';
    if (a.target && a.target.toLowerCase() === '_blank') {
      a.rel = [...new Set([...a.rel.split(/\s+/).filter(Boolean), 'noopener'])].join(' ');
    }
    
    a.style.display = 'none';
    document.body.append(a);
    try { a.click(); } finally { a.remove(); }
  }

  function init() {
    scan(document);
    
    document.addEventListener('click', event => {
      const link = linkFrom(event);
      if (!link || event.defaultPrevented || event.button !== 0) return;
      event.preventDefault();
      activate(link, event);
    });

    document.addEventListener('auxclick', event => {
      const link = linkFrom(event);
      if (!link || event.defaultPrevented || event.button !== 1) return;
      event.preventDefault();
      activate(link, event);
    });

    document.addEventListener('keydown', event => {
      const link = linkFrom(event);
      if (!link || event.defaultPrevented || event.key !== 'Enter' || event.repeat) return;
      event.preventDefault();
      link.click();
    });

    const preventTypes = ['contextmenu', 'dragstart', 'selectstart'];
    for (let i = 0; i < preventTypes.length; i++) {
      document.addEventListener(preventTypes[i], event => {
        if (linkFrom(event)) event.preventDefault();
      }, true);
    }

    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(records => {
        for (let i = 0; i < records.length; i++) {
          const record = records[i];
          if (record.type === 'attributes') {
            protect(record.target);
          } else {
            const added = record.addedNodes;
            for (let j = 0; j < added.length; j++) {
              if (added[j].nodeType === 1) scan(added[j]);
            }
          }
        }
      }).observe(document.body, { 
        childList: true, 
        subtree: true, 
        attributes: true, 
        attributeFilter: ['href', ...DATA_ATTRS] 
      });
    }
  }

  window.WmkrixLinkProtection = Object.freeze({ getRaw, getURL });
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
})();


/* --- 2. СВОРАЧИВАЕМЫЕ ЦИТАТЫ (tg-quote.js) --- */
(() => {
  'use strict';

  const COLLAPSED_LINES = 3;

  function initQuotes() {
    const refreshers = [];
    let nextId = 0;

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(entries => {
          for (let i = 0; i < entries.length; i++) {
            const refresh = measurements.get(entries[i].target);
            if (refresh) refresh();
          }
        })
      : null;
      
    const measurements = new WeakMap();

    document.querySelectorAll('.tg-quote').forEach(quote => {
      if (quote.dataset.tgQuoteReady === 'true') return;

      const clip = quote.querySelector('.tg-quote__clip');
      const content = quote.querySelector('.tg-quote__content');
      if (!clip || !content) return;
      quote.dataset.tgQuoteReady = 'true';

      if (!clip.id) {
        do {
          clip.id = `tg-quote-content-${++nextId}`;
        } while (document.getElementById(clip.id) !== clip);
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tg-quote__toggle';
      button.hidden = true;
      button.setAttribute('aria-controls', clip.id);
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-label', 'Развернуть описание');
      button.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2.4" stroke-linecap="round"
             stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="m6 9 6 6 6-6" />
        </svg>`;
      quote.append(button);

      let expanded = false;
      let collapsible = false;
      let fullHeight = 0;
      let collapsedHeight = 0;

      function applyState() {
        quote.classList.toggle('tg-quote--collapsible', collapsible);
        quote.classList.toggle('tg-quote--expanded', collapsible && expanded);
        button.hidden = !collapsible;
        button.setAttribute('aria-expanded', String(collapsible && expanded));
        button.setAttribute('aria-label', expanded ? 'Свернуть описание' : 'Развернуть описание');

        const height = collapsible && !expanded ? collapsedHeight : fullHeight;
        const maxHeight = collapsible ? `${height}px` : 'none';
        if (clip.style.maxHeight !== maxHeight) clip.style.maxHeight = maxHeight;
      }

      function refresh() {
        if (!content.getClientRects().length || content.clientWidth === 0) return;

        const style = getComputedStyle(content);
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
        collapsedHeight = Math.ceil(lineHeight * COLLAPSED_LINES);
        fullHeight = Math.ceil(content.getBoundingClientRect().height);
        collapsible = fullHeight > collapsedHeight + 1;
        if (!collapsible) expanded = false;
        applyState();
      }

      quote.addEventListener('click', event => {
        if (!collapsible) return;

        const target = event.target;
        const interactive = target.closest('a, button, input, select, textarea, label, summary, [contenteditable="true"]');
        if (interactive && interactive !== button) return;

        const selection = window.getSelection();
        if (!button.contains(target) && selection && !selection.isCollapsed &&
            selection.anchorNode && quote.contains(selection.anchorNode)) return;

        refresh();
        if (!collapsible) return;
        expanded = !expanded;
        applyState();
      });

      refresh();
      refreshers.push(refresh);
      measurements.set(content, refresh);
      if (resizeObserver) resizeObserver.observe(content);
    });

    let frame = 0;
    function refreshAll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        for (let i = 0; i < refreshers.length; i++) {
          refreshers[i]();
        }
      });
    }
    window.addEventListener('resize', refreshAll, { passive: true });
    if (document.fonts) document.fonts.ready.then(refreshAll);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initQuotes, { once: true });
  } else {
    initQuotes();
  }
})();


/* --- 3. ИЗБРАННОЕ И ZIP (favorites.js) --- */
(() => {
  'use strict';
  if (document.getElementById('wmk-fav-panel')) return;

  const STORAGE_KEY = 'wmkrix-favorites-v1';
  const DOWNLOAD_DELAY = 950;
  const JSZIP_CDN = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
  const MAIN_ATTRS = ['data-primary-url', 'data-primary-href', 'data-main-url', 'data-main-href', 'data-download-url', 'data-download-href'];
  const LINK_ATTRS = ['href', 'data-href', 'data-url', ...MAIN_ATTRS, 'data-link', 'data-download', 'data-src'];
  const cards = new Map();
  const stars = new Map();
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
    try { 
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...selected])); 
      storageAvailable = true; 
    } catch (_) { 
      storageAvailable = false; 
    }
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
    panel.classList.toggle('wmk-fav-visible', visible);
    panel.inert = !visible;
    panel.setAttribute('aria-hidden', String(!visible));
  }

  function render() {
    const n = selected.size;
    count.textContent = `Выбрано: ${n}`;
    zipButton.hidden = n < 2;
    direct.disabled = Boolean(job);
    zipButton.disabled = Boolean(job);
    direct.style.setProperty('--wmk-fav-progress', `${job?.type === 'direct' ? job.percent : 0}%`);
    zipButton.style.setProperty('--wmk-fav-progress', `${job?.type === 'zip' ? job.percent : 0}%`);
    directLabel.textContent = job?.type === 'direct' ? job.label : n === 1 ? 'Скачать' : 'Скачать всё';
    zipLabel.textContent = job?.type === 'zip' ? job.label : 'Скачать ZIP';
    
    for (const [id, star] of stars) {
      const active = selected.has(id);
      star.setAttribute('aria-pressed', String(active));
    }
    setVisible(n > 0 && !dismissed);
  }

  function toggle(id, star) {
    lastStar = star;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    dismissed = false;
    saveSelection();
    render();
  }

  async function handleDirect() {
    const items = snapshot();
    if (!items.length) return;
    job = { type: 'direct', percent: 0, label: 'Запуск...' };
    render();

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      job.percent = Math.round(((i + 1) / items.length) * 100);
      job.label = `Скачивание ${i + 1}/${items.length}`;
      render();

      const a = document.createElement('a');
      a.href = item.url.href;
      a.target = '_blank';
      if (item.filename) a.download = item.filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      await delay(DOWNLOAD_DELAY);
    }

    job = null;
    setStatus('');
    render();
  }

  direct.addEventListener('click', handleDirect);

  function init() {
    document.querySelectorAll('.catalog .app-grid .app').forEach(card => {
      const name = card.querySelector('h3')?.textContent.trim() || 'Приложение';
      const platform = card.querySelector('.os')?.textContent.trim() || '';
      const id = `${platform}::${name}`;
      cards.set(id, { card, name, platform });
      
      const star = document.createElement('button');
      star.type = 'button';
      star.className = 'wmk-fav-star';
      star.addEventListener('click', e => { e.stopPropagation(); toggle(id, star); });
      card.append(star);
      stars.set(id, star);
    });
    
    if (!cards.size) return;
    try { selected = readSelection(localStorage.getItem(STORAGE_KEY)); } catch (_) {}
    document.body.append(panel);
    
    close.addEventListener('click', () => { dismissed = true; render(); });
    render();
  }
  
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
})();


/* --- 4. КАТАЛОГ — ПОКАЗАТЬ ЕЩЁ / СВЕРНУТЬ И ПОИСК (catalog-more-script) --- */
(() => {
  'use strict';

  const LIMIT = 6;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function initCatalog() {
    if (document.documentElement.dataset.catalogReady === 'true') return;
    document.documentElement.dataset.catalogReady = 'true';

    const search = document.querySelector('.search-panel input');
    const count = document.getElementById('count');
    const empty = document.getElementById('empty');
    let searching = false;
    let totalMatches = 0;
    let nextId = 0;

    const states = [...document.querySelectorAll('.catalog')]
      .filter(section => section.querySelector('.app-grid'))
      .map(section => {
        const grid = section.querySelector('.app-grid');
        const cards = [...grid.querySelectorAll('.app')];
        const heading = section.querySelector('h2');
        const state = {
          section, grid, cards, heading,
          extra: cards.slice(LIMIT),
          expanded: false,
          button: null,
          animations: [],
          revision: 0
        };

        if (state.extra.length) {
          if (!grid.id) {
            let id;
            do { id = `catalog-grid-${++nextId}`; }
            while (document.getElementById(id));
            grid.id = id;
          }

          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'catalog-more';
          button.setAttribute('aria-controls', grid.id);
          button.setAttribute('aria-expanded', 'false');
          button.innerHTML = `
            <span class="catalog-more__label">Показать ещё</span>
            <span class="catalog-more__badge" aria-hidden="true"></span>
            <svg class="catalog-more__arrow" viewBox="0 0 24 24"
                 fill="none" stroke="currentColor" stroke-width="2.4"
                 stroke-linecap="round" stroke-linejoin="round"
                 aria-hidden="true" focusable="false">
              <path d="m6 9 6 6 6-6" />
            </svg>`;
          state.button = button;
          state.label = button.querySelector('.catalog-more__label');
          state.badge = button.querySelector('.catalog-more__badge');
          state.badge.textContent = `+${state.extra.length}`;
          grid.after(button);
          button.addEventListener('click', () => toggleSection(state));
        }
        return state;
      });

    const allCards = states.flatMap(state => state.cards);

    function setHidden(card, hidden) {
      if (card.hidden !== hidden) card.hidden = hidden;
    }

    function updateButton(state) {
      if (!state.button) return;
      const { button, label, badge, expanded, extra, heading } = state;
      const title = heading ? ` — ${heading.textContent.trim()}` : '';
      button.hidden = searching;
      button.setAttribute('aria-expanded', String(expanded));
      label.textContent = expanded ? 'Свернуть' : 'Показать ещё';
      badge.hidden = expanded;
      button.setAttribute('aria-label', expanded
        ? `Свернуть${title}`
        : `Показать ещё (${extra.length})${title}`);
    }

    function updateCount() {
      if (count) {
        const visible = allCards.filter(card => !card.hidden).length;
        count.textContent = searching
          ? `Найдено: ${totalMatches} из ${allCards.length}`
          : `Показано: ${visible} из ${allCards.length}`;
      }
      if (empty) empty.hidden = totalMatches !== 0;
    }

    function refreshQuotesFallback() {
      if (typeof ResizeObserver === 'undefined') {
        window.dispatchEvent(new Event('resize'));
      }
    }

    function cancelAnimations(state) {
      state.revision++;
      state.animations.forEach(animation => animation.cancel());
      state.animations = [];
      state.extra.forEach(card => { card.inert = false; });
    }

    function animateCards(state, cards, entering, finish) {
      if (reducedMotion.matches || !cards.length ||
          typeof cards[0].animate !== 'function') {
        finish();
        return;
      }
      const revision = state.revision;
      const keyframes = entering
        ? [{ opacity: 0, transform: 'translateY(12px)' },
           { opacity: 1, transform: 'translateY(0)' }]
        : [{ opacity: 1, transform: 'translateY(0)' },
           { opacity: 0, transform: 'translateY(8px)' }];

      state.animations = cards.map((card, index) => card.animate(keyframes, {
        duration: entering ? 300 : 190,
        delay: entering ? Math.min(index * 35, 105) : 0,
        easing: entering ? 'cubic-bezier(.2,.7,.3,1)' : 'ease-in',
        fill: 'both'
      }));

      Promise.allSettled(state.animations.map(animation => animation.finished))
        .then(() => {
          if (state.revision !== revision) return;
          finish();
          state.animations.forEach(animation => animation.cancel());
          state.animations = [];
        });
    }

    function scrollToSection(state) {
      if (state.section.getBoundingClientRect().top >= -16) return;
      if (state.heading && document.activeElement === state.button) {
        if (!state.heading.hasAttribute('tabindex')) state.heading.tabIndex = -1;
        state.heading.focus({ preventScroll: true });
      }
      state.section.scrollIntoView({
        behavior: reducedMotion.matches ? 'auto' : 'smooth',
        block: 'start'
      });
    }

    function toggleSection(state) {
      if (searching || !state.button) return;
      cancelAnimations(state);
      state.expanded = !state.expanded;
      updateButton(state);

      if (state.expanded) {
        state.extra.forEach(card => setHidden(card, false));
        updateCount();
        refreshQuotesFallback();
        animateCards(state, state.extra, true, () => {});
      } else {
        const scrollNeeded = state.section.getBoundingClientRect().top < -16;
        const visibleExtra = state.extra.filter(card => !card.hidden);
        visibleExtra.forEach(card => { card.inert = true; });
        animateCards(state, visibleExtra, false, () => {
          state.extra.forEach(card => {
            setHidden(card, true);
            card.inert = false;
          });
          updateCount();
          if (scrollNeeded) scrollToSection(state);
        });
      }
    }

    function filterApps() {
      const words = (search ? search.value : '')
        .toLowerCase().trim().split(/\s+/).filter(Boolean);
      searching = words.length > 0;
      totalMatches = 0;

      states.forEach(state => {
        cancelAnimations(state);
        state.expanded = false;
        let sectionMatches = 0;

        state.cards.forEach((card, index) => {
          const text = (card.textContent + ' ' + (card.dataset.tags || ''))
            .toLowerCase();
          const match = words.every(word => text.includes(word));
          if (match) sectionMatches++;
          const visible = searching ? match : index < LIMIT;
          setHidden(card, !visible);
        });

        state.section.hidden = sectionMatches === 0;
        totalMatches += sectionMatches;
        updateButton(state);
      });
      updateCount();
      refreshQuotesFallback();
    }

    if (search) search.addEventListener('input', filterApps);
    filterApps();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCatalog, { once: true });
  } else {
    initCatalog();
  }
})();


/* --- 5. НАСТРОЙКИ UI (ТЕМА, ТЕКСТ, НОВЫЙ ГОД) ИЗ INDEX.HTML --- */
(() => {
  'use strict';
  const root = document.documentElement;

  // Тема
  const theme = document.getElementById('theme');
  const themeText = document.getElementById('themeText');

  function updateTheme() {
    const light = root.dataset.theme === 'light';
    if (themeText) themeText.textContent = light ? 'Тёмная тема' : 'Светлая тема';
    if (theme) {
      theme.setAttribute('aria-label', light ? 'Включить тёмную тему' : 'Включить светлую тему');
      theme.setAttribute('aria-pressed', String(light));
    }
  }

  if (theme) {
    theme.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      try { localStorage.setItem('wmkrix-theme', root.dataset.theme); } catch (_) {}
      updateTheme();
    });
  }
  updateTheme();

  // Увеличение текста
  const textSizeToggle = document.getElementById('textSizeToggle');
  let largeTextEnabled = false;
  let originalFontSizes = null;

  function updateTextSize(enabled, savePreference = true) {
    if (!textSizeToggle) return;
    if (enabled && !originalFontSizes) {
      const elements = [document.body, ...document.body.querySelectorAll('*')]
        .filter(element => element !== textSizeToggle && !textSizeToggle.contains(element));

      originalFontSizes = elements.map(element => ({
        element,
        computedSize: getComputedStyle(element).fontSize,
        inlineSize: element.style.getPropertyValue('font-size'),
        inlinePriority: element.style.getPropertyPriority('font-size')
      }));

      originalFontSizes.forEach(({ element, computedSize }) => {
        const size = Number.parseFloat(computedSize);
        if (Number.isFinite(size)) element.style.setProperty('font-size', `${size * 2}px`);
      });
    } else if (!enabled && originalFontSizes) {
      originalFontSizes.forEach(({ element, inlineSize, inlinePriority }) => {
        if (inlineSize) {
          element.style.setProperty('font-size', inlineSize, inlinePriority);
        } else {
          element.style.removeProperty('font-size');
        }
      });
      originalFontSizes = null;
    }

    largeTextEnabled = enabled;
    textSizeToggle.setAttribute('aria-pressed', String(enabled));
    textSizeToggle.setAttribute('aria-label', enabled ? 'Вернуть стандартный размер текста' : 'Увеличить текст в 2 раза');

    if (savePreference) {
      try { localStorage.setItem('wmkrix-large-text', enabled ? 'on' : 'off'); } catch (_) {}
    }
  }

  if (textSizeToggle) {
    textSizeToggle.addEventListener('click', () => updateTextSize(!largeTextEnabled));
    let savedLargeText = false;
    try { savedLargeText = localStorage.getItem('wmkrix-large-text') === 'on'; } catch (_) {}
    updateTextSize(savedLargeText, false);
  }

  // Новогодний режим
  const newYearToggle = document.getElementById('newYearToggle');
  let snowTimer = null;

  function addSnowflake() {
    if (root.dataset.newYear !== 'on' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const wrapper = document.createElement('div');
    const flake = document.createElement('div');
    const duration = Math.random() * 8 + 10;

    wrapper.className = 'snowflake-wrapper';
    flake.className = 'snowflake';
    flake.textContent = ['❄', '❅', '❆', '•'][Math.floor(Math.random() * 4)];
    wrapper.style.left = Math.random() * 100 + 'vw';
    flake.style.fontSize = Math.random() * 14 + 12 + 'px';
    flake.style.opacity = Math.random() * .5 + .5;
    wrapper.style.animationDuration = duration + 's';
    flake.style.animationDuration = Math.random() * 2 + 2 + 's';
    wrapper.appendChild(flake);
    document.body.appendChild(wrapper);

    window.setTimeout(() => wrapper.remove(), duration * 1000);
  }

  function startSnowfall() {
    if (snowTimer !== null) return;
    snowTimer = window.setInterval(addSnowflake, 300);
  }

  function stopSnowfall() {
    if (snowTimer !== null) {
      window.clearInterval(snowTimer);
      snowTimer = null;
    }
    document.querySelectorAll('.snowflake-wrapper').forEach(flake => flake.remove());
  }

  function updateNewYearMode(enabled, savePreference = true) {
    root.dataset.newYear = enabled ? 'on' : 'off';
    if (!newYearToggle) return;
    const action = enabled ? 'Выключить' : 'Включить';
    newYearToggle.setAttribute('aria-pressed', String(enabled));
    newYearToggle.setAttribute('aria-label', action + ' новогодний режим');
    newYearToggle.title = action + ' новогодний режим';

    if (enabled) startSnowfall();
    else stopSnowfall();

    if (savePreference) {
      try { localStorage.setItem('wmkrix-new-year', enabled ? 'on' : 'off'); } catch (_) {}
    }
  }

  if (newYearToggle) {
    newYearToggle.addEventListener('click', () => updateNewYearMode(root.dataset.newYear !== 'on'));
    updateNewYearMode(root.dataset.newYear !== 'off', false);
  }

  // Год в футере
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // Заглушки для пустых ссылок (#)
  document.querySelectorAll('.app a[href="#"]').forEach(link => {
    link.addEventListener('click', event => {
      if (window.WmkrixLinkProtection && window.WmkrixLinkProtection.getURL(link)) return;
      event.preventDefault();
      alert('Ссылка для загрузки ещё не добавлена.');
    });
  });
})();