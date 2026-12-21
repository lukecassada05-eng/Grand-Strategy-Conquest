// Browser entry: loads data, runs the loop, wires input and panels.
import { createState } from './engine/state.js';
import { initGame, tick, act, serialize, deserialize, coreCost } from './engine/sim.js';
import { devOf, provsOf, atWarWith, warsOf, opinion, alive, mod } from './engine/core.js';
import { techCost, devCost, BUILDINGS, buildingCost, canBuild, forceLimit, regimentsOf, colonistsOf, coloniesActive, advisorPrice, buildMonths, buildingTech } from './engine/economy.js';
import { warScore, buildDemand, casusBelli, hasTruce, peaceOptions, peaceAcceptance, aePreview, claimReach, connectedDeal, separateWillingness, annexPlan, maxDiplomats, dipBusy, relationsUsed, relationsLimit } from './engine/diplomacy.js';
import { menOf, unitStats, supplyLimit, fortLevel } from './engine/military.js';
import { SHIPS, fleetsOf, shipCount, navalForceLimit, navalUpkeep, transportCap } from './engine/navy.js';
import { tradeView, maxMerchants, instPresence, embraceCost, INSTITUTIONS, loanRate } from './engine/economy.js';
import { treeOf, goalMet, goalChecks, rewardLines, condProvinces } from './engine/missions.js';
import { fmtDate } from './engine/util.js';
import { MapView } from './ui/map.js';
import { CONFIG } from './data/config.js';
import { describePopup, fxText } from './engine/preview.js';
import { IDEA_GROUPS, ideaCost, POLICIES, MAX_POLICIES, groupAllowed, QUICK_PICKS } from './data/ideagroups.js';
import * as LG from './engine/lategame.js';
import * as ST from './engine/statics.js';
import * as DLC from './engine/dlc.js';
import { PAPAL_BUFFS } from './engine/realms.js';
import * as RL from './engine/realms.js';
import { nationalIdeasFor } from './data/ideas.js';
import { ideaSlots, ideasTaken, nationalUnlocked, policiesAvailable, ESTATES, mercCost, estatesFor, estateName } from './engine/statecraft.js';
import { successionRisks, claimants } from './engine/dynasty.js';
import { ADVISOR_TYPES, advisorType } from './data/advisors.js';
import * as GV from './engine/government.js';
import { rankOf, rankName, rankDiplomats, rankUpProblem, RANK_NAMES } from './engine/rank.js';
import { HRE_REFORMS, hreMembers, emperorOf, hreNextReform, daimyos, reformCost, electorVotes } from './engine/realms.js';
import { imperialCandidates } from './engine/diplomacy.js';
import { TECH, techYear } from './data/technology.js';
import { ctaScore, trust, favors, likelyDefenders, personalityOf } from './engine/alliances.js';
import { stateName, stateLimit, ownedStates, stateCost, isTerritory } from './engine/states.js';
import { decisionState } from './engine/decisions.js';
import { flagSVG } from './ui/flags.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (v, d = 0) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(d));
const SPEEDS = [0, 1, 3, 8, 20, 60]; // days per second
let keys = new Set(), lastDrag = [0, 0], worldTab = 'hre';
let S, world, map, speed = 0, tab = null, selProv = null, selNation = null, pickTag = null, peaceSel = new Set();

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
  window.gsg = { get S() { return S; }, get map() { return map; }, selectProvince: id => selectProvince(id) }; // handy in the browser console
  input(); draggable($('.letter'), $('.letter .grip')); draggable($('#tree'), $('#tree .grip'));
  for (const w of ['ideas', 'estates', 'decisions', 'world', 'peace']) { draggable($('#' + w), $(`#${w} .grip`)); $(`#${w} .x`).onclick = () => { $('#' + w).hidden = true; }; $(`#${w}Body`).onclick = onPanelClick; }
  $('#tree .x').onclick = () => { $('#tree').hidden = true; $('#mtip').hidden = true; treeTipId = null; };
  $('#treeBody').addEventListener('mousemove', e => { const md = e.target.closest('.medal'); if (md) showTreeTip(md.dataset.mid, e); else { $('#mtip').hidden = true; treeTipId = null; } });
  $('#treeBody').addEventListener('mouseleave', () => { $('#mtip').hidden = true; treeTipId = null; });
  $('#treeBody').addEventListener('click', e => { // clicking a conquest mission shows its target on the map
    const md = e.target.closest('.medal'); if (!md || e.target.closest('button')) return;
    const m = treeOf(S.nations[S.player]).find(x => x.id === md.dataset.mid); const a = m?.goal.own?.[0] || m?.goal.colonies?.area;
    const id = (a && S.areas[a]?.[0]) || (m?.goal.c && condProvinces(S, m.goal.c)[0]); if (id) { map.centerOn(id); selectProvince(id); }
  });
  $('#alerts').onclick = e => { const b = e.target.closest('[data-go]'); if (!b) return; const [kind, arg] = b.dataset.go.split(':'); if (kind === 'tab') openTab(arg); if (kind === 'tree') openTree(); if (kind === 'decisions') { $('#decisions').hidden = false; renderDecisions(true); } if (kind === 'world') { $('#world').hidden = false; renderWorld(true); } if (kind === 'goto') { map.centerOn(+arg); selectProvince(+arg); } };
  requestAnimationFrame(loop);
}
function choose(tag) {
  pickTag = tag; $('#startBtn').disabled = !tag;
  $('#startBtn').textContent = tag ? `Start as ${S.nations[tag].name}` : 'Start';
  const n = S.nations[tag], subs = tag ? Object.values(S.nations).filter(x => x.subjectOf === tag) : [];
  if (n && $('#pickInfo')) $('#pickInfo').innerHTML = `${flagSVG(n, 26)} <b>${esc(n.name)}</b>${n.subjectOf ? ` · <span class="pill ${n.subjectType}">${({ union: 'junior partner in a personal union with', tributary: 'tributary of', march: 'march of', appanage: 'appanage of', soyurghal: 'soyurghal of', brother: 'brother realm of' })[n.subjectType] || 'vassal of'}</span> ${esc(S.nations[n.subjectOf]?.name || '')}` : ' · independent'}${subs.length ? ` · overlord of ${subs.map(x => `${esc(x.name)} <span class="pill ${x.subjectType}">${({ union: 'union', tributary: 'tributary', march: 'march', appanage: 'appanage', soyurghal: 'soyurghal', brother: 'brother realm' })[x.subjectType] || 'vassal'}</span>`).join(', ')}` : ''}`;
  for (const b of document.querySelectorAll('#picks button')) b.classList.toggle('on', b.dataset.tag === tag);
  map.sel = S.nations[tag]?.capital; map.repaintAll();
}
function start(tag) {
  S = createState(world, { player: tag, historyMode: $('#history').value, seed: (Math.random() * 1e9) | 0 });
  initGame(S); map.setState(S); begin();
  if (tag) { map.centerOn(S.nations[tag].capital); toast(`You rule ${S.nations[tag].name}. Press Space to unpause.`); }
}
function begin() {
  $('#start').remove(); for (const id of ['#top', '#menubar', '#mapdock', '#outliner']) $(id).hidden = false;
  if (S.player) openTab('court');
  map.sel = null; map.repaintAll(); setSpeed(0); render(true);
}

// ---------------- loop ----------------
let last = performance.now(), acc = 0, lastUi = 0, subjSig = -1, lastSubj = '';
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
  { const k = 900 * dt; let dx = 0, dy = 0; if (keys.has('KeyA') || keys.has('ArrowLeft')) dx += k; if (keys.has('KeyD') || keys.has('ArrowRight')) dx -= k; if (keys.has('KeyW') || keys.has('ArrowUp')) dy += k; if (keys.has('KeyS') || keys.has('ArrowDown')) dy -= k; if (dx || dy) map.pan(dx, dy); }
  map.step(dt);
  if (S && S.day !== undefined && S.date.d === 1 && subjSig !== S.date.m) { subjSig = S.date.m; const sig = Object.values(S.nations).filter(n => n.alive).map(n => n.tag + (n.subjectOf || '')).join(); if (sig !== lastSubj) { if (lastSubj) map.repaintAll(); lastSubj = sig; } }
  map.draw();
  requestAnimationFrame(loop);
}
function setSpeed(v) { speed = v; for (const b of document.querySelectorAll('.speed button')) b.classList.toggle('on', +b.dataset.speed === v); }

// ---------------- input ----------------
function input() {
  const c = $('#map'); let drag = null, moved = false;
  c.addEventListener('mousedown', e => { drag = [e.clientX, e.clientY]; moved = false; map.vel = null; lastDrag = [0, 0]; });
  c.addEventListener('mousemove', e => hover(e));
  c.addEventListener('mouseleave', () => { $('#tip').hidden = true; map.setHover(null); });
  addEventListener('mousemove', e => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; if (Math.abs(dx) + Math.abs(dy) > 3) { moved = true; c.classList.add('drag'); } if (moved) { lastDrag = [e.clientX - drag[0], e.clientY - drag[1]]; map.pan(dx, dy); drag = [e.clientX, e.clientY]; } });
  addEventListener('mouseup', e => { c.classList.remove('drag'); if (drag && moved) map.vel = [lastDrag[0] * 0.6, lastDrag[1] * 0.6]; if (drag && !moved && e.target === c && e.button === 0) click(e); drag = null; });
  c.addEventListener('contextmenu', e => { e.preventDefault(); if (!S.player) return; const id = map.provinceAt(e.clientX, e.clientY);
    if (map.fleetSel && S.fleets?.[map.fleetSel]) { const err = act.moveFleet(S, map.fleetSel, id); if (err) flash(err); return; }
    if (map.armySel) { const a = S.armies[map.armySel]; let err;
      if (e.shiftKey && a?.path.length) { const tail = a.path[a.path.length - 1], keep = a.path.slice(); a.loc0 = a.loc; err = act.move(S, map.armySel, id); if (!err) { /* waypoint: path from the last stop */ const b = { ...a, loc: tail, path: [] }; S.armies._tmp = b; const e2 = act.move(S, '_tmp', id); a.path = e2 ? keep : keep.concat(b.path); delete S.armies._tmp; } }
      else err = act.move(S, map.armySel, id);
      if (err) flash(err); } });
  c.addEventListener('wheel', e => { e.preventDefault(); map.zoomTo(e.clientX, e.clientY, Math.pow(1.0018, -e.deltaY * (e.deltaMode ? 30 : 1))); }, { passive: false });
  c.addEventListener('dblclick', e => { map.zoomTo(e.clientX, e.clientY, 2); });
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return; keys.add(e.code); if (e.code === 'Equal' || e.code === 'NumpadAdd') map.zoomTo(innerWidth / 2, innerHeight / 2, 1.5); if (e.code === 'Minus' || e.code === 'NumpadSubtract') map.zoomTo(innerWidth / 2, innerHeight / 2, 1 / 1.5); if (e.code === 'Home' && S?.player) map.centerOn(S.nations[S.player].capital); });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  addEventListener('resize', () => map.resize());
  addEventListener('keydown', e => {
    if (e.target.tagName === 'SELECT' || !$('#modal').hidden) return;
    if (e.code === 'Space') { e.preventDefault(); setSpeed(speed ? 0 : 2); }
    if (/^Digit[1-5]$/.test(e.code)) setSpeed(+e.code.slice(5));
    if (e.code === 'Escape') { if (moveTarget) { setMoveTarget(null); return; } selectProvince(null); map.armySel = null; }
    if (e.code === 'KeyM' && !e.metaKey && !e.ctrlKey) { const ar = map.armySel != null && S?.armies[map.armySel]?.owner === S.player, fl = map.fleetSel != null && S?.fleets?.[map.fleetSel]?.owner === S.player; if (ar) setMoveTarget({ army: map.armySel }); else if (fl) setMoveTarget({ fleet: map.fleetSel }); else flash('Select one of your armies first (click it on the map or in the list at the top right).'); }
  });
  { const box = $('#moveModeBox'); try { box.checked = localStorage.getItem('moveMode') === '1' || /Mac/.test(navigator.platform); } catch { box.checked = /Mac/.test(navigator.platform); }
    const sync = () => { $('#moveMode').classList.toggle('on', box.checked); try { localStorage.setItem('moveMode', box.checked ? '1' : '0'); } catch {} }; box.onchange = sync; sync(); }
  $('#movebar').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.mv === 'cancel') setMoveTarget(null); else if (map.armySel != null && S.armies[map.armySel]) setMoveTarget({ army: map.armySel }); else if (map.fleetSel != null) setMoveTarget({ fleet: map.fleetSel }); };
  $('#flash').onclick = () => { $('#flash').hidden = true; };
  setInterval(updateMoveBar, 300);
  $('.speed').onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.speed); };
  $('#mapdock .inst').onclick = e => { const b = e.target.closest('button'); if (!b) return; worldTab = b.dataset.world; $('#world').hidden = false; renderWorld(true); };
  $('#mapdock .modes').onclick = e => { const b = e.target.closest('button'); if (!b) return; map.mode = b.dataset.mode; for (const x of document.querySelectorAll('#mapdock .modes button')) x.classList.toggle('on', x === b); map.repaintAll(); };
  $('#menubar').onclick = e => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.tab; if (t === tab && !$('#side').hidden) { closeSide(); return; } openTab(t); };
  $('#sideClose').onclick = () => closeSide();
  $('#outliner').onclick = e => { const o = e.target.closest('[data-o]'); if (!o) return; const [k, id] = o.dataset.o.split(':');
    if (k === 'a' && S.armies[id]) { map.armySel = +id; map.fleetSel = null; map.centerOn(S.armies[id].loc); }
    if (k === 'f' && S.fleets[id]) { map.fleetSel = +id; map.armySel = null; map.centerOn(S.fleets[id].loc); openTab('navy'); }
    if (k === 'w') openTab('diplomacy'); render(true); };
  $('#tab').onclick = onPanelClick; $('#province').onclick = onPanelClick; $('#dropdown').onclick = e => { onPanelClick(e); $('#dropdown')._h = null; fillDrop(); }; $('#treeBody').onclick = onPanelClick;
}
let hoverT = 0;
function hover(e) {
  if (performance.now() - hoverT < 40) return; hoverT = performance.now();
  const tip = $('#tip'); const a = map.armyAt(e.clientX, e.clientY), fl = map.fleetAt(e.clientX, e.clientY);
  let html = '';
  if (fl != null && S.fleets?.[fl]) { const f = S.fleets[fl], c = {}; f.ships.forEach(s => c[s.type] = (c[s.type] || 0) + 1);
    html = `<b>${esc(S.nations[f.owner]?.name || '')} fleet</b><br>${Object.entries(c).map(([k, v]) => `${v} ${SHIPS[k].name.toLowerCase()}${v > 1 ? 's' : ''}`).join(', ')}${f.battle ? '<br>In battle' : ''}${f.owner === S.player ? '<br><i>Click to select, then right-click a sea zone or coast</i>' : ''}`; }
  else if (a != null && S.armies[a]) {
    const ar = S.armies[a], c = { inf: 0, cav: 0, art: 0 }; ar.regs.forEach(r => c[r.type]++);
    const owner = S.nations[ar.owner]?.name || 'Rebels';
    html = `<b>${esc(owner)} army</b><br>${Math.round(menOf(ar)).toLocaleString()} men: ${c.inf} infantry, ${c.cav} cavalry, ${c.art} artillery${ar.battle ? '<br>In battle' : ''}${ar.path.length ? `<br>Marching to ${esc(S.provinces[ar.path[ar.path.length - 1]].name)}` : ''}`;
  } else {
    const id = map.provinceAt(e.clientX, e.clientY), p = S.provinces[id];
    if (p && p.k !== 's' && !$('#top').hidden) map.setHover(id); else map.setHover(null);
    if (p && p.k === 'l') {
      const o = S.nations[p.own];
      const ov = o?.subjectOf && S.nations[o.subjectOf];
      html = `<b>${esc(p.name)}</b><br>${o ? `${flagSVG(o, 16)} ${esc(o.name)}` : 'Uncolonised'}${ov ? `<br><span class="pill ${o.subjectType}">${({ union: 'Personal union under', tributary: 'Tributary of', march: 'March of', appanage: 'Appanage of', soyurghal: 'Soyurghal of', brother: 'Brother realm of' })[o.subjectType] || 'Vassal of'}</span> ${esc(ov.name)}` : ''}${p.ctrl && p.ctrl !== p.own ? ` (occupied by ${esc(S.nations[p.ctrl]?.name || 'rebels')})` : ''}<br>Development ${devOf(p)} · ${p.t} · ${p.g.replace('_', ' ')}${p.sa != null && p.sa >= 0 ? `<br>State: ${esc(stateName(S, p.sa))}${o && isTerritory(S, p) ? ' (territory)' : ''}` : ''}`;
      if (map.armySel && S.armies[map.armySel]?.owner === S.player) html += `<br><i>${moveTarget ? '<b>Click to send the army here</b>' : 'Select an army, then click Move (M) or right-click here to march'}</i><br>Supply limit here: ${supplyLimit(S, p, S.player)} regiments`;
    } else if (p && p.k === 'w') html = `<b>${esc(p.name)}</b><br>Wasteland, impassable`;
    else if (p && p.k === 's') html = `<b>${esc(p.name)}</b>`;
  }
  if (!html) { tip.hidden = true; return; }
  tip.innerHTML = html; tip.hidden = false;
  tip.style.left = Math.min(innerWidth - 260, e.clientX + 16) + 'px'; tip.style.top = Math.min(innerHeight - 90, e.clientY + 16) + 'px';
}
function click(e) {
  // Move mode: the next click on the map is where the selected army (or fleet) goes, whatever is drawn there
  if (moveTarget && S.player) {
    const id = map.provinceAt(e.clientX, e.clientY); const t = moveTarget; setMoveTarget(null);
    if (id == null) { flash('That is not a province. Click a province on the map.'); return; }
    const err = t.fleet != null ? act.moveFleet(S, t.fleet, id) : act.move(S, t.army, id);
    if (err) flash(err); else toast(`${t.fleet != null ? 'Sailing' : 'Marching'} to ${S.provinces[id].name}`);
    return;
  }
  const f = map.fleetAt(e.clientX, e.clientY);
  if (f != null && S.fleets[f]) { map.fleetSel = f; map.armySel = null; if (S.fleets[f].owner === S.player) { openTab('navy'); if ($('#moveModeBox')?.checked) setMoveTarget({ fleet: f }); } return; }
  const a = map.armyAt(e.clientX, e.clientY);
  if (a != null) { map.armySel = a; map.fleetSel = null; const ar = S.armies[a]; if (ar.owner === S.player) { openTab('military'); if ($('#moveModeBox')?.checked) setMoveTarget({ army: a }); } else selectProvince(ar.loc); return; }
  map.armySel = null; map.fleetSel = null;
  const id = map.provinceAt(e.clientX, e.clientY);
  const p = S.provinces[id];
  if ($('#top').hidden) { if (p?.own) choose(p.own); return; }
  if (!p || p.k === 's') { selectProvince(null); return; }
  selectProvince(id);
  if (p.own && p.own !== S.player) { selNation = p.own; if (tab === 'diplomacy') render(true); }
}
const WINDOW_TABS = { ideas: () => { $('#ideas').hidden = false; renderIdeas(true); }, estates: () => { $('#estates').hidden = false; renderEstates(true); }, decisions: () => { $('#decisions').hidden = false; renderDecisions(true); }, missions: () => openTree() };
const TAB_TITLES = { unrest: 'Unrest and Expansion', court: 'Court and Government', economy: 'Economy', trade: 'Trade', tech: 'Technology and Institutions', diplomacy: 'Diplomacy', subjects: 'Subjects', military: 'Army', navy: 'Navy', ledger: 'Ledger', log: 'History Log' };
function openTab(t) { if (WINDOW_TABS[t]) { WINDOW_TABS[t](); return; } tab = t; $('#side').hidden = false; $('#panelTitle').textContent = TAB_TITLES[t] || t; selectProvince(null, true); syncTabs(); }
function closeSide() { $('#side').hidden = true; tab = null; syncTabs(); }
function syncTabs() { for (const x of document.querySelectorAll('#menubar button')) x.classList.toggle('on', x.dataset.tab === tab && !$('#side').hidden); render(true); }
function selectProvince(id, keepSide) { const old = map.sel; map.sel = id; map.repaint([old, id].filter(x => x != null)); selProv = id; if (id != null && !keepSide) { $('#side').hidden = true; tab = null; for (const x of document.querySelectorAll('#menubar button')) x.classList.remove('on'); } render(true); }

document.addEventListener('change', e => { if (e.target?.dataset?.change === 'hreVote' && S) { const err = act.hreVote(S, e.target.value); if (err) toast?.(err); renderWorld(true); return; } });
document.addEventListener('change', e => { const c = e.target?.dataset?.advtype; if (!c || !S?.nations?.[S.player]) return; const n = S.nations[S.player]; n.advType = { ...(n.advType || {}), [c]: e.target.value }; render(true); });
// top-bar dropdowns: what each diplomat and merchant is doing
let dropOpen = null;
function fillDrop() {
  const me = S.nations[S.player], el = $('#dropdown'); if (!me || !el || !dropOpen) return; let h = '';
  const nodeName = i => (S.nodes[i]?.id || String(i)).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  if (dropOpen === 'Diplomats') {
    const tasks = me.dipTasks || [], ax = me.annexes || [], lbl = { improve: 'Improving relations with', claim: 'Fabricating a claim on' };
    h += `<h4>Diplomats: ${dipBusy(me)} of ${maxDiplomats(me)} busy</h4>`;
    h += tasks.map((x, k) => `<div class="row"><span>${lbl[x.kind]} ${esc(x.kind === 'claim' ? S.provinces[x.target].name : S.nations[x.target]?.name || x.target)}</span><span>${Math.max(0, Math.ceil((x.until - S.day) / 30.4))} mo <button data-act="recall:${k}">Recall</button></span></div>`).join('');
    h += ax.map(a => `<div class="row"><span>Annexing ${esc(S.nations[a.tag]?.name || a.tag)}</span><span>${a.done}/${a.months} mo${a.stalled ? ' (paused)' : ''} <button data-act="cancelAnnex:${a.tag}">Stop</button></span></div>`).join('');
    for (let k = dipBusy(me); k < maxDiplomats(me); k++) h += '<div class="row note"><span>At home, ready for a mission</span></div>';
    h += `<p class="note">Relations ${relationsUsed(S, me)}/${relationsLimit(me, S)}.</p>`;
  } else {
    const M = Object.entries(me.merch || {});
    h += `<h4>Merchants: ${M.length} of ${maxMerchants(me)} placed</h4>`;
    h += M.map(([i, mode]) => `<div class="row"><span>${mode === 'collect' ? 'Collecting in' : 'Steering trade from'} ${esc(nodeName(+i))}</span><span><button data-act="merchant:${i}:recall">Recall</button></span></div>`).join('');
    for (let k = M.length; k < maxMerchants(me); k++) h += '<div class="row note"><span>Idle: place in the Trade tab</span></div>';
  }
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
}
document.addEventListener('click', e => {
  const s = e.target.closest?.('[data-drop]'); const el = $('#dropdown'); if (!el) return;
  if (s) { dropOpen = dropOpen === s.dataset.drop ? null : s.dataset.drop; const r = s.getBoundingClientRect(); el.style.left = Math.round(r.left) + 'px'; el.style.top = Math.round(r.bottom + 4) + 'px'; el.hidden = !dropOpen; el._h = null; fillDrop(); return; }
  if (dropOpen && !e.target.closest('#dropdown')) { dropOpen = null; el.hidden = true; }
});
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
    case 'demandUnlawful': err = act.demandUnlawful(S, selProv); break;
    case 'grace': err = act.grace(S, A[0]); break;
    case 'raiseRank': err = act.raiseRank(S); break;
    case 'tech': err = act.tech(S, A[0]); break;
    case 'stab': err = act.stability(S); break;
    case 'adv': { const n = S.nations[S.player]; n.adv = n.adv || { adm: 0, dip: 0, mil: 0 }; n.adv[A[0]] = Math.max(0, Math.min(3, n.adv[A[0]] + A[1])); break; }
    case 'nation': selNation = A[0]; openTab('diplomacy'); return;
    case 'goto': map.centerOn(A[0]); selectProvince(A[0]); return;
    case 'army': map.armySel = A[0]; map.fleetSel = null; map.centerOn(S.armies[A[0]].loc); if ($('#moveModeBox')?.checked && S.armies[A[0]]?.owner === S.player) setMoveTarget({ army: A[0] }); break;
    case 'fleet': map.fleetSel = A[0]; map.armySel = null; map.centerOn(S.fleets[A[0]].loc); break;
    case 'splitFleet': err = act.splitFleet(S, A[0]); break;
    case 'mergeFleets': err = act.mergeFleets(S, A[0]); break;
    case 'scuttle': if (confirm('Scuttle this fleet?')) { err = act.scuttle(S, A[0]); map.fleetSel = null; } break;
    case 'ship': err = act.buildShip(S, selProv, A[0], A[1] || 1); break;
    case 'reduceInflation': err = act.reduceInflation(S); break;
    case 'mercantilism': err = act.mercantilism(S); break;
    case 'seizeLand': err = act.seizeLand(S); break;
    case 'grantLand': err = act.grantLand(S, A[0]); break;
    case 'goldenEra': err = act.goldenEra(S); break;
    case 'faith': err = act.faith(S, A[0]); break;
    case 'focus': err = act.focus(S, A[0]); break;
    case 'drill': err = act.drill(S, A[0]); break;
    case 'slacken': err = act.slacken(S); break;
    case 'dismantleHRE': err = act.dismantleHRE(S); break;
    case 'forcedMarch': err = act.forcedMarch(S, A[0]); break;
    case 'tradeCompany': err = act.tradeCompany(S, A[0]); break;
    case 'provoke': err = act.provoke(S, A[0]); break;
    case 'concentrate': err = act.concentrate(S, A[0]); break;
    case 'raze': err = act.raze(S, A[0]); break;
    case 'celestial': err = act.celestial(S); break;
    case 'bull': err = act.bull(S, A[0]); break;
    case 'defender': err = act.defender(S); break;
    case 'parliament': err = act.parliament(S, A[0]); break;
    case 'bribe': err = act.bribe(S, A[0]); break;
    case 'seat': err = act.seat(S, selProv); break;
    case 'govType': err = act.govType(S, A[0]); break;
    case 'govForm': err = act.govForm(S, A[0]); break;
    case 'militarize': err = act.militarize(S); break;
    case 'papal': err = act.papal(S, A[0]); break;
    case 'takeLoan': err = act.takeLoan(S); break;
    case 'makeState': err = act.makeState(S, A[0]); break;
    case 'coreP': err = act.core(S, A[0]); break;
    case 'assault': err = act.assault(S, A[0]); break;
    case 'barrage': err = act.barrage(S, A[0]); break;
    case 'mothball': err = act.mothball(S, A[0]); break;
    case 'suppress': err = act.suppress(S, A[0]); break;
    case 'coreHere': err = act.core(S, selProv); break;
    case 'suppressHere': err = act.suppress(S, selProv); break;
    case 'revokeState': err = act.revokeState(S, A[0]); break;
    case 'peaceWin': openPeace(A[0]); return;
    case 'pTog': { const k = String(A[0]) + (A.length > 1 ? ':' + A.slice(1).join(':') : ''); peace.sel.has(k) ? peace.sel.delete(k) : peace.sel.add(k); renderPeace(); return; }
    case 'pMode': peace.mode = A[0]; peace.sel.clear(); renderPeace(); return;
    case 'pSend': { const w = S.wars.find(x => x.id === peace.war); if (!w) { $('#peace').hidden = true; return; }
      const provs = [...peace.sel].filter(k => k.startsWith('p:')).map(k => +k.slice(2)), items = [...peace.sel].filter(k => k.startsWith('i:')).map(k => k.slice(2));
      err = act.peaceDeal(S, peace.war, provs, items, peace.mode === 'concede', peace.target); if (!err) { $('#peace').hidden = true; peace.sel.clear(); } break; }
    case 'pTarget': peace.target = A[0]; peace.sel.clear(); if (peace.mode === 'concede' && A[0] !== peace.target) peace.mode = 'demand'; renderPeace(); return;
    case 'pWhite': err = act.peaceDeal(S, peace.war, [], [], peace.mode === 'concede', peace.target); if (!err) { $('#peace').hidden = true; peace.sel.clear(); } break;
    case 'sacrifice': err = act.sacrifice(S); break;
    case 'repayLoan': err = act.repayLoan(S); break;
    case 'embrace': err = act.embrace(S, A[0]); break;
    case 'merchant': err = act.merchant(S, A[0], A[1]); break;
    case 'split': err = act.split(S, A[0]); break;
    case 'merge': err = act.mergeHere(S, A[0]); break;
    case 'disband': err = act.disband(S, A[0]); map.armySel = null; break;
    case 'war': if (confirm(`Declare war on ${S.nations[A[0]].name}?`)) err = act.declareWar(S, A[0]); break;
    case 'ally': err = act.ally(S, A[0]); break;
    case 'rival': err = act.rival(S, A[0]); break;
    case 'mission': err = act.completeMission(S, A[0]); break;
    case 'annex': if (S.nations[S.player].annexes?.some(a => a.tag === A[0])) break; err = act.annex(S, A[0]); break;
    case 'cancelAnnex': err = act.cancelAnnex(S, A[0]); break;
    case 'recall': err = act.recallDiplomat(S, +A[0]); break;
    case 'cancelBuild': err = act.cancelBuild(S, +A[0]); break;
    case 'tree': openTree(); return;
    case 'ideasWin': $('#ideas').hidden = false; renderIdeas(true); return;
    case 'estatesWin': $('#estates').hidden = false; renderEstates(true); return;
    case 'pickGroup': err = act.pickGroup(S, A[0]); break;
    case 'decisionsWin': $('#decisions').hidden = false; renderDecisions(true); return;
    case 'worldWin': $('#world').hidden = false; renderWorld(true); return;
    case 'decision': if (confirm('Take this decision?')) err = act.decision(S, A[0]); break;
    case 'reform': err = act.reform(S); break;
    case 'hreVote': err = act.hreVote(S, A[0]); break;
    case 'cta': err = act.callToArms(S, A[0], A[1], +A[2], +A[3]); if (err) flash(err); break;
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
// move mode and the big warning flash
let moveTarget = null;
function setMoveTarget(t) { moveTarget = t; document.body.classList.toggle('moving', !!t); updateMoveBar(); }
function updateMoveBar() {
  const bar = $('#movebar'); if (!bar || !S) return;
  const ar = map.armySel != null && S.armies[map.armySel]?.owner === S.player ? S.armies[map.armySel] : null;
  const fl = !ar && map.fleetSel != null && S.fleets?.[map.fleetSel]?.owner === S.player ? S.fleets[map.fleetSel] : null;
  if (!ar && !fl) { bar.hidden = true; if (moveTarget) setMoveTarget(null); return; }
  bar.hidden = false;
  const what = ar ? `${Math.round(menOf(ar) / 100) / 10}k army at ${S.provinces[ar.loc].name}` : `fleet at ${S.provinces[fl.loc].name}`;
  bar.innerHTML = moveTarget ? `<b>Click the province to send the ${esc(what)}</b><button data-mv="cancel">Cancel (Esc)</button>`
    : `<span>${esc(what)}</span><button data-mv="move" class="primary">Move… (M)</button>`;
}
function flash(msg) { const f = $('#flash'); f.textContent = msg; f.hidden = false; f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); clearTimeout(flash.t); flash.t = setTimeout(() => { f.hidden = true; }, 5000); }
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
    const st = [['Treasury', `${fmt(me.treasury)} <small>${i.net >= 0 ? '+' : ''}${(i.net || 0).toFixed(1)}</small>`, me.treasury < 0], ['Manpower', `${fmt(me.manpower / 1000, 1)}k`], ['Army', `${r.inf + r.cav + r.art}/${forceLimit(S, me)}`], ['Stability', me.stab, me.stab < 0], ['Prestige', Math.round(me.prestige)], ['ADM', Math.floor(me.pts.adm)], ['DIP', Math.floor(me.pts.dip)], ['MIL', Math.floor(me.pts.mil)], ['Diplomats', `${Math.max(0, maxDiplomats(me) - dipBusy(me))}/${maxDiplomats(me)}`], ['Merchants', `${Object.keys(me.merch || {}).length}/${maxMerchants(me)}`], ['Rank', me.rank ? `#${me.rank}${me.rank <= 8 ? ' Great Power' : ''}` : '-']];
    const stHtml = st.map(([k, v, neg]) => `<div class="stat${['Diplomats', 'Merchants'].includes(k) ? ' drop' : ''}" ${['Diplomats', 'Merchants'].includes(k) ? `data-drop="${k}" title="Click to see what our ${k.toLowerCase()} are doing"` : ''}><small>${k}${['Diplomats', 'Merchants'].includes(k) ? ' ▾' : ''}</small><b class="${neg ? 'neg' : ''}">${v}</b></div>`).join('');
    if ($('#stats')._h !== stHtml) { $('#stats')._h = stHtml; $('#stats').innerHTML = stHtml; }
    if (dropOpen) fillDrop();
  } else { $('#realmName').textContent = 'Observer'; $('#stats').innerHTML = `<div class="stat"><small>Great Powers</small><b>${S.gp.map(t => esc(S.nations[t].name)).join(', ')}</b></div>`; }
  renderAlerts(me);
  // log toasts for the player
  for (; lastLog < S.log.length; lastLog++) { const l = S.log[lastLog]; if (l.tag === S.player && speed) toast(l.text); }
  if (!force && tab === 'log' && speed === 0) return;
  renderProvince(); if (tab && !$('#side').hidden) renderTab(); renderOutliner();
}

function renderAlerts(me) {
  if (!me || !me.alive) { $('#alerts').innerHTML = ''; return; }
  const out = [];
  const ready = treeOf(me).filter(m => me.mOpen.includes(m.id) && goalMet(S, me, m));
  if (ready.length) out.push(['good', `Mission ready: ${ready[0].title}${ready.length > 1 ? ` (+${ready.length - 1})` : ''}`, 'tree:']);
  { const unc = provsOf(S, me.tag).filter(id => !S.provinces[id].cores.includes(me.tag) && !S.provinces[id].coreProgress).length; if (unc) out.push(['', `${unc} province${unc > 1 ? 's' : ''} not yet cored`, 'tab:unrest']); }
  const dec = decisionState(S, me).filter(x => x.ok); if (dec.length) out.push(['good', `Decision available: ${dec[0].d.name}`, 'decisions:']);
  if (me.emperor && S.hre && S.hre.ia >= reformCost(S) && hreNextReform(S) && electorVotes(S).yes * 2 > electorVotes(S).total) out.push(['good', `Imperial reform ready: ${hreNextReform(S).name}`, 'world:']);
  const techs = ['adm', 'dip', 'mil'].filter(c => me.pts[c] >= techCost(S, me, c));
  if (techs.length) out.push(['good', `Can research ${techs.map(c => ({ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c])).join(', ')} technology`, 'tab:tech']);
  if (colonistsOf(S, me) - coloniesActive(S, me.tag) > 0) out.push(['', 'Idle colonist: click an uncolonised province next to your coast', 'tab:economy']);
  if ((me.income?.net || 0) < 0) out.push(['bad', `Losing ${Math.abs(me.income.net).toFixed(1)} ducats a month`, 'tab:economy']);
  if (me.loans.length) out.push(['bad', `${me.loans.length} loan${me.loans.length > 1 ? 's' : ''} outstanding`, 'tab:economy']);
  if (me.stab < 0) out.push(['bad', `Stability ${me.stab}: unrest is rising`, 'tab:court']);
  if (me.pts.adm >= 990 || me.pts.dip >= 990 || me.pts.mil >= 990) out.push(['', 'Monarch power is capped: spend it on development or technology', 'tab:tech']);
  const r = regimentsOf(S, me.tag), fl = forceLimit(S, me);
  if (r.inf + r.cav + r.art > fl) out.push(['bad', `Over the force limit (${r.inf + r.cav + r.art}/${fl}): upkeep is soaring`, 'tab:economy']);
  for (const a of Object.values(S.armies)) if (a.owner === me.tag && a.attrition > 0.02) { out.push(['bad', `Army in ${S.provinces[a.loc].name} is starving (attrition ${(a.attrition * 100).toFixed(0)}%)`, 'tab:military']); break; }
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
  if (g.c) { const k = g.c.map(c => c[0] === 'any' ? c[1][0]?.[0] : c[0]);
    if (k.some(x => ['own', 'ownAll', 'ownN', 'gone', 'subject', 'homeRegion', 'homeArea'].includes(x))) return k.includes('subject') ? 'scroll' : 'sword';
    if (k.some(x => ['ships', 'nfl'].includes(x))) return 'ship';
    if (k.some(x => ['allies', 'ally', 'subjects', 'marriages', 'opinion'].includes(x))) return 'scroll';
    if (k.some(x => ['army', 'fl', 'cav', 'art', 'armyTradition'].includes(x))) return 'shield';
    if (k.some(x => ['treasury', 'income', 'noLoans', 'buildings', 'bldN', 'tradeShare'].includes(x))) return 'coins';
    if (k.some(x => ['dev', 'devGrowth', 'provDev', 'provBase', 'provinces'].includes(x))) return 'castle';
    return 'crown'; }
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
  const r = m => row[m.id] ??= m.row ? m.row - 1 : m.req.length ? 1 + Math.max(...m.req.map(x => r(byId[x]) ?? 0)) : 0; // EU4 trees carry their own row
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
// EU4's own wording of each mission's requirements and rewards (public/data/mission_text.json), loaded once
let MTEXT = null, mtextLoading = false;
function loadMissionText() { if (MTEXT || mtextLoading) return; mtextLoading = true; fetch('data/mission_text.json').then(r => r.json()).then(j => { MTEXT = j; if (treeTipId) showTreeTip(treeTipId); }).catch(() => { mtextLoading = false; }); }
function showTreeTip(id, ev) {
  loadMissionText();
  const me = S.nations[S.player], m = treeOf(me).find(x => x.id === id); if (!m) return;
  treeTipId = id; const tip = $('#mtip');
  const isDone = me.mDone.includes(id), open = me.mOpen.includes(id);
  const reqs = m.req.map(q => treeOf(me).find(x => x.id === q)).filter(Boolean);
  let h = `<b>${esc(m.title)}</b><p class="d">${esc(m.desc)}</p>`;
  if (!isDone && !open) { const why = []; if (reqs.some(q => !me.mDone.includes(q.id))) why.push(`Complete first: ${reqs.filter(q => !me.mDone.includes(q.id)).map(q => esc(q.title)).join(', ')}`); if (S.date.y < m.year) why.push(`Available from ${m.year}`); h += `<p class="lock">${why.join('<br>')}</p>`; }
  const T = MTEXT?.[m.id], lines = L => `<ul class="eu4t">${L.map(([d, t]) => `<li style="margin-left:${d * 12}px">${esc(t)}</li>`).join('')}</ul>`;
  if (T) h += `<h5>Requirements (EU4)</h5>${lines(T[0])}<h5>Tracked by the game</h5>`; else h += '<h5>Requirements</h5>';
  h += `<ul>${goalChecks(S, me, m).map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${esc(c.text)}</li>`).join('')}</ul>`;
  if (T) h += `<h5>Rewards (EU4)</h5>${lines(T[1])}<h5>Given by the game</h5>`; else h += '<h5>Rewards</h5>';
  h += `<ul>${rewardLines(m.reward).map(t => `<li class="rw">${esc(t)}</li>`).join('')}</ul>`;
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
  h += row('Development', `${p.d[0]} / ${p.d[1]} / ${p.d[2]} (${devOf(p)})`) + row('Terrain', p.t) + row('Trade good', `${p.g.replace('_', ' ')} (${(S.prices[p.g] || 0).toFixed(1)})`) + row('Trade node', S.nodes[p.node].id.replace('_', ' ')) + row('Religion', p.r);
  if (p.unrest > 0 && own) h += row('Unrest', p.unrest.toFixed(1));
  if (p.cores.length) h += row('Cores', p.cores.map(t => S.nations[t]?.name || t).join(', '));
  if (p.claims.length) h += row('Claims', p.claims.map(t => S.nations[t]?.name || t).join(', '));
  if (p.coreProgress) h += row('Coring', `${Math.round(p.coreProgress.months / 36 * 100)}%`);
  if (p.colony) h += row('Colony', `${Math.round(p.colony.settlers)} / 1000 settlers`);
  if (mine && !p.cores.includes(me.tag)) h += row('Core', p.coreProgress ? `coring ${Math.round(p.coreProgress.months / (CONFIG.economy.coreYears * 12) * 100)}%` : `<button data-act="coreHere">Create core (${coreCost(S, me, p)} ADM)</button>`);
  if (mine) { const b = [];
    if (p.unrest >= 3) b.push(`<button data-act="provoke:${p.id}" title="Rebels rise now, 50% larger; afterwards no unrest here for 10 years">Provoke revolt</button>`);
    if (p.id !== me.capital && devOf(p) >= 6) b.push(`<button data-act="concentrate:${p.id}" title="50 adm: this province loses half its development, the capital gains a quarter">Concentrate development</button>`);
    if (DLC.canTradeCompany(S, me, p)) b.push(`<button data-act="tradeCompany:${p.id}" title="Trade companies: double trade power, full goods, a tenth of the tax, governing capacity at 25%">${p.tc ? 'Leave trade company' : 'Add to trade company'}</button>`);
    if (DLC.isHorde(me) && !p.cores.includes(me.tag)) b.push(`<button data-act="raze:${p.id}" title="Destroy two-thirds of its development for monarch power and gold">Raze</button>`);
    if (b.length) h += `<div class="btns">${b.join('')}</div>`; }
  if (mine && p.unrest >= 1 && !((p.suppressUntil || 0) > S.day)) h += row('Unrest', `${p.unrest.toFixed(1)} <button data-act="suppressHere">Suppress (${Math.round(10 + p.unrest * 6)} MIL)</button>`);
  if (p.sa != null && p.sa >= 0) h += row('State', `${esc(stateName(S, p.sa))}${own ? (isTerritory(S, p) ? ' <span class="pill">territory: half income</span>' : ' <span class="pill">state</span>') : ''}${mine && isTerritory(S, p) ? ` <button data-act="makeState:${p.sa}">Make state (${stateCost(S, me, p.sa)} ADM)</button>` : ''}`);
  if (p.coal) h += row('Coal', 'coal seams — a furnace can be built once Industrialization is embraced');
  { const lv = fortLevel(S, p); const nm = lv >= 8 ? 'Fortress' : lv >= 6 ? 'Star Fort' : lv >= 4 ? 'Bastion' : lv >= 2 ? 'Castle' : 'Capital walls';
    if (lv || p.mothball) h += row('Fort', p.mothball ? 'mothballed (half upkeep, no defence)' : `${nm}, level ${lv}${lv >= 2 ? ' — zone of control: enemies cannot march past it' : ' — no zone of control'}`);
    if (p.own === S.player && p.bld?.fort && !S.nations[S.player].atWar) h += `<button class="btn" data-act="mothball:${p.id}">${p.mothball ? 'Restore fort' : 'Mothball fort'}</button>`; }
  if (p.siege) { const sg = p.siege; h += row('Siege', `${S.nations[sg.by]?.name || 'Rebels'} · day ${sg.days} · status +${sg.status || 0} · breach ${sg.breach || 0}${sg.last ? ` · last roll ${sg.last.die} (total ${sg.last.total}, ${sg.last.what})` : ''}`);
    h += `<div class="note">Every phase: 1d14 + status + general siege + artillery (max +5) − fort level${p.coast ? ' − 2 unless blockaded' : ''}. 12–13 shortage, 14+ breach, 20+ surrender.</div>`;
    if (sg.by === S.player) h += `<button class="btn" data-act="assault:${p.id}" ${sg.breach ? '' : 'disabled'}>Assault</button> <button class="btn" data-act="barrage:${p.id}">Barrage (50 mil)</button>`; }
  if (mine) {
    const c = devCost(p);
    h += `<div class="section"><h4>Develop (${c} points)</h4><div class="btns"><button data-act="dev:0" title="Spend ${c} Administrative power: +1 tax development (+${CONFIG.economy.taxPerDev} ducats a year)">Tax</button><button data-act="dev:1" title="Spend ${c} Diplomatic power: +1 production development (more goods, more trade value)">Production</button><button data-act="dev:2" title="Spend ${c} Military power: +1 manpower development (+${CONFIG.economy.manpowerPerDev} max manpower)">Manpower</button></div></div>`;
    const PB = p.building; if (PB) { const tot = PB.until - PB.start, pc = Math.min(100, Math.round(100 * (S.day - PB.start) / tot)); h += `<div class="section"><h4>Under construction</h4><div class="row"><span>${BUILDINGS[PB.b].name}</span><span>${Math.max(0, Math.ceil((PB.until - S.day) / 30.4))} months left</span></div><div class="bar"><i style="width:${pc}%"></i></div><div class="btns"><button data-act="cancelBuild:${p.id}" title="Half the cost is refunded">Cancel</button></div></div>`; }
    h += `<div class="section"><h4>Build</h4><div class="btns">${Object.entries(BUILDINGS).map(([k, b]) => p.bld[k] ? `<button disabled title="${b.fx}">${b.name} ✓</button>` : canBuild(me, p, k) ? `<button data-act="build:${k}" title="${b.fx}. Takes ${buildMonths(k, me)} months.">${b.name} (${buildingCost(k, me)})</button>` : (() => { const [c, lv] = buildingTech(k); return me.tech[c] < lv && !b.coal ? `<button disabled title="${b.fx}">${b.name} (${c.toUpperCase()} ${lv})</button>` : ''; })()).join('')}</div></div>`;
    const cm = CONFIG.military.cost;
    h += `<div class="section"><h4>Recruit</h4><div class="btns"><button data-act="recruit:inf">Infantry (${cm.inf})</button><button data-act="recruit:inf:5">5 Infantry</button><button data-act="recruit:cav">Cavalry (${cm.cav})</button>${me.tech.mil >= 7 ? `<button data-act="recruit:art">Artillery (${cm.art})</button>` : ''}<button data-act="mercs:4" title="Hire 4 mercenary regiments at once. They use no manpower, but cost more upkeep and reinforce with ducats.">Hire 4 mercenaries (${mercCost(me, 4)})</button></div></div>`;
    if (p.coast) h += `<div class="section"><h4>Shipyard</h4><div class="btns">${Object.entries(SHIPS).map(([k, t]) => `<button data-act="ship:${k}" title="${t.name}: ${t.cost} ducats, upkeep ${t.upkeep}/month">${t.name} (${t.cost})</button>`).join('')}</div></div>`;
    if (p.r !== me.rel) h += `<div class="btns"><button data-act="missionary" title="Convert this province to ${me.rel}. Costs 1 ducat a month; slower in developed provinces.">${me.missionary?.prov === selProv ? `Converting… ${Math.round(me.missionary.progress * 100)}%` : 'Send missionary'}</button></div>`;
  } else if (me && p.own && p.own !== S.player && !p.claims.includes(S.player) && !claimReach(S, me, p)) {
    h += `<div class="btns"><button data-act="fabricate" title="Takes a diplomat for 12 months">Fabricate claim (50 Diplo)</button></div>`;
  }
  if (me && p.own === S.player && p.cores.includes(S.player) && GV.hasParliament(S, me)) h += `<div class="btns"><button data-act="seat" title="A seat in Parliament: +10% tax, production and manpower here">${p.seat ? 'Remove the seat in Parliament' : `Give a seat in Parliament (${GV.seatsOf(S, me)}/${GV.maxSeats(S, me)})`}</button></div>`;
  if (me?.emperor && p.hreLand && p.own && !S.nations[p.own]?.hre && p.own !== S.player) h += `<div class="btns"><button data-act="demandUnlawful" title="A foreign realm holds imperial land. A much weaker realm will return it to the prince with a core on it; otherwise we gain a claim on it.">Demand unlawful territory</button></div>`;
  if (false) {
  } else if (me && !p.own) {
    h += `<div class="btns"><button data-act="colonize" ${colonistsOf(S, me) - coloniesActive(S, me.tag) > 0 ? '' : 'disabled title="No free colonist"'}>Send colonist</button></div>`;
  }
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
}
const row = (k, v) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;

function renderTab() {
  const el = $('#tab'), me = S.nations[S.player];
  let h = '';
  const KV = rows => `<div class="kv">${rows.map(([k, v, c]) => `<span>${k}</span><b class="${c || ''}">${v}</b>`).join('')}</div>`;
  const sect = (title, body) => `<div class="section"><h4>${title}</h4>${body}</div>`;
  if (!me && tab && !['ledger', 'log'].includes(tab)) { el.innerHTML = '<p class="note">Observer mode: the whole world is AI-controlled. Use the Ledger and Log to follow history.</p>'; return; }
  if (tab === 'court') {
    h += `<h3>${flagSVG(me, 30)} ${esc(me.name)}</h3><div class="note">${esc(GV.govLabel(S, me))} · ${me.rel} · ${me.techGroup.replace('_', ' ')} technology${me.emperor ? ' · Holy Roman Emperor' : me.hre ? ' · prince of the Empire' : ''}${me.subjectOf ? ` · ${({ union: 'junior partner of', tributary: 'tributary of', march: 'march of', appanage: 'appanage of', soyurghal: 'soyurghal of', brother: 'brother realm of' })[me.subjectType] || 'vassal of'} ${esc(S.nations[me.subjectOf]?.name || '')}` : ''}</div>`;
    if (S.doom?.[me.tag] !== undefined) h += sect(`Doom ${S.doom[me.tag].toFixed(0)}/100`, `<div class="bar loy ${S.doom[me.tag] > 50 ? 'low' : ''}"><i style="width:${S.doom[me.tag]}%"></i></div><p class="note">The gods must be fed. Doom rises every month; victories in battle (−3), conquered provinces (−5) and great sacrifices (−25, in Decisions) push it back. Above 50 it breeds unrest; at 100 the realm falls into crisis. Flower Wars give us a reason to fight every Mesoamerican neighbour.</p>`);
    if (me.daimyo) h += sect('Daimyo', `<p>We are a daimyo under the Shogun, ${esc(S.nations[me.daimyo]?.name || '')}. See the Shogunate button at the bottom right.</p>`);
    h += sect('Ruler', KV([['Name', esc(me.ruler.name)], ['House', esc(me.ruler.dynasty || '—')], ['Age', me.ruler.age], ['Administrative', me.ruler.adm], ['Diplomatic', me.ruler.dip], ['Military', me.ruler.mil]]));
    { const t = GV.govTypeOf(S, me), ch = GV.govChoices(S, me);
      h += sect('Government', `<div class="row"><span><b>${esc(t[1])}</b> (${esc(me.gov)})</span><span class="note">${esc(fxText(t[2]).map(x => x.text).join(', '))}</span></div>
        ${me.gov === 'republic' && me.termEnds ? `<p class="note">Elections in ${Math.max(0, Math.ceil((me.termEnds - S.day) / 365))} year(s): the best of three candidates is elected.</p>` : ''}
        <div class="btns">${ch.filter(x => x[0] !== t[0]).map(x => `<button data-act="govType:${x[0]}" title="${esc(fxText(x[2]).map(y => y.text).join(', '))}${x[4] ? '; has a Parliament' : ''}. 100 administrative power, once per 20 years.">Reform: ${esc(x[1])}</button>`).join('')}
        ${me.gov === 'monarchy' ? '<button data-act="govForm:republic" title="200 administrative power, −1 stability">Become a republic</button>' : me.gov === 'republic' ? '<button data-act="govForm:monarchy" title="200 administrative power, −1 stability">Become a monarchy</button>' : me.gov === 'tribal' ? '<button data-act="govForm:monarchy" title="Administrative technology 10, 200 administrative power, −1 stability">Centralize into a monarchy</button>' : ''}</div>`); }
    { const up = rankUpProblem(S, me), r = rankOf(me); h += sect('Government rank', `<div class="row"><span>${rankName(me)}${me.emperor ? ' (as Holy Roman Emperor)' : ''}</span><span>${rankDiplomats(me)} diplomats</span></div>${r < 3 && !me.emperor ? `<div class="btns"><button data-act="raiseRank" ${up ? `disabled title="${esc(up)}"` : ''}>Raise to ${RANK_NAMES[(me.govRank || 1) + 1]} (${(me.govRank || 1) === 1 ? '100 development, 25 prestige, 400 ducats' : '300 development, 50 prestige, 1,000 ducats'})</button></div>${up ? `<p class="note">${esc(up)}</p>` : ''}` : ''}<p class="note">Duchies have 2 diplomats, Kingdoms 3, Empires 4. The Emperor holds Empire rank while he wears the crown.</p>`); }
    h += sect('Heir', me.heir ? KV([['Name', esc(me.heir.name)], ['House', esc(me.heir.dynasty || me.ruler.dynasty || '—')], ['Age', me.heir.age + (me.heir.age < 15 ? ' (a regency council would rule until 15)' : '')], ['Administrative', me.heir.adm], ['Diplomatic', me.heir.dip], ['Military', me.heir.mil]]) : me.subjectType === 'union' ? '<p class="note">Our throne is held by our senior partner in the union.</p>' : ['monarchy', 'tribal'].includes(me.gov) ? `<p class="neg">There is no heir. If ${esc(me.ruler.name)} dies, a realm we are married to may inherit our throne. About 20% a year an heir is born while the ruler is 16–60.</p>${claimants(S, me).length ? `<p class="note">Claimants: ${claimants(S, me).map(c => `${esc(S.nations[c.tag].name)} ${c.chance}%`).join(', ')}</p>` : ''}` : '<p class="note">Our government has no hereditary heir.</p>');
    h += sect(`Stability ${me.stab}`, `${KV([['Prestige', Math.round(me.prestige)], ['War exhaustion', me.warExhaustion.toFixed(1), me.warExhaustion > 5 ? 'neg' : ''], ['Power projection', Math.round(me.powerProjection || 0)]])}<div class="btns"><button data-act="stab">Raise stability (${Math.round((100 + 20 * Math.max(0, me.stab)) * (1 + mod(me, 'stabCost')))} ADM)</button></div>`);
    h += sect('Advisors', `${['adm', 'dip', 'mil'].map(c => { const T = ADVISOR_TYPES[c], cur = advisorType(me, c); return `<div class="row"><span>${{ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c]}: <select data-advtype="${c}">${Object.entries(T).map(([k, [nm, fx]]) => `<option value="${k}" ${k === cur ? 'selected' : ''} title="${esc(fxText(fx).map(x => x.text).join(', '))}">${nm}</option>`).join('')}</select> level ${me.adv?.[c] || 0}</span><span><button data-act="adv:${c}:-1">−</button> <button data-act="adv:${c}:1">+</button></span></div><div class="note">${esc(fxText(T[cur][1]).map(x => x.text).join(', '))}${(me.adv?.[c] || 0) ? '' : ' (hire at level 1+ for the bonus)'}</div>`; }).join('')}<div class="note">Each level adds 1 power a month. Level 3 costs ${advisorPrice(S, 3).toFixed(1)} ducats a month, less with advisor-cost privileges.</div>`);
    h += sect('Monarch power', KV([['Administrative', Math.floor(me.pts.adm)], ['Diplomatic', Math.floor(me.pts.dip)], ['Military', Math.floor(me.pts.mil)]]));
    h += sect('National focus', `<p class="note">+2 monthly power of one kind, −1 to the other two. It can change every 25 years.</p><div class="btns">${['adm', 'dip', 'mil'].map(c => `<button data-act="focus:${c}" ${me.focus === c ? 'class="on" disabled' : ''}>${{ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c]}</button>`).join('')}<button data-act="focus:none" ${!me.focus ? 'disabled' : ''}>No focus</button></div>`);
    { const fo = ST.FAITH_CHOICES[me.rel], dt = S.defenders?.[me.rel];
      h += sect('Faith and army', `<button data-act="slacken" title="−5% professionalism: manpower recovers twice as fast for a year">Slacken recruitment standards</button>${KV([['Army professionalism', `${Math.round(me.professionalism || 0)}%`], ['Innovativeness', Math.round(me.innovativeness || 0)], ['Defender of the Faith', dt ? esc(S.nations[dt]?.name || dt) : 'none']])}
        ${fo ? `<p class="note">Faith: ${fo.map(([id, name, fx]) => `<button data-act="faith:${id}" ${me.faith === id ? 'class="on" disabled' : ''} title="${esc(fxText(fx).map(x => x.text).join(', '))}">${esc(name)}</button>`).join(' ')}</p>` : ''}
        ${!dt ? `<button data-act="defender" title="500 ducats. Bonuses grow with the number of independent realms of our faith.">Become Defender of the Faith (500)</button>` : ''}
        ${ST.isPrussian(me) ? `<p class="note">Militarization ${Math.round(me.militarization || 0)}% — at 100%: +10% discipline, −20% army upkeep, +20% reinforcement. <button data-act="militarize">Militarize (50 mil)</button></p>` : ''}
        ${GV.hasParliament(S, me) ? (() => { const D = me.debate, is = D && GV.PARL_ISSUES.find(x => x[0] === D.id);
          let p = `<p class="note"><b>Parliament</b>: ${GV.seatsOf(S, me)}/${GV.maxSeats(S, me)} seats assigned (each +10% tax, production and manpower in its province; assign them from a cored province's panel). `;
          if (D) p += `Debating the <b>${esc(is[1])}</b>: support ${D.support}% (50% passes it, ${Math.max(0, Math.ceil((D.until - S.day) / 30.4))} months left). Win votes:</p><div class="btns">${GV.BRIBES.map(([k, nm, cost]) => `<button data-act="bribe:${k}" title="${esc(cost(me))}: +12% support">${esc(nm)}</button>`).join('')}</div>`;
          else if ((me.parlNext || 0) > S.day) p += `Next session in ${Math.ceil((me.parlNext - S.day) / 365)} year(s).${me.parlIssue ? ` In force: ${esc(GV.PARL_ISSUES.find(x => x[0] === me.parlIssue)?.[1] || '')}.` : ''}</p>`;
          else p += `Parliament is sitting: put forward an issue within a year (or prestige −20). Each act lasts 10 years.</p><div class="btns">${GV.PARL_ISSUES.map(([id, name, fx]) => `<button data-act="parliament:${id}" title="${esc(fxText(fx).map(x => x.text).join(', '))}">${esc(name)}</button>`).join('')}</div>`;
          return p; })() : ''}`); }
    { const age = LG.ageOf(S.date.y), done = me.objectives?.[age.id] || [];
      h += sect(`${age.name} (${age.from}–${age.to > 1821 ? 1821 : age.to})`, `${LG.OBJECTIVES[age.id].map(([id, txt]) => `<div class="row"><span>${done.includes(id) ? '✔' : '○'} ${esc(txt)}</span></div>`).join('')}
        <p class="note">Complete 3 objectives of any age to start your one golden era: 50 years of +10% morale, −10% power costs and +10% goods.</p>
        ${me.goldenEraUsed ? `<p class="note">${(me.goldenUntil || 0) > S.date.y ? `Golden era until ${me.goldenUntil}` : 'Our golden era has passed.'}</p>` : `<button data-act="goldenEra" ${LG.canGoldenEra(S, me) ? '' : 'disabled'}>Start the golden era</button>`}
        ${S.hegemons && Object.keys(S.hegemons).length ? `<p class="note">Hegemons: ${Object.entries(S.hegemons).map(([k, t]) => `${k} — ${esc(S.nations[t]?.name || t)}`).join(', ')}</p>` : ''}
        ${me.revProgress > 5 ? `<p class="note neg">Revolutionary fervour: ${Math.round(me.revProgress)}/100</p>` : ''}`); }
    h += sect('Modifiers', me.mods.map(m => `<div class="row"><span>${esc(m.name)}</span><span class="note">${fxText(m.fx).map(x => esc(x.text)).join(', ')}</span></div>`).join('') || '<span class="note">None.</span>');
    h += `<div class="section"><button data-act="save">Download save</button></div>`;
  }
  if (tab === 'economy') {
    const i = me.income || {}, fl = forceLimit(S, me), r = regimentsOf(S, me.tag), regs = r.inf + r.cav + r.art;
    h += sect('Monthly income', KV([['Taxes', (i.tax || 0).toFixed(2)], ['Production', (i.prod || 0).toFixed(2)], ['Trade', (i.trade || 0).toFixed(2)], ['Crown estates', (i.court || 0).toFixed(2)]]));
    h += sect('Monthly expenses', KV([['Army upkeep', (i.army || 0).toFixed(2), regs > fl ? 'neg' : ''], ['Navy upkeep', (i.navy || 0).toFixed(2)], ['Forts', (i.forts || 0).toFixed(2)], ['Advisors', (i.advisors || 0).toFixed(2)], ['Interest', (i.interest || 0).toFixed(2), i.interest ? 'neg' : ''], ['Tribute to overlord', (i.tribute || 0).toFixed(2)], ['<b>Balance</b>', (i.net || 0).toFixed(2), (i.net || 0) < 0 ? 'neg' : 'pos']]));
    h += sect('Force limits', `${KV([['Regiments', `${regs} / ${fl}`, regs > fl ? 'neg' : ''], ['Ships', `${Object.values(shipCount(S, me.tag)).reduce((a, b) => a + b, 0)} / ${navalForceLimit(S, me)}`]])}${regs > fl ? `<p class="note neg">Over the land force limit by ${Math.round((regs / fl - 1) * 100)}%: upkeep ×${(1 + 3 * (regs - fl) / fl).toFixed(1)}, slower manpower recovery and rising inflation.</p>` : '<p class="note">Going over the force limit multiplies upkeep (every 10% over costs 30% more), slows manpower recovery and raises inflation.</p>'}`);
    { const os = ownedStates(S, me), lim = stateLimit(S, me);
      h += sect(`States ${me.states?.length || 0}/${lim}`, `<p class="note">Land in our states pays full taxes and manpower; territories outside them yield half but are calmer. Make a state from a province in it (costs administrative power; needs a core).</p><table class="tbl">${os.slice(0, 30).map(e => `<tr><td>${esc(stateName(S, e.k))}</td><td>${e.provs.length} prov · ${e.dev} dev</td><td>${me.states?.includes(e.k) ? `<span class="pill">state</span> <button data-act="revokeState:${e.k}">×</button>` : `<button data-act="makeState:${e.k}" ${e.cored ? '' : 'disabled title="Needs a core"'}>Make state (${stateCost(S, me, e.k)})</button>`}</td></tr>`).join('')}</table>`); }
    { const cheap = me.loans.filter(l => l.burgher).length, burg = me.estates?.burghers?.priv.includes('burgher_loans');
    h += sect('Loans and inflation', `${KV([['Treasury', Math.round(me.treasury)], ['Loans', `${me.loans.length} (${me.loans.reduce((s, l) => s + l.amt, 0)} ducats)`, me.loans.length ? 'neg' : ''], ['Interest', `${(loanRate(me) * 100).toFixed(1)}%${burg ? ` · burgher loans at 1%: ${5 - cheap} left` : ''}`], ['Inflation', (me.inflation * 100).toFixed(1) + '%', me.inflation > 0.05 ? 'neg' : ''], ...((me.bankruptUntil || 0) > S.day ? [['Bankrupt', `${Math.ceil((me.bankruptUntil - S.day) / 365)} years left`, 'neg']] : [])])}<div class="btns"><button data-act="takeLoan" title="Borrow about five months of income. Ten loans, or interest above income, means bankruptcy: 5 years of −50% morale, no manpower recovery, stability −3 and lost monarch power.">Take a loan</button><button data-act="repayLoan" ${me.loans.length ? '' : 'disabled'}>Repay a loan${me.loans[0] ? ` (${me.loans[0].amt})` : ''}</button><button data-act="reduceInflation" ${me.inflation > 0 && me.pts.adm >= 75 ? '' : 'disabled'} title="Spend 75 administrative power to cut inflation by 2%">Reduce inflation (75 adm)</button></div>`); }
    { const gc = me.gov_cap || { cap: LG.govCap(S, me), used: LG.govUsed(S, me) }, cl = LG.crownland(me), abs = Math.round(me.absolutism || 0), mx = Math.round(LG.maxAbsolutism(S, me));
    h += sect('Government', `${KV([['Governing capacity', `${gc.used} / ${gc.cap}`, gc.used > gc.cap ? 'neg' : ''], ['Crownland', `${cl}%`, cl < 20 ? 'neg' : cl > 50 ? 'pos' : ''], ['Absolutism', LG.absolutismOpen(S) ? `${abs} / ${mx}` : 'from 1620'], ['Mercantilism', `${me.mercantilism ?? 10}%`]])}
      <div class="note">States use governing capacity at full development, territories at 25%; courthouses (−25%) and town halls (−50%) lower it. Going over raises core cost, AE, advisor and stability costs. Below 20% crownland: −10% tax and unrest; above 50%: bonuses and higher maximum absolutism. Each point of mercantilism adds 0.5% provincial trade power.</div>
      <div class="btns"><button data-act="seizeLand" title="Take a fifth of every estate's land (loyalty −15, once every 5 years)">Seize land</button><button data-act="mercantilism" ${me.pts.dip >= 50 ? '' : 'disabled'}>Promote mercantilism (50 dip)</button></div>`); }
  }
  if (tab === 'unrest') {
    const mine = provsOf(S, me.tag).map(id => S.provinces[id]);
    const rebels = Object.values(S.armies).filter(a => a.owner === 'REB:' + me.tag);
    const held = mine.filter(p => typeof p.ctrl === 'string' && p.ctrl.startsWith('REB'));
    h += sect('Realm', KV([['Stability', me.stab, me.stab < 0 ? 'neg' : ''], ['Overextension', Math.round(me.overextension || 0) + '%', (me.overextension || 0) > 50 ? 'neg' : ''], ['War exhaustion', me.warExhaustion.toFixed(1), me.warExhaustion > 5 ? 'neg' : ''], ['Rebel armies', `${rebels.length} (${Math.round(rebels.reduce((s, a) => s + menOf(a), 0) / 1000)}k men)`, rebels.length ? 'neg' : ''], ['Provinces held by rebels', held.length, held.length ? 'neg' : '']]) + '<p class="note">Unrest above 5 can spark a revolt. Pretenders who hold our capital and a quarter of the realm for a year, or half of it for six months, depose our ruler; separatists who hold recently conquered land for a year restore their old realm. Overextension (uncored land) raises unrest everywhere.</p>');
    const restless = mine.filter(p => p.unrest > 0.5).sort((a, b) => b.unrest - a.unrest).slice(0, 30);
    h += sect('Unrest', restless.length ? `<table class="tbl"><tr><th>Province</th><th>Unrest</th><th>Revolt risk</th><th></th></tr>${restless.map(p => { const why = [!p.cores.includes(me.tag) && 'not a core', p.r !== me.rel && `${p.r} faith`, isTerritory(S, p) ? null : null, (p.suppressUntil || 0) > S.day && 'suppressed'].filter(Boolean).join(', ');
      return `<tr><td class="click" data-act="goto:${p.id}">${esc(p.name)}<br><span class="note">${why}</span></td><td class="${p.unrest >= 5 ? 'neg' : ''}">${p.unrest.toFixed(1)}</td><td>${p.unrest >= 5 ? ((p.unrest - 4) * 0.4).toFixed(1) + '%/mo' : '—'}</td><td>${(p.suppressUntil || 0) > S.day ? '' : `<button data-act="suppress:${p.id}" title="Send troops: unrest −5 for two years">Suppress (${Math.round(10 + p.unrest * 6)} MIL)</button>`}${p.r !== me.rel ? `<button data-act="goto:${p.id}">Missionary…</button>` : ''}</td></tr>`; }).join('')}</table>` : '<span class="note">The realm is calm.</span>');
    const uncored = mine.filter(p => !p.cores.includes(me.tag)).sort((a, b) => devOf(b) - devOf(a));
    h += sect(`Uncored provinces (${uncored.length})`, uncored.length ? `<p class="note">Newly won land must be cored before it is truly ours: until then it adds overextension, unrest and pays less. Coring costs administrative power and takes ${CONFIG.economy.coreYears} years.</p><table class="tbl">${uncored.slice(0, 40).map(p => `<tr><td class="click" data-act="goto:${p.id}">${esc(p.name)} <span class="note">${devOf(p)} dev</span></td><td>${p.coreProgress ? `coring ${Math.round(p.coreProgress.months / (CONFIG.economy.coreYears * 12) * 100)}%` : `<button data-act="coreP:${p.id}">Core (${coreCost(S, me, p)} ADM)</button>`}</td></tr>`).join('')}</table>` : '<span class="note">Every province is a core.</span>');
  }
  if (tab === 'trade') {
    const tv = tradeView(S, me), used = Object.keys(me.merch || {}).length;
    h += `<p class="note">Trade flows downstream through the nodes. In our home node we collect; elsewhere our power steers trade towards home, unless a merchant there collects (at half value). A merchant adds +2 trade power and +20% in its node. Light ships protect trade (+3% each).</p>`;
    h += sect(`Merchants ${used}/${maxMerchants(me)}`, `<table class="tbl"><tr><th>Node</th><th>Value</th><th>Our share</th><th>Merchant</th></tr>${tv.slice(0, 16).map(x => `<tr><td>${esc(x.name)}${x.home ? ' ★' : ''}</td><td>${x.value.toFixed(1)}</td><td>${(x.share * 100).toFixed(0)}%</td><td>${x.home ? '<span class="note">home</span>' : x.merchant ? `${x.merchant} <button data-act="merchant:${x.i}:recall">×</button>` : `<button data-act="merchant:${x.i}:steer">Steer</button><button data-act="merchant:${x.i}:collect">Collect</button>`}</td></tr>`).join('')}</table>`);
    h += sect('Trade income', KV([['This month', (me.income?.trade || 0).toFixed(2)], ['Trade power bonus', Math.round(mod(me, 'trade') * 100) + '%']]));
  }
  if (tab === 'tech') {
    h += sect('Technology', ['adm', 'dip', 'mil'].map(c => `<div class="row" title="${esc(TECH[c][Math.min(32, me.tech[c])]?.text || '')}"><span>${{ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c]} ${me.tech[c]}<br><span class="note">Next (${techYear(c, me.tech[c] + 1)}): ${esc(TECH[c][me.tech[c] + 1]?.text || 'all researched')}</span></span><button data-act="tech:${c}" ${me.pts[c] >= techCost(S, me, c) ? '' : 'disabled'}>Research (${techCost(S, me, c)})</button></div>`).join('') + `<p class="note">Each institution we have not embraced makes technology 10% more expensive.</p>`);
    h += sect('Institutions', INSTITUTIONS.map(inst => { const there = S.institutions.includes(inst.id), have = me.inst.includes(inst.id), pr = there ? instPresence(S, me, inst.id) : 0;
      return `<div class="row"><span><b>${esc(inst.name)}</b><br><span class="note">${there ? (have ? 'Embraced' : `Present in ${(pr * 100).toFixed(0)}% of our development`) : `Appears around ${inst.year}`}</span></span>${there && !have ? `<button data-act="embrace:${inst.id}" ${pr >= 0.1 ? '' : 'disabled'} title="Needs 10% presence; cost falls as it spreads">Embrace (${embraceCost(S, me, inst.id)})</button>` : have ? '<span class="pill">✓</span>' : ''}</div>`; }).join('') + '<p class="note">Institutions spread from province to province. They are embraced for free at 50% presence.</p>');
    h += `<div class="section"><div class="btns"><button class="primary" data-act="ideasWin">Ideas and policies (${ideasTaken(me)} ideas)</button></div></div>`;
  }
  if (tab === 'subjects') {
    const mine = alive(S).filter(x => x.subjectOf === me.tag);
    if (me.subjectOf) h += `<div class="section"><h4>Our overlord</h4>${flagSVG(S.nations[me.subjectOf], 20)} <b>${esc(S.nations[me.subjectOf].name)}</b> <span class="pill ${me.subjectType}">${({ union: 'personal union', tributary: 'tributary', march: 'march', appanage: 'appanage', soyurghal: 'soyurghal', brother: 'brother realm' })[me.subjectType] || 'vassal'}</span><p class="note">${({ union: 'We share a ruler. We follow their wars, and after 50 years they may integrate us.', tributary: 'We send them yearly tribute but fight our own wars. They cannot annex us.', march: 'We guard their frontier: +20% morale, +5% discipline, faster reinforcement. We pay no tribute and cannot be annexed.' })[me.subjectType] || 'We pay 10% of our taxes as tribute and fight in their wars.'}</p></div>`;
    h += sect('Our subjects', mine.length ? `<table class="tbl"><tr><th>Realm</th><th>Type</th><th>Years</th><th></th></tr>${mine.map(x => `<tr class="click" data-act="nation:${x.tag}"><td>${flagSVG(x, 16)} ${esc(x.name)}</td><td><span class="pill ${x.subjectType}">${({ union: 'Union', tributary: 'Tributary', march: 'March', appanage: 'Appanage', soyurghal: 'Soyurghal', brother: 'Brother realm' })[x.subjectType] || 'Vassal'}</span></td><td>${x.subjectSince || 0}</td><td>${(x.subjectSince || 0) >= 10 ? `<button data-act="annex:${x.tag}" title="Paid month by month: ${annexPlan(me, x).monthly} diplomatic power a month for ${annexPlan(me, x).months} months">${(ax => ax ? `Annexing ${ax.done}/${ax.months}${ax.stalled ? ' (paused: need diplomatic power)' : ''}` : false)(me.annexes?.find(a => a.tag === x.tag)) || `Annex (${annexPlan(me, x).total} DIP over ${annexPlan(me, x).months} months)`}</button>${me.annexes?.some(a => a.tag === x.tag) ? `<button data-act="cancelAnnex:${x.tag}">Stop</button>` : ''}` : ''}</td></tr>`).join('')}</table>` : '<span class="note">None.</span>');
    const all = alive(S).filter(x => x.subjectOf && S.nations[x.subjectOf]?.alive).sort((a, b) => S.nations[b.subjectOf].dev - S.nations[a.subjectOf].dev).slice(0, 40);
    h += sect('Subjects in the world', `<table class="tbl">${all.map(x => `<tr class="click" data-act="nation:${x.tag}"><td>${flagSVG(x, 14)} ${esc(x.name)}</td><td><span class="pill ${x.subjectType}">${({ union: 'union under', tributary: 'tributary of', march: 'march of', appanage: 'appanage of', soyurghal: 'soyurghal of', brother: 'brother realm of' })[x.subjectType] || 'vassal of'}</span></td><td>${flagSVG(S.nations[x.subjectOf], 14)} ${esc(S.nations[x.subjectOf].name)}</td></tr>`).join('')}</table><p class="note">The Subjects map mode shows overlords and their subjects; on the political map subjects carry thin stripes of their overlord's colour.</p>`);
  }
  if (tab === 'navy') {
    const c = shipCount(S, me.tag), nfl = navalForceLimit(S, me), tot = c.heavy + c.light + c.galley + c.transport;
    h += sect('Navy', `${KV([['Ships', `${tot} / ${nfl}`, tot > nfl ? 'neg' : ''], ['Heavy ships', c.heavy], ['Light ships', c.light], ['Galleys', c.galley], ['Transports', `${c.transport} (carry ${c.transport * 2} regiments)`], ['Upkeep', navalUpkeep(S, me).toFixed(2)]])}<p class="note">Build ships from a coastal province. Heavy ships fight, light ships protect trade, galleys are strong in inland seas, transports let armies cross the sea (2 regiments each). A hostile fleet that is stronger than ours blocks a sea zone for our armies, and fleets next to a besieged port speed up the siege.</p>`);
    for (const f of fleetsOf(S, me.tag)) { const sel = map.fleetSel === f.id, cc = {}; f.ships.forEach(x => cc[x.type] = (cc[x.type] || 0) + 1);
      h += `<div class="mission ${sel ? 'open' : ''}"><b style="cursor:pointer" data-act="fleet:${f.id}">Fleet in ${esc(S.provinces[f.loc].name)}</b><p>${Object.entries(cc).map(([k, v]) => `${v} ${SHIPS[k].name.toLowerCase()}${v > 1 ? 's' : ''}`).join(', ')}${f.path.length ? `, sailing to ${esc(S.provinces[f.path[f.path.length - 1]].name)}` : ''}${f.battle ? ', in battle' : ''}</p>${sel ? `<div class="btns"><button data-act="splitFleet:${f.id}">Split</button><button data-act="mergeFleets:${f.id}">Merge fleets here</button><button class="danger" data-act="scuttle:${f.id}">Scuttle</button></div><p class="note">Right-click a sea zone or coastal province to sail.</p>` : ''}</div>`; }
  }
  if (tab === 'diplomacy') {
    const t = selNation && S.nations[selNation]?.alive ? selNation : null;
    if (me) { const tasks = me.dipTasks || [], ax = me.annexes || [], lbl = k => ({ improve: 'Improving relations with', claim: 'Fabricating a claim on' })[k];
      h += `<div class="section"><h4>Diplomats ${dipBusy(me)}/${maxDiplomats(me)} busy · relations ${relationsUsed(S, me)}/${relationsLimit(me, S)}</h4>`;
      h += tasks.map((x, k) => `<div class="row"><span>${lbl(x.kind)} ${esc(x.kind === 'claim' ? S.provinces[x.target].name : S.nations[x.target]?.name || x.target)}</span><span>${Math.max(0, Math.ceil((x.until - S.day) / 30.4))} mo <button data-act="recall:${k}">Recall</button></span></div>`).join('');
      h += ax.map(a => `<div class="row"><span>Annexing ${esc(S.nations[a.tag]?.name || a.tag)}</span><span>${a.done}/${a.months}${a.stalled ? ' paused' : ''}</span></div>`).join('');
      if (!tasks.length && !ax.length) h += '<p class="note">All diplomats are at home. Improving relations (6 months), fabricating a claim (12 months) and each annexation keep one busy.</p>';
      if (relationsUsed(S, me) > relationsLimit(me, S)) h += `<p class="neg">Over the diplomatic relations limit: −${relationsUsed(S, me) - relationsLimit(me, S)} diplomatic power a month.</p>`;
      h += '</div>'; }
    if (!t) {
      h += '<p class="note">Click a nation on the map to see diplomatic options.</p>';
      if (me) {
        const line = (label, tags) => `<div class="section"><h4>${label}</h4>${tags.length ? tags.map(x => S.nations[x]).filter(x => x?.alive).map(x => `<div class="row click" data-act="nation:${x.tag}"><span>${flagSVG(x, 18)} ${esc(x.name)}</span><span class="note">opinion ${Math.round(opinion(S, x.tag, me.tag))}</span></div>`).join('') : '<span class="note">None.</span>'}</div>`;
        h += line('Allies', me.allies) + line('Rivals', me.rivals) + line('Subjects', alive(S).filter(x => x.subjectOf === me.tag).map(x => x.tag)) + line('Royal marriages', me.marriages || []) + line('Guaranteed', me.guarantees || []);
        const rivalsOfUs = alive(S).filter(x => x.rivals.includes(me.tag)).map(x => x.tag); h += line('Nations that rival us', rivalsOfUs);
        const angry = alive(S).filter(x => (x.ae[me.tag] || 0) >= 5).sort((a, b) => b.ae[me.tag] - a.ae[me.tag]).slice(0, 12);
        h += `<div class="section"><h4>Aggressive expansion</h4>${angry.length ? `<table class="tbl">${angry.map(x => `<tr class="click" data-act="nation:${x.tag}"><td>${flagSVG(x, 14)} ${esc(x.name)}</td><td class="${x.ae[me.tag] >= CONFIG.diplomacy.coalitionThreshold ? 'neg' : ''}">${x.ae[me.tag].toFixed(0)}</td></tr>`).join('')}</table>` : '<span class="note">No one fears us yet.</span>'}<p class="note">Taking land angers nearby realms (more if they share our faith; 1.5× when we take land of the Empire, as seen by its princes). At ${CONFIG.diplomacy.coalitionThreshold} they may join a coalition against us. It fades by ${CONFIG.diplomacy.aeDecayPerYear} a year.</p>${S.coalitions?.[me.tag]?.length ? `<p class="neg">Coalition against us: ${S.coalitions[me.tag].map(t => esc(S.nations[t]?.name || t)).join(', ')}</p>` : ''}</div>`;
        h += `<div class="section"><h4>Power projection</h4>${Math.round(me.powerProjection || 0)} <span class="note">(from rivals; at 25 and above it grants prestige and morale)</span></div>`;
      }
    }
    else {
      const n = S.nations[t];
      h += `<h3>${flagSVG(n, 30)} ${esc(n.name)}</h3><div class="note">${rankName(n)} · ${esc(n.ruler.name)}${n.ruler.dynasty ? ` of ${esc(n.ruler.dynasty)}` : ''} (${n.ruler.adm}/${n.ruler.dip}/${n.ruler.mil}) · heir: ${n.heir ? `${esc(n.heir.name)}, ${n.heir.age}` : 'none'} · rank #${n.rank || '-'} · ${n.nprov} provinces · ${n.dev} development · ${n.rel}</div>`;
      if (me && t !== S.player) { // trust, favours, personality, and who would defend them if we attacked
        h += row('Trust in us', Math.round(trust(S, t, S.player))) + row('Favours they owe us', Math.round(favors(S, S.player, t))) + row('Ruler', personalityOf(n).name);
        if (!atWarWith(S, S.player, t)) { const ld = [...likelyDefenders(S, S.player, t)].filter(([, p]) => p >= 0.1).sort((a, b) => b[1] - a[1]);
          h += row('Likely to defend them', ld.length ? ld.slice(0, 8).map(([x, p]) => `${esc(S.nations[x].name)} ${Math.round(p * 100)}%`).join(', ') : 'nobody'); } }
      h += row('Opinion of us', me ? opinion(S, t, S.player) : '-') + row('Military tech', n.tech.mil) + row('Allies', n.allies.map(a => S.nations[a]?.name).join(', ') || 'none') + row('Rivals', n.rivals.map(a => S.nations[a]?.name).join(', ') || 'none') + (n.subjectOf ? row('Subject of', S.nations[n.subjectOf].name) : '') + (me?.ae?.[t] ? '' : '') + (n.ae[S.player] ? row('Aggressive expansion vs us', n.ae[S.player].toFixed(0)) : '');
      if (me && t !== S.player) {
        const atWar = atWarWith(S, S.player, t), cb = casusBelli(S, S.player, t);
        h += `<div class="btns">${atWar ? '' : `<button class="danger" data-act="war:${t}">${hasTruce(S, S.player, t) ? 'Truce in effect' : `Declare war${cb ? ` (${cb.replace('_', ' ')})` : ' (no casus belli: −2 stability)'}`}</button>`}<button data-act="ally:${t}">${me.allies.includes(t) ? 'Break alliance' : 'Propose alliance'}</button><button data-act="rival:${t}">${me.rivals.includes(t) ? 'Remove rival' : 'Declare rival'}</button></div>`;
        h += `<div class="btns">${me.emperor && n.hre && t !== S.player ? `<button data-act="grace:${t}" title="Costs 1 imperial authority: their opinion of us +50 (decays 1 a month)">Bestow Imperial Grace</button>` : ""}<button data-act="improve:${t}" title="Spend 30 Diplomatic power: their opinion of us +12 (up to +50)">Improve relations</button><button data-act="marry:${t}" title="Opinion +25 both ways and a better chance of alliances. Needs related faiths and two monarchies.">${me.marriages?.includes(t) ? 'Royal marriage ✓' : 'Royal marriage'}</button><button data-act="guarantee:${t}" title="We join any war in which they are attacked. Their opinion of us rises.">${me.guarantees?.includes(t) ? 'Cancel guarantee' : 'Guarantee independence'}</button><button data-act="access:${t}" title="Lets our armies move through their land">${me.access?.includes(t) ? 'Military access ✓' : 'Ask for military access'}</button><button data-act="gift:${t}" title="Spend ducats: their opinion of us +25">Send gift</button><button data-act="insult:${t}" title="Their opinion of us −50 for 5 years. We gain prestige (more if they are our rival).">Insult</button><button data-act="supportRebels:${t}" title="2 ducats a month: unrest +2 in their realm">${me.supporting?.[t] ? 'Stop funding rebels' : 'Support rebels'}</button>${me.marriages?.includes(t) ? `<button data-act="breakMarriage:${t}">Break marriage</button>` : ''}${!n.subjectOf ? `<button data-act="vassalize:${t}" title="Needs their opinion ≥ 90, 100 DIP, and them much smaller than us">Offer vassalage</button>` : ''}${S.papacy?.controller === S.player && n.rel === 'catholic' ? `<button class="danger" data-act="excommunicate:${t}" title="Needs 100 papal influence">Excommunicate</button>` : ''}${n.subjectOf === S.player ? `<button data-act="annex:${t}" title="Spend ${Math.round(n.dev * 6)} Diplomatic power to take all their provinces peacefully (after 10 years as our subject)">Annex</button>` : ''}</div>`;
      }
    }
    if (me) {
      const wars = warsOf(S, S.player);
      h += `<div class="section"><h4>Wars</h4>${wars.length ? '' : '<span class="note">At peace.</span>'}`;
      for (const w of wars) {
        const side = w.att.includes(S.player) ? 'att' : 'def', ws = warScore(S, w) * (side === 'att' ? 1 : -1), leader = (side === 'att' ? w.att[0] : w.def[0]) === S.player;
        h += `<div class="mission"><b>${esc(w.name)}</b><p>Us: ${(side === 'att' ? w.att : w.def).map(x => S.nations[x]?.name).join(', ')}<br>Them: ${(side === 'att' ? w.def : w.att).map(x => S.nations[x]?.name).join(', ')}</p>${row('Warscore', `<b style="color:${ws >= 0 ? 'var(--ok)' : 'var(--war)'}">${ws.toFixed(0)}%</b>`)}`;
        if (leader) h += `<div class="btns"><button class="primary" data-act="peaceWin:${w.id}">Negotiate peace</button><button data-act="white:${w.id}">Offer white peace</button></div>`;
        if (leader) { // allies not yet in: call them, with what they will weigh
          const enemy = side === 'att' ? w.def[0] : w.att[0], defensive = side === 'def';
          for (const a of me.allies) { if (w.att.includes(a) || w.def.includes(a)) continue; const A = S.nations[a]; if (!A?.alive) continue;
            const called = w.called?.[a], fav = favors(S, S.player, a);
            const sc = o => ctaScore(S, a, S.player, enemy, defensive, { ...o, war: w });
            const c0 = sc({}), cp = sc({ promise: true }), cf = sc({ promise: !defensive, favor: true });
            const why = c => c.reasons.map(r => `${r.v > 0 ? '+' : ''}${r.v} ${r.text}`).join('\n');
            h += `<div class="row"><span>${flagSVG(A, 14)} ${esc(A.name)} <span class="note">trust ${Math.round(trust(S, a, S.player))}, favours ${Math.round(fav)}</span></span>${called ? '<span class="note">refused</span>' : `<span class="btns">
              <button data-act="cta:${w.id}:${a}:0:0" title="${esc(why(c0))}" class="${c0.ok ? 'primary' : ''}">Call (${c0.score >= 0 ? '+' : ''}${c0.score})</button>
              ${defensive ? '' : `<button data-act="cta:${w.id}:${a}:1:0" title="${esc(why(cp))}\n\nIf the peace gives them no land, their trust in us falls by 20." class="${cp.ok ? 'primary' : ''}">Promise land (${cp.score >= 0 ? '+' : ''}${cp.score})</button>`}
              ${fav >= 10 ? `<button data-act="cta:${w.id}:${a}:${defensive ? 0 : 1}:1" title="${esc(why(cf))}\n\nSpends 10 favours." class="${cf.ok ? 'primary' : ''}">Call in favours (${cf.score >= 0 ? '+' : ''}${cf.score})</button>` : ''}</span>`}</div>`; }
        }
        else h += `<div class="btns"><button class="primary" data-act="peaceWin:${w.id}" title="A separate peace with the enemy leader: concessions or a white peace take us out of the war">Negotiate a separate peace</button></div>`;
        h += '</div>';
      }
      h += '</div>';
    }
  }
  if (tab === 'military') {
    if (!me) { el.innerHTML = '<p class="note">Observer mode.</p>'; return; }
    const st = unitStats(me), r = regimentsOf(S, me.tag);
    h += `<h3>Army</h3>${row('Regiments', `${r.inf} infantry, ${r.cav} cavalry, ${r.art} artillery`)}${row('Force limit', forceLimit(S, me))}${row('Morale', st.morale.toFixed(2))}${row('Discipline', Math.round(st.discipline * 100) + '%')}${row('Combat width', st.width)}${row('Army tradition', Math.round(me.armyTradition))}`;
    const r2 = regimentsOf(S, me.tag), fl2 = forceLimit(S, me);
    if (r2.inf + r2.cav + r2.art > fl2) h += `<p class="note neg">Over the force limit: upkeep and inflation are rising.</p>`;
    h += `<p class="note">Select an army, then press Move (or the M key) and click the province it should go to. With the "next click moves it" box ticked, just select the army and click. Right-click also works (shift + right-click adds a waypoint). If a move is impossible, a red note says why. Each province feeds a number of regiments set by its development and terrain (its supply limit); bigger stacks suffer attrition. Crossing the sea needs transports.</p>`;
    for (const a of Object.values(S.armies).filter(a => a.owner === S.player)) {
      const sel = map.armySel === a.id, c = { inf: 0, cav: 0, art: 0 }; a.regs.forEach(x => c[x.type]++);
      h += `<div class="mission ${sel ? 'open' : ''}"><b style="cursor:pointer" data-act="army:${a.id}">${Math.round(menOf(a) / 100) / 10}k at ${esc(S.provinces[a.loc].name)}</b><p>${c.inf} inf, ${c.cav} cav, ${c.art} art · supply ${a.regs.length}/${supplyLimit(S, S.provinces[a.loc], a.owner)}${a.attrition > 0.005 ? ` · <span class="neg">attrition ${(a.attrition * 100).toFixed(1)}%</span>` : ''}${a.path.length ? `, marching to ${esc(S.provinces[a.path[a.path.length - 1]].name)}` : ''}${a.battle ? ', in battle' : ''}${a.general ? `. General ${esc(a.general.name)} (fire ${a.general.fire}, shock ${a.general.shock}, manoeuvre ${a.general.man}, siege ${a.general.siege})` : ''}${a.regs.some(r => r.merc) ? `, ${a.regs.filter(r => r.merc).length} mercenary` : ''}</p>${sel ? `<div class="btns"><button data-act="drill:${a.id}" title="Drill while standing still: up to +10% damage dealt and −25% damage taken (now ${Math.round(a.drill || 0)}%)">${a.drilling ? 'Stop drilling' : 'Drill army'} (${Math.round(a.drill || 0)}%)</button>${me.tech.adm >= 15 ? `<button data-act="forcedMarch:${a.id}" title="+50% speed, 2 military power per province entered">${a.forced ? 'Stop forced march' : 'Forced march'}</button>` : ''}<button data-act="split:${a.id}">Split</button><button data-act="merge:${a.id}">Merge armies here</button>${a.general ? '' : `<button data-act="general:${a.id}" title="Spend 50 Military power on a general. Skill depends on army tradition.">Recruit general</button>`}<button class="danger" data-act="disband:${a.id}">Disband</button></div>` : ''}</div>`;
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
  if (g.c) return goalChecks(S, S.nations[S.player], { goal: g }).map(c => c.text).join('; ');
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
  const pickable = Object.entries(IDEA_GROUPS).filter(([id]) => !me.ideas.groups.some(g => g.id === id) && groupAllowed(me, id));
  for (let k = 0; k < 8; k++) {
    const g = me.ideas.groups[k];
    if (g) { const G = IDEA_GROUPS[g.id];
      h += `<div class="igroup ${G.cat}"><h4>${esc(G.name)} <small>${G.cat.toUpperCase()}</small></h4><div class="pips">${G.ideas.map((_, j) => `<i class="${j < g.taken ? 'on' : ''}"></i>`).join('')}</div><ul>`;
      G.ideas.forEach((i, j) => { if (j <= g.taken) h += `<li class="${j < g.taken ? 'on' : ''}">${esc(i.name)}<small>${fxText(i.fx).map(p => esc(p.text)).join(', ')}</small></li>`; });
      h += `</ul>${g.taken < G.ideas.length ? `<button data-act="buyIdea:${g.id}" ${me.pts[G.cat] >= cost ? '' : 'disabled'}>Adopt idea (${cost} ${G.cat.toUpperCase()})</button>` : `<div class="fxl">Complete: ${fxHtml(G.bonus)}</div>`}</div>`;
    } else if (k < slots) h += `<div class="igroup empty"><div>Empty slot<div class="pickgrid">${pickable.map(([id, G]) => `<button data-act="pickGroup:${id}" title="${esc(G.ideas.map(i => i.name).join(', '))}">${esc(G.name)}</button>`).join('')}</div></div></div>`;
    else h += `<div class="igroup empty locked">Unlocks at administrative technology ${[4, 7, 10, 13, 16, 19, 22, 25][k]}</div>`;
  }
  h += `</div><h3 style="margin:18px 0 4px">Quick picks</h3><table class="tbl"><tr><th>Goal</th><th>Administrative</th><th>Diplomatic</th><th>Military</th></tr>${QUICK_PICKS.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table><h3 style="margin:18px 0 4px">Policies</h3><p class="note">Finishing two idea groups that work together unlocks a policy. Up to ${MAX_POLICIES} per category; each costs 1 power a month.</p><div class="policies">`;
  const avail = policiesAvailable(me);
  for (const p of POLICIES) { const on = me.ideas.policies.includes(p.id), ok = avail.includes(p);
    h += `<div class="policy ${on ? 'on' : ok ? '' : 'off'}"><b>${esc(p.name)}</b><div class="note">${esc(IDEA_GROUPS[p.a].name)} + ${esc(IDEA_GROUPS[p.b].name)} · ${p.cat.toUpperCase()}</div><div class="fxl">${fxHtml(p.fx)}</div>${ok ? `<button data-act="policy:${p.id}">${on ? 'Abandon' : 'Enact'}</button>` : ''}</div>`; }
  h += `</div></div></div>`;
  if (force || el._h !== h) { el._h = h; el.innerHTML = h; }
}
// ---------------- estates window ----------------
function renderEstates(force) {
  const me = S?.nations[S.player], el = $('#estatesBody'); if (!me || $('#estates').hidden) return;
  let h = `<p class="note">Estates above 60 loyalty grant their bonus; below 30 they hurt the realm. Privileges raise loyalty and influence. An estate with more than 80 influence and low loyalty may revolt.</p><p class="note">Crownland: <b>${LG.crownland(me)}%</b> — below 20% costs tax and order, above 50% helps absolutism. <button data-act="seizeLand">Seize land</button></p><div class="estgrid">`;
  for (const k of estatesFor(me)) { const E = ESTATES[k], e = me.estates[k]; if (!e) continue;
    h += `<div class="estate"><h3>${estateName(me, k)}</h3>Loyalty ${Math.round(e.loyalty)}<div class="bar loy ${e.loyalty < 30 ? 'low' : ''}"><i style="width:${e.loyalty}%"></i></div>Influence ${Math.round(e.influence)}<div class="bar"><i style="width:${e.influence}%"></i></div>`;
    h += `<div class="fxl">Loyal: ${fxHtml(E.good)}</div><div class="fxl" style="margin-bottom:6px">Disloyal: ${fxHtml(E.bad)}</div>`;
    if (LG.ESTATE_LAND[k] != null) h += `<div class="fxl">Land: ${e.land ?? LG.ESTATE_LAND[k]}% <button data-act="grantLand:${k}" title="Give 5% crownland: loyalty +10">Grant land</button></div>`;
    for (const [id, name, fx, loy, inf, land] of E.priv) { const on = e.priv.includes(id);
      h += `<div class="priv"><span>${esc(name)}<br><span class="fxl">${fxHtml(fx)} · loyalty +${loy}, influence +${inf}${land ? ` · takes ${land}% crownland` : ''}</span></span><button data-act="${on ? 'revoke' : 'grant'}:${k}:${id}">${on ? 'Revoke' : 'Grant'}</button></div>`; }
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
  h += `<p>Imperial authority ${H.ia.toFixed(0)}/100</p><div class="bar"><i style="width:${H.ia}%"></i></div><p class="note">${mem.length} members. Authority grows slowly in peace and falls when princes fight each other, heretics sit in the Diet, or foreigners hold imperial land.</p>`;
  { const v = electorVotes(S); h += `<p>Next reform: <b>${reformCost(S)}</b> authority, a majority of electors, and 10 years since the last. Electors in favour: <b>${v.yes}/${v.total}</b> ${v.who.map(([t, y]) => `<span class="pill ${y ? 'ok' : 'bad'}" title="${esc(S.nations[t].name)}">${t}</span>`).join(' ')}</p><ol class="reforms">`; }
  HRE_REFORMS.forEach((r, k) => { h += `<li class="${k < H.reforms.length ? 'done' : k === H.reforms.length ? 'next' : ''}"><b>${esc(r.name)}</b><br><span class="note">${esc(r.text)}</span></li>`; });
  h += `</ol>${me?.emperor && next ? `<button class="primary" data-act="reform" ${H.ia >= reformCost(S) ? '' : 'disabled'}>Pass ${esc(next.name)}</button>` : ''}`;
  { // the next election: whom each elector backs, and our own vote when we are one
    const V = H.votes || {}, tally = {}; for (const c of Object.values(V)) if (c) tally[c] = (tally[c] || 0) + 1;
    h += `<h4>Imperial election</h4><p class="note">When the Emperor dies, the candidate with most elector votes is elected. Electors weigh opinion, alliances, marriages, faith and the Emperor's authority each year.</p><table class="tbl"><tr><th>Elector</th><th>Votes for</th></tr>`;
    for (const e of alive(S).filter(n => n.elector && n.hre)) {
      const c = S.nations[V[e.tag]];
      h += `<tr><td>${flagSVG(e, 14)} ${esc(e.name)}</td><td>${e.tag === S.player
        ? `<select data-change="hreVote">${imperialCandidates(S).filter(x => x.tag !== e.tag).sort((a, b) => b.dev - a.dev).map(x => `<option value="${x.tag}" ${x.tag === V[e.tag] ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`
        : c ? `${flagSVG(c, 14)} ${esc(c.name)}` : '—'}</td></tr>`;
    }
    h += `</table><p>Standing: ${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([t, k]) => `${esc(S.nations[t]?.name || t)} <b>${k}</b>`).join(', ') || '—'}</p></section>`;
  }
  const P = S.papacy || { inf: {} }, ctrl = S.nations[P.controller];
  const top = Object.entries(P.inf).filter(([t]) => S.nations[t]?.alive && S.nations[t].rel === 'catholic').sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (me && RL.canDismantle(S, me)) h += `<section><h3>Dismantle the Empire</h3><p class="note">We hold the Emperor's capital and every elector capital not allied to us.</p><button data-act="dismantleHRE">Dismantle the Holy Roman Empire</button></section>`;
  h += `<section><h3>The Papacy</h3><p>Controller: ${ctrl ? `${flagSVG(ctrl, 22)} <b>${esc(ctrl.name)}</b>` : 'none'}</p><p class="note">Catholic realms gain influence each month. Whoever has the most each New Year controls the Curia: diplomatic reputation +1, −20% aggressive expansion, −10% advisor and stability cost, −5% technology cost, yearly prestige. The controller can excommunicate Catholic rulers.</p><table>${top.map(([t, v]) => `<tr class="${t === S.player ? 'me' : ''}"><td>${flagSVG(S.nations[t], 16)} ${esc(S.nations[t].name)}</td><td>${v.toFixed(0)}</td></tr>`).join('')}</table>`;
  if (me?.rel === 'catholic') h += `<p>Our influence: ${(P.inf[me.tag] || 0).toFixed(0)}</p><button data-act="curia">Invest in the Curia (50 ducats, +10 influence)</button><p class="note">Papal favours (20 years, 30 influence):</p>${PAPAL_BUFFS.map(([id, name, fx]) => `<button data-act="papal:${id}" title="${esc(fxText(fx).map(x => x.text).join(', '))}">${esc(name)}</button>`).join(' ')} <button data-act="papal:stab">Stability +1 (50 influence)</button>${P.controller === me.tag ? `<p class="note">Golden Bull (one per pope, for every Catholic realm):</p>${DLC.GOLDEN_BULLS.map(([id, name]) => `<button data-act="bull:${id}" ${P.bull?.pope === P.since ? 'disabled' : ''}>${esc(name)}</button>`).join(' ')}` : ''}`;
  h += `</section>`;
  const C = S.celestial, ce = C && S.nations[C.tag];
  h += `<section><h3>Mandate of Heaven</h3>${ce ? `<p>${flagSVG(ce, 22)} Emperor of China: <b>${esc(ce.name)}</b></p><p>Mandate ${C.mandate.toFixed(0)}/100</p><div class="bar loy ${C.mandate < 50 ? 'low' : ''}"><i style="width:${C.mandate}%"></i></div>` : ''}<p class="note">Above 50 the Emperor enjoys lower stability costs, more taxes and less unrest; below 50 the realm grows restless. The Mandate rises with stability and peace, and falls with war, debt and occupation. Whoever takes Beijing from a failing Emperor can claim it.</p></section></div>`;
  if (C?.tag === me?.tag) h = h.replace(/<\/section><\/div>$/, '') + `<p class="note">Celestial reforms passed: ${(C.reforms || []).length}/5. Each needs 70 mandate and costs 30.</p><button data-act="celestial" ${C.mandate >= 70 ? '' : 'disabled'}>Pass a Celestial reform</button></section></div>`;
  // one institution per window, opened from the buttons at the bottom right
  { const parts = h.replace('<div class="wgrid">', '').split('<section>').filter(x => x.trim()); const k = { hre: 0, papacy: 1, mandate: 2 }[worldTab] || 0;
    let extra = '';
    if (k === 0) extra = `<h4 style="margin-top:12px">Princes of the Empire</h4><div class="members">${mem.sort((a, b) => b.dev - a.dev).map(x => `<span class="mem" data-act="nation:${x.tag}">${flagSVG(x, 16)} ${esc(x.name)}${x.elector ? ' <span class="pill">elector</span>' : ''}${x.emperor ? ' <span class="pill union">emperor</span>' : ''}</span>`).join('')}</div>`;
    h = `<div class="wone"><section>${parts[k].replace(/<\/div>\s*$/, '')}${extra}</div>`;
    $('#world h2').textContent = ['Holy Roman Empire', 'The Papacy', 'Mandate of Heaven'][k];
    if (worldTab === 'shogunate') { const G = S.shogun, sh = G && S.nations[G.tag], ds = daimyos(S).sort((a, b) => b.dev - a.dev);
      h = `<div class="wone"><section>${G?.unified ? '<p>Japan has been unified; the age of the daimyos is over.</p>' : sh ? `<p>${flagSVG(sh, 22)} Shogun: <b>${esc(sh.name)}</b></p><p>Shogunate authority ${G.authority.toFixed(0)}/100</p><div class="bar"><i style="width:${G.authority}%"></i></div><p class="note">Every Japanese clan is a daimyo under the Shogun. While authority is 60 or more the daimyos may not fight each other; at 50 or more they pay the Shogun 5% of their taxes. Wars between daimyos wear authority down. If the Shogun loses Kyoto, the daimyo holding it takes the title. Whoever holds 85% of Japan can unify it (Decisions).</p><h4>Daimyos</h4><div class="members">${ds.map(x => `<span class="mem" data-act="nation:${x.tag}">${flagSVG(x, 16)} ${esc(x.name)} <span class="note">${x.dev}</span></span>`).join('')}</div>` : '<p>There is no Shogun.</p>'}</section></div>`;
      $('#world h2').textContent = 'The Shogunate'; } }
  if (worldTab === 'succession') {
    const R = successionRisks(S);
    h = `<div class="wone"><section><p class="note">Monarchs without an heir. If one dies, a new house usually takes the throne. Rarely (about 1 in 10), a realm tied by royal marriage inherits it in a personal union, and the other claimants may go to war over it. Death risk is the chance this year.</p>`;
    h += R.length ? `<table class="tbl"><tr><th>Realm</th><th>Ruler</th><th>Age</th><th>Death risk</th><th>Possible heirs to the throne</th></tr>${R.slice(0, 40).map(({ n, cl, risk }) => `<tr class="click${n.tag === S.player ? ' me' : ''}" data-act="nation:${n.tag}"><td>${flagSVG(n, 16)} ${esc(n.name)}</td><td>${esc(n.ruler.name)} <span class="note">${esc(n.ruler.dynasty || '')}</span></td><td>${n.ruler.age}</td><td>${risk}%</td><td>${cl.map(c => `${flagSVG(S.nations[c.tag], 14)} ${esc(S.nations[c.tag].name)} ${c.chance}%${c.kin ? ' (kin)' : ''}`).join(', ')}${cl.length > 1 ? ' <b class="neg">war likely</b>' : ''}</td></tr>`).join('')}</table>` : '<p>No throne is at risk: every heirless monarch lacks royal marriages to a foreign house.</p>';
    h += '</section></div>'; $('#world h2').textContent = 'Succession Crises';
  }
  if (force || el._h !== h) { el._h = h; el.innerHTML = h; }
}

// ---------------- outliner (right side): our armies, fleets and wars ----------------
function renderOutliner() {
  const el = $('#outliner'), me = S?.nations[S.player]; if (!me || el.hidden) return;
  const armies = Object.values(S.armies).filter(a => a.owner === me.tag), fleets = fleetsOf(S, me.tag), wars = warsOf(S, me.tag);
  let h = `<h4>Armies (${armies.length})</h4>` + armies.map(a => `<div class="o ${map.armySel === a.id ? 'sel' : ''}" data-o="a:${a.id}"><span>${esc(S.provinces[a.loc].name)}${a.path.length ? ' →' : ''}${a.battle ? ' ⚔' : ''}</span><b>${(menOf(a) / 1000).toFixed(1)}k</b></div>`).join('');
  h += `<h4>Fleets (${fleets.length})</h4>` + fleets.map(f => `<div class="o ${map.fleetSel === f.id ? 'sel' : ''}" data-o="f:${f.id}"><span>${esc(S.provinces[f.loc].name)}${f.path.length ? ' →' : ''}${f.battle ? ' ⚔' : ''}</span><b>${f.ships.length}</b></div>`).join('');
  if (wars.length) h += `<h4>Wars</h4>` + wars.map(w => { const side = w.att.includes(me.tag) ? 1 : -1; return `<div class="o" data-o="w:${w.id}"><span>${esc(w.name)}</span><b>${(warScore(S, w) * side).toFixed(0)}%</b></div>`; }).join('');
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
}

// ---------------- peace negotiations (EU4-style) ----------------
const peace = { war: null, mode: 'demand', sel: new Set(), target: null };
function openPeace(warId, target) { peace.war = warId; peace.sel.clear(); const w = S.wars.find(x => x.id === warId); const side = w.att.includes(S.player) ? 'att' : 'def', leader = (side === 'att' ? w.att[0] : w.def[0]) === S.player; peace.target = target || (side === 'att' ? w.def[0] : w.att[0]); peace.mode = !leader ? 'concede' : warScore(S, w) * (side === 'att' ? 1 : -1) < -10 && peace.target === (side === 'att' ? w.def[0] : w.att[0]) ? 'concede' : 'demand'; $('#peace').hidden = false; renderPeace(); }
function renderPeace() {
  const el = $('#peaceBody'), w = S.wars.find(x => x.id === peace.war); if (!w) { $('#peace').hidden = true; return; }
  const my = w.att.includes(S.player) ? 'att' : 'def', leader = (my === 'att' ? w.att[0] : w.def[0]) === S.player, enemyLeader = my === 'att' ? w.def[0] : w.att[0];
  if (!(my === 'att' ? w.def : w.att).includes(peace.target)) peace.target = enemyLeader;
  const separate = !leader || peace.target !== enemyLeader, leaving = leader ? peace.target : S.player;
  if (!leader && peace.mode === 'demand') peace.mode = 'concede';
  const winSide = peace.mode === 'concede' ? (my === 'att' ? 'def' : 'att') : my;
  const o = separate ? peaceOptions(S, w, winSide, [leaving]) : peaceOptions(S, w, winSide), ws = warScore(S, w) * (my === 'att' ? 1 : -1);
  const chosenP = o.provinces.filter(c => peace.sel.has('p:' + c.id)), chosenI = o.items.filter(it => peace.sel.has('i:' + it.type + ':' + (it.tag || 'x')));
  const cost = chosenP.reduce((s, c) => s + c.cost, 0) + chosenI.reduce((s, it) => s + it.cost, 0);
  const enemy = S.nations[separate && leader ? peace.target : enemyLeader];
  const conn = connectedDeal(S, chosenP);
  let verdict;
  if (separate) { const wl = separateWillingness(S, w, leaving);
    if (leader) verdict = conn ? ['no', conn] : (cost <= Math.max(0, wl.willing) || (cost === 0 && wl.willing >= -10)) ? ['ok', `${enemy.name} will accept a separate peace (willing up to ${Math.max(0, wl.willing)}%)`] : ['no', `${enemy.name} refuses: willing to give up to ${Math.max(0, wl.willing)}%${wl.capitalHeld ? '' : ' (its capital is not occupied: −30)'}`];
    else { const need = Math.max(0, Math.round(wl.willing * 0.6)); verdict = conn ? ['no', conn] : cost >= need ? ['ok', `${enemy.name} will let us leave the war`] : ['no', `${enemy.name} wants at least ${need}% from us to let us leave (we offer ${cost}%)`]; } }
  else if (peace.mode === 'concede') { const acc = peaceAcceptance(S, w, winSide, 0); const need = Math.round(Math.min(100, Math.max(0, acc.ws)) * 0.6); verdict = conn ? ['no', conn] : cost >= need ? ['ok', `${enemy.name} will accept`] : ['no', `${enemy.name} wants at least ${need}% (we offer ${cost}%)`]; }
  else { const acc = peaceAcceptance(S, w, winSide, cost); const capNote = acc.capitalHeld ? '' : ' Their capital is not occupied (−30).'; verdict = conn ? ['no', conn] : cost > 100 ? ['no', 'More than 100% of warscore'] : acc.ok ? ['ok', `${enemy.name} will accept (willing up to ${acc.willing}%)`] : ['no', `${enemy.name} refuses: willing to give up to ${acc.willing}%.${capNote}`]; }
  const ae = peace.mode === 'demand' ? aePreview(S, w, winSide, chosenP) : [];
  const byOwner = new Map(); for (const c of o.provinces) { const t = S.provinces[c.id].own; (byOwner.get(t) || byOwner.set(t, []).get(t)).push(c); }
  let h = `<div class="ptop"><div>${flagSVG(S.nations[w.att[0]], 26)} <b>${esc(w.name)}</b> ${flagSVG(S.nations[w.def[0]], 26)}<span class="note"> · reason: ${esc((w.cb || 'none').replace('_', ' '))}</span></div><div class="wsbar"><i style="left:50%;width:${Math.abs(ws) / 2}%;${ws < 0 ? `transform:translateX(-100%)` : ''};background:${ws >= 0 ? 'var(--ok)' : '#c0473a'}"></i><span>Warscore ${ws.toFixed(0)}%</span></div>
    <div class="btns">${leader ? `<button class="${peace.mode === 'demand' ? 'on' : ''}" data-act="pMode:demand">Demand</button>` : ''}<button class="${peace.mode === 'concede' ? 'on' : ''}" data-act="pMode:concede">Offer concessions</button></div>
    <div class="btns"><span class="note">${leader ? 'Negotiate with:' : `We are not the war leader: a separate peace with ${esc(S.nations[enemyLeader].name)} takes us out of the war.`}</span>${leader ? (my === 'att' ? w.def : w.att).map(t => `<button class="${peace.target === t ? 'on' : ''}" data-act="pTarget:${t}" title="${t === enemyLeader ? 'Their war leader: ends the whole war' : 'A separate peace: only this realm leaves the war'}">${flagSVG(S.nations[t], 14)} ${esc(S.nations[t].name)}${t === enemyLeader ? ' (leader)' : ''}</button>`).join('') : ''}</div></div>`;
  h += `<div class="pgrid"><div class="pcol"><h4>${peace.mode === 'demand' ? 'Provinces we can demand' : 'Provinces we can give up'}</h4>`;
  for (const [t, list] of byOwner) h += `<div class="powner">${flagSVG(S.nations[t], 16)} ${esc(S.nations[t]?.name || t)}</div>` + list.sort((a, b) => b.cost - a.cost).map(c => { const p = S.provinces[c.id], on = peace.sel.has('p:' + c.id); return `<label class="pitem ${on ? 'on' : ''}" data-act="pTog:p:${c.id}"><span>${on ? '☑' : '☐'} ${esc(p.name)}${p.ctrl === c.to ? ' <span class="pill">occupied</span>' : ''}${p.cores.includes(c.to) ? ' <span class="pill union">core</span>' : p.claims.includes(c.to) ? ' <span class="pill">claim</span>' : ''}</span><span class="note">${devOf(p)} dev · ${c.cost}%</span></label>`; }).join('');
  if (!o.provinces.length) h += '<p class="note">None: occupy provinces, or hold claims or cores on them.</p>';
  h += `</div><div class="pcol"><h4>Other terms</h4>${o.items.map(it => { const k = 'i:' + it.type + ':' + (it.tag || 'x'), on = peace.sel.has(k); return `<label class="pitem ${on ? 'on' : ''}" data-act="pTog:${k}"><span>${on ? '☑' : '☐'} ${esc(it.label)}</span><span class="note">${it.cost}%</span></label>`; }).join('') || '<p class="note">None available.</p>'}
    <h4 style="margin-top:12px">Summary</h4><div class="kv"><span>Cost</span><b class="${cost > 100 ? 'neg' : ''}">${cost}%</b><span>Warscore</span><b>${ws.toFixed(0)}%</b></div>
    <p class="verdict ${verdict[0]}">${verdict[0] === 'ok' ? '✓' : '✗'} ${esc(verdict[1])}</p>
    ${ae.length ? `<h4>Aggressive expansion</h4><table class="tbl">${ae.slice(0, 8).map(([t, v]) => `<tr><td>${flagSVG(S.nations[t], 14)} ${esc(S.nations[t].name)}</td><td>+${v.toFixed(1)}${(S.nations[t].ae[S.player] || 0) + v >= CONFIG.diplomacy.coalitionThreshold ? ' <span class="neg">coalition risk</span>' : ''}</td></tr>`).join('')}</table>` : ''}
    <div class="btns" style="margin-top:10px"><button class="primary" data-act="pSend" ${cost > 0 && cost <= 100 ? '' : 'disabled'}>${peace.mode === 'demand' ? 'Send demand' : 'Offer terms'}</button>${separate ? '<button data-act="pWhite">Separate white peace</button>' : `<button data-act="white:${w.id}">White peace</button>`}</div></div></div>`;
  el.innerHTML = h;
}
