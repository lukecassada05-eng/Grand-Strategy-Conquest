// Browser entry: loads data, runs the loop, wires input and panels.
import { createState } from './engine/state.js';
import { initGame, tick, act, serialize, deserialize } from './engine/sim.js';
import { devOf, provsOf, atWarWith, warsOf, opinion, alive, mod } from './engine/core.js';
import { techCost, devCost, BUILDINGS, buildingCost, canBuild, forceLimit, regimentsOf, colonistsOf, coloniesActive, advisorPrice } from './engine/economy.js';
import { warScore, buildDemand, casusBelli, hasTruce } from './engine/diplomacy.js';
import { menOf, unitStats } from './engine/military.js';
import { treeOf, goalMet, goalChecks, rewardLines } from './engine/missions.js';
import { fmtDate } from './engine/util.js';
import { MapView } from './ui/map.js';
import { CONFIG } from './data/config.js';
import { describePopup, fxText } from './engine/preview.js';
import { IDEA_GROUPS, ideaCost, POLICIES, MAX_POLICIES } from './data/ideagroups.js';
import { nationalIdeasFor } from './data/ideas.js';
import { ideaSlots, ideasTaken, nationalUnlocked, policiesAvailable, ESTATES, mercCost } from './engine/statecraft.js';
import { HRE_REFORMS, hreMembers, emperorOf, hreNextReform } from './engine/realms.js';
import { decisionState } from './engine/decisions.js';
import { flagSVG } from './ui/flags.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (v, d = 0) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(d));
const SPEEDS = [0, 1, 3, 8, 20, 60]; // days per second
let S, world, map, speed = 0, tab = 'realm', selProv = null, selNation = null, pickTag = null, peaceSel = new Set();

async function boot() {
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('missing ' + src)); i.src = src; });
  const [w, img, terrain, relief, borders] = await Promise.all([fetch('data/world.json').then(r => r.json()), loadImg('data/provinces.png'), loadImg('data/terrain.jpg'), loadImg('data/relief.jpg'), fetch('data/borders.json').then(r => r.json())]);
  world = w;
  S = createState(world, {});
  map = new MapView($('#map'), { provinces: img, terrain, relief }, S, world, borders);
  map.view.z = Math.max(0.3, innerHeight * devicePixelRatio / world.height * 1.6); map.view.x = 1750; map.view.y = 230;
  $('#loading').remove();
  const featured = ['TUR', 'CAS', 'POR', 'FRA', 'ENG', 'HAB', 'MOS', 'BYZ', 'VEN', 'POL', 'BUR', 'MNG', 'TIM', 'VIJ', 'AZT'];
  $('#picks').innerHTML = featured.filter(t => S.nations[t]).map(t => `<button data-tag="${t}">${flagSVG(S.nations[t], 22)}${esc(S.nations[t].name)}</button>`).join('');
  $('#picks').onclick = e => { const b = e.target.closest('button'); if (b) choose(b.dataset.tag); };
  $('#startBtn').onclick = () => start(pickTag);
  $('#observe').onclick = () => start(null);
  $('#loadBtn').onclick = () => $('#loadFile').click();
  $('#loadFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; S = deserialize(await f.text()); map.setState(S); begin(); };
  window.gsg = { get S() { return S; }, get map() { return map; } }; // handy in the browser console
  input(); draggable($('.letter'), $('.letter .grip')); draggable($('#tree'), $('#tree .grip'));
  for (const w of ['ideas', 'estates', 'decisions', 'world']) { draggable($('#' + w), $(`#${w} .grip`)); $(`#${w} .x`).onclick = () => { $('#' + w).hidden = true; }; $(`#${w}Body`).onclick = onPanelClick; }
  $('#tree .x').onclick = () => { $('#tree').hidden = true; $('#mtip').hidden = true; treeTipId = null; };
  $('#treeBody').addEventListener('mousemove', e => { const md = e.target.closest('.medal'); if (md) showTreeTip(md.dataset.mid, e); else { $('#mtip').hidden = true; treeTipId = null; } });
  $('#treeBody').addEventListener('mouseleave', () => { $('#mtip').hidden = true; treeTipId = null; });
  $('#treeBody').addEventListener('click', e => { // clicking a conquest mission shows its target on the map
    const md = e.target.closest('.medal'); if (!md || e.target.closest('button')) return;
    const m = treeOf(S.nations[S.player]).find(x => x.id === md.dataset.mid); const a = m?.goal.own?.[0] || m?.goal.colonies?.area;
    const id = a && S.areas[a]?.[0]; if (id) { map.centerOn(id); selectProvince(id); }
  });
  $('#alerts').onclick = e => { const b = e.target.closest('[data-go]'); if (!b) return; const [kind, arg] = b.dataset.go.split(':'); if (kind === 'tab') { tab = arg; syncTabs(); } if (kind === 'tree') openTree(); if (kind === 'decisions') { $('#decisions').hidden = false; renderDecisions(true); } if (kind === 'world') { $('#world').hidden = false; renderWorld(true); } if (kind === 'goto') { map.centerOn(+arg); selectProvince(+arg); } };
  requestAnimationFrame(loop);
}
function choose(tag) {
  pickTag = tag; $('#startBtn').disabled = !tag;
  $('#startBtn').textContent = tag ? `Start as ${S.nations[tag].name}` : 'Start';
  for (const b of document.querySelectorAll('#picks button')) b.classList.toggle('on', b.dataset.tag === tag);
  map.sel = S.nations[tag]?.capital; map.repaintAll();
}
function start(tag) {
  S = createState(world, { player: tag, historyMode: $('#history').value, seed: (Math.random() * 1e9) | 0 });
  initGame(S); map.setState(S); begin();
  if (tag) { map.centerOn(S.nations[tag].capital); toast(`You rule ${S.nations[tag].name}. Press Space to unpause.`); }
}
function begin() {
  $('#start').remove(); for (const id of ['#top', '#side', '#modes']) $(id).hidden = false;
  map.sel = null; map.repaintAll(); setSpeed(0); render(true);
}

// ---------------- loop ----------------
let last = performance.now(), acc = 0, lastUi = 0;
function loop(t) {
  const dt = Math.min(0.25, (t - last) / 1000); last = t;
  if (S && S.day !== undefined && !$('#top').hidden) {
    if (speed && !S.popups.length) {
      acc += dt * SPEEDS[speed]; let n = 0;
      while (acc >= 1 && n < 6) { tick(S); acc -= 1; n++; if (S.popups.length) { acc = 0; break; } }
      if (S.dirty.size) { map.repaint([...S.dirty]); S.dirty.clear(); }
      if (S.date.d === 1) map.computeLabels();
      if (S.renamed) { S.renamed = 0; map.colors = {}; map.repaintAll(); }
    }
    if (S.popups.length && $('#modal').hidden) showPopup();
    if (t - lastUi > 300) { lastUi = t; render(); renderTree(); renderIdeas(); renderEstates(); renderDecisions(); renderWorld(); }
  }
  map.draw();
  requestAnimationFrame(loop);
}
function setSpeed(v) { speed = v; for (const b of document.querySelectorAll('.speed button')) b.classList.toggle('on', +b.dataset.speed === v); }

// ---------------- input ----------------
function input() {
  const c = $('#map'); let drag = null, moved = false;
  c.addEventListener('mousedown', e => { drag = [e.clientX, e.clientY]; moved = false; });
  c.addEventListener('mousemove', e => hover(e));
  c.addEventListener('mouseleave', () => { $('#tip').hidden = true; map.setHover(null); });
  addEventListener('mousemove', e => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; if (Math.abs(dx) + Math.abs(dy) > 3) { moved = true; c.classList.add('drag'); } if (moved) { map.pan(dx, dy); drag = [e.clientX, e.clientY]; } });
  addEventListener('mouseup', e => { c.classList.remove('drag'); if (drag && !moved && e.target === c && e.button === 0) click(e); drag = null; });
  c.addEventListener('contextmenu', e => { e.preventDefault(); if (map.armySel && S.player) { const id = map.provinceAt(e.clientX, e.clientY); const err = act.move(S, map.armySel, id); if (err) toast(err); } });
  c.addEventListener('wheel', e => { e.preventDefault(); map.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.18 : 1 / 1.18); }, { passive: false });
  addEventListener('resize', () => map.resize());
  addEventListener('keydown', e => {
    if (e.target.tagName === 'SELECT' || !$('#modal').hidden) return;
    if (e.code === 'Space') { e.preventDefault(); setSpeed(speed ? 0 : 2); }
    if (/^Digit[1-5]$/.test(e.code)) setSpeed(+e.code.slice(5));
    if (e.code === 'Escape') { selectProvince(null); map.armySel = null; }
  });
  $('.speed').onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.speed); };
  $('#modes').onclick = e => { const b = e.target.closest('button'); if (!b) return; map.mode = b.dataset.mode; for (const x of document.querySelectorAll('#modes button')) x.classList.toggle('on', x === b); map.repaintAll(); };
  $('.tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.tab; for (const x of document.querySelectorAll('.tabs button')) x.classList.toggle('on', x === b); render(true); };
  $('#tab').onclick = onPanelClick; $('#province').onclick = onPanelClick; $('#treeBody').onclick = onPanelClick;
}
let hoverT = 0;
function hover(e) {
  if (performance.now() - hoverT < 40) return; hoverT = performance.now();
  const tip = $('#tip'); const a = map.armyAt(e.clientX, e.clientY);
  let html = '';
  if (a != null && S.armies[a]) {
    const ar = S.armies[a], c = { inf: 0, cav: 0, art: 0 }; ar.regs.forEach(r => c[r.type]++);
    const owner = S.nations[ar.owner]?.name || 'Rebels';
    html = `<b>${esc(owner)} army</b><br>${Math.round(menOf(ar)).toLocaleString()} men: ${c.inf} infantry, ${c.cav} cavalry, ${c.art} artillery${ar.battle ? '<br>In battle' : ''}${ar.path.length ? `<br>Marching to ${esc(S.provinces[ar.path[ar.path.length - 1]].name)}` : ''}`;
  } else {
    const id = map.provinceAt(e.clientX, e.clientY), p = S.provinces[id];
    if (p && p.k !== 's' && !$('#top').hidden) map.setHover(id); else map.setHover(null);
    if (p && p.k === 'l') {
      const o = S.nations[p.own];
      html = `<b>${esc(p.name)}</b><br>${o ? esc(o.name) : 'Uncolonised'}${p.ctrl && p.ctrl !== p.own ? ` (occupied by ${esc(S.nations[p.ctrl]?.name || 'rebels')})` : ''}<br>Development ${devOf(p)} · ${p.t} · ${p.g.replace('_', ' ')}`;
      if (map.armySel && S.armies[map.armySel]?.owner === S.player) html += '<br><i>Right-click to march here</i>';
    } else if (p && p.k === 'w') html = `<b>${esc(p.name)}</b><br>Wasteland, impassable`;
    else if (p && p.k === 's') html = `<b>${esc(p.name)}</b>`;
  }
  if (!html) { tip.hidden = true; return; }
  tip.innerHTML = html; tip.hidden = false;
  tip.style.left = Math.min(innerWidth - 260, e.clientX + 16) + 'px'; tip.style.top = Math.min(innerHeight - 90, e.clientY + 16) + 'px';
}
function click(e) {
  const a = map.armyAt(e.clientX, e.clientY);
  if (a != null) { map.armySel = a; const ar = S.armies[a]; selectProvince(ar.loc); if (ar.owner === S.player) { tab = 'military'; syncTabs(); } return; }
  map.armySel = null;
  const id = map.provinceAt(e.clientX, e.clientY);
  const p = S.provinces[id];
  if ($('#top').hidden) { if (p?.own) choose(p.own); return; }
  if (!p || p.k === 's') { selectProvince(null); return; }
  selectProvince(id);
  if (p.own && p.own !== S.player) { selNation = p.own; if (tab === 'diplomacy') render(true); }
}
function syncTabs() { for (const x of document.querySelectorAll('.tabs button')) x.classList.toggle('on', x.dataset.tab === tab); render(true); }
function selectProvince(id) { const old = map.sel; map.sel = id; map.repaint([old, id].filter(x => x != null)); selProv = id; render(true); }

function onPanelClick(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const [cmd, ...args] = b.dataset.act.split(':'); let err = null;
  const num = x => (isNaN(+x) ? x : +x);
  const A = args.map(num);
  switch (cmd) {
    case 'close': selectProvince(null); return;
    case 'dev': err = act.develop(S, selProv, A[0]); break;
    case 'build': err = act.build(S, selProv, A[0]); break;
    case 'recruit': err = act.recruit(S, selProv, A[0], A[1] || 1); break;
    case 'colonize': err = act.colonize(S, selProv); break;
    case 'fabricate': err = act.fabricate(S, selProv); break;
    case 'tech': err = act.tech(S, A[0]); break;
    case 'stab': err = act.stability(S); break;
    case 'adv': { const n = S.nations[S.player]; n.adv = n.adv || { adm: 0, dip: 0, mil: 0 }; n.adv[A[0]] = Math.max(0, Math.min(3, n.adv[A[0]] + A[1])); break; }
    case 'nation': selNation = A[0]; tab = 'diplomacy'; syncTabs(); return;
    case 'goto': map.centerOn(A[0]); selectProvince(A[0]); return;
    case 'army': map.armySel = A[0]; map.centerOn(S.armies[A[0]].loc); break;
    case 'split': err = act.split(S, A[0]); break;
    case 'merge': err = act.mergeHere(S, A[0]); break;
    case 'disband': err = act.disband(S, A[0]); map.armySel = null; break;
    case 'war': if (confirm(`Declare war on ${S.nations[A[0]].name}?`)) err = act.declareWar(S, A[0]); break;
    case 'ally': err = act.ally(S, A[0]); break;
    case 'rival': err = act.rival(S, A[0]); break;
    case 'mission': err = act.completeMission(S, A[0]); break;
    case 'annex': if (confirm(`Annex ${S.nations[A[0]].name}?`)) err = act.annex ? act.annex(S, A[0]) : 'Not available'; break;
    case 'tree': openTree(); return;
    case 'ideasWin': $('#ideas').hidden = false; renderIdeas(true); return;
    case 'estatesWin': $('#estates').hidden = false; renderEstates(true); return;
    case 'pickGroup': err = act.pickGroup(S, A[0]); break;
    case 'decisionsWin': $('#decisions').hidden = false; renderDecisions(true); return;
    case 'worldWin': $('#world').hidden = false; renderWorld(true); return;
    case 'decision': if (confirm('Take this decision?')) err = act.decision(S, A[0]); break;
    case 'reform': err = act.reform(S); break;
    case 'curia': err = act.curia(S); break;
    case 'excommunicate': if (confirm(`Excommunicate ${S.nations[A[0]].name}?`)) err = act.excommunicate(S, A[0]); break;
    case 'gift': err = act.gift(S, A[0]); break;
    case 'insult': err = act.insult(S, A[0]); break;
    case 'supportRebels': err = act.supportRebels(S, A[0]); break;
    case 'breakMarriage': err = act.breakMarriage(S, A[0]); break;
    case 'vassalize': err = act.vassalize(S, A[0]); break;
    case 'buyIdea': err = act.buyIdea(S, A[0]); break;
    case 'policy': err = act.togglePolicy(S, A[0]); break;
    case 'grant': err = act.grant(S, A[0], A[1]); break;
    case 'revoke': err = act.revoke(S, A[0], A[1]); break;
    case 'support': err = act.support(S, A[0]); break;
    case 'improve': err = act.improve(S, A[0]); break;
    case 'marry': err = act.marry(S, A[0]); break;
    case 'guarantee': err = act.guarantee(S, A[0]); break;
    case 'access': err = act.access(S, A[0]); break;
    case 'general': err = act.general(S, A[0]); break;
    case 'mercs': err = act.mercs(S, selProv, A[0]); break;
    case 'missionary': err = act.missionary(S, selProv); break;
    case 'peaceSel': peaceSel.has(A[0]) ? peaceSel.delete(A[0]) : peaceSel.add(A[0]); break;
    case 'peace': err = act.peaceDemand(S, A[0], [...peaceSel]); peaceSel.clear(); break;
    case 'white': err = act.whitePeace(S, A[0]); break;
    case 'save': { const blob = new Blob([serialize(S)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `realms1444-${S.date.y}.json`; a.click(); break; }
  }
  if (err) toast(err);
  if (S.dirty.size) { map.repaint([...S.dirty]); S.dirty.clear(); map.computeLabels(); }
  render(true); renderTree(); renderIdeas(true); renderEstates(true); renderDecisions(true); renderWorld(true);
}

// ---------------- popups ----------------
function showPopup() {
  const p = S.popups[0]; $('#modal').hidden = false;
  $('#mTitle').textContent = p.title; $('#mText').textContent = p.text;
  const opts = p.type === 'event' ? p.options : p.type === 'peace' ? (p.offer ? ['Accept their surrender', 'Fight on'] : ['Accept these terms', 'Refuse']) : p.type === 'call' ? ['Honour the alliance', 'Refuse'] : ['Continue'];
  const fx = describePopup(S, p);
  $('#mOpts').innerHTML = opts.map((o, i) => `<button data-i="${i}"><span>${esc(o)}</span>${(fx[i] || []).length ? `<ul>${fx[i].map(l => `<li class="${l.good === true ? 'good' : l.good === false ? 'bad' : ''}">${esc(l.text)}</li>`).join('')}</ul>` : ''}</button>`).join('');
  $('#mOpts').onclick = e => { const b = e.target.closest('button'); if (!b) return; act.answerPopup(S, p, +b.dataset.i); S.popups.shift(); $('#modal').hidden = true; if (S.dirty.size) { map.repaint([...S.dirty]); S.dirty.clear(); map.computeLabels(); } render(true); };
  $('#mOpts button').focus();
}
// drag any window by its title bar
function draggable(win, handle) {
  let start = null;
  handle.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const r = win.getBoundingClientRect(); start = [e.clientX - r.left, e.clientY - r.top]; handle.setPointerCapture(e.pointerId); win.classList.add('moving'); });
  handle.addEventListener('pointermove', e => { if (!start) return; win.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - start[0])) + 'px'; win.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - start[1])) + 'px'; win.style.transform = 'none'; });
  handle.addEventListener('pointerup', () => { start = null; win.classList.remove('moving'); });
}
function toast(msg) { const d = document.createElement('div'); d.textContent = msg; $('#toast').append(d); setTimeout(() => d.remove(), 3200); }

// ---------------- panels ----------------
let lastLog = 0;
function render(force) {
  if (!S || $('#top').hidden) return;
  $('#date').textContent = fmtDate(S.date);
  const me = S.nations[S.player];
  if (me) {
    $('#swatch').innerHTML = flagSVG(me, 30); $('#swatch').style.background = 'none'; $('#realmName').textContent = me.alive ? me.name : `${me.name} (fallen)`;
    const i = me.income || {}; const r = regimentsOf(S, me.tag);
    const st = [['Treasury', `${fmt(me.treasury)} <small>${i.net >= 0 ? '+' : ''}${(i.net || 0).toFixed(1)}</small>`, me.treasury < 0], ['Manpower', `${fmt(me.manpower / 1000, 1)}k`], ['Army', `${r.inf + r.cav + r.art}/${forceLimit(S, me)}`], ['Stability', me.stab, me.stab < 0], ['Prestige', Math.round(me.prestige)], ['Admin', Math.floor(me.pts.adm)], ['Diplo', Math.floor(me.pts.dip)], ['Military', Math.floor(me.pts.mil)], ['Rank', me.rank ? `#${me.rank}${me.rank <= 8 ? ' Great Power' : ''}` : '-']];
    $('#stats').innerHTML = st.map(([k, v, neg]) => `<div class="stat"><small>${k}</small><b class="${neg ? 'neg' : ''}">${v}</b></div>`).join('');
  } else { $('#realmName').textContent = 'Observer'; $('#stats').innerHTML = `<div class="stat"><small>Great Powers</small><b>${S.gp.map(t => esc(S.nations[t].name)).join(', ')}</b></div>`; }
  renderAlerts(me);
  // log toasts for the player
  for (; lastLog < S.log.length; lastLog++) { const l = S.log[lastLog]; if (l.tag === S.player && speed) toast(l.text); }
  if (!force && tab === 'log' && speed === 0) return;
  renderProvince(); renderTab();
}

function renderAlerts(me) {
  if (!me || !me.alive) { $('#alerts').innerHTML = ''; return; }
  const out = [];
  const ready = treeOf(me).filter(m => me.mOpen.includes(m.id) && goalMet(S, me, m));
  if (ready.length) out.push(['good', `Mission ready: ${ready[0].title}${ready.length > 1 ? ` (+${ready.length - 1})` : ''}`, 'tree:']);
  const dec = decisionState(S, me).filter(x => x.ok); if (dec.length) out.push(['good', `Decision available: ${dec[0].d.name}`, 'decisions:']);
  if (me.emperor && S.hre && S.hre.ia >= 50 && hreNextReform(S)) out.push(['good', `Imperial reform ready: ${hreNextReform(S).name}`, 'world:']);
  const techs = ['adm', 'dip', 'mil'].filter(c => me.pts[c] >= techCost(S, me, c));
  if (techs.length) out.push(['good', `Can research ${techs.map(c => ({ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c])).join(', ')} technology`, 'tab:realm']);
  if (colonistsOf(S, me) - coloniesActive(S, me.tag) > 0) out.push(['', 'Idle colonist: click an uncolonised province next to your coast', 'tab:realm']);
  if ((me.income?.net || 0) < 0) out.push(['bad', `Losing ${Math.abs(me.income.net).toFixed(1)} ducats a month`, 'tab:realm']);
  if (me.loans.length) out.push(['bad', `${me.loans.length} loan${me.loans.length > 1 ? 's' : ''} outstanding`, 'tab:realm']);
  if (me.stab < 0) out.push(['bad', `Stability ${me.stab}: unrest is rising`, 'tab:realm']);
  if (me.pts.adm >= 990 || me.pts.dip >= 990 || me.pts.mil >= 990) out.push(['', 'Monarch power is capped: spend it on development or technology', 'tab:realm']);
  const r = regimentsOf(S, me.tag), fl = forceLimit(S, me);
  if (r.inf + r.cav + r.art < fl * 0.5) out.push(['', `Army is at ${r.inf + r.cav + r.art}/${fl} of force limit`, 'tab:military']);
  const restless = provsOf(S, me.tag).map(id => S.provinces[id]).filter(p => p.unrest >= 5).sort((a, b) => b.unrest - a.unrest);
  if (restless.length) out.push(['bad', `Rebels may rise in ${restless[0].name}${restless.length > 1 ? ` and ${restless.length - 1} more` : ''}`, 'goto:' + restless[0].id]);
  for (const w of warsOf(S, me.tag)) { const side = w.att.includes(me.tag) ? 1 : -1, ws = warScore(S, w) * side; out.push([ws >= 0 ? 'war good' : 'war bad', `${w.name}: warscore ${ws.toFixed(0)}%`, 'tab:diplomacy']); }
  const html = out.map(([c, t, go]) => `<button class="${c}" data-go="${go}">${esc(t)}</button>`).join('');
  if ($('#alerts').innerHTML !== html) $('#alerts').innerHTML = html;
}

// ---------------- mission tree window (five columns of medallions, classic layout) ----------------
const ICONS = {
  sword: '<path d="M14 3h3v3l-9 9 2 2-2 2-2-2-3 3-2-2 3-3-2-2 2-2 2 2z"/>',
  ship: '<path d="M11 2v9H6l5-9zm1 2 6 7h-6zM3 13h18l-3 5H6z"/>',
  coins: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7c0 1.7-2.7 3-6 3S3 8.7 3 7zm6 9c-3.3 0-6-1.3-6-3v4c0 1.7 2.7 3 6 3 1 0 2-.1 2.8-.4A6 6 0 0 1 11 16zm6-4a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/>',
  crown: '<path d="M3 7l4 4 5-7 5 7 4-4-2 11H5zM5 19h14v2H5z"/>',
  scroll: '<path d="M6 3h11a3 3 0 0 1 0 6h-1v9a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3h11V6a3 3 0 0 0-1-3H6zm2 6h5v2H8zm0 4h5v2H8z"/>',
  shield: '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/>',
  castle: '<path d="M3 21V9h2V6h2v3h2V6h2v3h2V6h2v3h2V6h2v3h2v12h-7v-5a2 2 0 0 0-4 0v5z"/>',
};
function iconFor(g) {
  if (g.colonies) return 'ship';
  if (g.own || g.gone) return 'sword';
  if (g.allied || g.subjects) return 'scroll';
  if (g.army || g.artillery || g.armyTradition || g.tech?.mil) return 'shield';
  if (g.income || g.treasury || g.noLoans || g.buildings) return 'coins';
  if (g.capitalDev || g.dev || g.provinces) return 'castle';
  return 'crown';
}
let treeTipId = null;
function openTree() { $('#tree').hidden = false; renderTree(true); }
function renderTree(force) {
  const me = S.nations[S.player]; if (!me || $('#tree').hidden) return;
  const tree = treeOf(me), byId = Object.fromEntries(tree.map(m => [m.id, m])), row = {};
  const r = m => row[m.id] ??= m.req.length ? 1 + Math.max(...m.req.map(x => r(byId[x]))) : 0;
  tree.forEach(r);
  // stack missions that share a column and row
  const used = {}; for (const m of [...tree].sort((a, b) => row[a.id] - row[b.id])) { let y = row[m.id]; while (used[m.col + ':' + y]) y++; used[m.col + ':' + y] = 1; row[m.id] = y; }
  const CW = 180, RH = 132, rows = Math.max(...Object.values(row)) + 1;
  const pos = m => [m.col * CW + CW / 2, row[m.id] * RH + 14];
  let lines = '', cards = '';
  const done = id => me.mDone.includes(id);
  for (const m of tree) for (const q of m.req) { const a = byId[q]; if (!a) continue; const [x1, y1] = pos(a), [x2, y2] = pos(m); const my = (y1 + 76 + y2) / 2;
    lines += `<path class="${done(q) ? 'lit' : ''}" d="M${x1} ${y1 + 76} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}"/>`; }
  let nDone = 0;
  for (const m of tree) {
    const isDone = done(m.id), open = me.mOpen.includes(m.id), ready = open && goalMet(S, me, m);
    if (isDone) nDone++;
    const st = isDone ? 'done' : ready ? 'ready' : open ? 'open' : 'locked';
    const [x, y] = pos(m);
    cards += `<div class="medal ${st}" style="left:${x - 34}px;top:${y}px" data-mid="${m.id}" tabindex="0">
      <div class="frame"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[iconFor(m.goal)]}</svg>${isDone ? '<i class="tick">✓</i>' : ''}</div>
      <span class="mt">${esc(m.title)}</span>${ready ? `<button class="primary" data-act="mission:${m.id}">Complete</button>` : ''}</div>`;
  }
  const cols = 5;
  const tb = `<div class="canvas" style="width:${cols * CW}px;height:${rows * RH + 20}px"><svg class="links" width="${cols * CW}" height="${rows * RH + 20}">${lines}</svg>${cards}</div>`;
  if ($('#treeBody')._h !== tb) { $('#treeBody')._h = tb; $('#treeBody').innerHTML = tb; }
  $('#treeTitle').innerHTML = `<span class="shield" style="background:${me.color}"></span>Missions of ${esc(me.name)} <small>${nDone} of ${tree.length} completed</small>`;
  if (treeTipId) showTreeTip(treeTipId);
}
function showTreeTip(id, ev) {
  const me = S.nations[S.player], m = treeOf(me).find(x => x.id === id); if (!m) return;
  treeTipId = id; const tip = $('#mtip');
  const isDone = me.mDone.includes(id), open = me.mOpen.includes(id);
  const reqs = m.req.map(q => treeOf(me).find(x => x.id === q)).filter(Boolean);
  let h = `<b>${esc(m.title)}</b><p class="d">${esc(m.desc)}</p>`;
  if (!isDone && !open) { const why = []; if (reqs.some(q => !me.mDone.includes(q.id))) why.push(`Complete first: ${reqs.filter(q => !me.mDone.includes(q.id)).map(q => esc(q.title)).join(', ')}`); if (S.date.y < m.year) why.push(`Available from ${m.year}`); h += `<p class="lock">${why.join('<br>')}</p>`; }
  h += `<h5>Requirements</h5><ul>${goalChecks(S, me, m).map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${esc(c.text)}</li>`).join('')}</ul>`;
  h += `<h5>Rewards</h5><ul>${rewardLines(m.reward).map(t => `<li class="rw">${esc(t)}</li>`).join('')}</ul>`;
  if (isDone) h += '<p class="ok">Completed</p>';
  tip.innerHTML = h; tip.hidden = false;
  if (ev) { const x = Math.min(innerWidth - 340, ev.clientX + 18), y = Math.min(innerHeight - tip.offsetHeight - 10, ev.clientY + 12); tip.style.left = x + 'px'; tip.style.top = Math.max(8, y) + 'px'; }
}
function describeReward(r) { return rewardLines(r).join(', '); }

function renderProvince() {
  const el = $('#province'); const p = S.provinces[selProv];
  if (!p || p.k === 's') { el.hidden = true; return; }
  el.hidden = false;
  const own = S.nations[p.own], mine = p.own === S.player, me = S.nations[S.player];
  let h = `<button class="x" data-act="close" aria-label="Close">×</button><h3>${esc(p.name)}</h3>`;
  if (p.k === 'w') { el.innerHTML = h + `<div class="sub">Wasteland. Impassable.</div>`; return; }
  h += `<div class="sub">${own ? `<a data-act="nation:${p.own}" style="cursor:pointer;color:${own.color}">${esc(own.name)}</a>` : `Uncolonised${p.nat ? `, ${p.nat.toLocaleString()} natives` : ''}`}${p.ctrl && p.ctrl !== p.own ? `, occupied by ${esc(S.nations[p.ctrl]?.name || 'rebels')}` : ''}</div>`;
  h += row('Development', `${p.d[0]} / ${p.d[1]} / ${p.d[2]} (${devOf(p)})`) + row('Terrain', p.t) + row('Trade good', `${p.g.replace('_', ' ')} (${(S.prices[p.g] || 0).toFixed(1)})`) + row('Trade node', S.nodes[p.node].id.replace('_', ' ')) + row('Religion', p.r) + row('Fort', p.fort + (p.bld.fort ? 1 : 0));
  if (p.unrest > 0 && own) h += row('Unrest', p.unrest.toFixed(1));
  if (p.cores.length) h += row('Cores', p.cores.map(t => S.nations[t]?.name || t).join(', '));
  if (p.claims.length) h += row('Claims', p.claims.map(t => S.nations[t]?.name || t).join(', '));
  if (p.coreProgress) h += row('Coring', `${Math.round(p.coreProgress.months / 36 * 100)}%`);
  if (p.colony) h += row('Colony', `${Math.round(p.colony.settlers)} / 1000 settlers`);
  if (p.siege) h += row('Siege', `${S.nations[p.siege.by]?.name || 'Rebels'}, ${p.siege.days} days`);
  if (mine) {
    const c = devCost(p);
    h += `<div class="section"><h4>Develop (${c} points)</h4><div class="btns"><button data-act="dev:0" title="Spend ${c} Administrative power: +1 tax development (+${CONFIG.economy.taxPerDev} ducats a year)">Tax</button><button data-act="dev:1" title="Spend ${c} Diplomatic power: +1 production development (more goods, more trade value)">Production</button><button data-act="dev:2" title="Spend ${c} Military power: +1 manpower development (+${CONFIG.economy.manpowerPerDev} max manpower)">Manpower</button></div></div>`;
    h += `<div class="section"><h4>Build</h4><div class="btns">${Object.entries(BUILDINGS).map(([k, b]) => p.bld[k] ? `<button disabled title="${b.fx}">${b.name} ✓</button>` : canBuild(me, p, k) ? `<button data-act="build:${k}" title="${b.fx}">${b.name} (${buildingCost(k)})</button>` : '').join('')}</div></div>`;
    const cm = CONFIG.military.cost;
    h += `<div class="section"><h4>Recruit</h4><div class="btns"><button data-act="recruit:inf">Infantry (${cm.inf})</button><button data-act="recruit:inf:5">5 Infantry</button><button data-act="recruit:cav">Cavalry (${cm.cav})</button>${me.tech.mil >= 7 ? `<button data-act="recruit:art">Artillery (${cm.art})</button>` : ''}<button data-act="mercs:4" title="Hire 4 mercenary regiments at once. They use no manpower, but cost more upkeep and reinforce with ducats.">Hire 4 mercenaries (${mercCost(me, 4)})</button></div></div>`;
    if (p.r !== me.rel) h += `<div class="btns"><button data-act="missionary" title="Convert this province to ${me.rel}. Costs 1 ducat a month; slower in developed provinces.">${me.missionary?.prov === selProv ? `Converting… ${Math.round(me.missionary.progress * 100)}%` : 'Send missionary'}</button></div>`;
  } else if (me && p.own && !p.claims.includes(S.player) && p.adj.some(j => S.provinces[j].own === S.player)) {
    h += `<div class="btns"><button data-act="fabricate">Fabricate claim (50 Diplo)</button></div>`;
  } else if (me && !p.own) {
    h += `<div class="btns"><button data-act="colonize" ${colonistsOf(S, me) - coloniesActive(S, me.tag) > 0 ? '' : 'disabled title="No free colonist"'}>Send colonist</button></div>`;
  }
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
}
const row = (k, v) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;

function renderTab() {
  const el = $('#tab'), me = S.nations[S.player];
  let h = '';
  if (tab === 'realm') {
    if (!me) { el.innerHTML = '<p class="note">Observer mode: the whole world is AI-controlled. Use the Ledger and Log tabs to follow history.</p>'; return; }
    const i = me.income || {};
    h += `<h3>${esc(me.name)}</h3><div class="note">${esc(me.ruler.name)} (${me.ruler.adm}/${me.ruler.dip}/${me.ruler.mil}), age ${me.ruler.age}. ${me.gov[0].toUpperCase() + me.gov.slice(1)}, ${me.rel}, ${me.techGroup.replace('_', ' ')} tech.</div>`;
    h += `<div class="section"><h4>Monthly income</h4>${row('Taxes', (i.tax || 0).toFixed(2))}${row('Production', (i.prod || 0).toFixed(2))}${row('Trade', (i.trade || 0).toFixed(2))}${row('Crown estates', (i.court || 0).toFixed(2))}${row('Army upkeep', '−' + (i.army || 0).toFixed(2))}${row('Forts', '−' + (i.forts || 0).toFixed(2))}${row('Advisors', '−' + (i.advisors || 0).toFixed(2))}${i.interest ? row('Interest', '−' + i.interest.toFixed(2)) : ''}${row('<b>Balance</b>', `<b>${(i.net || 0).toFixed(2)}</b>`)}${me.loans.length ? row('Loans', me.loans.length) : ''}${me.inflation > 0.001 ? row('Inflation', (me.inflation * 100).toFixed(1) + '%') : ''}</div>`;
    h += `<div class="section"><div class="btns"><button class="primary" data-act="ideasWin">Ideas and policies (${ideasTaken(me)} ideas, ${me.ideas.groups.length}/${ideaSlots(me)} groups)</button><button data-act="estatesWin">Estates</button><button data-act="decisionsWin">Decisions${decisionState(S, me).some(x => x.ok) ? ' ●' : ''}</button><button data-act="worldWin">Empire, Church and Mandate</button></div></div>`;
    h += `<div class="section"><h4>Technology</h4>${['adm', 'dip', 'mil'].map(c => `<div class="row"><span>${{ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c]} ${me.tech[c]}</span><button data-act="tech:${c}">Research (${techCost(S, me, c)})</button></div>`).join('')}<div class="note">Institutions embraced: ${S.institutions.length ? S.institutions.map(x => (me.inst.includes(x) ? '✓ ' : '✗ ') + x.replace('_', ' ')).join(', ') : 'none yet'}</div></div>`;
    h += `<div class="section"><h4>Advisors</h4>${['adm', 'dip', 'mil'].map(c => `<div class="row"><span>${c.toUpperCase()} advisor, level ${me.adv?.[c] || 0}</span><span><button data-act="adv:${c}:-1">−</button> <button data-act="adv:${c}:1">+</button></span></div>`).join('')}<div class="note">Each level adds 1 point a month. Level 3 costs ${advisorPrice(S, 3).toFixed(1)} ducats a month.</div></div>`;
    h += `<div class="section"><h4>Stability ${me.stab}</h4><button data-act="stab">Raise stability (${Math.round((100 + 20 * Math.max(0, me.stab)) * (1 + mod(me, 'stabCost')))} Admin)</button></div>`;
    h += `<div class="section"><h4>Modifiers</h4>${me.mods.map(m => `<div class="row"><span>${esc(m.name)}</span><span class="note">${Object.entries(m.fx).filter(([, v]) => v).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${Math.abs(v) < 1 ? Math.round(v * 100) + '%' : v}`).join(', ')}</span></div>`).join('') || '<span class="note">None</span>'}</div>`;
    h += `<div class="section"><button data-act="save">Download save</button></div>`;
  }
  if (tab === 'diplomacy') {
    const t = selNation && S.nations[selNation]?.alive ? selNation : null;
    if (!t) {
      h += '<p class="note">Click a nation on the map to see diplomatic options.</p>';
      if (me) {
        const line = (label, tags) => `<div class="section"><h4>${label}</h4>${tags.length ? tags.map(x => S.nations[x]).filter(x => x?.alive).map(x => `<div class="row click" data-act="nation:${x.tag}"><span>${flagSVG(x, 18)} ${esc(x.name)}</span><span class="note">opinion ${Math.round(opinion(S, x.tag, me.tag))}</span></div>`).join('') : '<span class="note">None.</span>'}</div>`;
        h += line('Allies', me.allies) + line('Rivals', me.rivals) + line('Subjects', alive(S).filter(x => x.subjectOf === me.tag).map(x => x.tag)) + line('Royal marriages', me.marriages || []) + line('Guaranteed', me.guarantees || []);
        const rivalsOfUs = alive(S).filter(x => x.rivals.includes(me.tag)).map(x => x.tag); h += line('Nations that rival us', rivalsOfUs);
        h += `<div class="section"><h4>Power projection</h4>${Math.round(me.powerProjection || 0)} <span class="note">(from rivals; at 25 and above it grants prestige and morale)</span></div>`;
      }
    }
    else {
      const n = S.nations[t];
      h += `<h3>${flagSVG(n, 30)} ${esc(n.name)}</h3><div class="note">${esc(n.ruler.name)} · rank #${n.rank || '-'} · ${n.nprov} provinces · ${n.dev} development · ${n.rel}</div>`;
      h += row('Opinion of us', me ? opinion(S, t, S.player) : '-') + row('Military tech', n.tech.mil) + row('Allies', n.allies.map(a => S.nations[a]?.name).join(', ') || 'none') + row('Rivals', n.rivals.map(a => S.nations[a]?.name).join(', ') || 'none') + (n.subjectOf ? row('Subject of', S.nations[n.subjectOf].name) : '') + (me?.ae?.[t] ? '' : '') + (n.ae[S.player] ? row('Aggressive expansion vs us', n.ae[S.player].toFixed(0)) : '');
      if (me && t !== S.player) {
        const atWar = atWarWith(S, S.player, t), cb = casusBelli(S, S.player, t);
        h += `<div class="btns">${atWar ? '' : `<button class="danger" data-act="war:${t}">${hasTruce(S, S.player, t) ? 'Truce in effect' : `Declare war${cb ? ` (${cb.replace('_', ' ')})` : ' (no casus belli: −2 stability)'}`}</button>`}<button data-act="ally:${t}">${me.allies.includes(t) ? 'Break alliance' : 'Propose alliance'}</button><button data-act="rival:${t}">${me.rivals.includes(t) ? 'Remove rival' : 'Declare rival'}</button></div>`;
        h += `<div class="btns"><button data-act="improve:${t}" title="Spend 30 Diplomatic power: their opinion of us +12 (up to +50)">Improve relations</button><button data-act="marry:${t}" title="Opinion +25 both ways and a better chance of alliances. Needs related faiths and two monarchies.">${me.marriages?.includes(t) ? 'Royal marriage ✓' : 'Royal marriage'}</button><button data-act="guarantee:${t}" title="We join any war in which they are attacked. Their opinion of us rises.">${me.guarantees?.includes(t) ? 'Cancel guarantee' : 'Guarantee independence'}</button><button data-act="access:${t}" title="Lets our armies move through their land">${me.access?.includes(t) ? 'Military access ✓' : 'Ask for military access'}</button><button data-act="gift:${t}" title="Spend ducats: their opinion of us +25">Send gift</button><button data-act="insult:${t}" title="Their opinion of us −50 for 5 years. We gain prestige (more if they are our rival).">Insult</button><button data-act="supportRebels:${t}" title="2 ducats a month: unrest +2 in their realm">${me.supporting?.[t] ? 'Stop funding rebels' : 'Support rebels'}</button>${me.marriages?.includes(t) ? `<button data-act="breakMarriage:${t}">Break marriage</button>` : ''}${!n.subjectOf ? `<button data-act="vassalize:${t}" title="Needs their opinion ≥ 90, 100 DIP, and them much smaller than us">Offer vassalage</button>` : ''}${S.papacy?.controller === S.player && n.rel === 'catholic' ? `<button class="danger" data-act="excommunicate:${t}" title="Needs 100 papal influence">Excommunicate</button>` : ''}${n.subjectOf === S.player ? `<button data-act="annex:${t}" title="Spend ${Math.round(n.dev * 6)} Diplomatic power to take all their provinces peacefully (after 10 years as our subject)">Annex</button>` : ''}</div>`;
      }
    }
    if (me) {
      const wars = warsOf(S, S.player);
      h += `<div class="section"><h4>Wars</h4>${wars.length ? '' : '<span class="note">At peace.</span>'}`;
      for (const w of wars) {
        const side = w.att.includes(S.player) ? 'att' : 'def', ws = warScore(S, w) * (side === 'att' ? 1 : -1), leader = (side === 'att' ? w.att[0] : w.def[0]) === S.player;
        h += `<div class="mission"><b>${esc(w.name)}</b><p>Us: ${(side === 'att' ? w.att : w.def).map(x => S.nations[x]?.name).join(', ')}<br>Them: ${(side === 'att' ? w.def : w.att).map(x => S.nations[x]?.name).join(', ')}</p>${row('Warscore', `<b style="color:${ws >= 0 ? 'var(--ok)' : 'var(--war)'}">${ws.toFixed(0)}%</b>`)}`;
        if (leader) {
          const dm = buildDemand(S, w, side, 100);
          const cost = dm.provinces.filter(c => peaceSel.has(c.id)).reduce((s, c) => s + c.cost, 0);
          h += `<p>Pick provinces to demand (cost ${cost}%):</p><div class="btns">${dm.provinces.slice(0, 24).map(c => `<button class="${peaceSel.has(c.id) ? 'on' : ''}" data-act="peaceSel:${c.id}">${esc(S.provinces[c.id].name)} ${c.cost}%</button>`).join('')}</div><div class="btns"><button class="primary" data-act="peace:${w.id}">Send peace offer</button><button data-act="white:${w.id}">Offer white peace</button></div>`;
        } else h += '<p class="note">Only the war leader can negotiate peace.</p>';
        h += '</div>';
      }
      h += '</div>';
    }
  }
  if (tab === 'military') {
    if (!me) { el.innerHTML = '<p class="note">Observer mode.</p>'; return; }
    const st = unitStats(me), r = regimentsOf(S, me.tag);
    h += `<h3>Army</h3>${row('Regiments', `${r.inf} infantry, ${r.cav} cavalry, ${r.art} artillery`)}${row('Force limit', forceLimit(S, me))}${row('Morale', st.morale.toFixed(2))}${row('Discipline', Math.round(st.discipline * 100) + '%')}${row('Combat width', st.width)}${row('Army tradition', Math.round(me.armyTradition))}`;
    h += `<p class="note">Select an army, then right-click a province to move. Armies of coastal realms can cross the sea.</p>`;
    for (const a of Object.values(S.armies).filter(a => a.owner === S.player)) {
      const sel = map.armySel === a.id, c = { inf: 0, cav: 0, art: 0 }; a.regs.forEach(x => c[x.type]++);
      h += `<div class="mission ${sel ? 'open' : ''}"><b style="cursor:pointer" data-act="army:${a.id}">${Math.round(menOf(a) / 100) / 10}k at ${esc(S.provinces[a.loc].name)}</b><p>${c.inf} inf, ${c.cav} cav, ${c.art} art${a.path.length ? `, marching to ${esc(S.provinces[a.path[a.path.length - 1]].name)}` : ''}${a.battle ? ', in battle' : ''}${a.general ? `. General ${esc(a.general.name)} (fire ${a.general.fire}, shock ${a.general.shock}, manoeuvre ${a.general.man}, siege ${a.general.siege})` : ''}${a.regs.some(r => r.merc) ? `, ${a.regs.filter(r => r.merc).length} mercenary` : ''}</p>${sel ? `<div class="btns"><button data-act="split:${a.id}">Split</button><button data-act="merge:${a.id}">Merge armies here</button>${a.general ? '' : `<button data-act="general:${a.id}" title="Spend 50 Military power on a general. Skill depends on army tradition.">Recruit general</button>`}<button class="danger" data-act="disband:${a.id}">Disband</button></div>` : ''}</div>`;
    }
  }
  if (tab === 'missions') {
    if (!me) { el.innerHTML = '<p class="note">Observer mode.</p>'; return; }
    h += `<h3>Missions</h3><div class="btns"><button class="primary" data-act="tree">Open the mission tree</button></div>`;
    for (const m of treeOf(me)) {
      const done = me.mDone.includes(m.id), open = me.mOpen.includes(m.id), ready = open && goalMet(S, me, m);
      const locked = !done && !open ? (S.date.y < m.year ? `Opens in ${m.year}` : `Requires ${m.req.map(r => treeOf(me).find(x => x.id === r)?.title).join(', ')}`) : '';
      h += `<div class="mission ${done ? 'done' : open ? 'open' : ''}"><b>${esc(m.title)}</b><p>${esc(m.desc)}</p><p>${describeGoal(m.goal)}${locked ? ` · ${locked}` : ''}</p>${ready ? `<button class="primary" data-act="mission:${m.id}">Complete</button>` : done ? '<span class="note">Completed</span>' : ''}</div>`;
    }
  }
  if (tab === 'ledger') {
    const list = alive(S).filter(n => !n.subjectOf).sort((a, b) => (a.rank || 999) - (b.rank || 999)).slice(0, 40);
    h += `<h3>Great Powers</h3><table><tr><th>#</th><th>Nation</th><th>Dev</th><th>Prov</th><th>Mil</th></tr>${list.map(n => `<tr class="click ${n.tag === S.player ? 'me' : ''}" data-act="nation:${n.tag}"><td>${n.rank}</td><td>${flagSVG(n, 18)} ${esc(n.name)}${n.rank <= 8 ? ' ★' : ''}</td><td>${n.dev}</td><td>${n.nprov}</td><td>${n.tech.mil}</td></tr>`).join('')}</table>`;
    h += `<div class="section"><h4>Wars in the world</h4>${S.wars.slice(0, 20).map(w => `<p class="note">${esc(w.name)} (${warScore(S, w).toFixed(0)}%)</p>`).join('') || '<span class="note">The world is at peace.</span>'}</div>`;
  }
  if (tab === 'log') h += `<div class="log">${S.log.slice(-150).reverse().filter(l => l.major || l.tag === S.player).map(l => `<p class="${l.major ? 'major' : ''}"><time>${l.date}</time>${esc(l.text)}</p>`).join('')}</div>`;
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
}
function describeGoal(g) {
  const out = [];
  if (g.own) out.push(`Own ${Math.round((g.pct ?? 0.8) * 100)}% of ${g.own.map(a => a.replace('_', ' ')).join(' and ')}`);
  if (g.dev) out.push(`Reach ${g.dev} development`);
  if (g.army) out.push(`Have ${g.army} regiments`);
  if (g.stab != null) out.push(`Stability ${g.stab}+`);
  if (g.allied) out.push(g.allied.length ? `Ally ${g.allied.map(t => S.nations[t]?.name || t).join(' or ')}` : 'Have an ally');
  if (g.gone) out.push(`${g.gone.map(t => S.nations[t]?.name || t).join(', ')} gone or our subject`);
  if (g.independent) out.push('Be independent');
  if (g.colonies) out.push(`Own ${g.colonies.n} provinces in ${g.colonies.area.replace('_', ' ')}`);
  return out.join(', ');
}

boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<p style="position:fixed;top:40%;width:100%;text-align:center">Could not load the map data: ${esc(e.message)}. Serve the public/ folder over http (see README).</p>`); });

// ---------------- ideas window ----------------
const fxHtml = fx => fxText(fx).map(p => `<span class="${p.good ? 'g' : 'b'}">${esc(p.text)}</span>`).join(', ');
function renderIdeas(force) {
  const me = S?.nations[S.player], el = $('#ideasBody'); if (!me || $('#ideas').hidden) return;
  const ni = nationalIdeasFor(me), un = nationalUnlocked(me), slots = ideaSlots(me), cost = ideaCost(me, ideasTaken(me));
  let h = `<div class="ideagrid"><div class="natcol"><h3>${esc(ni.name)}</h3><div class="fxl">Traditions: ${fxHtml(ni.traditions)}</div><ul>`;
  ni.ideas.forEach((i, k) => { h += `<li class="${k < un ? 'on' : ''}">${k < un ? '✓' : '○'} ${esc(i.name)}<small>${fxText(i.fx).map(p => esc(p.text)).join(', ')}${k >= un ? ` · after ${(k + 1) * 3} group ideas` : ''}</small></li>`; });
  h += `</ul><div class="fxl" style="margin-top:6px">Ambition${un >= 7 ? '' : ' (all seven)'}: ${fxHtml(ni.ambition)}</div></div><div>`;
  h += `<p class="note">${slots} of 8 idea slots open (more come with administrative technology). Next idea costs ${cost} power. Every 3 ideas from groups unlocks a national idea.</p><div class="slots">`;
  const pickable = Object.entries(IDEA_GROUPS).filter(([id]) => !me.ideas.groups.some(g => g.id === id));
  for (let k = 0; k < 8; k++) {
    const g = me.ideas.groups[k];
    if (g) { const G = IDEA_GROUPS[g.id];
      h += `<div class="igroup ${G.cat}"><h4>${esc(G.name)} <small>${G.cat.toUpperCase()}</small></h4><div class="pips">${G.ideas.map((_, j) => `<i class="${j < g.taken ? 'on' : ''}"></i>`).join('')}</div><ul>`;
      G.ideas.forEach((i, j) => { if (j <= g.taken) h += `<li class="${j < g.taken ? 'on' : ''}">${esc(i.name)}<small>${fxText(i.fx).map(p => esc(p.text)).join(', ')}</small></li>`; });
      h += `</ul>${g.taken < 7 ? `<button data-act="buyIdea:${g.id}" ${me.pts[G.cat] >= cost ? '' : 'disabled'}>Adopt idea (${cost} ${G.cat.toUpperCase()})</button>` : `<div class="fxl">Complete: ${fxHtml(G.bonus)}</div>`}</div>`;
    } else if (k < slots) h += `<div class="igroup empty"><div>Empty slot<div class="pickgrid">${pickable.map(([id, G]) => `<button data-act="pickGroup:${id}" title="${esc(G.ideas.map(i => i.name).join(', '))}">${esc(G.name)}</button>`).join('')}</div></div></div>`;
    else h += `<div class="igroup empty locked">Unlocks at administrative technology ${[4, 7, 10, 13, 16, 19, 22, 25][k]}</div>`;
  }
  h += `</div><h3 style="margin:18px 0 4px">Policies</h3><p class="note">Finishing two idea groups that work together unlocks a policy. Up to ${MAX_POLICIES} per category; each costs 1 power a month.</p><div class="policies">`;
  const avail = policiesAvailable(me);
  for (const p of POLICIES) { const on = me.ideas.policies.includes(p.id), ok = avail.includes(p);
    h += `<div class="policy ${on ? 'on' : ok ? '' : 'off'}"><b>${esc(p.name)}</b><div class="note">${esc(IDEA_GROUPS[p.a].name)} + ${esc(IDEA_GROUPS[p.b].name)} · ${p.cat.toUpperCase()}</div><div class="fxl">${fxHtml(p.fx)}</div>${ok ? `<button data-act="policy:${p.id}">${on ? 'Abandon' : 'Enact'}</button>` : ''}</div>`; }
  h += `</div></div></div>`;
  if (force || el._h !== h) { el._h = h; el.innerHTML = h; }
}
// ---------------- estates window ----------------
function renderEstates(force) {
  const me = S?.nations[S.player], el = $('#estatesBody'); if (!me || $('#estates').hidden) return;
  let h = `<p class="note">Estates above 60 loyalty grant their bonus; below 30 they hurt the realm. Privileges raise loyalty and influence. An estate with more than 80 influence and low loyalty may revolt.</p><div class="estgrid">`;
  for (const [k, E] of Object.entries(ESTATES)) { const e = me.estates[k];
    h += `<div class="estate"><h3>${E.name}</h3>Loyalty ${Math.round(e.loyalty)}<div class="bar loy ${e.loyalty < 30 ? 'low' : ''}"><i style="width:${e.loyalty}%"></i></div>Influence ${Math.round(e.influence)}<div class="bar"><i style="width:${e.influence}%"></i></div>`;
    h += `<div class="fxl">Loyal: ${fxHtml(E.good)}</div><div class="fxl" style="margin-bottom:6px">Disloyal: ${fxHtml(E.bad)}</div>`;
    for (const [id, name, fx, loy, inf] of E.priv) { const on = e.priv.includes(id);
      h += `<div class="priv"><span>${esc(name)}<br><span class="fxl">${fxHtml(fx)} · loyalty +${loy}, influence +${inf}</span></span><button data-act="${on ? 'revoke' : 'grant'}:${k}:${id}">${on ? 'Revoke' : 'Grant'}</button></div>`; }
    h += `<div class="btns" style="margin-top:8px"><button data-act="support:${k}" title="${esc(E.support[1])}. Loyalty −20, once every 10 years.">${esc(E.support[0])}</button></div></div>`;
  }
  h += '</div>';
  if (force || el._h !== h) { el._h = h; el.innerHTML = h; }
}

// ---------------- decisions window ----------------
function renderDecisions(force) {
  const me = S?.nations[S.player], el = $('#decisionsBody'); if (!me || $('#decisions').hidden) return;
  const list = decisionState(S, me);
  let h = list.length ? '' : '<p class="note">No decisions are open to us right now. Formable nations and dynastic unions appear here when they are within reach.</p>';
  for (const { d, checks, ok } of list) h += `<div class="decision ${ok ? 'ready' : ''}"><h3>${esc(d.name)}</h3><p>${esc(d.text)}</p><ul>${checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${esc(c.label)}</li>`).join('')}</ul><button class="primary" data-act="decision:${d.id}" ${ok ? '' : 'disabled'}>Enact</button></div>`;
  if (force || el._h !== h) { el._h = h; el.innerHTML = h; }
}
// ---------------- Empire, Church and Mandate window ----------------
function renderWorld(force) {
  const me = S?.nations[S.player], el = $('#worldBody'); if (!S || $('#world').hidden) return;
  const emp = emperorOf(S), mem = hreMembers(S), H = S.hre || { ia: 0, reforms: [] }, next = hreNextReform(S);
  let h = `<div class="wgrid"><section><h3>Holy Roman Empire</h3>`;
  h += emp ? `<p>${flagSVG(emp, 22)} Emperor: <b>${esc(emp.name)}</b>${me?.hre ? ' · we are a prince of the Empire' : ''}</p>` : '<p class="note">There is no Emperor.</p>';
  h += `<p>Imperial authority ${H.ia.toFixed(0)}/100</p><div class="bar"><i style="width:${H.ia}%"></i></div><p class="note">${mem.length} members. Authority grows in peace and falls when princes fight each other. Each reform costs 50.</p><ol class="reforms">`;
  HRE_REFORMS.forEach((r, k) => { h += `<li class="${k < H.reforms.length ? 'done' : k === H.reforms.length ? 'next' : ''}"><b>${esc(r.name)}</b><br><span class="note">${esc(r.text)}</span></li>`; });
  h += `</ol>${me?.emperor && next ? `<button class="primary" data-act="reform" ${H.ia >= 50 ? '' : 'disabled'}>Pass ${esc(next.name)}</button>` : ''}</section>`;
  const P = S.papacy || { inf: {} }, ctrl = S.nations[P.controller];
  const top = Object.entries(P.inf).filter(([t]) => S.nations[t]?.alive && S.nations[t].rel === 'catholic').sort((a, b) => b[1] - a[1]).slice(0, 6);
  h += `<section><h3>The Papacy</h3><p>Controller: ${ctrl ? `${flagSVG(ctrl, 22)} <b>${esc(ctrl.name)}</b>` : 'none'}</p><p class="note">Catholic realms gain influence each month. Whoever has the most each New Year controls the Curia: diplomatic reputation +1, tax +5%, yearly prestige. The controller can excommunicate Catholic rulers.</p><table>${top.map(([t, v]) => `<tr class="${t === S.player ? 'me' : ''}"><td>${flagSVG(S.nations[t], 16)} ${esc(S.nations[t].name)}</td><td>${v.toFixed(0)}</td></tr>`).join('')}</table>`;
  if (me?.rel === 'catholic') h += `<p>Our influence: ${(P.inf[me.tag] || 0).toFixed(0)}</p><button data-act="curia">Invest in the Curia (50 ducats, +10 influence)</button>`;
  h += `</section>`;
  const C = S.celestial, ce = C && S.nations[C.tag];
  h += `<section><h3>Mandate of Heaven</h3>${ce ? `<p>${flagSVG(ce, 22)} Emperor of China: <b>${esc(ce.name)}</b></p><p>Mandate ${C.mandate.toFixed(0)}/100</p><div class="bar loy ${C.mandate < 50 ? 'low' : ''}"><i style="width:${C.mandate}%"></i></div>` : ''}<p class="note">Above 50 the Emperor enjoys lower stability costs, more taxes and less unrest; below 50 the realm grows restless. The Mandate rises with stability and peace, and falls with war, debt and occupation. Whoever takes Beijing from a failing Emperor can claim it.</p></section></div>`;
  if (force || el._h !== h) { el._h = h; el.innerHTML = h; }
}
