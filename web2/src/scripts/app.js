(() => {
  const payloadEl = document.getElementById('payload');
  if (!payloadEl) return;

  let payload;
  try {
    payload = JSON.parse(payloadEl.textContent || '{}');
  } catch {
    return;
  }

  const families = Array.isArray(payload.families) ? payload.families : [];
  const spots = Array.isArray(payload.spots) ? payload.spots : [];
  const familyById = new Map(families.map((family) => [family.id, family]));
  const readyById = new Map(
    spots.filter((spot) => spot.status === 'ready').map((spot) => [spot.id, spot])
  );
  const readyByFamily = new Map(
    families.map((family) => [
      family.id,
      spots.filter((spot) => spot.family === family.id && spot.status === 'ready'),
    ])
  );
  const SEAT_ORDER = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
  const ZOOM_ORDER = ['fit', '2', '3'];
  const firstReady = spots.find((spot) => spot.status === 'ready') || spots[0];
  if (!firstReady) return;

  const els = {
    familyTabs: document.getElementById('family-tabs'),
    seatControls: document.getElementById('seat-controls'),
    spotTitle: document.getElementById('spot-title'),
    history: document.getElementById('history'),
    decisionValue: document.getElementById('decision-value'),
    viewport: document.getElementById('viewport'),
    chartImg: document.getElementById('chart-img'),
    chartError: document.getElementById('chart-error'),
    retryBtn: document.getElementById('retry-btn'),
    zoomOut: document.getElementById('zoom-out'),
    zoomIn: document.getElementById('zoom-in'),
    zoomFit: document.getElementById('zoom-fit'),
    zoomLevel: document.getElementById('zoom-level'),
    legend: document.getElementById('legend'),
    prevBtn: document.getElementById('prev-btn'),
    nextBtn: document.getElementById('next-btn'),
    counter: document.getElementById('counter'),
    openAllBtn: document.getElementById('open-all'),
    dialog: document.getElementById('all-spots'),
    closeDialogBtn: document.getElementById('close-dialog'),
    searchInput: document.getElementById('spot-search'),
    spotGroups: document.getElementById('spot-groups'),
    spotEmpty: document.getElementById('spot-empty'),
    live: document.getElementById('live'),
  };

  if (!els.familyTabs || !els.seatControls || !els.spotTitle || !els.viewport || !els.chartImg) {
    return;
  }

  const state = {
    spotId: null,
    zoom: 'fit',
    retrying: false,
  };
  let currentSpot = null;
  let currentFamily = null;

  const encodeId = (id) =>
    '#' +
    id
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/');

  const decodeHash = () => {
    const raw = location.hash.replace(/^#/, '');
    if (!raw) return null;
    try {
      return raw
        .split('/')
        .map((part) => decodeURIComponent(part))
        .join('/');
    } catch {
      return raw;
    }
  };

  const sameRivals = (a, b) =>
    a.length === b.length && a.every((seat, index) => seat === b[index]);

  const rivalScore = (spot, rivals) => {
    let score = 0;
    for (let index = 0; index < rivals.length; index += 1) {
      if (spot.rivals[index] === rivals[index]) score += 1;
    }
    return score;
  };

  const pickBest = (candidates, rivals) => {
    if (!candidates.length) return null;
    if (!rivals || !rivals.length) return candidates[0];
    let best = candidates[0];
    let bestScore = rivalScore(best, rivals);
    for (let index = 1; index < candidates.length; index += 1) {
      const score = rivalScore(candidates[index], rivals);
      if (score > bestScore) {
        best = candidates[index];
        bestScore = score;
      }
    }
    return best;
  };

  const keepTabVisible = (button) => {
    const row = button.parentElement;
    if (!row) return;
    const rowRect = row.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const leftOverflow = buttonRect.left - rowRect.left;
    const rightOverflow = buttonRect.right - rowRect.right;
    if (leftOverflow < 0) row.scrollLeft = Math.max(0, row.scrollLeft + leftOverflow - 8);
    else if (rightOverflow > 0) row.scrollLeft = row.scrollLeft + rightOverflow + 8;
  };

  const keepActiveTabVisible = () => {
    const active = els.familyTabs.querySelector('button[aria-pressed="true"]');
    if (active) keepTabVisible(active);
  };

  const renderTabs = (family) => {
    const buttons = els.familyTabs.querySelectorAll('button[data-family]');
    let active = null;
    buttons.forEach((button) => {
      const isActive = button.dataset.family === family.id;
      button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      if (isActive) active = button;
    });
    if (active) keepTabVisible(active);
  };

  const makeSeatRow = (labelText, rowKey, options) => {
    const row = document.createElement('div');
    row.className = 'seat-row';
    const label = document.createElement('span');
    label.className = 'seat-label';
    label.textContent = labelText;
    const optionsEl = document.createElement('div');
    optionsEl.className = 'seat-options';
    options.forEach((seat) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.row = rowKey;
      button.dataset.seat = seat;
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', `${labelText}: ${seat}`);
      button.textContent = seat;
      optionsEl.appendChild(button);
    });
    row.append(label, optionsEl);
    return row;
  };

  const renderSeats = (spot, family) => {
    const familyReady = readyByFamily.get(family.id) || [];
    const activeElement = document.activeElement;
    const refocusRow =
      activeElement instanceof HTMLElement && els.seatControls.contains(activeElement)
        ? activeElement.dataset.row
        : null;
    const refocusSeat = refocusRow ? activeElement.dataset.seat : null;

    els.seatControls.textContent = '';

    const heroOptions = SEAT_ORDER.filter((seat) =>
      familyReady.some((entry) => entry.hero === seat)
    );
    if (heroOptions.length > 1) {
      els.seatControls.appendChild(makeSeatRow('You', 'hero', heroOptions));
    }

    const rivalLabels = Array.isArray(family.rivalLabels) ? family.rivalLabels : [];
    rivalLabels.forEach((labelText, index) => {
      const options = SEAT_ORDER.filter((seat) =>
        familyReady.some((entry) => {
          if (entry.hero !== spot.hero || entry.rivals[index] !== seat) return false;
          for (let other = 0; other < index; other += 1) {
            if (entry.rivals[other] !== spot.rivals[other]) return false;
          }
          return true;
        })
      );
      els.seatControls.appendChild(makeSeatRow(labelText, String(index), options));
    });

    els.seatControls.querySelectorAll('button[data-seat]').forEach((button) => {
      const row = button.dataset.row;
      const seat = button.dataset.seat;
      const pressed =
        row === 'hero' ? spot.hero === seat : spot.rivals[Number(row)] === seat;
      button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    });

    if (refocusRow) {
      const target =
        els.seatControls.querySelector(
          `button[data-row="${refocusRow}"][data-seat="${refocusSeat}"]`
        ) ||
        els.seatControls.querySelector('button[data-seat]') ||
        els.familyTabs.querySelector('button[aria-pressed="true"]');
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    }
  };

  const renderHistory = (spot) => {
    if (!els.history) return;
    els.history.textContent = '';
    const steps = Array.isArray(spot.history) ? spot.history : [];
    els.history.hidden = steps.length === 0;
    steps.forEach((step) => {
      const item = document.createElement('li');
      item.className = `step${step.hero ? ' is-hero' : ''}`;
      const seat = document.createElement('span');
      seat.className = 'step-seat';
      seat.textContent = step.seat;
      const action = document.createElement('span');
      action.className = 'step-act';
      action.textContent = step.action;
      const size = document.createElement('span');
      size.className = 'step-size';
      size.textContent = step.size;
      item.append(seat, document.createTextNode(' '), action, document.createTextNode(' '), size);
      if (step.hero) {
        const sr = document.createElement('span');
        sr.className = 'sr-only';
        sr.textContent = ' (you)';
        item.appendChild(sr);
      }
      els.history.appendChild(item);
    });
  };

  const renderLegend = (family) => {
    if (!els.legend) return;
    els.legend.textContent = '';
    const entries = Array.isArray(family.legend) ? family.legend : [];
    entries.forEach((entry) => {
      const item = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.dataset.key = entry.key;
      swatch.setAttribute('aria-hidden', 'true');
      swatch.style.setProperty('--swatch', entry.color);
      const label = document.createElement('span');
      label.textContent = entry.label;
      item.append(swatch, label);
      els.legend.appendChild(item);
    });
  };

  const renderPager = (spot) => {
    if (!els.counter) return;
    const list = readyByFamily.get(spot.family) || [];
    const index = list.findIndex((entry) => entry.id === spot.id);
    els.counter.textContent = `${Math.max(index + 1, 0)} / ${list.length}`;
  };

  const renderZoom = () => {
    const level = state.zoom;
    els.viewport.dataset.zoom = level;
    if (els.zoomLevel) {
      els.zoomLevel.textContent = level === 'fit' ? 'Fit' : `${level}\u00d7`;
    }
    if (els.zoomOut) els.zoomOut.disabled = level === 'fit';
    if (els.zoomIn) els.zoomIn.disabled = level === '3';
    if (els.zoomFit) els.zoomFit.disabled = level === 'fit';
  };

  const setZoom = (level, { resetScroll = false } = {}) => {
    if (!ZOOM_ORDER.includes(level)) return;
    state.zoom = level;
    renderZoom();
    if (resetScroll || level === 'fit') {
      els.viewport.scrollTop = 0;
      els.viewport.scrollLeft = 0;
    }
  };

  const showImageError = () => {
    els.chartImg.hidden = true;
    if (els.chartError) els.chartError.hidden = false;
  };

  const clearImageError = () => {
    if (els.chartError) els.chartError.hidden = true;
    els.chartImg.hidden = false;
  };

  const renderImage = (spot) => {
    state.retrying = false;
    clearImageError();
    els.chartImg.width = spot.width;
    els.chartImg.height = spot.height;
    els.chartImg.alt = `${spot.title} range chart`;
    els.chartImg.src = spot.image;
  };

  const renderAll = (spot, { announce = false } = {}) => {
    const family = familyById.get(spot.family);
    if (!family) return;
    currentSpot = spot;
    currentFamily = family;
    state.spotId = spot.id;

    renderTabs(family);
    renderSeats(spot, family);
    els.spotTitle.textContent = spot.title;
    renderHistory(spot);
    if (els.decisionValue) {
      els.decisionValue.textContent = `${spot.decision.label} ${spot.decision.size}`;
    }
    renderLegend(family);
    renderPager(spot);
    renderImage(spot);
    setZoom('fit', { resetScroll: true });
    if (announce && els.live) els.live.textContent = spot.title;
  };

  const replaceHash = (id) => {
    const hash = encodeId(id);
    if (location.hash === hash) return;
    try {
      history.replaceState(null, '', hash);
    } catch {
      /* ignore */
    }
  };

  const commitHash = (id) => {
    const hash = encodeId(id);
    if (location.hash === hash) return;
    try {
      const currentUrl = location.pathname + location.search + location.hash;
      history.pushState(null, '', currentUrl);
      history.replaceState(null, '', hash);
    } catch {
      location.hash = hash;
    }
  };

  const selectSpot = (id, mode = 'push', { announce = true } = {}) => {
    const spot = readyById.get(id);
    if (!spot) return false;
    if (state.spotId !== id) renderAll(spot, { announce });
    if (mode === 'push') commitHash(id);
    else if (mode === 'initial') replaceHash(id);
    return true;
  };

  const syncFromLocation = () => {
    const id = decodeHash();
    if (id && readyById.has(id)) {
      if (id !== state.spotId) selectSpot(id, 'sync', { announce: true });
      return;
    }
    const fallbackId = firstReady.id;
    if (fallbackId !== state.spotId) {
      selectSpot(fallbackId, 'initial', { announce: true });
    } else {
      replaceHash(fallbackId);
    }
  };

  const resolveFamily = (familyId) => {
    const candidates = readyByFamily.get(familyId) || [];
    if (!candidates.length) return null;
    const previous = currentSpot;
    if (!previous) return candidates[0];
    const heroMatches = candidates.filter((spot) => spot.hero === previous.hero);
    if (heroMatches.length) {
      const exact = heroMatches.find((spot) => sameRivals(spot.rivals, previous.rivals));
      if (exact) return exact;
      return pickBest(heroMatches, previous.rivals);
    }
    return pickBest(candidates, previous.rivals) || candidates[0];
  };

  const selectHeroSeat = (familyId, seat) => {
    const familySpots = readyByFamily.get(familyId) || [];
    const rivals = currentSpot ? currentSpot.rivals : [];
    const exact = familySpots.find(
      (spot) => spot.hero === seat && sameRivals(spot.rivals, rivals)
    );
    if (exact) {
      selectSpot(exact.id, 'push');
      return;
    }
    const fallback = familySpots.find((spot) => spot.hero === seat);
    if (fallback) selectSpot(fallback.id, 'push');
  };

  const selectRivalSeat = (familyId, index, seat) => {
    const familySpots = readyByFamily.get(familyId) || [];
    const hero = currentSpot ? currentSpot.hero : null;
    const rivals = currentSpot ? currentSpot.rivals.slice() : [];
    rivals[index] = seat;
    const exact = familySpots.find(
      (spot) => spot.hero === hero && sameRivals(spot.rivals, rivals)
    );
    if (exact) {
      selectSpot(exact.id, 'push');
      return;
    }
    const fallback = familySpots.find(
      (spot) => spot.hero === hero && spot.rivals[index] === seat
    );
    if (fallback) selectSpot(fallback.id, 'push');
  };

  const navigate = (delta) => {
    if (!currentSpot) return;
    const list = readyByFamily.get(currentSpot.family) || [];
    if (!list.length) return;
    const index = list.findIndex((spot) => spot.id === currentSpot.id);
    if (index < 0) return;
    const next = list[(index + delta + list.length) % list.length];
    selectSpot(next.id, 'push');
  };

  const toggleZoom = () => {
    setZoom(state.zoom === '2' ? 'fit' : '2');
  };

  /* Events: navigation and controls */
  els.familyTabs.addEventListener('click', (event) => {
    const button =
      event.target instanceof Element ? event.target.closest('button[data-family]') : null;
    if (!button || !els.familyTabs.contains(button)) return;
    if (button.dataset.family === currentFamily?.id) return;
    const next = resolveFamily(button.dataset.family);
    if (next) selectSpot(next.id, 'push');
  });

  els.seatControls.addEventListener('click', (event) => {
    const button =
      event.target instanceof Element ? event.target.closest('button[data-seat]') : null;
    if (!button || !els.seatControls.contains(button) || !currentFamily) return;
    const row = button.dataset.row;
    if (row === 'hero') selectHeroSeat(currentFamily.id, button.dataset.seat);
    else selectRivalSeat(currentFamily.id, Number(row), button.dataset.seat);
  });

  if (els.prevBtn) els.prevBtn.addEventListener('click', () => navigate(-1));
  if (els.nextBtn) els.nextBtn.addEventListener('click', () => navigate(1));

  if (els.zoomOut) {
    els.zoomOut.addEventListener('click', () => {
      const index = ZOOM_ORDER.indexOf(state.zoom);
      if (index > 0) setZoom(ZOOM_ORDER[index - 1]);
    });
  }
  if (els.zoomIn) {
    els.zoomIn.addEventListener('click', () => {
      const index = ZOOM_ORDER.indexOf(state.zoom);
      if (index < ZOOM_ORDER.length - 1) setZoom(ZOOM_ORDER[index + 1]);
    });
  }
  if (els.zoomFit) {
    els.zoomFit.addEventListener('click', () => setZoom('fit', { resetScroll: true }));
  }

  /* Events: chart image states */
  els.chartImg.addEventListener('error', () => {
    if (!currentSpot || currentSpot.status !== 'ready') return;
    showImageError();
    if (state.retrying) {
      state.retrying = false;
      if (els.retryBtn) els.retryBtn.focus();
    }
  });

  els.chartImg.addEventListener('load', () => {
    if (!currentSpot) return;
    clearImageError();
    if (state.retrying) {
      state.retrying = false;
      if (els.zoomIn) els.zoomIn.focus();
    }
  });

  if (els.retryBtn) {
    els.retryBtn.addEventListener('click', () => {
      const spot = currentSpot;
      if (!spot || !spot.image) return;
      state.retrying = true;
      clearImageError();
      els.chartImg.src = `${spot.image}?retry=${Date.now()}`;
    });
  }

  /* Events: chart gestures */
  let pointer = null;
  let lastTouch = { time: 0, x: 0, y: 0 };
  let suppressDblClickUntil = 0;

  const isErrorTarget = (target) =>
    target instanceof Element && Boolean(target.closest('.chart-error'));

  els.viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (isErrorTarget(event.target)) return;
    pointer = {
      id: event.pointerId,
      type: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: els.viewport.scrollLeft,
      scrollTop: els.viewport.scrollTop,
      pan: state.zoom !== 'fit' && event.pointerType === 'mouse',
    };
    if (pointer.pan) {
      try {
        els.viewport.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      event.preventDefault();
    }
  });

  els.viewport.addEventListener('pointermove', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    if (pointer.pan) {
      els.viewport.scrollLeft = pointer.scrollLeft - dx;
      els.viewport.scrollTop = pointer.scrollTop - dy;
      event.preventDefault();
    }
  });

  const endPointer = (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const gesture = pointer;
    pointer = null;
    if (gesture.pan) {
      try {
        els.viewport.releasePointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      return;
    }
    if (event.type === 'pointercancel') return;

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (gesture.type === 'touch' && absX <= 12 && absY <= 12) {
      const now = Date.now();
      if (
        now - lastTouch.time <= 320 &&
        Math.hypot(event.clientX - lastTouch.x, event.clientY - lastTouch.y) <= 30
      ) {
        lastTouch = { time: 0, x: 0, y: 0 };
        suppressDblClickUntil = Date.now() + 500;
        toggleZoom();
        return;
      }
      lastTouch = { time: now, x: event.clientX, y: event.clientY };
    }

    if (state.zoom !== 'fit') return;
    if (absX >= 60 && absX >= absY * 1.5) {
      if (dx < 0) navigate(1);
      else navigate(-1);
    }
  };

  els.viewport.addEventListener('pointerup', endPointer);
  els.viewport.addEventListener('pointercancel', endPointer);

  els.viewport.addEventListener('dblclick', (event) => {
    if (Date.now() < suppressDblClickUntil) return;
    if (isErrorTarget(event.target)) return;
    toggleZoom();
  });

  els.viewport.addEventListener('dragstart', (event) => {
    if (event.target === els.chartImg) event.preventDefault();
  });

  /* Events: all spots dialog */
  const applySearch = () => {
    if (!els.searchInput || !els.spotGroups) return;
    const query = els.searchInput.value.trim();
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    let visible = 0;

    els.spotGroups.querySelectorAll('button[data-search]').forEach((row) => {
      const haystack = (row.dataset.search || '').toLowerCase();
      const matches = tokens.every((token) => haystack.includes(token));
      const item = row.closest('li');
      if (item) item.hidden = !matches;
      if (matches) visible += 1;
    });

    els.spotGroups.querySelectorAll('.spot-group').forEach((group) => {
      const hasVisible = Array.from(group.querySelectorAll('li')).some(
        (item) => !item.hidden
      );
      group.hidden = !hasVisible;
    });

    if (!els.spotEmpty) return;
    if (tokens.length && visible === 0) {
      els.spotEmpty.hidden = false;
      els.spotEmpty.textContent = `No spots match "${query}".`;
    } else {
      els.spotEmpty.hidden = true;
      els.spotEmpty.textContent = '';
    }
  };

  const openDialog = () => {
    if (!els.dialog) return;
    if (!els.dialog.open) {
      if (els.searchInput) els.searchInput.value = '';
      applySearch();
      if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
      else els.dialog.setAttribute('open', '');
    }
    if (els.searchInput) els.searchInput.focus();
  };

  const closeDialog = () => {
    if (!els.dialog) return;
    if (els.dialog.open && typeof els.dialog.close === 'function') els.dialog.close();
    else els.dialog.removeAttribute('open');
  };

  if (els.openAllBtn) els.openAllBtn.addEventListener('click', openDialog);
  if (els.closeDialogBtn) els.closeDialogBtn.addEventListener('click', closeDialog);
  if (els.searchInput) els.searchInput.addEventListener('input', applySearch);

  if (els.dialog) {
    els.dialog.addEventListener('click', (event) => {
      if (event.target === els.dialog) closeDialog();
    });
  }

  if (els.spotGroups) {
    els.spotGroups.addEventListener('click', (event) => {
      const button =
        event.target instanceof Element
          ? event.target.closest('button[data-spot-id]')
          : null;
      if (!button || button.disabled) return;
      const id = button.dataset.spotId;
      if (!id || !readyById.has(id)) return;
      closeDialog();
      selectSpot(id, 'push');
    });
  }

  /* Keyboard: navigation and dialog */
  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable);
    if (typing) return;
    if (els.dialog && els.dialog.open) return;
    if (event.key === '[' || event.key === 'ArrowLeft') {
      event.preventDefault();
      navigate(-1);
      return;
    }
    if (event.key === ']' || event.key === 'ArrowRight') {
      event.preventDefault();
      navigate(1);
      return;
    }
    if (event.key === '/') {
      event.preventDefault();
      openDialog();
    }
  });

  window.addEventListener('hashchange', syncFromLocation);
  window.addEventListener('popstate', syncFromLocation);
  window.addEventListener('resize', keepActiveTabVisible);

  /* Boot */
  const initialHash = decodeHash();
  const initialId = initialHash && readyById.has(initialHash) ? initialHash : firstReady.id;
  selectSpot(initialId, 'initial', { announce: true });
  applySearch();

  if (els.chartImg.complete) {
    if (els.chartImg.naturalWidth === 0) showImageError();
    else clearImageError();
  }
})();
