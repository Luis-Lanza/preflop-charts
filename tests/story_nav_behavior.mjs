// Behavioral regression probe for web2/src/scripts/app.js story navigation (S2, S3, S5).
// Run: node tests/story_nav_behavior.mjs  (from repo root)
import fs from 'node:fs';
import assert from 'node:assert/strict';
const charts = JSON.parse(fs.readFileSync('web2/src/data/charts.json', 'utf8'));
const src = fs.readFileSync('web2/src/scripts/app.js', 'utf8');
const spots = charts.spots, byId = new Map(spots.map(s => [s.id, s])), ready = new Map(spots.filter(s => s.status === 'ready').map(s => [s.id, s]));
const SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
class HTMLElement {
  constructor(tag) {
    Object.assign(this, { tagName: String(tag).toUpperCase(), children: [], parentNode: null, _text: '', _cls: '', attrs: {}, dataset: {}, listeners: {}, hidden: false, disabled: false, open: false, value: '', scrollTop: 0, scrollLeft: 0, complete: false, naturalWidth: 0 });
    this.style = { setProperty() {} };
  }
  get className() { return this._cls; } set className(v) { this._cls = v; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  set textContent(v) { this.children = []; this._text = String(v); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  append(...ns) { for (const n of ns) this.appendChild(typeof n === 'string' ? document.createTextNode(n) : n); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'open') this.open = true; if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  focus() {}
  showModal() { this.open = true; } close() { this.open = false; }
  contains(n) { for (let p = n; p; p = p.parentNode) if (p === this) return true; return false; }
  matches(sel) {
    if (sel.startsWith('.')) return this._cls.split(/\s+/).includes(sel.slice(1));
    const m = /^(button|a|input|section|li|ol|nav)?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(sel);
    if (!m) throw new Error('selector ' + sel);
    if (m[1] && this.tagName !== m[1].toUpperCase()) return false;
    if (m[1] && !m[2]) return true;
    if (!m[2]) return false;
    const camel = m[2].replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const val = m[2].startsWith('data-') ? this.dataset[camel] : this.attrs[m[2]];
    return val !== undefined && (m[3] === undefined || String(val) === m[3]);
  }
  closest(sel) { for (let p = this; p; p = p.parentNode) if (p instanceof Element && p.matches(sel)) return p; return null; }
  querySelectorAll(sel) { const out = []; const w = n => { for (const c of n.children) { if (c instanceof Element && c.matches(sel)) out.push(c); w(c); } }; w(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
class Element extends HTMLElement {}
const document = { elements: {}, createElement: t => new Element(t), createTextNode: t => { const e = new Element('#t'); e._text = t; return e; }, getElementById(id) { return this.elements[id] || null; } };
globalThis.Element = Element; globalThis.HTMLElement = HTMLElement; globalThis.document = document;
const location = { hash: '' }; globalThis.location = location;
globalThis.history = { replaceState(_a, _b, h) { location.hash = h; } };
const wl = {}; globalThis.window = { addEventListener(t, f) { (wl[t] ||= []).push(f); } };
const ids = ['payload','start-screen','story-screen','chart-screen','seat-chooser','start-title','story-title','story-chapters','breadcrumb','spot-title','history','decision-value','viewport','chart-img','chart-error','retry-btn','zoom-out','zoom-in','zoom-fit','zoom-level','legend','pager','prev-btn','next-btn','counter','next-cards','live'];
for (const id of ids) document.elements[id] = new Element('div');
document.getElementById('payload')._text = JSON.stringify(charts);
const $ = id => document.getElementById(id);
for (const id of ['seat-chooser','story-title','story-chapters','breadcrumb','next-cards']) $(id).parentNode = $(id === 'seat-chooser' ? 'start-screen' : id === 'breadcrumb' || id === 'next-cards' ? 'chart-screen' : 'story-screen');
$('chart-img').parentNode = $('viewport'); $('start-title').textContent = 'Where are you sitting?';
for (const seat of SEATS) { const b = new Element('button'); b.dataset.seatChoice = seat; b.textContent = seat; $('seat-chooser').appendChild(b); }
const click = el => { const ev = { type: 'click', target: el, preventDefault() {} }; for (let n = el; n; n = n.parentNode) for (const f of n.listeners.click || []) f(ev); };
const key = k => { const ev = { key: k, target: $('start-title'), ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; for (const f of wl.keydown || []) f(ev); };
const fire = t => { for (const f of wl[t] || []) f({}); };
const screen = () => !$('start-screen').hidden ? 'start' : !$('story-screen').hidden ? 'story' : 'chart';
const boot = hash => {
  $('story-chapters').children = []; $('breadcrumb').children = []; $('next-cards').children = [];
  location.hash = hash; wl.keydown = []; wl.hashchange = []; wl.popstate = [];
  for (const id of ids) $(id).listeners = {};
  new Function(src)();
};
const btns = root => root.querySelectorAll('button');
const group = s => spots.filter(x => x.status === 'ready' && x.family === s.family && x.hero === s.hero);
const cardsFor = s => s.family === 'open' ? spots.filter(c => c.family === '4bet' && c.hero === s.hero)
  : s.family === '4bet' ? spots.filter(c => c.family === '6bet' && c.hero === s.hero && c.rivals.join() === s.rivals.join())
  : s.family === '3bet' || s.family === 'bb-defend' ? spots.filter(c => c.family === '5bet' && c.hero === s.hero && c.rivals.join() === s.rivals.join()) : [];
const stepSize = (c, a) => ((c.history || []).find(x => x.action === a && !x.hero) || (c.history || []).find(x => x.action === a) || c).size;

// 1. Landing/fallback routes.
for (const h of ['', '#start', '#nope', '#5bet/BB/CO', '#story/XX']) {
  boot(h); assert.equal(screen(), 'start'); assert.equal(location.hash, '#start');
  assert.equal($('start-title').textContent, 'Where are you sitting?'); assert.equal($('live').textContent, 'Where are you sitting?');
}
// 2. Entry chapters for all six seats; no pending ids in entry.
const squeezeHeroes = ['CO', 'BTN', 'SB', 'BB'];
for (const seat of SEATS) {
  boot('#start');
  click($('seat-chooser').querySelector(`[data-seat-choice="${seat}"]`));
  assert.equal(screen(), 'story'); assert.equal(location.hash, `#story/${seat}`);
  assert.equal($('story-title').textContent, `You are in the ${seat}.`);
  const all = btns($('story-chapters'));
  const go = all.filter(b => b.dataset.goSpot).map(b => b.dataset.goSpot);
  assert.ok(go.every(id => ready.has(id)), `entry links must target ready spots (${seat})`);
  const open = go.filter(id => id.startsWith('open/'));
  assert.deepEqual(open, seat === 'BB' ? [] : [`open/${seat}`]);
  const earlier = SEATS.slice(0, SEATS.indexOf(seat));
  const openerTargets = all.filter(b => b.dataset.goSpot && (b.dataset.goSpot.startsWith('3bet/') || b.dataset.goSpot.startsWith('bb-defend/'))).map(b => b.dataset.goSpot);
  assert.deepEqual(openerTargets, earlier.map(o => seat === 'BB' ? `bb-defend/BB/${o}` : `3bet/${seat}/${o}`));
  for (const b of all.filter(b => b.dataset.squeezeOpener || b.dataset.squeezeCaller)) assert.ok(b.attrs['aria-pressed'] === 'true' || b.attrs['aria-pressed'] === 'false');
  const squeeze = all.filter(b => b.dataset.goSpot && b.dataset.goSpot.startsWith('squeeze/'));
  if (squeezeHeroes.includes(seat)) {
    assert.equal(squeeze.length, 1);
    const sp = spots.filter(x => x.family === 'squeeze' && x.hero === seat && x.status === 'ready');
    const openers = all.filter(b => b.dataset.squeezeOpener);
    assert.deepEqual(openers.map(b => b.dataset.squeezeOpener).sort(), [...new Set(sp.map(x => x.rivals[0]))].sort());
    const sel = openers.find(b => b.attrs['aria-pressed'] === 'true').dataset.squeezeOpener;
    const callers = all.filter(b => b.dataset.squeezeCaller).map(b => b.dataset.squeezeCaller).sort();
    assert.deepEqual(callers, [...new Set(sp.filter(x => x.rivals[0] === sel).map(x => x.rivals[1]))].sort());
    if (openers.length > 1) {
      click(openers.find(b => b.dataset.squeezeOpener !== sel));
      const sel2 = sel === openers[0].dataset.squeezeOpener ? openers[1].dataset.squeezeOpener : openers[0].dataset.squeezeOpener;
      assert.deepEqual(btns($('story-chapters')).filter(b => b.dataset.squeezeCaller).map(b => b.dataset.squeezeCaller).sort(), [...new Set(sp.filter(x => x.rivals[0] === sel2).map(x => x.rivals[1]))].sort());
    }
    const g = btns($('story-chapters')).find(b => b.dataset.goSpot && b.dataset.goSpot.startsWith('squeeze/'));
    click(g); assert.equal(screen(), 'chart'); assert.equal(location.hash, '#' + g.dataset.goSpot);
  } else assert.equal(squeeze.length, 0);
}
// 3. Every ready chart: breadcrumb, continuation cards, end notes, pager, zoom reset.
const notes = {
  '5bet': 'After your 5-bet, the next chart is your response to a 6-bet jam. That chart is not in this set yet.',
  '6bet': '6-bet jam is all-in. This is the end of the chart set.',
  'squeeze': "After your squeeze, the next chart faces the opener's 4-bet. That chart is not in this set yet.",
};
for (const s of spots.filter(x => x.status === 'ready')) {
  boot('#' + s.id); assert.equal(screen(), 'chart'); assert.equal(location.hash, '#' + s.id);
  assert.equal($('spot-title').textContent, s.title); assert.equal($('live').textContent, s.title);
  assert.equal($('decision-value').textContent, `${s.decision.label} ${s.decision.size}`);
  const hero = $('breadcrumb').querySelector('[data-go-story]');
  assert.equal(hero.dataset.goStory, s.hero); assert.equal(hero.textContent, `You: ${s.hero}`);
  const cur = $('breadcrumb').querySelector('[aria-current="step"]');
  assert.equal(cur.textContent, `Your decision: ${s.decision.label} ${s.decision.size}`);
  const links = $('breadcrumb').querySelectorAll('[data-go-spot]');
  const expectLinks = (s.history || []).filter(x => x.hero).map(x => x.action === 'opens' ? `open/${s.hero}` : x.action === '3-bets' ? (s.hero === 'BB' ? `bb-defend/BB/${s.rivals[0]}` : `3bet/${s.hero}/${s.rivals[0]}`) : `4bet/${s.hero}/${s.rivals[0]}`);
  assert.deepEqual(links.map(b => b.dataset.goSpot), expectLinks);
  links.forEach(b => assert.ok(ready.has(b.dataset.goSpot)));
  const cards = cardsFor(s), cb = btns($('next-cards'));
  assert.equal(cb.length, cards.length);
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i], b = cb[i], label = b.children.find(x => x.className === 'next-card-title').textContent;
    const r = c.rivals[0], exp = s.family === 'open' ? `If ${r} 3-bets ${stepSize(c, '3-bets')} → your 4-bet range` : s.family === '4bet' ? `If ${r} 5-bets ${stepSize(c, '5-bets')} → your 6-bet jam` : `If ${r} 4-bets ${stepSize(c, '4-bets')} → your 5-bet range`;
    assert.equal(label, exp);
    if (c.status === 'ready') assert.equal(b.dataset.goSpot, c.id); else { assert.equal(b.disabled, true); assert.ok(!b.dataset.goSpot); assert.equal(b.children.find(x => x.className === 'pending-tag').textContent, 'Pending screenshot'); }
  }
  if (!cards.length && notes[s.family]) assert.equal($('next-cards').children.find(x => x.className === 'end-note').textContent, notes[s.family]);
  const list = group(s), idx = list.findIndex(x => x.id === s.id);
  assert.equal($('counter').textContent, `${idx + 1} / ${list.length}`);
  assert.equal($('pager').hidden, list.length <= 1); assert.equal($('prev-btn').disabled, list.length <= 1); assert.equal($('next-btn').disabled, list.length <= 1);
  assert.equal($('viewport').dataset.zoom, 'fit');
}
// 4. Pager wrap, keys, zoom reset, pending card inert.
boot('#4bet/HJ/CO');
const g4 = spots.filter(x => x.status === 'ready' && x.family === '4bet' && x.hero === 'HJ');
click($('zoom-in')); assert.equal($('viewport').dataset.zoom, '2');
click($('next-btn')); assert.equal(location.hash, '#' + g4[1].id); assert.equal($('viewport').dataset.zoom, 'fit');
click($('prev-btn')); click($('prev-btn')); assert.equal(location.hash, '#' + g4[3].id);
key(']'); assert.equal(location.hash, '#' + g4[0].id); key('['); assert.equal(location.hash, '#' + g4[3].id);
key('ArrowRight'); assert.equal(location.hash, '#' + g4[0].id); key('ArrowLeft'); assert.equal(location.hash, '#' + g4[3].id);
boot('#bb-defend/BB/CO'); const p = btns($('next-cards'))[0]; assert.equal(p.disabled, true); click(p); assert.equal(location.hash, '#bb-defend/BB/CO');
// 5. hashchange/popstate sync and unknown fallback.
boot('#start'); location.hash = '#5bet/BTN/CO'; fire('hashchange'); assert.equal(screen(), 'chart'); assert.equal($('spot-title').textContent, byId.get('5bet/BTN/CO').title);
location.hash = '#story/HJ'; fire('popstate'); assert.equal(screen(), 'story'); assert.equal($('story-title').textContent, 'You are in the HJ.');
location.hash = '#nope'; fire('hashchange'); assert.equal(screen(), 'start'); assert.equal(location.hash, '#start');
console.log('story_nav_behavior: PASS');
