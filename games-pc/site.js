'use strict';

(() => {
  const root = document.documentElement;
  const ACCENTS = ['red', 'indigo', 'green', 'blue'];

  // --------------------------------------------------
  // Светлая / тёмная тема
  // --------------------------------------------------
  const themeButton = document.getElementById('theme');
  const themeText = document.getElementById('themeText');

  function updateThemeButton() {
    const isLight = root.dataset.theme === 'light';
    themeText.textContent = isLight ? 'Тёмная тема' : 'Светлая тема';
    themeButton.setAttribute('aria-label', isLight ? 'Включить тёмную тему' : 'Включить светлую тему');
    themeButton.setAttribute('aria-pressed', String(isLight));
  }

  themeButton.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem('wmkrix-theme', root.dataset.theme);
    } catch (_) {}
    updateThemeButton();
  });
  updateThemeButton();

  // --------------------------------------------------
  // Выбор акцентного цвета
  // --------------------------------------------------
  const accentPicker = document.getElementById('accentPicker');
  const accentToggle = document.getElementById('accentToggle');
  const accentMenu = document.getElementById('accentMenu');
  const accentButtons = [...document.querySelectorAll('.accent-swatch')];

  function updateAccentButtons() {
    const selectedAccent = ACCENTS.includes(root.dataset.accent) ? root.dataset.accent : 'red';
    root.dataset.accent = selectedAccent;
    accentButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.accent === selectedAccent));
    });
  }

  function closeAccentMenu() {
    accentMenu.hidden = true;
    accentToggle.setAttribute('aria-expanded', 'false');
  }

  accentToggle.addEventListener('click', () => {
    const willOpen = accentMenu.hidden;
    accentMenu.hidden = !willOpen;
    accentToggle.setAttribute('aria-expanded', String(willOpen));
  });

  accentButtons.forEach(button => {
    button.addEventListener('click', () => {
      const selectedAccent = button.dataset.accent;
      if (!ACCENTS.includes(selectedAccent)) return;
      root.dataset.accent = selectedAccent;
      updateAccentButtons();
      try {
        localStorage.setItem('wmkrix-accent', selectedAccent);
      } catch (_) {}
      closeAccentMenu();
    });
  });

  document.addEventListener('click', event => {
    if (!accentPicker.contains(event.target)) closeAccentMenu();
  });
  updateAccentButtons();

  // --------------------------------------------------
  // Поиск и фильтрация по категориям
  // --------------------------------------------------
  const search = document.getElementById('search');
  const apps = [...document.querySelectorAll('.app')];
  const categoryButtons = [...document.querySelectorAll('.category-button')];
  const clearCategory = document.getElementById('clearCategory');
  const count = document.getElementById('count');
  const empty = document.getElementById('empty');
  let activeCategory = '';

  apps.forEach((app, index) => {
    if (!app.dataset.appId) app.dataset.appId = `app-${index + 1}`;
  });

  function updateCategoryButtons() {
    categoryButtons.forEach(button => {
      const active = button.dataset.category === activeCategory;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    clearCategory.hidden = !activeCategory;
  }

  function filterApps() {
    const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let visibleCount = 0;

    apps.forEach(app => {
      const text = (app.textContent + ' ' + (app.dataset.tags || '')).toLowerCase();
      const matchesText = words.every(word => text.includes(word));
      const matchesCategory = !activeCategory || app.dataset.category === activeCategory;
      app.hidden = !(matchesText && matchesCategory);
      if (!app.hidden) visibleCount++;
    });

    count.textContent = `Показано: ${visibleCount} из ${apps.length}`;
    empty.hidden = visibleCount !== 0;
  }

  search.addEventListener('input', filterApps);
  categoryButtons.forEach(button => {
    button.addEventListener('click', () => {
      activeCategory = activeCategory === button.dataset.category ? '' : button.dataset.category;
      updateCategoryButtons();
      filterApps();
    });
  });
  clearCategory.addEventListener('click', () => {
    activeCategory = '';
    updateCategoryButtons();
    filterApps();
  });
  updateCategoryButtons();
  filterApps();

  // Демонстрационные карточки не ведут на несуществующие загрузки.
  document.querySelectorAll('.demo-download').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      alert('Это демонстрационная карточка. Добавьте настоящую ссылку на загрузку в HTML.');
    });
  });

  // --------------------------------------------------
  // Плашка с названием на обложке
  // --------------------------------------------------
  document.querySelectorAll('.title-dismiss').forEach(button => {
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const title = button.closest('.app-title');
      if (title) title.classList.add('is-hidden');
      // Намеренно не используем localStorage: после перезагрузки плашка появится снова.
    });
  });

  // --------------------------------------------------
  // Полноэкранная галерея каждого мода
  // --------------------------------------------------
  const photoModal = document.getElementById('photoModal');
  const modalTitle = document.getElementById('modalTitle');
  const photoCounter = document.getElementById('photoCounter');
  const closePhotoModal = document.getElementById('closePhotoModal');
  const galleryStage = document.getElementById('galleryStage');
  const galleryImage = document.getElementById('galleryImage');
  const galleryPlaceholder = document.getElementById('galleryPlaceholder');
  const galleryPrev = document.getElementById('galleryPrev');
  const galleryNext = document.getElementById('galleryNext');
  const galleryEnd = document.getElementById('galleryEnd');
  const restartGallery = document.getElementById('restartGallery');
  const nextAppButton = document.getElementById('nextApp');
  const photoUpload = document.getElementById('photoUpload');
  const uploadArea = document.getElementById('uploadArea');
  const photoGallery = document.getElementById('photoGallery');
  const galleryEmpty = document.getElementById('galleryEmpty');

  // Загруженные вручную файлы существуют только в текущей вкладке.
  const uploadedPhotos = new Map();
  let activeApp = null;
  let currentPhotoIndex = 0;
  let lastFocusedElement = null;
  let touchStartX = 0;
  let touchStartY = 0;

  function getAppTitle(app) {
    const title = app.querySelector('.app-title__text') || app.querySelector('.app-title');
    return title ? title.textContent.trim() : 'Галерея мода';
  }

  function normalizeGalleryEntry(entry) {
    if (typeof entry === 'string') {
      const src = entry.trim();
      return src ? { src, alt: '' } : null;
    }
    if (entry && typeof entry === 'object') {
      const src = String(entry.src || entry.url || entry.href || '').trim();
      if (!src) return null;
      return { src, alt: String(entry.alt || entry.name || '') };
    }
    return null;
  }

  function parseGalleryAttribute(raw) {
    if (!raw || !raw.trim()) return [];
    const value = raw.trim();

    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(normalizeGalleryEntry).filter(Boolean);
      const single = normalizeGalleryEntry(parsed);
      return single ? [single] : [];
    } catch (_) {
      // Для простых списков также поддерживаются запятая, вертикальная черта и перенос строки.
      return value.split(/[\n,|]/).map(item => normalizeGalleryEntry(item)).filter(Boolean);
    }
  }

  function getGalleryPhotos(app) {
    if (!app) return [];

    const image = app.querySelector('.app-image');
    const photos = [];
    const primarySrc = image ? (image.dataset.fullSrc || image.getAttribute('src') || '') : '';
    if (primarySrc) {
      photos.push({
        src: primarySrc,
        alt: image.alt || getAppTitle(app),
        uploaded: false
      });
    }

    // data-gallery можно разместить на карточке, изображении или контейнере обложки.
    const galleryAttributes = [
      app.getAttribute('data-gallery'),
      image ? image.getAttribute('data-gallery') : '',
      app.querySelector('.app-cover')?.getAttribute('data-gallery') || ''
    ];

    galleryAttributes.forEach(raw => {
      parseGalleryAttribute(raw).forEach(photo => {
        if (!photos.some(existing => existing.src === photo.src)) {
          photos.push({ ...photo, uploaded: false });
        }
      });
    });

    const extraPhotos = uploadedPhotos.get(app.dataset.appId) || [];
    extraPhotos.forEach(photo => photos.push(photo));
    return photos;
  }

  function hideEndScreen() {
    galleryEnd.hidden = true;
    galleryStage.classList.remove('is-ended');
  }

  function renderThumbnails(photos) {
    photoGallery.replaceChildren();
    photoGallery.hidden = photos.length <= 1;

    photos.forEach((photo, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'photo-thumb-wrap';

      const thumb = document.createElement('button');
      thumb.className = 'photo-thumb';
      thumb.type = 'button';
      thumb.classList.toggle('is-current', index === currentPhotoIndex);
      thumb.setAttribute('aria-label', `Открыть фото ${index + 1}`);
      thumb.setAttribute('aria-current', String(index === currentPhotoIndex));

      const image = document.createElement('img');
      image.src = photo.src;
      image.alt = photo.alt || '';
      image.loading = 'lazy';
      thumb.append(image);
      thumb.addEventListener('click', () => {
        currentPhotoIndex = index;
        hideEndScreen();
        renderGallery();
      });
      wrapper.append(thumb);

      if (photo.uploaded) {
        const remove = document.createElement('button');
        remove.className = 'photo-thumb-remove';
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', 'Удалить добавленное фото');
        remove.addEventListener('click', event => {
          event.stopPropagation();
          removeUploadedPhoto(photo);
        });
        wrapper.append(remove);
      }

      photoGallery.append(wrapper);
    });
  }

  function renderGallery() {
    if (!activeApp) return;
    const photos = getGalleryPhotos(activeApp);
    const title = getAppTitle(activeApp);
    modalTitle.textContent = title;
    photoCounter.textContent = photos.length ? `${Math.min(currentPhotoIndex + 1, photos.length)} / ${photos.length}` : '0 / 0';

    if (photos.length) {
      currentPhotoIndex = Math.min(Math.max(currentPhotoIndex, 0), photos.length - 1);
      const currentPhoto = photos[currentPhotoIndex];
      galleryImage.hidden = false;
      galleryPlaceholder.hidden = true;
      galleryImage.src = currentPhoto.src;
      galleryImage.alt = currentPhoto.alt || `${title} — фото ${currentPhotoIndex + 1}`;
      photoCounter.textContent = `${currentPhotoIndex + 1} / ${photos.length}`;
    } else {
      galleryImage.removeAttribute('src');
      galleryImage.hidden = true;
      galleryPlaceholder.hidden = false;
    }

    galleryEmpty.hidden = photos.length > 1;
    renderThumbnails(photos);
  }

  function openGallery(app) {
    if (!app) return;
    activeApp = app;
    currentPhotoIndex = 0;
    lastFocusedElement = document.activeElement;
    photoUpload.value = '';
    hideEndScreen();
    renderGallery();
    photoModal.hidden = false;
    document.body.classList.add('modal-open');
    closePhotoModal.focus();
  }

  function closeGallery() {
    if (photoModal.hidden) return;
    photoModal.hidden = true;
    document.body.classList.remove('modal-open');
    hideEndScreen();
    activeApp = null;
    photoUpload.value = '';
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
  }

  function showEndScreen() {
    galleryStage.classList.add('is-ended');
    galleryEnd.hidden = false;
  }

  function showNextPhoto() {
    if (!activeApp || !galleryEnd.hidden) return;
    const photos = getGalleryPhotos(activeApp);
    if (currentPhotoIndex < photos.length - 1) {
      currentPhotoIndex += 1;
      renderGallery();
    } else {
      showEndScreen();
    }
  }

  function showPreviousPhoto() {
    if (!activeApp) return;
    if (!galleryEnd.hidden) hideEndScreen();
    if (currentPhotoIndex > 0) {
      currentPhotoIndex -= 1;
      renderGallery();
    }
  }

  function showCurrentAppFromStart() {
    if (!activeApp) return;
    currentPhotoIndex = 0;
    hideEndScreen();
    renderGallery();
  }

  function showNextApp() {
    if (!activeApp || !apps.length) return;
    const currentAppIndex = apps.indexOf(activeApp);
    const nextIndex = currentAppIndex < 0 ? 0 : (currentAppIndex + 1) % apps.length;
    activeApp = apps[nextIndex];
    currentPhotoIndex = 0;
    hideEndScreen();
    renderGallery();
  }

  function addPhotos(fileList) {
    if (!activeApp) return;
    const imageFiles = [...fileList].filter(file => file.type.startsWith('image/'));
    if (!imageFiles.length) {
      alert('Пожалуйста, выберите файлы изображений.');
      return;
    }

    const appId = activeApp.dataset.appId;
    const photos = uploadedPhotos.get(appId) || [];
    const firstNewIndex = getGalleryPhotos(activeApp).length;
    imageFiles.forEach(file => {
      photos.push({
        src: URL.createObjectURL(file),
        alt: file.name,
        uploaded: true,
        fileName: file.name
      });
    });
    uploadedPhotos.set(appId, photos);
    currentPhotoIndex = firstNewIndex;
    hideEndScreen();
    renderGallery();
    photoUpload.value = '';
  }

  function removeUploadedPhoto(photoToRemove) {
    if (!activeApp) return;
    const appId = activeApp.dataset.appId;
    const photos = uploadedPhotos.get(appId) || [];
    const index = photos.indexOf(photoToRemove);
    if (index === -1) return;

    const removedGalleryIndex = getGalleryPhotos(activeApp).findIndex(photo => photo.src === photoToRemove.src);
    const removed = photos.splice(index, 1)[0];
    if (removed && removed.src) URL.revokeObjectURL(removed.src);
    uploadedPhotos.set(appId, photos);

    if (removedGalleryIndex !== -1 && currentPhotoIndex >= removedGalleryIndex) {
      currentPhotoIndex = Math.max(0, currentPhotoIndex - 1);
    }
    hideEndScreen();
    renderGallery();
  }

  apps.forEach(app => {
    const image = app.querySelector('.app-image');
    if (image) {
      image.addEventListener('click', () => openGallery(app));
      image.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openGallery(app);
        }
      });
    }

    const galleryButton = app.querySelector('.gallery-trigger');
    if (galleryButton) galleryButton.addEventListener('click', () => openGallery(app));
  });

  closePhotoModal.addEventListener('click', closeGallery);
  photoModal.addEventListener('click', event => {
    if (event.target === photoModal) closeGallery();
  });
  galleryPrev.addEventListener('click', showPreviousPhoto);
  galleryNext.addEventListener('click', showNextPhoto);
  restartGallery.addEventListener('click', showCurrentAppFromStart);
  nextAppButton.addEventListener('click', showNextApp);
  photoUpload.addEventListener('change', () => addPhotos(photoUpload.files));

  uploadArea.addEventListener('dragover', event => {
    event.preventDefault();
    uploadArea.classList.add('is-dragging');
  });
  uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('is-dragging'));
  uploadArea.addEventListener('drop', event => {
    event.preventDefault();
    uploadArea.classList.remove('is-dragging');
    addPhotos(event.dataTransfer.files);
  });

  galleryStage.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) return;
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
  }, { passive: true });

  galleryStage.addEventListener('touchend', event => {
    if (!event.changedTouches.length) return;
    const deltaX = event.changedTouches[0].clientX - touchStartX;
    const deltaY = event.changedTouches[0].clientY - touchStartY;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY)) return;
    if (deltaX < 0) showNextPhoto();
    else showPreviousPhoto();
  }, { passive: true });

  document.addEventListener('keydown', event => {
    if (!photoModal.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeGallery();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        showNextPhoto();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        showPreviousPhoto();
      }
      return;
    }

    if (event.key === 'Escape') closeAccentMenu();
  });

  document.getElementById('year').textContent = new Date().getFullYear();
})();
