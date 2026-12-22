/* wmkrix app — лимит карточек + поиск, без сторонних библиотек. */
(() => {
  'use strict';

  const LIMIT = 12;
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

    // У каждого раздела собственное состояние; карточки остаются в DOM.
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

    // В современных браузерах tg-quote сам пересчитывается через ResizeObserver.
    // Для старых браузеров используем его существующий обработчик resize.
    function refreshQuotesFallback() {
      if (typeof ResizeObserver === 'undefined') {
        window.dispatchEvent(new Event('resize'));
      }
    }

    // Отменяем незавершённый переход при быстром клике или новом поиске.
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
          // При закрытии сначала ставим hidden, чтобы не было вспышки.
          finish();
          state.animations.forEach(animation => animation.cancel());
          state.animations = [];
        });
    }

    function scrollToSection(state) {
      if (state.section.getBoundingClientRect().top >= -16) return;
      // Не оставляем клавиатурный фокус далеко внизу после прокрутки.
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

    // Поиск и лимит используют один источник истины для hidden.
    // При активном запросе проверяются все приложения, в том числе 13-е и дальше.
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

    // Если пользователь меняет системную настройку в процессе анимации.
    function finishWithoutMotion(event) {
      if (!event.matches || searching) return;
      states.forEach(state => {
        if (!state.animations.length) return;
        const collapsing = !state.expanded;
        cancelAnimations(state);
        state.extra.forEach(card => setHidden(card, collapsing));
        if (collapsing) scrollToSection(state);
      });
      updateCount();
      refreshQuotesFallback();
    }

    if (typeof reducedMotion.addEventListener === 'function') {
      reducedMotion.addEventListener('change', finishWithoutMotion);
    } else if (typeof reducedMotion.addListener === 'function') {
      reducedMotion.addListener(finishWithoutMotion);
    }

    if (search) search.addEventListener('input', filterApps);
    filterApps();
  }

  // В готовом HTML код стоит после каталога: скрытие выполняется сразу.
  // При подключении в head без defer дождёмся окончания разбора документа.
  if (document.readyState === 'loading' && !document.getElementById('empty')) {
    document.addEventListener('DOMContentLoaded', initCatalog, { once: true });
  } else {
    initCatalog();
  }
})();
