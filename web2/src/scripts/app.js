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
  const SEAT_ORDER = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
  const SQUEEZE_HEROES = ['CO', 'BTN', 'SB', 'BB'];
  const ZOOM_ORDER = ['fit', '2', '3'];
  const DOT = ' \u00b7 ';
  if (!spots.length) return;

  const readyByGroup = new Map();
  spots.forEach((spot) => {
    if (spot.status !== 'ready') return;
    const key = `${spot.family}|${spot.hero}`;
    if (!readyByGroup.has(key)) readyByGroup.set(key, []);
    readyByGroup.get(key).push(spot);
  });

  const els = {
    startScreen: document.getElementById('start-screen'),
    storyScreen: document.getElementById('story-screen'),
    chartScreen: document.getElementById('chart-screen'),
    seatChooser: document.getElementById('seat-chooser'),
    startTitle: document.getElementById('start-title'),
    storyTitle: document.getElementById('story-title'),
    storyChapters: document.getElementById('story-chapters'),
    breadcrumb: document.getElementById('breadcrumb'),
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
    pager: document.getElementById('pager'),
    prevBtn: document.getElementById('prev-btn'),
    nextBtn: document.getElementById('next-btn'),
    counter: document.getElementById('counter'),
    nextCards: document.getElementById('next-cards'),
    openAllBtn: document.getElementById('open-all'),
    dialog: document.getElementById('all-spots'),
    closeDialogBtn: document.getElementById('close-dialog'),
    searchInput: document.getElementById('spot-search'),
    spotGroups: document.getElementById('spot-groups'),
    spotEmpty: document.getElementById('spot-empty'),
    live: document.getElementById('live'),
  };

  if (
    !els.startScreen ||
    !els.storyScreen ||
    !els.chartScreen ||
    !els.seatChooser ||
    !els.storyChapters ||
    !els.breadcrumb ||
    !els.spotTitle ||
    !els.viewport ||
    !els.chartImg ||
    !els.nextCards
  ) {
    return;
  }

  const state = {
    routeKey: null,
    screen: 'start',
    seat: null,
    spotId: null,
    zoom: 'fit',
    retrying: false,
  };
  let currentSpot = null;
  const squeezeSelections = new Map();

  const sameRivals = (a, b) =>
    a.length === b.length && a.every((seat, index) => seat === b[index]);

  const childrenOf = (spot) => {
    if (spot.family === 'open') {
      return spots.filter(
        (entry) => entry.family === '4bet' && entry.hero === spot.hero
      );
    }
    if (spot.family === '4bet') {
      return spots.filter(
        (entry) =>
          entry.family === '6bet' &&
          entry.hero === spot.hero &&
          sameRivals(entry.rivals, spot.rivals)
      );
    }
    if (spot.family === '3bet' || spot.family === 'bb-defend') {
      return spots.filter(
        (entry) =>
          entry.family === '5bet' &&
          entry.hero === spot.hero &&
          sameRivals(entry.rivals, spot.rivals)
      );
    }
    return [];
  };

  const encodeId = (id) =>
    '#' +
    id
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/');

  const storyHash = (seat) => '#story/' + encodeURIComponent(seat);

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

  const parseRoute = (hash) => {
    if (!hash || hash === 'start') return { screen: 'start' };
    if (hash.indexOf('story/') === 0) {
      const parts = hash.split('/');
      if (parts.length === 2 && SEAT_ORDER.includes(parts[1])) {
        return { screen: 'story', seat: parts[1] };
      }
      return null;
    }
    if (readyById.has(hash)) return { screen: 'chart', id: hash };
    return null;
  };

  const routeKey = (route) => {
    if (route.screen === 'start') return 'start';
    if (route.screen === 'story') return `story/${route.seat}`;
    return route.id;
  };

  const routeHash = (route) => {
    if (route.screen === 'start') return '#start';
    if (route.screen === 'story') return storyHash(route.seat);
    return encodeId(route.id);
  };

  const setHash = (hash) => {
    if (location.hash === hash) return;
    try {
      history.replaceState(null, '', hash);
    } catch {
      location.hash = hash;
    }
  };

  const showScreen = (name) => {
    state.screen = name;
    els.startScreen.hidden = name !== 'start';
    els.storyScreen.hidden = name !== 'story';
    els.chartScreen.hidden = name !== 'chart';
  };

  const announce = (message) => {
    if (els.live) els.live.textContent = message;
  };

  const openSizeFor = (opener) => {
    const openSpot = readyById.get(`open/${opener}`);
    return openSpot ? openSpot.decision.size : '2.5bb';
  };

  const buildSqueezeChapter = (seat) => {
    const squeezeSpots = spots.filter(
      (spot) =>
        spot.family === 'squeeze' &&
        spot.hero === seat &&
        spot.status === 'ready'
    );
    if (!squeezeSpots.length) return null;

    const openers = [];
    squeezeSpots.forEach((spot) => {
      if (!openers.includes(spot.rivals[0])) openers.push(spot.rivals[0]);
    });
    let selection = squeezeSelections.get(seat);
    if (!selection || !openers.includes(selection.opener)) {
      const first = squeezeSpots[0];
      selection = { opener: first.rivals[0], caller: first.rivals[1] };
    }
    const forOpener = squeezeSpots.filter(
      (spot) => spot.rivals[0] === selection.opener
    );
    if (!forOpener.some((spot) => spot.rivals[1] === selection.caller)) {
      selection.caller = forOpener[0].rivals[1];
    }
    squeezeSelections.set(seat, selection);

    const section = document.createElement('section');
    section.className = 'chapter';

    const title = document.createElement('h4');
    title.className = 'chapter-title';
    title.textContent = 'Someone opened and someone called';
    section.appendChild(title);

    const openerLabel = document.createElement('p');
    openerLabel.className = 'chapter-label';
    openerLabel.textContent = 'Opener';
    section.appendChild(openerLabel);

    const openerRow = document.createElement('div');
    openerRow.className = 'chip-row';
    openerRow.setAttribute('role', 'group');
    openerRow.setAttribute('aria-label', 'Opener');
    openers.forEach((opener) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.squeezeOpener = opener;
      button.setAttribute(
        'aria-pressed',
        opener === selection.opener ? 'true' : 'false'
      );
      button.textContent = `${opener} opens ${openSizeFor(opener)}`;
      openerRow.appendChild(button);
    });
    section.appendChild(openerRow);

    const callerLabel = document.createElement('p');
    callerLabel.className = 'chapter-label';
    callerLabel.textContent = 'Caller';
    section.appendChild(callerLabel);

    const callerRow = document.createElement('div');
    callerRow.className = 'chip-row';
    callerRow.setAttribute('role', 'group');
    callerRow.setAttribute('aria-label', 'Caller');
    const callers = [];
    forOpener.forEach((spot) => {
      const caller = spot.rivals[1];
      if (callers.includes(caller)) return;
      callers.push(caller);
      const callStep = (spot.history || []).find((step) => step.action === 'calls');
      const size = callStep ? callStep.size : spot.history[0]?.size || '2.5bb';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.squeezeCaller = caller;
      button.setAttribute(
        'aria-pressed',
        caller === selection.caller ? 'true' : 'false'
      );
      button.textContent = `${caller} calls ${size}`;
      callerRow.appendChild(button);
    });
    section.appendChild(callerRow);

    const current = squeezeSpots.find(
      (spot) =>
        spot.rivals[0] === selection.opener && spot.rivals[1] === selection.caller
    );
    if (current) {
      const goButton = document.createElement('button');
      goButton.type = 'button';
      goButton.className = 'btn squeeze-btn';
      goButton.dataset.goSpot = current.id;
      goButton.textContent = `Squeeze ${selection.opener} open + ${selection.caller} call${DOT}${current.sizing}`;
      section.appendChild(goButton);
    }

    return section;
  };

  const buildStory = (seat) => {
    els.storyChapters.textContent = '';

    const openSpot = readyById.get(`open/${seat}`);
    if (seat !== 'BB' && openSpot) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'chapter-card';
      card.dataset.goSpot = openSpot.id;
      const cardTitle = document.createElement('span');
      cardTitle.className = 'chapter-title';
      cardTitle.textContent = 'Everyone folded to you';
      const cardMeta = document.createElement('span');
      cardMeta.className = 'chapter-meta';
      cardMeta.textContent = `${openSpot.decision.label} ${openSpot.decision.size}`;
      card.append(cardTitle, cardMeta);
      els.storyChapters.appendChild(card);
    }

    const openerTargets = [];
    SEAT_ORDER.slice(0, SEAT_ORDER.indexOf(seat)).forEach((opener) => {
      const targetId =
        seat === 'BB' ? `bb-defend/BB/${opener}` : `3bet/${seat}/${opener}`;
      const spot = readyById.get(targetId);
      if (!spot) return;
      const firstStep = (spot.history || [])[0];
      openerTargets.push({
        opener,
        targetId,
        size: openSizeFor(opener) || (firstStep ? firstStep.size : ''),
      });
    });

    if (openerTargets.length) {
      const section = document.createElement('section');
      section.className = 'chapter';
      const title = document.createElement('h4');
      title.className = 'chapter-title';
      title.textContent = 'Someone opened before you';
      const row = document.createElement('div');
      row.className = 'chip-row';
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', 'Opener');
      openerTargets.forEach((entry) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'chip';
        button.dataset.goSpot = entry.targetId;
        button.textContent = `${entry.opener} opens ${entry.size}`;
        row.appendChild(button);
      });
      section.append(title, row);
      els.storyChapters.appendChild(section);
    }

    if (SQUEEZE_HEROES.includes(seat)) {
      const squeezeChapter = buildSqueezeChapter(seat);
      if (squeezeChapter) els.storyChapters.appendChild(squeezeChapter);
    }
  };

  const focusScreenHeading = (heading) => {
    if (!(heading instanceof HTMLElement)) return;
    heading.focus({ preventScroll: true });
  };

  const renderStart = ({ announceChange = false, focusHeading = false } = {}) => {
    currentSpot = null;
    state.seat = null;
    state.spotId = null;
    showScreen('start');
    if (announceChange) announce('Where are you sitting?');
    if (focusHeading) focusScreenHeading(els.startTitle || els.seatChooser);
  };

  const renderStory = (
    seat,
    { announceChange = false, focusHeading = false, focusSelector = null } = {}
  ) => {
    currentSpot = null;
    state.seat = seat;
    state.spotId = null;
    showScreen('story');
    if (els.storyTitle) els.storyTitle.textContent = `You are in the ${seat}.`;
    buildStory(seat);
    if (announceChange) announce(`You are in the ${seat}.`);
    if (focusSelector && els.storyChapters) {
      const target = els.storyChapters.querySelector(focusSelector);
      if (target instanceof HTMLElement) {
        target.focus({ preventScroll: true });
        return;
      }
    }
    if (focusHeading) focusScreenHeading(els.storyTitle);
  };

  const renderBreadcrumb = (spot) => {
    if (!els.breadcrumb) return;
    els.breadcrumb.textContent = '';
    const list = document.createElement('ol');
    list.className = 'crumb-list';

    const heroItem = document.createElement('li');
    heroItem.className = 'crumb';
    const heroButton = document.createElement('button');
    heroButton.type = 'button';
    heroButton.className = 'crumb-link';
    heroButton.dataset.goStory = spot.hero;
    heroButton.textContent = `You: ${spot.hero}`;
    heroItem.appendChild(heroButton);
    list.appendChild(heroItem);

    const rival =
      Array.isArray(spot.rivals) && spot.rivals.length ? spot.rivals[0] : null;
    const steps = Array.isArray(spot.history) ? spot.history : [];
    steps.forEach((step) => {
      const item = document.createElement('li');
      item.className = 'crumb';
      const label = `${step.seat} ${step.action} ${step.size}`;
      let target = null;
      if (step.hero) {
        if (step.action === 'opens') target = `open/${spot.hero}`;
        else if (step.action === '3-bets') {
          target =
            spot.hero === 'BB'
              ? `bb-defend/BB/${rival}`
              : `3bet/${spot.hero}/${rival}`;
        } else if (step.action === '4-bets') {
          target = `4bet/${spot.hero}/${rival}`;
        }
      }
      if (target && readyById.has(target)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'crumb-link';
        button.dataset.goSpot = target;
        button.textContent = label;
        item.appendChild(button);
      } else {
        const text = document.createElement('span');
        text.className = 'crumb-text';
        text.textContent = label;
        item.appendChild(text);
      }
      list.appendChild(item);
    });

    const currentItem = document.createElement('li');
    currentItem.className = 'crumb';
    const current = document.createElement('span');
    current.className = 'crumb-current';
    current.setAttribute('aria-current', 'step');
    current.textContent = `Your decision: ${spot.decision.label} ${spot.decision.size}`;
    currentItem.appendChild(current);
    list.appendChild(currentItem);

    els.breadcrumb.appendChild(list);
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

  const stepSize = (child, action) => {
    const steps = Array.isArray(child.history) ? child.history : [];
    const match =
      steps.find((step) => step.action === action && !step.hero) ||
      steps.find((step) => step.action === action);
    return match ? match.size : child.sizing;
  };

  const continuationLabel = (parent, child) => {
    const rival = (child.rivals && child.rivals[0]) || '';
    if (parent.family === 'open') {
      const size = stepSize(child, '3-bets');
      return `If ${rival} 3-bets ${size} → your 4-bet range`;
    }
    if (parent.family === '4bet') {
      const size = stepSize(child, '5-bets');
      return `If ${rival} 5-bets ${size} → your 6-bet jam`;
    }
    const size = stepSize(child, '4-bets');
    return `If ${rival} 4-bets ${size} → your 5-bet range`;
  };

  const endNoteFor = (family) => {
    if (family === '5bet') {
      return 'After your 5-bet, the next chart is your response to a 6-bet jam. That chart is not in this set yet.';
    }
    if (family === '6bet') {
      return '6-bet jam is all-in. This is the end of the chart set.';
    }
    if (family === 'squeeze') {
      return "After your squeeze, the next chart faces the opener's 4-bet. That chart is not in this set yet.";
    }
    return null;
  };

  const renderNext = (spot) => {
    if (!els.nextCards) return;
    els.nextCards.textContent = '';
    const children = childrenOf(spot);
    if (children.length) {
      children.forEach((child) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'next-card';
        if (child.status === 'ready') {
          card.dataset.goSpot = child.id;
        } else {
          card.disabled = true;
        }
        const label = document.createElement('span');
        label.className = 'next-card-title';
        label.textContent = continuationLabel(spot, child);
        card.appendChild(label);
        if (child.status !== 'ready') {
          const tag = document.createElement('span');
          tag.className = 'pending-tag';
          tag.textContent = 'Pending screenshot';
          card.appendChild(tag);
        }
        els.nextCards.appendChild(card);
      });
      return;
    }
    const note = endNoteFor(spot.family);
    if (note) {
      const paragraph = document.createElement('p');
      paragraph.className = 'end-note';
      paragraph.textContent = note;
      els.nextCards.appendChild(paragraph);
    }
  };

  const renderPager = (spot) => {
    const list = readyByGroup.get(`${spot.family}|${spot.hero}`) || [];
    const index = list.findIndex((entry) => entry.id === spot.id);
    const count = list.length;
    if (els.counter) {
      els.counter.textContent = `${Math.max(index + 1, 1)} / ${count}`;
    }
    const single = count <= 1;
    if (els.pager) els.pager.hidden = single;
    if (els.prevBtn) els.prevBtn.disabled = single;
    if (els.nextBtn) els.nextBtn.disabled = single;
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

  const renderChart = (
    spot,
    { announceChange = false, focusHeading = false } = {}
  ) => {
    const family = familyById.get(spot.family);
    if (!family) return;
    currentSpot = spot;
    state.seat = null;
    state.spotId = spot.id;
    showScreen('chart');

    renderBreadcrumb(spot);
    els.spotTitle.textContent = spot.title;
    renderHistory(spot);
    if (els.decisionValue) {
      els.decisionValue.textContent = `${spot.decision.label} ${spot.decision.size}`;
    }
    renderLegend(family);
    renderNext(spot);
    renderPager(spot);
    renderImage(spot);
    setZoom('fit', { resetScroll: true });
    if (announceChange) announce(spot.title);
    if (focusHeading) focusScreenHeading(els.spotTitle);
  };

  const applyRoute = (
    route,
    {
      updateHash = true,
      announceChange = true,
      focusHeading = false,
      focusSelector = null,
    } = {}
  ) => {
    const key = routeKey(route);
    if (state.routeKey === key) {
      if (updateHash) setHash(routeHash(route));
      return;
    }
    state.routeKey = key;
    if (route.screen === 'start') {
      renderStart({ announceChange, focusHeading });
    } else if (route.screen === 'story') {
      renderStory(route.seat, { announceChange, focusHeading, focusSelector });
    } else {
      const spot = readyById.get(route.id);
      if (!spot) {
        state.routeKey = 'start';
        renderStart({ announceChange, focusHeading });
        if (updateHash) setHash('#start');
        return;
      }
      renderChart(spot, { announceChange, focusHeading });
    }
    if (updateHash) setHash(routeHash(route));
  };

  const navigate = (delta) => {
    if (state.screen !== 'chart' || !currentSpot) return;
    const list = readyByGroup.get(`${currentSpot.family}|${currentSpot.hero}`) || [];
    if (list.length <= 1) return;
    const index = list.findIndex((entry) => entry.id === currentSpot.id);
    if (index < 0) return;
    const next = list[(index + delta + list.length) % list.length];
    applyRoute({ screen: 'chart', id: next.id }, { updateHash: true, announceChange: true });
  };

  const syncFromLocation = () => {
    const route = parseRoute(decodeHash());
    if (!route) {
      applyRoute(
        { screen: 'start' },
        { updateHash: true, announceChange: true }
      );
      return;
    }
    applyRoute(route, { updateHash: false, announceChange: true });
  };

  const toggleZoom = () => {
    setZoom(state.zoom === '2' ? 'fit' : '2');
  };

  /* Events: landing and entry chapters */
  els.seatChooser.addEventListener('click', (event) => {
    const button =
      event.target instanceof Element
        ? event.target.closest('[data-seat-choice]')
        : null;
    if (!button || !els.seatChooser.contains(button)) return;
    const seat = button.dataset.seatChoice;
    if (!seat || !SEAT_ORDER.includes(seat)) return;
    applyRoute(
      { screen: 'story', seat },
      { updateHash: true, announceChange: true, focusHeading: true }
    );
  });

  els.storyChapters.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const goSpot = target.closest('[data-go-spot]');
    if (goSpot && els.storyChapters.contains(goSpot)) {
      const id = goSpot.dataset.goSpot;
      if (id && readyById.has(id)) {
        applyRoute(
          { screen: 'chart', id },
          { updateHash: true, announceChange: true, focusHeading: true }
        );
      }
      return;
    }
    if (!state.seat) return;

    const openerButton = target.closest('[data-squeeze-opener]');
    if (openerButton && els.storyChapters.contains(openerButton)) {
      const selection = squeezeSelections.get(state.seat);
      if (!selection) return;
      const opener = openerButton.dataset.squeezeOpener;
      if (!opener) return;
      selection.opener = opener;
      selection.caller = null;
      renderStory(state.seat, {
        announceChange: false,
        focusSelector: `[data-squeeze-opener="${opener}"]`,
      });
      return;
    }

    const callerButton = target.closest('[data-squeeze-caller]');
    if (callerButton && els.storyChapters.contains(callerButton)) {
      const selection = squeezeSelections.get(state.seat);
      if (!selection) return;
      const caller = callerButton.dataset.squeezeCaller;
      if (!caller) return;
      selection.caller = caller;
      renderStory(state.seat, {
        announceChange: false,
        focusSelector: `[data-squeeze-caller="${caller}"]`,
      });
    }
  });

  /* Events: breadcrumb, continuation cards, pager */
  els.breadcrumb.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const goStory = target.closest('[data-go-story]');
    if (goStory && els.breadcrumb.contains(goStory)) {
      const seat = goStory.dataset.goStory;
      if (!seat || !SEAT_ORDER.includes(seat)) return;
      applyRoute(
        { screen: 'story', seat },
        { updateHash: true, announceChange: true, focusHeading: true }
      );
      return;
    }
    const goSpot = target.closest('[data-go-spot]');
    if (goSpot && els.breadcrumb.contains(goSpot)) {
      const id = goSpot.dataset.goSpot;
      if (!id || !readyById.has(id)) return;
      applyRoute(
        { screen: 'chart', id },
        { updateHash: true, announceChange: true, focusHeading: true }
      );
    }
  });

  els.nextCards.addEventListener('click', (event) => {
    const button =
      event.target instanceof Element
        ? event.target.closest('[data-go-spot]')
        : null;
    if (!button || !els.nextCards.contains(button) || button.disabled) return;
    const id = button.dataset.goSpot;
    if (!id || !readyById.has(id)) return;
    applyRoute(
      { screen: 'chart', id },
      { updateHash: true, announceChange: true, focusHeading: true }
    );
  });

  if (els.prevBtn) els.prevBtn.addEventListener('click', () => navigate(-1));
  if (els.nextBtn) els.nextBtn.addEventListener('click', () => navigate(1));

  /* Events: zoom controls */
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
    if (state.screen !== 'chart') return;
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
      applyRoute(
        { screen: 'chart', id },
        { updateHash: true, announceChange: true, focusHeading: true }
      );
    });
  }

  /* Keyboard: story navigation and dialog */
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
    if (els.dialog && els.dialog.open) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDialog();
      }
      return;
    }
    if (event.key === '[' || event.key === 'ArrowLeft') {
      if (state.screen === 'chart') {
        event.preventDefault();
        navigate(-1);
      }
      return;
    }
    if (event.key === ']' || event.key === 'ArrowRight') {
      if (state.screen === 'chart') {
        event.preventDefault();
        navigate(1);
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

  /* Boot */
  applySearch();
  const initialRoute = parseRoute(decodeHash());
  applyRoute(initialRoute || { screen: 'start' }, {
    updateHash: true,
    announceChange: true,
  });

  if (currentSpot && els.chartImg.complete) {
    if (els.chartImg.naturalWidth === 0) showImageError();
    else clearImageError();
  }
})();
