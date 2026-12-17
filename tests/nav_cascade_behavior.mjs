// Behavioral regression probe for web2/src/scripts/app.js cascade navigation (S2-S5).
// Run: node tests/nav_cascade_behavior.mjs  (from repo root)
import fs from 'node:fs';
import assert from 'node:assert/strict';

const charts = JSON.parse(fs.readFileSync('web2/src/data/charts.json', 'utf8'));
const src = fs.readFileSync('web2/src/scripts/app.js', 'utf8');
const spots = charts.spots;
const byId = new Map(spots.map((spot) => [spot.id, spot]));
const ready = new Map(spots.filter((spot) => spot.status === 'ready').map((spot) => [spot.id, spot]));
const SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const HINT = 'Keys: 1-6 seat · [ ] situation · t two players before you';
assert.ok(charts.nav, 'charts.json must include a nav tree');

class HTMLElement {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this._text = '';
    this._cls = '';
    this._attrs = {};
    this.dataset = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.open = false;
    this.value = '';
    this.scrollTop = 0;
    this.scrollLeft = 0;
    this.complete = false;
    this.naturalWidth = 0;
    this.style = {
      setProperty(k, v) {
        this[k] = v;
      },
      removeProperty(k) {
        delete this[k];
      },
    };
    this.title = '';
    this.src = '';
    this.alt = '';
    this.width = 0;
    this.height = 0;
    this.type = '';
  }
  get className() {
    return this._cls;
  }
  set className(v) {
    this._cls = String(v ?? '');
  }
  get classList() {
    const self = this;
    return {
      add(...names) {
        const set = new Set(self._cls.split(/\s+/).filter(Boolean));
        for (const name of names) set.add(name);
        self._cls = [...set].join(' ');
      },
      remove(...names) {
        const remove = new Set(names);
        self._cls = self._cls
          .split(/\s+/)
          .filter((name) => name && !remove.has(name))
          .join(' ');
      },
      toggle(name, force) {
        const has = self.classList.contains(name);
        const on = force === undefined ? !has : Boolean(force);
        if (on) self.classList.add(name);
        else self.classList.remove(name);
        return on;
      },
      contains(name) {
        return self._cls.split(/\s+/).includes(name);
      },
    };
  }
  get textContent() {
    return this._text + this.children.map((child) => child.textContent).join('');
  }
  set textContent(v) {
    this.children = [];
    this._text = String(v ?? '');
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    for (const node of nodes) {
      this.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
    }
  }
  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }
  setAttribute(k, v) {
    this._attrs[k] = String(v);
    if (k === 'open') this.open = true;
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = String(v);
    }
  }
  removeAttribute(k) {
    delete this._attrs[k];
    if (k === 'open') this.open = false;
  }
  getAttribute(k) {
    if (Object.prototype.hasOwnProperty.call(this._attrs, k)) return this._attrs[k];
    if (k === 'class') return this._cls || undefined;
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (this.dataset[camel] !== undefined) return String(this.dataset[camel]);
    }
    return undefined;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  focus() {
    document.activeElement = this;
  }
  setPointerCapture() {}
  releasePointerCapture() {}
  showModal() {
    this.open = true;
    this.setAttribute('open', '');
  }
  close() {
    this.open = false;
    this.removeAttribute('open');
  }
  contains(node) {
    for (let p = node; p; p = p.parentNode) if (p === this) return true;
    return false;
  }
  matches(selector) {
    selector = selector.trim();
    if (selector.includes(',')) {
      return selector.split(',').some((part) => this.matches(part.trim()));
    }
    const tag = /^[a-zA-Z][\w-]*/.exec(selector);
    if (tag) {
      if (this.tagName !== tag[0].toUpperCase()) return false;
      selector = selector.slice(tag[0].length);
    }
    while (selector.length) {
      if (selector[0] === '.') {
        const match = /^\.([\w-]+)/.exec(selector);
        if (!match) throw new Error('bad class selector: ' + selector);
        if (!this.classList.contains(match[1])) return false;
        selector = selector.slice(match[0].length);
      } else if (selector[0] === '[') {
        const match = /^\[([\w-]+)(?:="([^"]*)")?\]/.exec(selector);
        if (!match) throw new Error('bad attr selector: ' + selector);
        const value = this.getAttribute(match[1]);
        if (value === undefined) return false;
        if (match[2] !== undefined && String(value) !== match[2]) return false;
        selector = selector.slice(match[0].length);
      } else {
        throw new Error('unsupported selector: ' + selector);
      }
    }
    return true;
  }
  closest(selector) {
    for (let p = this; p; p = p.parentNode) {
      if (p instanceof Element && p.matches(selector)) return p;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child instanceof Element && child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}
class Element extends HTMLElement {}
const document = {
  elements: {},
  activeElement: null,
  createElement: (tag) => new Element(tag),
  createTextNode: (text) => {
    const node = new Element('#t');
    node._text = String(text);
    return node;
  },
  getElementById(id) {
    return this.elements[id] || null;
  },
  querySelectorAll(selector) {
    const roots = [this.body, ...Object.values(this.elements)];
    const seen = new Set();
    const out = [];
    for (const root of roots) {
      if (!(root instanceof Element)) continue;
      if (!seen.has(root) && root.matches(selector)) {
        seen.add(root);
        out.push(root);
      }
      for (const node of root.querySelectorAll(selector)) {
        if (seen.has(node)) continue;
        seen.add(node);
        out.push(node);
      }
    }
    return out;
  },
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  },
};
document.body = new Element('body');
globalThis.Element = Element;
globalThis.HTMLElement = HTMLElement;
globalThis.document = document;
const location = { hash: '' };
globalThis.location = location;
const history = {
  replaceState(_state, _title, hash) {
    location.hash = hash;
  },
};
globalThis.history = history;
const wl = {};
globalThis.window = {
  location,
  history,
  addEventListener(type, fn) {
    (wl[type] ||= []).push(fn);
  },
};

const ids = [
  'payload',
  'nav',
  'cascade',
  'spot-title',
  'history',
  'decision-value',
  'viewport',
  'chart-img',
  'chart-error',
  'retry-btn',
  'zoom-out',
  'zoom-in',
  'zoom-fit',
  'zoom-level',
  'legend',
  'open-all',
  'all-spots',
  'close-dialog',
  'spot-search',
  'spot-groups',
  'spot-empty',
  'live',
  'hint',
];
const $ = (id) => document.getElementById(id);
for (const id of ids) {
  const tag = ['open-all', 'retry-btn', 'close-dialog', 'zoom-out', 'zoom-in', 'zoom-fit'].includes(id)
    ? 'button'
    : id === 'spot-search'
      ? 'input'
      : 'div';
  document.elements[id] = new Element(tag);
}
$('payload')._text = JSON.stringify(charts);
$('hint')._text = HINT;

// Chart relationships used by error target checks and pointer handlers.
$('viewport').appendChild($('chart-img'));
$('viewport').appendChild($('chart-error'));
$('chart-error').appendChild($('retry-btn'));
$('all-spots').appendChild($('spot-groups'));
$('spot-groups').appendChild($('spot-empty'));

// SSR-like seat buttons with number keys.
const positions = new Element('nav');
positions.className = 'positions';
document.body.appendChild(positions);
const posButtons = SEATS.map((seat, index) => {
  const button = new Element('button');
  button.className = 'pos';
  button.dataset.hero = seat;
  button.setAttribute('aria-pressed', seat === 'UTG' ? 'true' : 'false');
  const key = new Element('span');
  key.className = 'pos-key';
  key.textContent = String(index + 1);
  button.appendChild(key);
  button.append(document.createTextNode(seat));
  positions.appendChild(button);
  return button;
});

// SSR-like dialog rows grouped by family.
const spotGroups = $('spot-groups');
for (const family of charts.families) {
  const section = new Element('section');
  section.className = 'spot-group';
  section.dataset.family = family.id;
  const list = new Element('ul');
  const rows = spots.filter((spot) => spot.family === family.id);
  for (const spot of rows) {
    const li = new Element('li');
    const button = new Element('button');
    button.className = 'spot-row';
    button.dataset.search = `${family.label} ${spot.title} ${spot.id}`;
    if (spot.status === 'ready') {
      button.dataset.spotId = spot.id;
    } else {
      button.disabled = true;
    }
    const title = new Element('span');
    title.className = 'spot-row-title';
    title.textContent = spot.title;
    button.appendChild(title);
    if (spot.status !== 'ready') {
      const tag = new Element('span');
      tag.className = 'pending-tag';
      tag.textContent = 'Pending';
      button.appendChild(tag);
    }
    li.appendChild(button);
    list.appendChild(li);
  }
  section.appendChild(list);
  spotGroups.appendChild(section);
}

const click = (el) => {
  assert.ok(el, 'click target missing');
  const event = {
    type: 'click',
    target: el,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  for (let node = el; node; node = node.parentNode) {
    for (const fn of node.listeners.click || []) fn(event);
  }
};
const fireEl = (el, type, extra = {}) => {
  const event = {
    type,
    target: el,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    ...extra,
  };
  for (const fn of el.listeners[type] || []) fn(event);
  return event;
};
const key = (k, opts = {}) => {
  const event = {
    key: k,
    target: opts.target || $('spot-title'),
    ctrlKey: Boolean(opts.ctrlKey),
    metaKey: Boolean(opts.metaKey),
    altKey: Boolean(opts.altKey),
    shiftKey: Boolean(opts.shiftKey),
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  for (const fn of wl.keydown || []) fn(event);
  return event;
};
const fireWindow = (type) => {
  for (const fn of wl[type] || []) fn({ type });
};

const boot = (hash) => {
  for (const id of ['cascade', 'history', 'legend', 'live']) {
    $(id).replaceChildren();
  }
  for (const id of ids) $(id).listeners = {};
  $('spot-search').value = '';
  $('spot-search').hidden = false;
  $('all-spots').open = false;
  $('chart-img').hidden = false;
  $('chart-error').hidden = true;
  $('chart-img').complete = false;
  $('chart-img').naturalWidth = 0;
  for (const group of spotGroups.querySelectorAll('.spot-group')) group.hidden = false;
  for (const item of spotGroups.querySelectorAll('li')) item.hidden = false;
  document.activeElement = null;
  location.hash = hash;
  wl.keydown = [];
  wl.hashchange = [];
  wl.popstate = [];
  new Function(src)();
};

const positionsList = () => document.querySelectorAll('.pos');
const posButton = (seat) => positionsList().find((button) => button.dataset.hero === seat);
const activeSeats = () =>
  positionsList()
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map((button) => button.dataset.hero);
const rows = () => $('cascade').children.filter((child) => child.matches('.step'));
const row = (label) => rows().find((entry) => entry.querySelector('.step-label')?.textContent === label);
const rowLabels = () => rows().map((entry) => entry.querySelector('.step-label')?.textContent);
const chipsOf = (entry) => entry.querySelector('.chips').children.filter((node) => node.matches('button'));
const chipByText = (entry, text) =>
  chipsOf(entry).find((button) => button.querySelector('.chip-main')?.textContent === text);
const chipSub = (button) => button.querySelector('.chip-sub')?.textContent || '';
const pressed = (button) => button.getAttribute('aria-pressed') === 'true';
const rivalRow = () => row('Rival');
const situationRow = () => row('Situation');
const firstReady = (pair) => pair.situations.find((situation) => situation.status === 'ready');
const canonical = (seat, spotId) => `#${seat}/${spotId}`;
const assertSpot = (seat, spotId) => {
  const spot = byId.get(spotId);
  assert.ok(spot, `unknown spot ${spotId}`);
  assert.equal(location.hash, canonical(seat, spotId));
  assert.equal($('spot-title').textContent, spot.title);
  assert.equal($('decision-value').textContent, `${spot.decision.label} ${spot.decision.size}`);
  assert.equal($('live').textContent, spot.title);
  assert.equal($('chart-img').src, spot.image);
  assert.deepEqual(activeSeats(), [seat]);
};
const assertSituationChips = (pair) => {
  const chips = chipsOf(situationRow());
  assert.equal(chips.length, pair.situations.length);
  for (let i = 0; i < pair.situations.length; i += 1) {
    const situation = pair.situations[i];
    const chip = chips[i];
    assert.equal(chip.querySelector('.chip-main').textContent, situation.label);
    assert.equal(chipSub(chip), situation.sub);
    assert.equal(chip.disabled, situation.status !== 'ready');
    assert.equal(
      pressed(chip),
      situation.id === firstReady(pair).id,
      `newly selected pair should start at its first ready situation (${situation.id})`,
    );
  }
};

// 1. Boot default and unknown/empty fallback.
for (const hash of ['', '#nope', '#BTN/open/UTG']) {
  boot(hash);
  assertSpot('UTG', 'open/UTG');
  assert.equal($('hint').textContent, HINT);
  assert.deepEqual(rowLabels(), ['Rival', 'Situation']);
  const rival = rivalRow();
  const nobody = chipByText(rival, 'Nobody');
  assert.ok(nobody);
  assert.equal(chipSub(nobody), charts.nav.UTG.solo.sub);
  assert.equal(nobody.disabled, false);
  assert.equal(pressed(nobody), true);
  assert.equal(chipByText(rival, 'Two players'), undefined);
  const sequence = rival.querySelector('.chips').children.map((node) =>
    node.matches('button') ? node.querySelector('.chip-main').textContent : node.textContent,
  );
  assert.deepEqual(sequence, [
    'Nobody',
    '↓ after you',
    'HJ',
    'CO',
    'BTN',
    'SB',
    'BB',
  ]);
  for (const pair of charts.nav.UTG.pairs) {
    const chip = chipByText(rival, pair.label);
    assert.ok(chip);
    assert.equal(chipSub(chip), pair.sub);
  }
  const situation = chipsOf(situationRow());
  assert.equal(situation.length, 1);
  assert.equal(situation[0].querySelector('.chip-main').textContent, 'Open raise');
  assert.equal(chipSub(situation[0]), 'Open raise · 2.5bb');
  assert.equal(pressed(situation[0]), true);
}

// 2. Every seat: buttons, solo, all rival pairs (before/after), two players frames.
for (const seat of SEATS) {
  const tree = charts.nav[seat];
  boot('');
  click(posButton(seat));
  const defaultSpot = tree.solo ? tree.solo.id : firstReady(tree.pairs[0]).id;
  assertSpot(seat, defaultSpot);
  assert.deepEqual(activeSeats(), [seat]);

  const rival = rivalRow();
  const nobody = chipByText(rival, 'Nobody');
  assert.ok(nobody);
  if (seat === 'BB') {
    assert.equal(nobody.disabled, true);
    assert.equal(chipSub(nobody), 'the big blind never opens');
    assert.equal(pressed(nobody), false);
  } else {
    assert.equal(nobody.disabled, false);
    assert.equal(chipSub(nobody), tree.solo.sub);
    assert.equal(pressed(nobody), true);
  }

  const tags = rival.querySelectorAll('.side-tag').map((tag) => tag.textContent);
  const expectedTags = [];
  if (tree.pairs.some((pair) => pair.side === 'before')) expectedTags.push('↑ before you');
  if (tree.pairs.some((pair) => pair.side === 'after')) expectedTags.push('↓ after you');
  assert.deepEqual(tags, expectedTags);

  const twoPlayers = chipByText(rival, 'Two players');
  if (tree.triples.length) {
    assert.ok(twoPlayers);
    assert.equal(chipSub(twoPlayers), `before you · ${tree.triples.length}`);
    assert.equal(pressed(twoPlayers), false);
  } else {
    assert.equal(twoPlayers, undefined);
  }

  if (seat !== 'BB') {
    click(nobody);
    assertSpot(seat, tree.solo.id);
  } else {
    const before = location.hash;
    click(nobody);
    assert.equal(location.hash, before);
  }

  for (const pair of tree.pairs) {
    const chip = chipByText(rivalRow(), pair.label);
    assert.ok(chip, `missing rival chip ${seat}/${pair.rival}`);
    assert.equal(chipSub(chip), pair.sub);
    click(chip);
    assertSpot(seat, firstReady(pair).id);
    assert.equal(pressed(chipByText(rivalRow(), pair.label)), true);
    assert.equal(pressed(chipByText(rivalRow(), 'Nobody')), false);
    assertSituationChips(pair);
    assert.equal(pressed(chipsOf(situationRow())[0]), true);
    for (let index = 1; index < pair.situations.length; index += 1) {
      const situation = pair.situations[index];
      const button = chipByText(situationRow(), situation.label);
      assert.ok(button);
      assert.equal(button.disabled, situation.status !== 'ready');
      if (situation.status === 'ready') {
        click(button);
        assertSpot(seat, situation.id);
        assert.equal(pressed(chipByText(situationRow(), situation.label)), true);
      } else {
        const before = location.hash;
        click(button);
        assert.equal(location.hash, before);
        assert.equal(pressed(chipByText(situationRow(), situation.label)), false);
      }
    }
    const first = chipByText(situationRow(), pair.situations[0].label);
    click(first);
    assertSpot(seat, firstReady(pair).id);
  }

  if (tree.triples.length) {
    click(chipByText(rivalRow(), 'Two players'));
    assert.equal(pressed(chipByText(rivalRow(), 'Two players')), true);
    assert.ok(row('Opener'));
    assert.ok(row('Caller'));
    const openers = [...new Set(tree.triples.map((triple) => triple.opener))];
    const openerChips = chipsOf(row('Opener'));
    assert.deepEqual(
      openerChips.map((button) => button.querySelector('.chip-main').textContent),
      openers,
    );
    assert.equal(pressed(openerChips[0]), true);
    assertSpot(seat, tree.triples[0].situations[0].id);

    for (const opener of openers) {
      click(chipByText(row('Opener'), opener));
      assert.equal(pressed(chipByText(row('Opener'), opener)), true);
      const thirds = tree.triples
        .filter((triple) => triple.opener === opener)
        .map((triple) => triple.third);
      assert.deepEqual(
        chipsOf(row('Caller')).map((button) => button.querySelector('.chip-main').textContent),
        thirds,
      );
      const triple = tree.triples.find((entry) => entry.opener === opener);
      assertSpot(seat, triple.situations[0].id);
      assert.equal(pressed(chipByText(row('Caller'), triple.third)), true);
      for (const third of thirds) {
        click(chipByText(row('Caller'), third));
        const current = tree.triples.find(
          (entry) => entry.opener === opener && entry.third === third,
        );
        assertSpot(seat, current.situations[0].id);
        assert.equal(pressed(chipByText(row('Caller'), third)), true);
        assert.equal(
          chipsOf(situationRow())[0].querySelector('.chip-main').textContent,
          'Squeeze',
        );
      }
    }
    click(chipByText(rivalRow(), 'Two players'));
    assert.equal(row('Opener'), undefined);
    assert.equal(row('Caller'), undefined);
  }
}

// 3. Every pending chip is disabled and never selected; every situation resolves.
const seenIds = new Set();
for (const seat of SEATS) {
  const tree = charts.nav[seat];
  boot('');
  click(posButton(seat));
  if (tree.solo) {
    seenIds.add(tree.solo.id);
    assert.equal(tree.solo.status, 'ready');
  }
  for (const pair of tree.pairs) {
    click(chipByText(rivalRow(), pair.label));
    for (const situation of pair.situations) {
      const spot = byId.get(situation.id);
      assert.ok(spot);
      assert.equal(situation.status, spot.status);
      seenIds.add(situation.id);
      const chip = chipByText(situationRow(), situation.label);
      assert.ok(chip);
      if (situation.status === 'pending') {
        assert.equal(chip.disabled, true);
        assert.equal(chipSub(chip), 'Pending screenshot');
        const before = location.hash;
        click(chip);
        assert.equal(location.hash, before);
        assert.equal(pressed(chip), false);
      } else {
        assert.equal(chip.disabled, false);
        click(chip);
        assertSpot(seat, situation.id);
        assert.ok(ready.has(situation.id));
        assert.equal(pressed(chipByText(situationRow(), situation.label)), true);
      }
    }
  }
  for (const triple of tree.triples) {
    for (const situation of triple.situations) {
      seenIds.add(situation.id);
      assert.equal(byId.get(situation.id).status, 'ready');
    }
  }
}
assert.equal(seenIds.size, 85);
assert.equal(seenIds.size, spots.length);

// 4. Keyboard: 1-6, [ ], t (only with triples), /, Escape, modifiers and inputs.
boot('');
key('3');
assertSpot('CO', 'open/CO');
key('2');
assertSpot('HJ', 'open/HJ');
key('1');
assertSpot('UTG', 'open/UTG');
key('6');
assertSpot('BB', 'bb-defend/BB/UTG');
key('5');
assertSpot('SB', 'open/SB');
key('4');
assertSpot('BTN', 'open/BTN');

boot('#BTN/3bet/BTN/CO');
key(']');
assertSpot('BTN', '5bet/BTN/CO');
key(']');
assertSpot('BTN', '3bet/BTN/CO');
key('[');
assertSpot('BTN', '5bet/BTN/CO');
key('[');
assertSpot('BTN', '3bet/BTN/CO');

// A pair with a ready + pending situation cycles only ready ones.
boot('#SB/3bet/SB/BTN');
assert.equal(byId.get('5bet/SB/BTN').status, 'pending');
key(']');
assertSpot('SB', '3bet/SB/BTN');
key('[');
assertSpot('SB', '3bet/SB/BTN');

boot('#CO/open/CO');
key('t');
assert.ok(row('Opener'));
assert.ok(row('Caller'));
assertSpot('CO', 'squeeze/CO/UTG/HJ');
key('t');
assert.equal(row('Opener'), undefined);
assertSpot('CO', '3bet/CO/UTG');

boot('#UTG/open/UTG');
const beforeT = location.hash;
key('t');
assert.equal(location.hash, beforeT);
assert.equal(row('Opener'), undefined);

boot('');
key('/', {});
assert.equal($('all-spots').open, true);
assert.equal(document.activeElement, $('spot-search'));
const beforeDialogKey = location.hash;
key('5');
assert.equal(location.hash, beforeDialogKey);
key('Escape');
assert.equal($('all-spots').open, false);

boot('');
const beforeMod = location.hash;
key('3', { ctrlKey: true });
assert.equal(location.hash, beforeMod);
key('3', { metaKey: true });
assert.equal(location.hash, beforeMod);
key('3', { altKey: true });
assert.equal(location.hash, beforeMod);
key('4', { target: $('spot-search') });
assert.equal(location.hash, beforeMod);

// 5. Zoom, double tap, swipe at Fit only, zoom reset on spot change.
boot('#BTN/3bet/BTN/CO');
assert.equal($('viewport').dataset.zoom, 'fit');
assert.equal($('zoom-level').textContent, 'Fit');
assert.equal($('zoom-out').disabled, true);
assert.equal($('zoom-fit').disabled, true);
click($('zoom-in'));
assert.equal($('viewport').dataset.zoom, '2');
assert.equal($('zoom-level').textContent, '2×');
assert.equal($('zoom-out').disabled, false);
click($('zoom-in'));
assert.equal($('viewport').dataset.zoom, '3');
assert.equal($('zoom-in').disabled, true);
click($('zoom-out'));
assert.equal($('viewport').dataset.zoom, '2');
click($('zoom-fit'));
assert.equal($('viewport').dataset.zoom, 'fit');

const swipe = (fromX, toX, pointerType = 'touch') => {
  const down = {
    pointerId: 1,
    pointerType,
    button: 0,
    clientX: fromX,
    clientY: 100,
    target: $('chart-img'),
  };
  fireEl($('viewport'), 'pointerdown', down);
  const up = {
    pointerId: 1,
    pointerType,
    button: 0,
    clientX: toX,
    clientY: 104,
    target: $('chart-img'),
  };
  fireEl($('viewport'), 'pointerup', up);
};

// Swipe at zoom 2 must not change situations.
click($('zoom-in'));
assert.equal($('viewport').dataset.zoom, '2');
swipe(300, 140);
assertSpot('BTN', '3bet/BTN/CO');
assert.equal($('viewport').dataset.zoom, '2');
click($('zoom-fit'));
swipe(300, 140);
assertSpot('BTN', '5bet/BTN/CO');
assert.equal($('viewport').dataset.zoom, 'fit');
swipe(140, 300);
assertSpot('BTN', '3bet/BTN/CO');

// Double click and double tap toggle Fit <-> 2x.
fireEl($('viewport'), 'dblclick', { target: $('chart-img') });
assert.equal($('viewport').dataset.zoom, '2');
fireEl($('viewport'), 'dblclick', { target: $('chart-img') });
assert.equal($('viewport').dataset.zoom, 'fit');
const tap = (x, y) => {
  fireEl($('viewport'), 'pointerdown', {
    pointerId: 2,
    pointerType: 'touch',
    button: 0,
    clientX: x,
    clientY: y,
    target: $('chart-img'),
  });
  fireEl($('viewport'), 'pointerup', {
    pointerId: 2,
    pointerType: 'touch',
    button: 0,
    clientX: x + 1,
    clientY: y + 1,
    target: $('chart-img'),
  });
};
tap(100, 100);
tap(101, 101);
assert.equal($('viewport').dataset.zoom, '2');
tap(100, 100);
tap(101, 101);
assert.equal($('viewport').dataset.zoom, 'fit');

// Changing spot resets zoom to Fit.
click($('zoom-in'));
assert.equal($('viewport').dataset.zoom, '2');
key(']');
assertSpot('BTN', '5bet/BTN/CO');
assert.equal($('viewport').dataset.zoom, 'fit');

// 6. Deep links, legacy bare hashes and hashchange/popstate sync.
boot('#BTN/5bet/BTN/CO');
assertSpot('BTN', '5bet/BTN/CO');
assert.equal(pressed(chipByText(rivalRow(), 'CO')), true);
assert.equal(pressed(chipByText(situationRow(), 'Rival 4-bets')), true);

boot('#5bet/BTN/CO');
assertSpot('BTN', '5bet/BTN/CO');

boot('#UTG/open/UTG');
assertSpot('UTG', 'open/UTG');

boot('');
location.hash = '#CO/4bet/CO/BTN';
fireWindow('hashchange');
assertSpot('CO', '4bet/CO/BTN');
assert.equal(pressed(chipByText(rivalRow(), 'BTN')), true);

location.hash = '#squeeze/BTN/UTG/HJ';
fireWindow('popstate');
assertSpot('BTN', 'squeeze/BTN/UTG/HJ');
assert.ok(row('Opener'));
assert.ok(row('Caller'));
assert.equal(pressed(chipByText(row('Opener'), 'UTG')), true);
assert.equal(pressed(chipByText(row('Caller'), 'HJ')), true);

location.hash = '#nope';
fireWindow('hashchange');
assertSpot('UTG', 'open/UTG');

// 7. Image error + Retry.
boot('');
fireEl($('chart-img'), 'error', { target: $('chart-img') });
assert.equal($('chart-error').hidden, false);
assert.equal($('chart-img').hidden, true);
click($('retry-btn'));
assert.equal($('chart-error').hidden, true);
assert.equal($('chart-img').hidden, false);
assert.match($('chart-img').src, /^charts\/open\/UTG\.png\?retry=\d+$/);
fireEl($('chart-img'), 'load', { target: $('chart-img') });
assert.equal($('chart-error').hidden, true);

// 8. All spots dialog search, pending inert, ready jump and close.
boot('');
click($('open-all'));
assert.equal($('all-spots').open, true);
const allRows = spotGroups.querySelectorAll('button[data-search]');
assert.equal(allRows.length, 85);
assert.equal(allRows.filter((button) => button.matches('button[data-spot-id]')).length, 76);
assert.equal(allRows.filter((button) => button.disabled).length, 9);
click(allRows.find((button) => button.dataset.spotId === '5bet/SB/BTN') || allRows.find((button) => button.disabled));
assert.equal($('all-spots').open, true);
assertSpot('UTG', 'open/UTG');

$('spot-search').value = 'zzzz';
fireEl($('spot-search'), 'input');
assert.equal($('spot-empty').hidden, false);
assert.equal($('spot-empty').textContent, 'No spots match "zzzz".');

$('spot-search').value = 'BTN 5bet';
fireEl($('spot-search'), 'input');
const visibleRows = allRows.filter((button) => !button.closest('li').hidden);
assert.ok(visibleRows.length > 0);
const tokens = ['btn', '5bet'];
for (const button of visibleRows) {
  const haystack = button.dataset.search.toLowerCase();
  assert.ok(tokens.every((token) => haystack.includes(token)), button.dataset.search);
}
assert.equal($('spot-empty').hidden, true);

$('spot-search').value = '';
fireEl($('spot-search'), 'input');
assert.equal(allRows.filter((button) => !button.closest('li').hidden).length, 85);

const pendingRow = allRows.find((button) => button.disabled);
assert.ok(pendingRow);
click(pendingRow);
assert.equal($('all-spots').open, true);
assertSpot('UTG', 'open/UTG');

const readyRow = allRows.find((button) => button.dataset.spotId === '5bet/BTN/CO');
assert.ok(readyRow);
click(readyRow);
assert.equal($('all-spots').open, false);
assertSpot('BTN', '5bet/BTN/CO');

// Escape closes the dialog; a no-match search resets on next open.
click($('open-all'));
$('spot-search').value = 'zzzz';
fireEl($('spot-search'), 'input');
key('Escape');
assert.equal($('all-spots').open, false);
click($('open-all'));
assert.equal($('spot-search').value, '');
assert.equal($('spot-empty').hidden, true);
click($('close-dialog'));
assert.equal($('all-spots').open, false);

// 9. Edge cases: legacy/default hashes, pending repairs, case-sensitive keys, swipe on pending pair.
boot('#open/UTG');
assertSpot('UTG', 'open/UTG');
for (const bad of ['#BTN/open/UTG', '#BTN/', '#btn/5bet/BTN/CO', '#nope']) {
  boot(bad);
  assertSpot('UTG', 'open/UTG');
}
boot('#BB/5bet/BB/CO');
assertSpot('BB', 'bb-defend/BB/CO');
assert.equal(pressed(chipByText(situationRow(), 'Rival opens')), true);
assert.equal(chipByText(situationRow(), 'Rival 4-bets').disabled, true);
boot('#5bet/BB/CO');
assertSpot('BB', 'bb-defend/BB/CO');
boot('#SB/6bet/SB/BB');
assertSpot('SB', '4bet/SB/BB');
boot('#BB/squeeze/BB/CO/BTN');
key('t');
assertSpot('BB', 'bb-defend/BB/CO');
assert.equal(row('Opener'), undefined);
boot('#BTN/3bet/BTN/CO');
key('T');
assertSpot('BTN', '3bet/BTN/CO');
boot('#SB/4bet/SB/BB');
swipe(300, 140);
swipe(140, 300);
assertSpot('SB', '4bet/SB/BB'); // pending 6-bet never reached

console.log('nav_cascade_behavior: PASS');
