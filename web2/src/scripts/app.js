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
  const navTree = payload.nav;
  if (!navTree || !spots.length) return;

  const familyById = new Map(families.map((family) => [family.id, family]));
  const byId = new Map(spots.map((entry) => [entry.id, entry]));
  const readyById = new Map(
    spots.filter((entry) => entry.status === 'ready').map((entry) => [entry.id, entry])
  );
  const SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
  const ZOOM_ORDER = ['fit', '2', '3'];
  const DEFAULT_SEAT = 'UTG';
  const DEFAULT_SPOT = 'open/UTG';

  const els = {
    positions: Array.from(document.querySelectorAll('.pos')),
    nav: document.getElementById('cascade'),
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
    openAllBtn: document.getElementById('open-all'),
    dialog: document.getElementById('all-spots'),
    closeDialogBtn: document.getElementById('close-dialog'),
    searchInput: document.getElementById('spot-search'),
    spotGroups: document.getElementById('spot-groups'),
    spotEmpty: document.getElementById('spot-empty'),
    live: document.getElementById('live'),
  };

  if (
    !els.nav ||
    !els.spotTitle ||
    !els.history ||
    !els.viewport ||
    !els.chartImg ||
    !els.chartError ||
    !els.zoomOut ||
    !els.zoomIn ||
    !els.zoomFit ||
    !els.zoomLevel ||
    !els.legend
  ) {
    return;
  }

  const state = {
    hero: DEFAULT_SEAT,
    rival: null,
    third: null,
    twoWay: false,
    spot: DEFAULT_SPOT,
    zoom: 'fit',
    retrying: false,
  };
  let currentSpot = null;
  let lastRenderedSpotId = null;
  let lastAnnouncedSpotId = null;

  const tree = () => navTree[state.hero] || { solo: null, pairs: [], triples: [] };

  function spot(id) {
    return byId.get(id) || null;
  }

  function situations() {
    const nav = tree();
    if (state.twoWay) {
      const triple = nav.triples.find(
        (candidate) => candidate.opener === state.rival && candidate.third === state.third
      );
      return triple ? triple.situations : [];
    }
    if (state.rival === null) return nav.solo ? [nav.solo] : [];
    const pair = nav.pairs.find((candidate) => candidate.rival === state.rival);
    return pair ? pair.situations : [];
  }

  function normalise() {
    const nav = tree();
    if (state.twoWay && !nav.triples.length) state.twoWay = false;

    if (state.twoWay) {
      const openers = [...new Set(nav.triples.map((triple) => triple.opener))];
      if (!openers.includes(state.rival)) state.rival = openers[0] || null;
      const thirds = nav.triples
        .filter((triple) => triple.opener === state.rival)
        .map((triple) => triple.third);
      if (!thirds.includes(state.third)) state.third = thirds[0] || null;
    } else {
      if (state.rival !== null && !nav.pairs.some((pair) => pair.rival === state.rival)) {
        state.rival = null;
      }
      if (state.rival === null && !nav.solo && nav.pairs.length) {
        state.rival = nav.pairs[0].rival;
      }
    }

    const list = situations();
    const readyList = Array.isArray(list)
      ? list.filter((situation) => situation.status === 'ready')
      : [];
    if (!readyList.length) {
      state.spot = null;
      return;
    }
    if (!readyList.some((situation) => situation.id === state.spot)) {
      state.spot = readyList[0].id;
    }
  }

  function pickHero(hero) {
    if (!navTree[hero]) return;
    if (hero === state.hero) return;
    state.hero = hero;
    state.rival = null;
    state.third = null;
    state.twoWay = false;
    state.spot = null;
    normalise();
    render();
  }

  function selectSpot(id) {
    const chart = spot(id);
    if (!chart) return false;
    state.hero = chart.hero;
    state.rival = chart.rivals.length ? chart.rivals[0] : null;
    state.third = chart.rivals.length > 1 ? chart.rivals[1] : null;
    state.twoWay = chart.rivals.length > 1;
    state.spot = id;
    normalise();
    return true;
  }

  function resetDefault() {
    state.hero = DEFAULT_SEAT;
    state.rival = null;
    state.third = null;
    state.twoWay = false;
    state.spot = DEFAULT_SPOT;
    normalise();
  }

  function toggleTwoWay() {
    const nav = tree();
    if (!nav.triples.length) return;
    state.twoWay = !state.twoWay;
    state.third = null;
    if (state.twoWay) state.rival = nav.triples[0].opener;
    normalise();
    render();
  }

  function cycleSituation(step) {
    const list = situations().filter((situation) => situation.status === 'ready');
    if (!list.length) return;
    const index = list.findIndex((situation) => situation.id === state.spot);
    const next = list[index < 0 ? 0 : (index + step + list.length) % list.length];
    if (next.id === state.spot) return;
    state.spot = next.id;
    render();
  }

  function announce(message) {
    if (els.live) els.live.textContent = message;
  }

  function renderPositions() {
    els.positions.forEach((button) => {
      const hero = button.getAttribute('data-hero') || button.dataset.hero;
      const active = hero === state.hero;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function chip(options) {
    const button = document.createElement('button');
    const disabled = Boolean(options.disabled);
    const active = Boolean(options.active) && !disabled;
    button.type = 'button';
    button.className = 'chip';
    button.classList.toggle('is-active', active);
    button.classList.toggle('is-muted', disabled);
    button.disabled = disabled;
    if (options.title) button.title = options.title;
    button.setAttribute('aria-pressed', String(active));

    const main = document.createElement('span');
    main.className = 'chip-main';
    main.textContent = options.text;
    button.appendChild(main);

    if (options.sub) {
      const sub = document.createElement('span');
      sub.className = 'chip-sub';
      sub.textContent = options.sub;
      button.appendChild(sub);
    }

    if (options.onClick && !disabled) button.addEventListener('click', options.onClick);
    return button;
  }

  function row(label, nodes) {
    const wrapper = document.createElement('div');
    wrapper.className = 'step';
    const tag = document.createElement('span');
    tag.className = 'step-label';
    tag.textContent = label;
    const chips = document.createElement('div');
    chips.className = 'chips';
    chips.append(...nodes);
    wrapper.append(tag, chips);
    return wrapper;
  }

  function sideTag(side) {
    const tag = document.createElement('span');
    tag.className = 'side-tag';
    tag.textContent = side === 'before' ? '↑ before you' : '↓ after you';
    return tag;
  }

  function renderNav() {
    const nav = tree();
    const rows = [];

    const rivalNodes = [
      chip({
        text: 'Nobody',
        sub: nav.solo ? nav.solo.sub : 'the big blind never opens',
        active: !state.twoWay && state.rival === null,
        disabled: !nav.solo,
        title: nav.solo ? 'Nobody opened before you' : 'The big blind never gets to open',
        onClick: () => {
          state.twoWay = false;
          state.rival = null;
          state.third = null;
          normalise();
          render();
        },
      }),
    ];

    for (const side of ['before', 'after']) {
      const group = nav.pairs.filter((pair) => pair.side === side);
      if (!group.length) continue;
      rivalNodes.push(sideTag(side));
      for (const pair of group) {
        rivalNodes.push(
          chip({
            text: pair.label,
            sub: pair.sub,
            active: !state.twoWay && state.rival === pair.rival,
            onClick: () => {
              state.twoWay = false;
              state.rival = pair.rival;
              state.third = null;
              normalise();
              render();
            },
          })
        );
      }
    }

    if (nav.triples.length) {
      rivalNodes.push(
        chip({
          text: 'Two players',
          sub: `before you · ${nav.triples.length}`,
          active: state.twoWay,
          onClick: toggleTwoWay,
        })
      );
    }
    rows.push(row('Rival', rivalNodes));

    if (state.twoWay) {
      const openers = [...new Set(nav.triples.map((triple) => triple.opener))];
      rows.push(
        row(
          'Opener',
          openers.map((opener) =>
            chip({
              text: opener.toUpperCase(),
              active: state.rival === opener,
              onClick: () => {
                state.rival = opener;
                state.third = null;
                normalise();
                render();
              },
            })
          )
        )
      );
      const thirds = nav.triples
        .filter((triple) => triple.opener === state.rival)
        .map((triple) => triple.third);
      rows.push(
        row(
          'Caller',
          thirds.map((third) =>
            chip({
              text: third.toUpperCase(),
              active: state.third === third,
              onClick: () => {
                state.third = third;
                normalise();
                render();
              },
            })
          )
        )
      );
    }

    rows.push(
      row(
        'Situation',
        situations().map((situation) =>
          chip({
            text: situation.label,
            sub: situation.sub,
            active: state.spot === situation.id,
            disabled: situation.status === 'pending',
            title:
              situation.status === 'pending' ? 'Pending screenshot' : undefined,
            onClick: () => {
              state.spot = situation.id;
              render();
            },
          })
        )
      )
    );

    els.nav.replaceChildren(...rows);
  }

  function renderHistory(chart) {
    const steps = Array.isArray(chart.history) ? chart.history : [];
    els.history.replaceChildren();
    els.history.hidden = steps.length === 0;
    steps.forEach((step) => {
      const item = document.createElement('li');
      item.className = step.hero ? 'step is-hero' : 'step';
      const seat = document.createElement('span');
      seat.className = 'step-seat';
      seat.textContent = step.seat;
      const action = document.createElement('span');
      action.className = 'step-act';
      action.textContent = step.action;
      const size = document.createElement('span');
      size.className = 'step-size';
      size.textContent = step.size;
      item.append(
        seat,
        document.createTextNode(' '),
        action,
        document.createTextNode(' '),
        size
      );
      if (step.hero) {
        const you = document.createElement('span');
        you.className = 'step-you';
        you.textContent = ' (you)';
        item.appendChild(you);
      }
      els.history.appendChild(item);
    });
  }

  function renderLegend(family) {
    const entries = family && Array.isArray(family.legend) ? family.legend : [];
    els.legend.replaceChildren(
      ...entries.map((entry) => {
        const item = document.createElement('li');
        const swatch = document.createElement('span');
        swatch.className = 'swatch';
        swatch.dataset.key = entry.key;
        swatch.setAttribute('aria-hidden', 'true');
        swatch.style.setProperty('--swatch', entry.color);
        const label = document.createElement('span');
        label.textContent = entry.label;
        item.append(swatch, label);
        return item;
      })
    );
  }

  function showImageError() {
    els.chartImg.hidden = true;
    if (els.chartError) els.chartError.hidden = false;
  }

  function clearImageError() {
    if (els.chartError) els.chartError.hidden = true;
    els.chartImg.hidden = false;
  }

  function renderImage(chart) {
    state.retrying = false;
    clearImageError();
    els.chartImg.width = chart.width;
    els.chartImg.height = chart.height;
    els.chartImg.alt = `${chart.title} range chart`;
    els.chartImg.src = chart.image;
  }

  function renderPanel(chart) {
    els.spotTitle.textContent = chart.title;
    renderHistory(chart);
    if (els.decisionValue) {
      els.decisionValue.textContent = `${chart.decision.label} ${chart.decision.size}`;
    }
    renderLegend(familyById.get(chart.family));
    renderImage(chart);
  }

  function renderZoom() {
    const level = state.zoom;
    els.viewport.dataset.zoom = level;
    els.zoomLevel.textContent = level === 'fit' ? 'Fit' : `${level}\u00d7`;
    els.zoomOut.disabled = level === 'fit';
    els.zoomIn.disabled = level === '3';
    els.zoomFit.disabled = level === 'fit';
  }

  function setZoom(level, { resetScroll = false } = {}) {
    if (!ZOOM_ORDER.includes(level)) return;
    state.zoom = level;
    renderZoom();
    if (resetScroll || level === 'fit') {
      els.viewport.scrollTop = 0;
      els.viewport.scrollLeft = 0;
    }
  }

  function toggleZoom() {
    setZoom(state.zoom === 'fit' ? '2' : 'fit');
  }

  function syncHash() {
    const target = `#${state.hero}/${state.spot}`;
    if (window.location.hash !== target) {
      try {
        window.history.replaceState(null, '', target);
      } catch {
        location.hash = target;
      }
    }
  }

  function render() {
    const chart = spot(state.spot);
    if (!chart) return;
    const spotChanged = chart.id !== lastRenderedSpotId;
    currentSpot = chart;
    lastRenderedSpotId = chart.id;

    renderPositions();
    renderNav();
    renderPanel(chart);
    if (spotChanged) setZoom('fit', { resetScroll: true });
    if (chart.id !== lastAnnouncedSpotId) {
      lastAnnouncedSpotId = chart.id;
      announce(chart.title);
    }
    syncHash();
  }

  function spotFromHash(hash) {
    const raw = String(hash || '').replace(/^#/, '');
    if (!raw) return null;
    const slash = raw.indexOf('/');
    const head = slash === -1 ? raw : raw.slice(0, slash);
    if (SEATS.includes(head)) {
      const rest = slash === -1 ? '' : raw.slice(slash + 1);
      const chart = spot(rest);
      if (chart && chart.hero === head) return chart.id;
      return null;
    }
    const chart = spot(raw);
    return chart ? chart.id : null;
  }

  function syncFromLocation() {
    const id = spotFromHash(window.location.hash);
    if (id && selectSpot(id)) {
      render();
      return;
    }
    resetDefault();
    render();
  }

  function applySearch() {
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
  }

  function openDialog() {
    if (!els.dialog) return;
    if (!els.dialog.open) {
      if (els.searchInput) els.searchInput.value = '';
      applySearch();
      if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
      else els.dialog.setAttribute('open', '');
    }
    if (els.searchInput) els.searchInput.focus();
  }

  function closeDialog() {
    if (!els.dialog) return;
    if (els.dialog.open && typeof els.dialog.close === 'function') els.dialog.close();
    else els.dialog.removeAttribute('open');
  }

  function boot() {
    els.positions.forEach((button) => {
      button.addEventListener('click', () => {
        const hero = button.getAttribute('data-hero') || button.dataset.hero;
        if (hero) pickHero(hero);
      });
    });

    /* Zoom controls */
    els.zoomOut.addEventListener('click', () => {
      const index = ZOOM_ORDER.indexOf(state.zoom);
      if (index > 0) setZoom(ZOOM_ORDER[index - 1]);
    });
    els.zoomIn.addEventListener('click', () => {
      const index = ZOOM_ORDER.indexOf(state.zoom);
      if (index < ZOOM_ORDER.length - 1) setZoom(ZOOM_ORDER[index + 1]);
    });
    els.zoomFit.addEventListener('click', () => setZoom('fit', { resetScroll: true }));

    /* Chart image states */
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

    // Retry the failed chart image with a cache-busting query.
    if (els.retryBtn) {
      els.retryBtn.addEventListener('click', () => {
        const chart = currentSpot;
        if (!chart || !chart.image) return;
        state.retrying = true;
        clearImageError();
        els.chartImg.src = `${chart.image}?retry=${Date.now()}`;
      });
    }

    /* Chart gestures */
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
        if (dx < 0) cycleSituation(1);
        else cycleSituation(-1);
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

    /* All spots dialog */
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
        if (!selectSpot(id)) return;
        closeDialog();
        render();
        if (els.spotTitle && typeof els.spotTitle.focus === 'function') {
          els.spotTitle.focus({ preventScroll: true });
        }
      });
    }

    /* Keyboard shortcuts */
    window.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (els.dialog && els.dialog.open) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeDialog();
        }
        return;
      }
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (typing) return;

      const digit = Number(event.key);
      if (Number.isInteger(digit) && digit >= 1 && digit <= SEATS.length) {
        pickHero(SEATS[digit - 1]);
        return;
      }
      if (event.key === '[' || event.key === ']') {
        event.preventDefault();
        cycleSituation(event.key === ']' ? 1 : -1);
        return;
      }
      if (event.key === 't') {
        if (tree().triples.length) {
          event.preventDefault();
          toggleTwoWay();
        }
        return;
      }
      if (event.key === '/') {
        event.preventDefault();
        openDialog();
      }
    });

    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);

    applySearch();
    const initialId = spotFromHash(window.location.hash);
    if (initialId && selectSpot(initialId)) {
      render();
    } else {
      resetDefault();
      render();
    }

    if (ctxChartComplete()) {
      if (els.chartImg.naturalWidth === 0) showImageError();
      else clearImageError();
    }
  }

  function ctxChartComplete() {
    return Boolean(els.chartImg && els.chartImg.complete);
  }

  boot();
})();
