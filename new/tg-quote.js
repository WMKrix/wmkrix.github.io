/* TG-QUOTE: независимый Vanilla JS, без сторонних библиотек. */
(() => {
  'use strict';

  const COLLAPSED_LINES = 3;

  function initQuotes() {
    const refreshers = [];
    let nextId = 0;

    // Измеряем сам текст, а не анимируемый контейнер.
    // Это предотвращает циклы ResizeObserver при изменении max-height.
    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(entries => {
          for (const entry of entries) {
            const refresh = measurements.get(entry.target);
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

        // Обе высоты заданы в пикселях, поэтому анимация работает в обе стороны.
        const height = collapsible && !expanded ? collapsedHeight : fullHeight;
        const maxHeight = collapsible ? `${height}px` : 'none';
        if (clip.style.maxHeight !== maxHeight) clip.style.maxHeight = maxHeight;
      }

      function refresh() {
        // Поиск на сайте скрывает карточки через hidden.
        // При повторном появлении ResizeObserver обновит размеры.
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

        // Ссылки и другие вложенные интерактивные элементы работают как обычно.
        const target = event.target;
        const interactive = target.closest('a, button, input, select, textarea, label, summary, [contenteditable="true"]');
        if (interactive && interactive !== button) return;

        // Не сворачиваем текст, когда пользователь выделяет его для копирования.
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

    // Дополнительный пересчёт при изменении ширины экрана и загрузке шрифтов.
    let frame = 0;
    function refreshAll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        refreshers.forEach(refresh => refresh());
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
