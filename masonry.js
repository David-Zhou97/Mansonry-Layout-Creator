(function () {
  'use strict';

  // --- State ---
  const state = {
    images: [],       // Array of { id, src, width, height, element }
    columns: 4,
    gap: 8,
    radius: 12,
  };

  let nextId = 0;

  // --- DOM refs ---
  const canvas = document.getElementById('canvas');
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const grid = document.getElementById('masonryGrid');
  const columnInput = document.getElementById('columnCount');
  const gapInput = document.getElementById('gapSize');
  const radiusInput = document.getElementById('cornerRadius');
  const exportBtn = document.getElementById('exportBtn');
  const clearBtn = document.getElementById('clearBtn');

  // --- Initialization ---
  function init() {
    bindEvents();
    applyCSSSVariables();
  }

  // --- Event binding ---
  function bindEvents() {
    // Dropzone click
    dropzone.addEventListener('click', () => fileInput.click());

    // File input change
    fileInput.addEventListener('change', (e) => {
      handleFiles(e.target.files);
      fileInput.value = '';
    });

    // Drag and drop on dropzone
    dropzone.addEventListener('dragover', onDragOver);
    dropzone.addEventListener('dragleave', onDragLeave);
    dropzone.addEventListener('drop', onDrop);

    // Drag and drop on canvas (when images exist)
    canvas.addEventListener('dragover', onCanvasDragOver);
    canvas.addEventListener('dragleave', onCanvasDragLeave);
    canvas.addEventListener('drop', onCanvasDrop);

    // Controls
    columnInput.addEventListener('input', () => {
      state.columns = clamp(parseInt(columnInput.value, 10) || 4, 2, 8);
      renderGrid();
    });

    gapInput.addEventListener('input', () => {
      state.gap = clamp(parseInt(gapInput.value, 10) || 8, 0, 40);
      applyCSSSVariables();
      renderGrid();
    });

    radiusInput.addEventListener('input', () => {
      state.radius = clamp(parseInt(radiusInput.value, 10) || 12, 0, 50);
      applyCSSSVariables();
    });

    exportBtn.addEventListener('click', exportCanvas);
    clearBtn.addEventListener('click', clearAll);
  }

  // --- Drag and drop handlers ---
  function onDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.add('drag-over');
  }

  function onDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove('drag-over');
  }

  function onDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove('drag-over');
    const files = extractImageFiles(e.dataTransfer);
    handleFiles(files);
  }

  function onCanvasDragOver(e) {
    if (state.images.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    canvas.classList.add('drag-over-canvas');
    // Also show the dropzone overlay
    dropzone.classList.add('drag-over');
  }

  function onCanvasDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    canvas.classList.remove('drag-over-canvas');
    dropzone.classList.remove('drag-over');
  }

  function onCanvasDrop(e) {
    if (state.images.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    canvas.classList.remove('drag-over-canvas');
    dropzone.classList.remove('drag-over');
    const files = extractImageFiles(e.dataTransfer);
    handleFiles(files);
  }

  function extractImageFiles(dataTransfer) {
    const files = [];
    if (dataTransfer.items) {
      for (const item of dataTransfer.items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          files.push(item.getAsFile());
        }
      }
    } else {
      for (const file of dataTransfer.files) {
        if (file.type.startsWith('image/')) {
          files.push(file);
        }
      }
    }
    return files;
  }

  // --- File handling ---
  function handleFiles(files) {
    if (!files || files.length === 0) return;

    const promises = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      promises.push(loadImage(file));
    }

    Promise.all(promises).then((images) => {
      images.forEach((img) => {
        if (img) state.images.push(img);
      });
      updateUI();
      renderGrid();
    });
  }

  function loadImage(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          resolve({
            id: nextId++,
            src: e.target.result,
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
        };
        img.onerror = () => resolve(null);
        img.src = e.target.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  // --- Masonry layout engine ---
  function renderGrid() {
    grid.innerHTML = '';

    if (state.images.length === 0) return;

    const cols = state.columns;

    // Create column elements
    const columns = [];
    const columnHeights = new Array(cols).fill(0);

    for (let i = 0; i < cols; i++) {
      const col = document.createElement('div');
      col.className = 'masonry-column';
      grid.appendChild(col);
      columns.push(col);
    }

    // Calculate column width (approximate for proportions)
    const canvasRect = canvas.getBoundingClientRect();
    const totalGap = state.gap * (cols + 1);
    const colWidth = (canvasRect.width - totalGap) / cols;

    // Distribute images to shortest column
    state.images.forEach((imgData) => {
      // Find the shortest column
      const shortestIdx = columnHeights.indexOf(Math.min(...columnHeights));

      // Calculate display height based on aspect ratio
      const aspect = imgData.height / imgData.width;
      const displayHeight = colWidth * aspect;

      // Create masonry item
      const item = document.createElement('div');
      item.className = 'masonry-item';
      item.dataset.id = imgData.id;

      const img = document.createElement('img');
      img.src = imgData.src;
      img.alt = 'Uploaded image';
      img.draggable = false;

      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.innerHTML = '&times;';
      removeBtn.title = 'Remove image';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeImage(imgData.id);
      });

      item.appendChild(img);
      item.appendChild(removeBtn);
      columns[shortestIdx].appendChild(item);

      columnHeights[shortestIdx] += displayHeight + state.gap;
    });

    // Create "Add more" button
    createAddButton();
  }

  function createAddButton() {
    // Remove existing overlay if any
    const existing = canvas.querySelector('.upload-overlay');
    if (existing) existing.remove();

    if (state.images.length === 0) return;

    const overlay = document.createElement('div');
    overlay.className = 'upload-overlay';

    const btn = document.createElement('button');
    btn.className = 'btn-add';
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Add Images';
    btn.addEventListener('click', () => fileInput.click());

    overlay.appendChild(btn);
    canvas.appendChild(overlay);
  }

  // --- Image removal ---
  function removeImage(id) {
    state.images = state.images.filter((img) => img.id !== id);
    updateUI();
    renderGrid();
  }

  // --- Clear all ---
  function clearAll() {
    state.images = [];
    updateUI();
    renderGrid();
    // Remove add button
    const existing = canvas.querySelector('.upload-overlay');
    if (existing) existing.remove();
  }

  // --- UI state ---
  function updateUI() {
    const hasImages = state.images.length > 0;
    dropzone.classList.toggle('has-images', hasImages);
    exportBtn.disabled = !hasImages;
    clearBtn.disabled = !hasImages;
  }

  // --- CSS variables ---
  function applyCSSSVariables() {
    canvas.style.setProperty('--masonry-gap', state.gap + 'px');
    canvas.style.setProperty('--corner-radius', state.radius + 'px');
  }

  // --- Export to PNG ---
  function exportCanvas() {
    if (state.images.length === 0) return;

    const EXPORT_WIDTH = 1920;
    const EXPORT_HEIGHT = 1080;

    const offscreen = document.createElement('canvas');
    offscreen.width = EXPORT_WIDTH;
    offscreen.height = EXPORT_HEIGHT;
    const ctx = offscreen.getContext('2d');

    // Background
    ctx.fillStyle = getComputedStyle(canvas).backgroundColor || '#0f0f23';
    ctx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);

    const cols = state.columns;
    const gap = state.gap * (EXPORT_WIDTH / canvas.getBoundingClientRect().width);
    const radius = state.radius * (EXPORT_WIDTH / canvas.getBoundingClientRect().width);
    const padding = gap;
    const colWidth = (EXPORT_WIDTH - padding * 2 - gap * (cols - 1)) / cols;

    // Build column assignments (same algorithm as renderGrid)
    const columnHeights = new Array(cols).fill(padding);
    const assignments = [];

    state.images.forEach((imgData) => {
      const shortestIdx = columnHeights.indexOf(Math.min(...columnHeights));
      const aspect = imgData.height / imgData.width;
      const displayHeight = colWidth * aspect;
      const x = padding + shortestIdx * (colWidth + gap);
      const y = columnHeights[shortestIdx];

      assignments.push({ imgData, x, y, w: colWidth, h: displayHeight });
      columnHeights[shortestIdx] += displayHeight + gap;
    });

    // Load all images and draw
    const loadPromises = assignments.map(({ imgData }) => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = imgData.src;
      });
    });

    Promise.all(loadPromises).then((loadedImages) => {
      assignments.forEach(({ x, y, w, h }, i) => {
        const img = loadedImages[i];
        if (!img) return;

        ctx.save();
        roundedRect(ctx, x, y, w, h, radius);
        ctx.clip();
        // Draw image covering the area (object-fit: cover)
        drawCover(ctx, img, x, y, w, h);
        ctx.restore();
      });

      // Download
      offscreen.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'masonry-layout.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 'image/png');
    });
  }

  // Draw a rounded rectangle path
  function roundedRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Draw image with "cover" behavior (fills area, crops overflow)
  function drawCover(ctx, img, x, y, w, h) {
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const boxAspect = w / h;

    let sx, sy, sw, sh;

    if (imgAspect > boxAspect) {
      // Image is wider than box — crop sides
      sh = img.naturalHeight;
      sw = sh * boxAspect;
      sx = (img.naturalWidth - sw) / 2;
      sy = 0;
    } else {
      // Image is taller than box — crop top/bottom
      sw = img.naturalWidth;
      sh = sw / boxAspect;
      sx = 0;
      sy = (img.naturalHeight - sh) / 2;
    }

    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  // --- Utilities ---
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  // --- Start ---
  init();
})();
