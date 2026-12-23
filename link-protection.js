/* wmkrix app — защита от штатного копирования адреса ссылки.
   Это не шифрование: URL доступен через исходник и инструменты разработчика. */
(() => {
  'use strict';
  if (window.WmkrixLinkProtection) return;

  // Для защиты только кнопок укажите: 'a.download, a.backup'
  const SELECTOR = 'a';
  const DATA_ATTRS = ['data-href', 'data-url', 'data-download-url', 'data-download-href',
    'data-primary-url', 'data-primary-href', 'data-main-url', 'data-main-href', 'data-link', 'data-download', 'data-src'];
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

  // Работает и для защищённых ссылок, и для элементов с data-атрибутами.
  function getRaw(element) {
    if (!element) return null;
    const original = element.hasAttribute('href') ? element.getAttribute('href') : originals.get(element);
    if (usable(original)) return original.trim();
    for (const attr of DATA_ATTRS) {
      const raw = element.getAttribute(attr);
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
    if (node.nodeType === 1 && node.matches(SELECTOR)) protect(node);
    if (node.querySelectorAll) node.querySelectorAll(SELECTOR).forEach(protect);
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
    // Временная ссылка создаётся только на время клика; штатные ссылки остаются без href.
    // Так сохраняются download, target, rel, referrerpolicy и обычные схемы mailto/tel.
    const a = document.createElement('a');
    a.setAttribute('data-wmkrix-link-ignore', '');
    a.href = url;
    for (const attr of ['target', 'download', 'rel', 'referrerpolicy']) {
      if (link.hasAttribute(attr)) a.setAttribute(attr, link.getAttribute(attr));
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1) a.target = '_blank';
    if (a.target.toLowerCase() === '_blank') a.rel = [...new Set([...a.rel.split(/\s+/).filter(Boolean), 'noopener'])].join(' ');
    a.style.display = 'none';
    document.body.append(a);
    try { a.click(); } finally { a.remove(); }
  }

  function init() {
    scan(document);
    // Слушаем после обработчиков самих карточек, включая их штатные заглушки #.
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
    for (const type of ['contextmenu', 'dragstart', 'selectstart']) {
      document.addEventListener(type, event => {
        if (linkFrom(event)) event.preventDefault();
      }, true);
    }
    // Поддержка добавленных позже ссылок и обновлений href/data-атрибутов.
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(records => {
        for (const record of records) {
          if (record.type === 'attributes') protect(record.target);
          else for (const node of record.addedNodes) {
            if (node.nodeType === 1) scan(node);
          }
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['href', ...DATA_ATTRS] });
    }
  }

  window.WmkrixLinkProtection = Object.freeze({ getRaw, getURL });
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });
})();
