/* 茶水表｜全台 22 縣市（20 區）
   地圖：MapLibre GL JS 4.7.1＋內政部 20 m DEM 地形圖磚；所有圖層都是本站的 GeoJSON，不用外部底圖
   不需要字型伺服器：地名與設施名稱用 canvas 畫成圖示（symbol icon），所以不用 text-field */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
const narrow = () => matchMedia('(max-width:860px)').matches;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const abs = p => new URL(p, location.href).href;
const fmt1 = v => (v == null || isNaN(v) ? '—' : Number(v).toFixed(1));

// 現代地圖誌配色：低飽和灰藍紙感海洋 (#e6ecef) × 溫潤米白陸地 (#f7f5ef) × 深靛藍水系 (#1d5b79)
const PAL = { sea: '#e6ecef', land: '#f7f5ef', landFar: '#eceae2', border: '#c2bfb5', town: '#c4c1b7', vill: '#dad7ce', river: '#1d5b79', riverArea: '#c8dfe7',
  water: '#367c98', silt: '#b3834a', clean: '#1d5b79', rust: '#9e3f33', ink: '#182026', muted: '#68747d', green: '#1d5b79', paper: '#f9f8f4', support: '#4b6882' };
const PLANT_COL = ['#1d5b79', '#3d7c8f', '#5d7e6c', '#825d2e'];
const PARK_COL = { sci: '#c46835', ind: '#d48a5a', plan: '#e2b48d' };   // 園區：低飽和赭橘系
const PARK_BOX_COL = ['match', ['get', 't'], 0, '#b55622', 1, '#c46835', 2, '#d47f4a', '#a84b1c'];
const HOME_COL = '#e8c85e', HOME_EDGE = '#9e7914';   // 選的地方：溫潤編輯金黃
const LIGHT = {
  '水情正常': { name: '藍燈・水情正常', color: '#3f6fb5', text: '正常供水。' },
  '水情稍緊': { name: '綠燈・水情提醒', color: '#3f8f4f', text: '加強水源調度、提醒節約用水，原則上不影響供水。' },
  '一階限水': { name: '黃燈・減壓供水', color: '#d6b20f', text: '夜間離峰時段降低水壓（例如 22 時到隔天 5 時），高樓層或管線末端可能水比較小。' },
  '二階限水': { name: '橙燈・減量供水', color: '#d9781e', text: '停供噴水池、洗車等非必要用水，大用水戶減量供水。' },
  '三階限水': { name: '紅燈・分區輪流供水', color: '#c2382b', text: '分區輪流停水或定時供水；2021 年 6 月新竹曾實施「供五停二」。' }
};

const CORE_FILES = {
  counties: 'geo/tw_counties.geojson', riv2: 'tw/rivers2.json', plain: 'data/plain.json',
  alert: 'data/water_alert_hsinchu.json', alerts: 'data/alerts.json', tiles: 'tw/base/tiles.json', res: 'data/reservoirs.json', tb: 'tw/base_meta.json',
  places: 'data/places.json', pk: 'tw/parks_flow.json'
};
const STAGE1_FILES = {
  towns: 'geo/hc_towns.geojson', vill: 'geo/hc_villages.geojson', rivers: 'tw/rivers.geojson',
  basins: 'geo/basins.geojson', catch: 'geo/catchments.geojson', resw: 'geo/reservoirs_water.geojson',
  parks: 'geo/parks.geojson', nodes: 'geo/nodes.geojson', paths: 'geo/paths.geojson', support: 'geo/support.geojson',
  J: 'data/journeys.json', drinks: 'geo/drinks.geojson', icatch: 'geo/intake_catchments.geojson',
  flow: 'tw/flow.json', water2: 'tw/water2.json', use: 'data/daily_use.json',
  kh: 'kh/kh_app.json', tn: 'tn/tn_app.json', ml: 'ml/ml_app.json',
  kl: 'tw/r/kl.json', tp: 'tw/r/tp.json', nt: 'tw/r/nt.json', ty: 'tw/r/ty.json', tc: 'tw/r/tc.json', ch: 'tw/r/ch.json', nl: 'tw/r/nl.json', yl: 'tw/r/yl.json', cy: 'tw/r/cy.json', pt: 'tw/r/pt.json', il: 'tw/r/il.json', hl: 'tw/r/hl.json', tt: 'tw/r/tt.json', ph: 'tw/r/ph.json', km: 'tw/r/km.json', lc: 'tw/r/lc.json'
};
const STAGE2_FILES = {
  terrain: 'geo/terrain_meta.json', khTerrain: 'kh/terrain_meta.json', riverA: 'geo/river_areas.geojson',
  prot: 'geo/protect_zones.geojson', dwz: 'geo/drinking_zones.geojson', canal: 'geo/canals.geojson',
  sgw: 'geo/sgw_sites.geojson', wq: 'geo/wq_stations.geojson', up: 'geo/upstream_paths.geojson',
  pout: 'geo/plant_outlines.geojson', fuliu: 'geo/fuliu.geojson',
  pen: 'geo/penalties.geojson', penD: 'data/penalties.json', pen2: 'tw/penalties2.json',
  cmp: 'data/reservoir_compare.json', status: 'data/_status.json',
  rday: 'data/reservoir_daily.json', stories: 'data/stories.json', narr: 'data/narration.json'
};
const RG_SEED = {
  kl: ['基隆', ['基隆市'], [121.74, 25.13]], tp: ['臺北', ['臺北市'], [121.56, 25.04]], nt: ['新北', ['新北市'], [121.58, 24.97]],
  ty: ['桃園', ['桃園市'], [121.25, 24.93]], hc: ['新竹', ['新竹市', '新竹縣'], [121.06, 24.74]], ml: ['苗栗', ['苗栗縣'], [120.86, 24.49]],
  tc: ['臺中', ['臺中市'], [120.85, 24.22]], ch: ['彰化', ['彰化縣'], [120.49, 23.97]], nl: ['南投', ['南投縣'], [120.98, 23.84]],
  yl: ['雲林', ['雲林縣'], [120.43, 23.68]], cy: ['嘉義', ['嘉義市', '嘉義縣'], [120.50, 23.46]], tn: ['臺南', ['臺南市'], [120.34, 23.17]],
  kh: ['高雄', ['高雄市'], [120.57, 22.93]], pt: ['屏東', ['屏東縣'], [120.62, 22.52]], il: ['宜蘭', ['宜蘭縣'], [121.67, 24.66]],
  hl: ['花蓮', ['花蓮縣'], [121.46, 23.82]], tt: ['臺東', ['臺東縣'], [121.08, 22.84]], ph: ['澎湖', ['澎湖縣'], [119.58, 23.57]],
  km: ['金門', ['金門縣'], [118.37, 24.44]], lc: ['馬祖', ['連江縣'], [119.95, 26.16]]
};
const D = {};
const FC = (features = []) => ({ type: 'FeatureCollection', features });
const PEN_COL = '#a63d2f', PEN_COL2 = '#cfa098';   // 水污染裁罰：焦糖赭紅（取水口上游／其他）
let STAGE1_DONE = false, STAGE2_DONE = false, READY_P = null, EXTRAS_P = null;
const TEA_CBS = [], TEA_RG_CBS = [];
const LOAD = { n: 0, of: Object.keys(STAGE1_FILES).length, bad: [], again: null, dead: false };   // 第二批的進度；bad：重試後仍連不上的檔；dead：地圖開不起來
async function fetchBatch(obj, tick) {   // 每個檔最多試三次；回傳連不上的檔。伺服器說沒有這個檔（4xx）就當作沒有，不再等
  const bad = [];
  await Promise.all(Object.entries(obj).map(async ([k, u]) => {
    for (let i = 1; ; i++) {
      try { const r = await fetch(u); if (!r.ok) throw new Error(r.status); D[k] = await r.json(); break; }
      catch (e) {
        const gone = /^4\d\d$/.test(e.message); if (!gone && i < 3) { await sleep(600 * i * i); continue; }
        D[k] = null; if (!gone) { bad.push(k); console.warn('讀不到', u, e); return; } console.warn('沒有這個檔', u); break;
      }
    }
    if (tick) tick();
  }));
  return bad;
}
async function loadAll(files, tick) {   // 連不上時停在這裡，畫面給「再試一次」；按了或網路恢復，只補讀缺的檔
  for (let need = files; ;) {
    const bad = await fetchBatch(need, tick); if (!bad.length) return;
    LOAD.bad = bad; syncWait();
    await new Promise(go => { LOAD.again = go; window.addEventListener('online', go, { once: true }); });
    LOAD.bad = []; LOAD.again = null; syncWait();
    need = Object.fromEntries(bad.map(k => [k, files[k]]));
  }
}
function ensureStubs() {
  for (const k of ['counties', 'towns', 'vill', 'rivers', 'riverA', 'basins', 'catch', 'icatch', 'resw', 'prot', 'dwz', 'canal', 'parks', 'nodes', 'paths', 'support', 'pout', 'sgw', 'wq', 'up', 'drinks', 'fuliu', 'pen', 'facAll', 'subs']) D[k] ||= FC();
  D.J ||= { journeys: {}, intakes: {}, upstream: {} };
  D.penD ||= { facilities: [], by_intake: {} };
  D.pen2 ||= { facilities: [], by_intake: {} };
}
function pushStage1Sources() {
  if (!MAP_READY || !map) return;
  const townPts = FC(D.towns.features.map(f => ({ type: 'Feature', properties: { code: f.properties.code, town: f.properties.town }, geometry: { type: 'Point', coordinates: [f.properties.lon, f.properties.lat] } })));
  const sets = {
    counties: D.counties, towns: D.towns, townpts: townPts, vill: villFC(), rivers: D.rivers,
    basins: D.basins, catch: D.catch, icatch: D.icatch, resw: D.resw, parks: D.parks, parkbox: parkBoxes(),
    nodes: D.nodes, support: D.support, suplbl: supLabels(), drinks: D.drinks, fac: D.facAll, subs: D.subs
  };
  for (const [k, data] of Object.entries(sets)) if (map.getSource(k)) map.getSource(k).setData(data || FC());
}
function pushStage2Sources() {
  if (!MAP_READY || !map) return;
  const sets = {
    riverA: D.riverA, prot: D.prot, dwz: D.dwz, canal: D.canal, pout: D.pout,
    sgw: D.sgw, wq: D.wq, fuliu: D.fuliu, pen: D.pen, mov: movAreas()
  };
  for (const [k, data] of Object.entries(sets)) if (map.getSource(k)) map.getSource(k).setData(data || FC());
  buildMovMarkers();
}
function loadStage1() {
  return (READY_P ||= (async () => {
    await loadAll(STAGE1_FILES, () => { LOAD.n++; syncWait(); });
    ensureStubs();
    if (D.riv2) {
      const hasR2 = D.rivers.features.some(f => f.properties?._r2);
      if (!hasR2) D.rivers.features.push(...D.riv2.map(([rg, name, a]) => ({ type: 'Feature', properties: { name, rank: 1, rg, _r2: 1 }, geometry: { type: 'LineString', coordinates: unenc(a) } })));
    }
    mergeRegions(); mergeFlow(); index();
    if (!RG_MOVED) REGION = initRegion();   // 等資料時已經點了別的縣市，就留在那裡
    STAGE1_DONE = true; FIDX = null; ALLFAC = null;
    pushStage1Sources();
    fillCounties();
    buildBadges(); buildEntries(); buildFacList(); buildParks(); renderCards(); syncLegend(); renderStat(); syncDemoBtn();
    if (MAP_READY) { initSupportFlows(); if (!WANT) readHash(); paintFocus(); }
    syncWait(); settle();
    setTimeout(() => loadStage2(), 120);
  })());
}
function loadStage2() {
  return (EXTRAS_P ||= (async () => {
    await loadAll(STAGE2_FILES);
    ensureStubs();
    if (D.pen2?.facilities?.length) {
      const have = new Set(D.pen.features.map(f => f.properties.id));
      for (const F of D.pen2.facilities) if (!have.has(F.id)) D.pen.features.push({ type: 'Feature', properties: { id: F.id, name: F.name, n: F.n, up: 1, rg: 'x' }, geometry: { type: 'Point', coordinates: [F.lon, F.lat] } });
    }
    for (const F of PEN().facilities || []) PENF.set(F.id, F);
    for (const F of D.pen2?.facilities || []) if (!PENF.has(F.id)) PENF.set(F.id, { ...F, p2: 1 });
    STAGE2_DONE = true;
    pushStage2Sources();
    if (SEL) { renderPens(); renderEvents(); }
    syncWait();
  })());
}

/* ================= 啟動（三階段漸進載入：首屏 <300KB 立即開圖） ================= */
async function boot() {
  bindDoors();   // 資料還沒到，首頁的按鈕就能按
  await loadAll(CORE_FILES);
  ensureStubs();
  // 首屏先以核心縣市輪廓＋主幹河川立即繪製台灣，避免阻塞在 9MB+ 次要資料
  for (const f of D.counties.features) f.properties.hc = true;
  if (D.riv2) D.rivers = FC(D.riv2.map(([rg, name, a]) => ({ type: 'Feature', properties: { name, rank: 1, rg, _r2: 1 }, geometry: { type: 'LineString', coordinates: unenc(a) } })));
  for (const [rg, [name, counties, dot]] of Object.entries(RG_SEED)) {
    const L = D.places?.regions?.[rg];
    if (!REGIONS[rg]) REGIONS[rg] = { name, counties, view: L ? { ...L.v, pitch: lowEnd ? 0 : L.v.pitch } : { center: dot, zoom: 9.5, pitch: lowEnd ? 0 : 48, bearing: -12 }, bounds: L?.b || TW_B };
    if (!RG_DOT[rg]) RG_DOT[rg] = L?.o || dot;
    if (!RG_COL[rg]) RG_COL[rg] = L?.k || ['#f7f5ef', '#1d5b79'];
    if (!RG_DRINK[rg]) RG_DRINK[rg] = L?.l || '點選檢視當地水源與淨水場';
    if (L?.d) DEMO[rg] ||= L.d;
  }
  initTiles();
  index();
  REGION = initRegion();
  makeMap();
  buildUI();
  if (WANT) waitCam(); else if (PARK0 && PVIEW === 'park') openPk('pk-hsp');
  waitHash();
  loadStage1();   // 立即在背景串流完整 22 縣市水文資料，不阻塞首屏顯示
}

/* ================= 先反應，資料到了再補 =================
   按下去馬上換畫面、鏡頭先飛過去；水源、數字、裁罰一律等資料到了才寫，不先猜。
   WANT 只記最後一次想看的，後按的蓋掉先按的；離開這個畫面（換頁、回首頁）就取消 */
let WANT = null, RG_MOVED = false, PARK0 = false;
const LATE = new Map();   // 飲料頁裡先選了、要等資料才列得出來的清單：資料到了依序重畫
const SK = t => `<div class="sk" role="status"><span class="vhide">${esc(t)}</span><i></i><i></i><i></i></div>`;
const townRows = c => D.places?.towns?.[c] || [];
const townAt = (c, t) => { const x = townRows(c).find(r => r[0] === t); return x ? [x[2], x[3]] : null; };
const townsOf = c => {   // 鄉鎮依官方代碼排序；村里資料還沒到就用地名表
  const T = TOWN[c]; if (!T) return townRows(c).map(r => r[0]);
  const first = t => T[t].reduce((m, f) => (f.properties.code < m ? f.properties.code : m), '~');
  return Object.keys(T).sort((x, y) => first(x).localeCompare(first(y)));
};
const countiesAll = () => RG_ORDER().flatMap(k => REGIONS[k].counties).filter(c => townsOf(c).length);
function fillCounties() {   // 已經選好的不清掉
  const sc = $('selCounty'), v = sc.value, L = countiesAll(); if (L.length && sc.options.length !== L.length + 1) { sc.innerHTML = '<option value="">縣市</option>' + L.map(c => `<option>${esc(c)}</option>`).join(''); sc.value = v; if (sc.value !== v) sc.value = ''; }
  if (!sc.value && REGION !== 'hc' && REGIONS[REGION].counties.length === 1) sc.value = REGIONS[REGION].counties[0];
  const st = $('selTown'), t = st.value; if (st.options.length < 2 || !t) { fillTowns(); if (t) st.value = t; } else fillVills();
}
function waitFor(o) {   // o：{ title, ll 中心點, run 資料到了要做的事, drink, hash }
  if (WANT?.hash && !o.hash) dropHash();
  WANT = { ...o, pend: PEND }; ENTRY = o.drink || PEND?.shop ? 'drink' : 'home';
  if (PKS.on) closeInfo(); if (PN !== 'home') showPanel('home');
  setView('wait'); syncWait(); waitCam();
}
function waitCam() { if (map && WANT?.ll) { flyPt(WANT.ll, 11, mapPad(), reduceMotion ? 0 : 1500, { pitch: 0, bearing: 0 }); ripple(WANT.ll, true); } }
const dropHash = () => history.replaceState(null, '', location.pathname + location.search);
function settle() {   // 資料到齊：先補飲料頁的清單，再做最後一次想看的。人在別的面板時先不打擾，回來再做
  if (!STAGE1_DONE) return;
  const L = [...LATE.values()]; LATE.clear(); L.forEach(f => f());
  if (!$('findList').hidden) findRun();
  if (!WANT || PN !== 'home') return;
  const w = WANT; WANT = null; clearRipple(); withPend(w.pend, w.run);
  if (PVIEW === 'wait') { setView(ENTRY); $('geoMsg').textContent = `沒有找到「${w.title}」的資料，請重新選一次。`; }   // 沒有結果就退回原本的畫面
}
const DEAD = '這個瀏覽器可能不支援立體地圖（WebGL）。請重新整理，或換一個瀏覽器打開。';
function syncWait() {
  const dead = LOAD.dead, bad = dead || LOAD.bad.length > 0, w = WANT, note = $('loadNote');
  if (w) {
    $('pdTitle').textContent = w.title; $('pdH').textContent = dead ? '地圖打不開' : bad ? '資料沒有載到' : w.drink ? '正在找這瓶飲料的水從哪裡來' : '正在找這裡的水從哪裡來';
    $('pdN').textContent = dead ? DEAD : bad ? '網路可能斷了。你選的還留著，連上以後會自動補讀，也可以按「再試一次」。' : `已載入 ${LOAD.n} 份，共 ${LOAD.of} 份資料`;
    $('pdBar').firstElementChild.style.transform = `scaleX(${LOAD.n / LOAD.of})`;
  }
  $('pendCard').classList.toggle('bad', bad); $('pdRetry').hidden = !bad;
  const t = dead ? DEAD : bad ? '有些資料沒有載到，網路可能斷了。' : STAGE1_DONE ? '' : PVIEW === 'drink' ? '瓶裝飲料和工廠還在載入，手搖飲可以先選。' : PVIEW === 'home' && RG_MOVED ? `${REGIONS[REGION].name}的淨水場和水路還在載入，可以先選鄉鎮市區。` : '';
  note.hidden = !t || PVIEW === 'wait'; note.classList.toggle('bad', bad); if (note.firstElementChild.textContent !== t) note.firstElementChild.textContent = t; $('lnRetry').hidden = !bad;
}
function bindDoors() {
  document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => setView(b.dataset.go); });
  document.querySelectorAll('[data-try]').forEach(b => { b.onclick = () => tryDemo(b.dataset.try); });
  $('pdRetry').onclick = $('lnRetry').onclick = () => (LOAD.dead ? location.reload() : LOAD.again?.());
  const t = window.__tap; window.__tap = null; window.__up = true; if (t) { t.classList.remove('tapped'); t.click(); }   // 程式載好之前就按的那一下
}
function waitHash() {   // 分享的連結（#v 開頭是村里代碼）：先飛到那個鄉鎮
  const m = /^#v(\d{8})\d*$/.exec(location.hash); if (!m || STAGE1_DONE || WANT || PVIEW !== 'start') return;
  for (const [c, L] of Object.entries(D.places?.towns || {})) { const x = L.find(r => r[1] === m[1]); if (x) return waitFor({ title: c + x[0], ll: [x[2], x[3]], hash: 1, run: readHash }); }
}

/* ================= 索引 ================= */
const V = new Map(), TOWN = {}, NODE = new Map(), RESV = new Map();
function index() {
  V.clear(); for (const k in TOWN) delete TOWN[k]; NODE.clear(); RESV.clear(); CHAIN.clear();
  for (const f of D.vill.features) {
    const p = f.properties; V.set(p.code, f);
    ((TOWN[p.c] ||= {})[p.t] ||= []).push(f);
  }
  for (const k in TOWN) for (const t in TOWN[k]) TOWN[k][t].sort((a, b) => a.properties.v.localeCompare(b.properties.v, 'zh-Hant'));
  for (const f of D.nodes.features) NODE.set(f.properties.id, f.properties);
  for (const r of (D.res?.items || [])) RESV.set(r.id, r);
  // 高雄四家工廠的完整水源：每家一個「虛擬淨水場」id（fc-…），位置和名稱沿用真正的淨水場，旅程與水路另外一份
  for (const c of D.kh?.chains?.items || []) { const n = NODE.get(c.plant); if (!n) continue; CHAIN.set(c.id, c); NODE.set(c.id, { ...n, id: c.id, chainOf: c.plant }); }
  const u = D.res?.updated_at;
  if (u) { const d = new Date(u); $('updated').innerHTML = `<i aria-hidden="true"></i>${Date.now() - d > 4 * 864e5 ? '水情停在' : '水情更新'} ${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
}

/* ================= 地圖 ================= */
let map, MAP_READY = false;
const NONE = ['==', ['get', 'kind'], '__none__'];
const ROAD_F = ['<=', ['get', 'r'], ['step', ['zoom'], 2, 10.5, 3, 11.5, 4]];   // 縮小時只留主要道路
const MAIN_LBL = ['any', ['in', ['get', 'kind'], ['literal', ['reservoir', 'weir', 'desal']]], ['==', ['get', 'main'], true], ['in', ['get', 'id'], ['literal', ['twc3-1', 'twc3-2', 'twc3-3', 'twc3-4', 'twc3-14', 'twc3-15',
  'kh-pingding', 'kh-kaotan', 'kh-wenggongyuan', 'kh-fengshan', 'kh-chengqinghu', 'kh-luzhu', 'kh-lingkou', 'kh-nanhua']]]];
const VIEW ={ center: [121.07, 24.77], zoom: 9.75, pitch: lowEnd ? 0 : 52, bearing: -12 };

/* ================= 地區：新竹、苗栗、臺南、高雄 =================
   其他地區的資料（kh/kh_app.json、tn/tn_app.json、ml/ml_app.json）和新竹同一種格式，載入後併進同一套圖層與面板；
   每個要素帶 rg（'kh'、'tn'、'ml'），新竹的沒有 rg */
const REGIONS = { hc: { name: '新竹', counties: ['新竹市', '新竹縣'], view: VIEW, bounds: [[119.85, 23.95], [122.1, 25.45]] } };
const TW_B = [[119.36, 21.88], [122.02, 25.34]], TW_LOCK = [[106, 6], [136, 36]];   // 全台視角（開站第一眼）與它的拖曳範圍
const RG_ALL = ['kl', 'tp', 'nt', 'ty', 'hc', 'ml', 'tc', 'ch', 'nl', 'yl', 'cy', 'tn', 'kh', 'pt', 'il', 'hl', 'tt', 'ph', 'km', 'lc'];   // 縣市選單的順序：西半部由北到南、東部、離島
const EXTRA = RG_ALL.filter(x => x !== 'hc');
let REGION = 'hc';
const rgOf = p => (p && p.rg) || 'hc';
const countyRg = c => Object.keys(REGIONS).find(k => REGIONS[k].counties.includes(c)) || 'hc';
const RD = () => (REGION !== 'hc' ? D[REGION] : null);   // 目前地區的資料檔（新竹是 null）
const hashRg = () => { const h = location.hash.slice(1); return EXTRA.includes(h) && REGIONS[h] ? h : null; };
function mergeRegions() {
  for (const rg of EXTRA) {
    const R = D[rg]; expandRg(R); addSubs(R); if (!R || !R.vill) { D[rg] = null; continue; }
    if (D.alerts?.regions) R.alert = D.alerts.regions[rg] || null;   // 每天更新的燈號，蓋掉各區檔案裡的舊紀錄
    REGIONS[rg] = { name: R.name || rg, counties: R.counties || [], view: { ...R.view, pitch: lowEnd ? 0 : R.view.pitch }, bounds: R.bounds };
    for (const f of R.nodes?.features || []) { const p = f.properties; if (p.lon == null) [p.lon, p.lat] = f.geometry.coordinates; }
    for (const k of ['towns', 'vill', 'nodes', 'paths', 'riverA', 'basins', 'catch', 'resw', 'prot', 'dwz', 'support']) {
      if (!R[k]?.features?.length) continue;
      (D[k] ||= FC()).features.push(...R[k].features);
    }
    (D.facAll ||= FC()).features.push(...(R.fac?.features || []).map(f => ({ ...f, properties: { rg, ...f.properties } })));
    D.J ||= {};
    for (const k of ['journeys', 'intakes', 'upstream']) Object.assign(D.J[k] ||= {}, R.J?.[k] || {});
    for (const [k, src] of [['res', R.res], ['rday', R.rday]]) {
      if (!src?.items) continue;
      D[k] ||= { items: [] }; const have = new Set(D[k].items.map(i => i.id));
      for (const i of src.items) if (!have.has(i.id)) D[k].items.push({ ...i, rg });
    }
    for (const f of D.counties?.features || []) if (REGIONS[rg].counties.includes(f.properties.name)) f.properties.hc = true;   // 這些縣市也用亮色陸地
  }
}
function initRegion() {
  if (hashRg()) return hashRg();
  const m = /^#v(\d{6,})$/.exec(location.hash), f = m && V.get(m[1]);
  return f ? rgOf(f.properties) : 'hc';
}
// 換地區：限制可拖曳範圍、切換只屬於某一區的面板內容；fly＝鏡頭飛到該區全景
function setRegion(rg, fly) {
  if (!REGIONS[rg]) return; RG_MOVED = true;
  const changed = rg !== REGION; REGION = rg;
  syncRegionUI();
  if (map) {
    // 12-23：全台一張地圖，不再把鏡頭鎖在某一區
    if (fly) { resetPad(); map.flyTo({ ...REGIONS[rg].view, duration: reduceMotion ? 0 : 1800, essential: true }); }
  }
  buildParks(); if (!OVER() || SEL || fly) loadDetail(rg);
  if (changed) { MIX_I = -1; applyToggles(); if (!SEL) renderCards(); buildFacList(); }
  syncBadges(); syncDemoBtn(); syncWait();
  TEA_RG_CBS.forEach(fn => { try { fn(REGION); } catch (e) { /* noop */ } });
}
function syncRegionUI() {
  document.querySelectorAll('.rgsw [data-rg]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.rg === REGION)); b.hidden = !REGIONS[b.dataset.rg]; });
  document.querySelectorAll('[data-only]').forEach(el => { el.hidden = !el.dataset.only.split(' ').includes(REGION); });
  $('stage')?.setAttribute('aria-label', OVER() ? '台灣水路地圖' : `${REGIONS[REGION].name}水路地圖`);
  syncLayerUI();
}
// 使用者按標題列的「新竹／高雄」：清掉目前選的地方，飛到那一區
function switchRegion(rg) {
  if (!REGIONS[rg]) return;
  if (rg === REGION) { $('homeBtn').click(); return; }
  clearSel(); setRegion(rg, true);
  history.replaceState(null, '', rg === 'hc' ? location.pathname + location.search : '#' + rg);
  const sc = $('selCounty'), cs = REGIONS[rg].counties;
  sc.value = cs.length === 1 && townsOf(cs[0]).length ? cs[0] : ''; fillTowns();
}
function clearSel() {
  setTimeout(paintSubs, 0);
  pkClose();
  jtStop(); stopTour(); clearRipple(); hush(); captionOff(); hideAuto();
  if (SEL && PVIEW !== 'start') LAST = { name: selName(SEL), go: reSel(SEL) };
  SEL = null; PRIMARY = null; SUPPORT_ON = null;
  (A.timers || []).forEach(clearTimeout); A.timers = []; clearTimeout(A.waitT); A.steps = []; A.flows = []; A.supplyAt = 0; A.catchIds = [];
  FOCUS = null; A.hl = []; if (MAP_READY) { for (const s of ['hl', 'supply', 'homering', 'pulse', 'up']) map.getSource(s).setData(FC()); showCatchIds([]); applyFocus(); }
  if (!$('info').hidden) closeInfo();
  if (PVIEW === 'result') setView('start'); else setView(PVIEW); WAS_OVER = null; syncBadges(); renderCards();
  history.replaceState(null, '', location.pathname + location.search);
}
// 供水情勢燈號：每區各自的最後一次通報
const ALERT = () => (REGION === 'hc' ? D.alert : D[REGION]?.alert);
const ALERT_F = () => (REGION !== 'hc' ? ['==', ['get', 'rg'], REGION] : ['all', ['==', ['coalesce', ['get', 'rg'], 'hc'], 'hc'], ['!', ['in', 'twc3-15', ['get', 'plants']]]]);
/* 地形圖磚：新竹（tiles/terrain）、高雄（tiles/kh_terrain）分開放。MapLibre 只能有一個地形來源，
   所以用自訂協定 twdem:// 依圖磚位置去對的資料夾拿；兩區都有的圖磚取較高的高程合併，都沒有的回傳 0 公尺的平面 */
function demSource() {   // 全台一份（內政部 2026 年 20 公尺 DTM 重新取樣），四區起伏一致
  const m = D.tb?.dem || { minzoom: 6, maxzoom: 10, tileSize: 512 };
  return { type: 'raster-dem', tiles: ['twt://d/{z}/{x}/{y}'], tileSize: m.tileSize, encoding: 'terrarium', minzoom: m.minzoom, maxzoom: m.maxzoom, bounds: D.tb?.land };
}
function makeMap() {
  const dem = demSource(), TB = D.tb, bs = (b, z0, z1) => ({ type: 'raster', tiles: ['twt://b/{z}/{x}/{y}'], tileSize: TB.tileSize, bounds: b, minzoom: z0, maxzoom: z1 });
  const townPts = FC(D.towns.features.map(f => ({ type: 'Feature', properties: { code: f.properties.code, town: f.properties.town }, geometry: { type: 'Point', coordinates: [f.properties.lon, f.properties.lat] } })));
  const style = {
    version: 8,
    light: { anchor: 'viewport', color: '#ffffff', intensity: .3, position: [1.2, 210, 35] },   // 園區方塊的打光調弱，橘色才不會被洗白
    sources: {
      dem, demhs: { ...dem },
      ...(TB ? { basemap: bs(TB.land, 6, 9), basemapD: bs(TB.land, 10, 11) } : {}),
      fac: { type: 'geojson', data: D.facAll || FC() }, subs: { type: 'geojson', data: D.subs || FC() },
      counties: { type: 'geojson', data: D.counties }, towns: { type: 'geojson', data: D.towns }, townpts: { type: 'geojson', data: townPts },
      vill: { type: 'geojson', data: villFC() }, rivers: { type: 'geojson', data: D.rivers }, riverA: { type: 'geojson', data: D.riverA },
      basins: { type: 'geojson', data: D.basins }, catch: { type: 'geojson', data: D.catch }, icatch: { type: 'geojson', data: D.icatch || FC() }, resw: { type: 'geojson', data: D.resw },
      prot: { type: 'geojson', data: D.prot }, dwz: { type: 'geojson', data: D.dwz || FC() }, canal: { type: 'geojson', data: D.canal || FC() }, parks: { type: 'geojson', data: D.parks }, parkbox: { type: 'geojson', data: parkBoxes() }, nodes: { type: 'geojson', data: D.nodes },
      support: { type: 'geojson', data: D.support }, pout: { type: 'geojson', data: D.pout || FC() }, suplbl: { type: 'geojson', data: supLabels() }, sgw: { type: 'geojson', data: D.sgw }, wq: { type: 'geojson', data: D.wq }, drinks: { type: 'geojson', data: D.drinks || FC() },
      fuliu: { type: 'geojson', data: D.fuliu || FC() }, hpulse: { type: 'geojson', data: FC() },
      pen: { type: 'geojson', data: D.pen || FC() },
      mov: { type: 'geojson', data: movAreas() },
      hl: { type: 'geojson', data: FC() }, pkf: { type: 'geojson', data: FC() }, supply: { type: 'geojson', data: FC() }, homering: { type: 'geojson', data: FC() }, up: { type: 'geojson', data: FC() },
      urban: { type: 'geojson', data: FC() }, roads: { type: 'geojson', data: FC() }, trees: { type: 'geojson', data: FC() },
      particles: { type: 'geojson', data: FC(), maxzoom: 11, buffer: 8, tolerance: 0 }, pulse: { type: 'geojson', data: FC() }, me: { type: 'geojson', data: FC() }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': PAL.sea } },
      { id: 'land-far', type: 'fill', source: 'counties', filter: ['!', ['get', 'hc']], paint: { 'fill-color': PAL.landFar } },
      { id: 'land-hc', type: 'fill', source: 'counties', filter: ['get', 'hc'], paint: { 'fill-color': PAL.land } },
      // 底圖降噪：將土地覆蓋圖磚大幅去飽和與柔化，退到印刷級地形背景，讓水系成為主角
      ...(TB ? [['basemap', 'basemap', 0], ['basemap-d', 'basemapD', 10.9]].map(([id, source, mz]) => ({ id, type: 'raster', source, minzoom: mz, paint: { 'raster-fade-duration': 0, 'raster-saturation': -0.72, 'raster-contrast': -0.24, 'raster-brightness-min': 0.24, 'raster-brightness-max': 0.98, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 7.6, 0, 8.5, .78] } })) : []),
      { id: 'hillshade', type: 'hillshade', source: 'demhs', layout: { visibility: 'visible' }, paint: { 'hillshade-shadow-color': '#8a9196', 'hillshade-highlight-color': '#fdfcf8', 'hillshade-accent-color': '#b4afa2', 'hillshade-exaggeration': .28, 'hillshade-illumination-direction': 305 } },
      { id: 'far-veil', type: 'fill', source: 'counties', filter: ['!', ['get', 'hc']], paint: { 'fill-color': PAL.landFar, 'fill-opacity': .45 } },
      // 全台視角：溫潤米白紙感地形底色＋極淡縣市線
      { id: 'rg-fill', type: 'fill', source: 'counties', filter: ['get', 'hc'], paint: { 'fill-color': '#f7f5ef', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7.5, .52, 8.5, .18, 9.4, 0] } },
      { id: 'rg-line', type: 'line', source: 'counties', filter: ['get', 'hc'], maxzoom: 9.4, paint: { 'line-color': '#b7b4aa', 'line-width': 0.85, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7.6, .75, 9.2, 0] } },
      // 街區（OSM 住宅／商業／工業用地）與道路：低對比暖灰退至背景
      { id: 'urban-fill', type: 'fill', source: 'urban', layout: { visibility: 'none' }, paint: { 'fill-color': ['case', ['==', ['get', 'ind'], 1], '#eae7df', '#f6f4ee'], 'fill-opacity': .85 } },
      { id: 'urban-line', type: 'line', source: 'urban', minzoom: 9.5, layout: { visibility: 'none' }, paint: { 'line-color': '#cfcbc0', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, .35, 14, .9] } },
      { id: 'roads-case', type: 'line', source: 'roads', minzoom: OVER_Z, filter: ROAD_F, layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#dad6cb', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 9, ['match', ['get', 'r'], 1, 1.8, 2, 1.3, .9], 15, ['match', ['get', 'r'], 1, 9, 2, 6.5, 3, 4.8, 3.6]], 'line-opacity': .75 } },
      { id: 'roads-line', type: 'line', source: 'roads', minzoom: OVER_Z, filter: ROAD_F, layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#faf8f3', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 9, ['match', ['get', 'r'], 1, 1.0, 2, .7, .45], 15, ['match', ['get', 'r'], 1, 7, 2, 5, 3, 3.6, 2.6]], 'line-opacity': .82 } },
      { id: 'county-line', type: 'line', source: 'counties', paint: { 'line-color': PAL.border, 'line-width': 0.95 } },
      { id: 'prot-fill', type: 'fill', source: 'prot', layout: { visibility: 'none' }, paint: { 'fill-pattern': 'pat-prot', 'fill-opacity': .7 } },
      { id: 'prot-line', type: 'line', source: 'prot', layout: { visibility: 'none' }, paint: { 'line-color': '#4f9e95', 'line-width': 1, 'line-dasharray': [3, 2] } },
      // 環境部 飲用水水源水質保護區／取水口一定距離（飲用水管理條例）：取水口旁的小範圍，管制比水利署保護區嚴
      { id: 'dwz-fill', type: 'fill', source: 'dwz', layout: { visibility: 'none' }, paint: { 'fill-color': DWZ_COL, 'fill-opacity': ['match', ['get', 'ztype'], '一定距離', .42, .2] } },
      { id: 'dwz-line', type: 'line', source: 'dwz', layout: { visibility: 'none' }, paint: { 'line-color': '#175e70', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, .8, 13, 2] } },
      { id: 'basin-hl', type: 'fill', source: 'basins', filter: ['==', ['get', 'name'], ''], paint: { 'fill-color': '#9cc7c2', 'fill-opacity': 0, 'fill-opacity-transition': { duration: 900 } } },
      { id: 'catch-hl', type: 'fill', source: 'catch', filter: ['==', ['get', 'id'], ''], paint: { 'fill-color': '#86bfc0', 'fill-opacity': 0, 'fill-opacity-transition': { duration: 900 } } },
      { id: 'catch-line', type: 'line', source: 'catch', minzoom: OVER_Z, paint: { 'line-color': '#5f9f9c', 'line-width': 1, 'line-dasharray': [2, 2], 'line-opacity': .55 } },
      // 取水口真正的上游集水範圍：平常不畫，水路播到「集水區」或點了「看上游集水範圍」才出現
      { id: 'icatch-hl', type: 'fill', source: 'icatch', filter: ['==', ['get', 'id'], ''], paint: { 'fill-color': '#86bfc0', 'fill-opacity': 0, 'fill-opacity-transition': { duration: 900 } } },
      { id: 'icatch-line', type: 'line', source: 'icatch', filter: ['==', ['get', 'id'], ''], paint: { 'line-color': '#3f7f7c', 'line-width': 1.8, 'line-opacity': .9 } },
      { id: 'riverA', type: 'fill', source: 'riverA', paint: { 'fill-color': PAL.riverArea, 'fill-opacity': .9 } },
      { id: 'alert-fill', type: 'fill', source: 'vill', layout: { visibility: 'none' }, filter: ALERT_F(), paint: { 'fill-color': '#3f8f4f', 'fill-opacity': .16 } },
      { id: 'vill-hit', type: 'fill', source: 'vill', paint: { 'fill-color': '#000', 'fill-opacity': .001 } },
      { id: 'vill-line', type: 'line', source: 'vill', minzoom: 10.3, paint: { 'line-color': PAL.vill, 'line-width': .6 } },
      { id: 'supply-fill', type: 'fill', source: 'supply', paint: { 'fill-color': ['case', ['==', ['get', 'home'], 1], HOME_COL, ['match', ['get', 'pidx'], 0, PLANT_COL[0], 1, PLANT_COL[1], PLANT_COL[2]]], 'fill-opacity': 0 } },
      { id: 'supply-multi', type: 'fill', source: 'supply', filter: ['>', ['get', 'multi'], 1], paint: { 'fill-pattern': 'stripe', 'fill-opacity': 0 } },
      { id: 'home-fill', type: 'fill', source: 'supply', filter: ['==', ['get', 'home'], 1], paint: { 'fill-color': '#fffcf3', 'fill-opacity': .0 } },
      // 你選的村里或鄉鎮：白底襯邊＋深色外框，選了就出現，不等供水漫開
      { id: 'home-case', type: 'line', source: 'homering', layout: { 'line-join': 'round' }, paint: { 'line-color': '#fffcf3', 'line-width': 5.5, 'line-opacity': .9 } },
      { id: 'home-line', type: 'line', source: 'homering', layout: { 'line-join': 'round' }, paint: { 'line-color': HOME_EDGE, 'line-width': 2.6 } },
      { id: 'town-line', type: 'line', source: 'towns', minzoom: OVER_Z, paint: { 'line-color': PAL.town, 'line-width': 0.8, 'line-dasharray': [3, 3], 'line-opacity': .68 } },
      { id: 'parks-sci', type: 'fill', source: 'parks', minzoom: OVER_Z, filter: ['all', ['!', ['get', 'planned']], ['in', '科學', ['get', 'kind']]], paint: { 'fill-color': PARK_COL.sci, 'fill-opacity': .42 } },
      { id: 'parks-ind', type: 'fill', source: 'parks', minzoom: OVER_Z, filter: ['all', ['!', ['get', 'planned']], ['!', ['in', '科學', ['get', 'kind']]]], paint: { 'fill-color': PARK_COL.ind, 'fill-opacity': .42 } },
      { id: 'parks-plan', type: 'fill', source: 'parks', minzoom: OVER_Z, filter: ['get', 'planned'], paint: { 'fill-color': PARK_COL.plan, 'fill-opacity': .3 } },
      { id: 'parks-line', type: 'line', source: 'parks', minzoom: OVER_Z, filter: ['!', ['get', 'planned']], paint: { 'line-color': '#c2611c', 'line-width': ['case', ['get', 'focus'], 1.8, 1.2] } },
      { id: 'parks-line-plan', type: 'line', source: 'parks', minzoom: OVER_Z, filter: ['get', 'planned'], paint: { 'line-color': '#d9853f', 'line-width': 1.3, 'line-dasharray': [2, 2] } },
      // 園區簡單建模：園區範圍內排一格一格的廠房方塊（示意，不是實際建物位置）
      { id: 'parks-3d-sci', type: 'fill-extrusion', source: 'parkbox', minzoom: OVER_Z, filter: ['all', ['!', ['get', 'planned']], ['in', '科學', ['get', 'kind']]], paint: { 'fill-extrusion-color': PARK_BOX_COL, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .95, 'fill-extrusion-vertical-gradient': true } },
      { id: 'parks-3d-ind', type: 'fill-extrusion', source: 'parkbox', minzoom: OVER_Z, filter: ['all', ['!', ['get', 'planned']], ['!', ['in', '科學', ['get', 'kind']]]], paint: { 'fill-extrusion-color': PARK_BOX_COL, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .95, 'fill-extrusion-vertical-gradient': true } },
      { id: 'parks-3d-plan', type: 'fill-extrusion', source: 'parkbox', minzoom: OVER_Z, filter: ['get', 'planned'], paint: { 'fill-extrusion-color': '#ee9a52', 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .55 } },
      // 卡通樹圖層關閉：保留純粹水文地形暈渲與水系主角感
      { id: 'trees', type: 'symbol', source: 'trees', filter: ['>=', ['zoom'], ['get', 'z']],
        layout: { visibility: 'none', 'icon-image': ['concat', 'tree-', ['to-string', ['get', 'k']]], 'icon-anchor': 'bottom', 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport',
          'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-z-order': 'viewport-y',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 8, ['*', ['get', 's'], .5], 11, ['*', ['get', 's'], .75], 14, ['*', ['get', 's'], 1.05], 16, ['*', ['get', 's'], 1.3]] } },
      // 農田水利署灌排渠道（45224）：幹線粗、支線細、分線與小給排最細；點了整條系統加亮
      { id: 'canal-hl', type: 'line', source: 'canal', filter: ['==', ['get', 'sys'], '__none__'], layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#e3df9a', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 5, 13, 9], 'line-blur': 3, 'line-opacity': .9 } },
      { id: 'canal-line', type: 'line', source: 'canal', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': CANAL_COL, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['match', ['get', 'lvl'], 1, 1.3, 2, .6, .35], 13, ['match', ['get', 'lvl'], 1, 3.2, 2, 1.8, 1]], 'line-opacity': ['match', ['get', 'lvl'], 1, .8, 2, .5, .32] } },
      { id: 'rivers-glow', type: 'line', source: 'rivers', filter: ['<=', ['get', 'rank'], 2], layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#faf9f5', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['match', ['get', 'rank'], 1, 4.5, 2.2], 13, ['match', ['get', 'rank'], 1, 9.5, 5]], 'line-blur': ['interpolate', ['linear'], ['zoom'], 9, .8, 13, 1.6], 'line-opacity': .72 } },
      { id: 'rivers', type: 'line', source: 'rivers', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'rank'], 1, '#1a6d8a', 2, '#3d8da8', '#7cb2c4'], 'line-width': ['interpolate', ['linear'], ['zoom'], 7, ['match', ['get', 'rank'], 1, 1.4, 0], 9, ['match', ['get', 'rank'], 1, 2.1, 2, .9, .45], 13, ['match', ['get', 'rank'], 1, 4.2, 2, 2.1, 1]], 'line-opacity': ['match', ['get', 'rank'], 3, .48, .95] } },
      { id: 'resw', type: 'fill', source: 'resw', paint: { 'fill-color': PAL.water, 'fill-outline-color': '#1a6d8a' } },
      { id: 'pout-fill', type: 'fill', source: 'pout', minzoom: 12, paint: { 'fill-color': '#dde9ec', 'fill-opacity': .78 } },
      { id: 'pout-line', type: 'line', source: 'pout', minzoom: 12, paint: { 'line-color': '#0f5c78', 'line-width': 1.4 } },
      { id: 'pkf-case', type: 'line', source: 'pkf', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fcfbf8', 'line-width': 6.5, 'line-opacity': ['case', ['==', ['get', 'dim'], 1], .25, .9] } },
      { id: 'pkf-line', type: 'line', source: 'pkf', filter: ['!=', ['get', 'k'], 'plan'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['case', ['==', ['get', 'on'], 1], 5, 3.2], 'line-opacity': ['case', ['==', ['get', 'dim'], 1], .25, .95] } },
      { id: 'pkf-plan', type: 'line', source: 'pkf', filter: ['==', ['get', 'k'], 'plan'], paint: { 'line-color': ['get', 'c'], 'line-width': 2.8, 'line-dasharray': [1.6, 1.4], 'line-opacity': ['case', ['==', ['get', 'dim'], 1], .25, .9] } },
      { id: 'hl-glow', type: 'line', source: 'hl', layout: { 'line-cap': 'round', 'line-join': 'round' }, filter: NONE, paint: { 'line-color': '#fcfbf8', 'line-width': 10, 'line-blur': 4, 'line-opacity': ['match', ['get', 'dim'], 2, .2, 1, .5, .88] } },
      { id: 'hl-line', type: 'line', source: 'hl', layout: { 'line-cap': 'round', 'line-join': 'round' }, filter: NONE, paint: { 'line-color': '#1d5b79', 'line-width': ['case', ['==', ['get', 'on'], 1], 5.2, 3.2], 'line-opacity': ['match', ['get', 'dim'], 2, .22, 1, .5, 1] } },
      { id: 'hl-pipe', type: 'line', source: 'hl', layout: { 'line-cap': 'round', 'line-join': 'round' }, filter: NONE, paint: { 'line-color': '#355c73', 'line-width': ['case', ['==', ['get', 'on'], 1], 4.0, 2.4], 'line-dasharray': [2, 1.5], 'line-opacity': ['match', ['get', 'dim'], 2, .22, 1, .5, 1] } },
      { id: 'support-line', type: 'line', source: 'support', minzoom: OVER_Z, filter: ['==', ['get', 'status'], 'support'], layout: { 'line-cap': 'round' }, paint: { 'line-color': PAL.support, 'line-width': 2.4, 'line-opacity': .75, 'line-dasharray': [3, 2] } },
      { id: 'support-building', type: 'line', source: 'support', minzoom: OVER_Z, filter: ['==', ['get', 'status'], 'building'], paint: { 'line-color': PAL.rust, 'line-width': 2.2, 'line-opacity': .85, 'line-dasharray': [1.2, 1.6] } },
      { id: 'fl-hist-hl', type: 'line', source: 'fuliu', filter: NONE, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#d9b77a', 'line-width': 8, 'line-blur': 5, 'line-opacity': .75 } },
      { id: 'fl-hist-line', type: 'line', source: 'fuliu', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'grp'], 'hist']], layout: { 'line-cap': 'round' }, paint: { 'line-color': HIST_COL, 'line-width': 2.4, 'line-opacity': .85, 'line-dasharray': [2, 1.4] } },
      { id: 'fl-pipe', type: 'line', source: 'fuliu', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'grp'], 'fuliu']], paint: { 'line-color': PAL.rust, 'line-width': 2.2, 'line-opacity': .85, 'line-dasharray': [1.2, 1.6] } },
      { id: 'support-lbl', type: 'symbol', source: 'suplbl', minzoom: 10.4, filter: ['==', ['get', 'status'], 'support'], layout: { 'icon-image': ['concat', 'sup-', ['get', 'id']], 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
      { id: 'building-lbl', type: 'symbol', source: 'suplbl', minzoom: 10.4, filter: ['==', ['get', 'status'], 'building'], layout: { 'icon-image': ['concat', 'sup-', ['get', 'id']], 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
      { id: 'up-line', type: 'line', source: 'up', layout: { 'line-cap': 'round' }, paint: { 'line-color': PAL.rust, 'line-width': 3.2, 'line-dasharray': [1.5, 1.2] } },
      // 光點：外面一圈柔光＋亮的核心；拖尾的點越後面越小越淡（屬性 a 透明度、r 大小比例）
      // 水流光束：一道光由十幾個緊密重疊、越後面越小越淡的圓點組成，看起來是一條會跑的光，不是一串珠子。
      // 用圓點不用貼地線段：線段每次更新都要重畫地形貼圖，很卡；被山擋住的部分由 occStep() 算掉不畫
      { id: 'particles-glow', type: 'circle', source: 'particles', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['*', ['get', 'r'], 6], 11, ['*', ['get', 'r'], 9], 14, ['*', ['get', 'r'], 13]], 'circle-color': FLOW_COL, 'circle-blur': 1, 'circle-opacity': ['*', ['get', 'a'], .32] } },
      { id: 'particles', type: 'circle', source: 'particles', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['*', ['get', 'r'], 2.2], 11, ['*', ['get', 'r'], 3.3], 14, ['*', ['get', 'r'], 4.8]], 'circle-color': ['interpolate', ['linear'], ['get', 'a'], 0, FLOW_COL, .6, '#6fb6f0', 1, '#f2fbff'], 'circle-blur': .35, 'circle-opacity': ['get', 'a'] } },
      { id: 'wq', type: 'circle', source: 'wq', layout: { visibility: 'none' },
        paint: { 'circle-radius': 6, 'circle-color': ['match', ['get', 'rpi_class'], '未（稍）受污染', '#c9d9e8', '輕度污染', '#8fa9c9', '中度污染', '#6a6fa8', '嚴重污染', '#3f3a6b', '#d9d4c8'], 'circle-stroke-color': '#263c35', 'circle-stroke-width': 1 } },
      { id: 'sgw', type: 'symbol', source: 'sgw', layout: { visibility: 'none', 'icon-image': ['case', ['get', 'active'], 'ic-sgw', 'ic-sgw-off'], 'icon-allow-overlap': true } },
      { id: 'mov-fill', type: 'fill', source: 'mov', paint: { 'fill-color': ['get', 'col'], 'fill-opacity': .5 } },
      { id: 'mov-line', type: 'line', source: 'mov', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#3a302b', 'line-width': 1.6, 'line-opacity': .75, 'line-dasharray': [0.1, 2.2] } },
      { id: 'pen-pt', type: 'circle', source: 'pen', layout: { visibility: 'none', 'circle-sort-key': ['get', 'n'] },
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, ['+', 3, ['*', 1.6, ['sqrt', ['get', 'n']]]], 13, ['+', 5, ['*', 2.6, ['sqrt', ['get', 'n']]]]],
          'circle-color': ['case', ['==', ['get', 'up'], 1], PEN_COL, PEN_COL2], 'circle-stroke-color': '#fffcf3', 'circle-stroke-width': 1.4, 'circle-opacity': .92 } },
      // 高雄、臺南、苗栗的飲料工廠（經濟部工廠登記；點在村里中心附近）
      { id: 'fac', type: 'circle', source: 'fac', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.6, 13, 7], 'circle-color': DRINK_COL, 'circle-stroke-color': '#fffcf3', 'circle-stroke-width': 1.4, 'circle-opacity': .92 } },
      { id: 'pulse', type: 'circle', source: 'pulse', paint: { 'circle-radius': 13, 'circle-color': '#4fa3bf', 'circle-opacity': .28, 'circle-stroke-color': '#0f5c78', 'circle-stroke-width': 1.4 } },
      { id: 'subs', type: 'circle', source: 'subs', minzoom: 9.2, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.6, 11, 2.6, 14, 4.6], 'circle-color': ['match', ['get', 'k'], 'well', '#468da6', '#0f5c78'], 'circle-stroke-color': '#fcfbf8', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, .7, 13, 1.3], 'circle-opacity': .78 } },
      { id: 'subs-on', type: 'circle', source: 'subs', filter: ['==', ['get', 'pid'], ''], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.2, 12, 5.2, 14, 7], 'circle-color': ['match', ['get', 'k'], 'well', '#237996', '#0f5c78'], 'circle-stroke-color': '#fcfbf8', 'circle-stroke-width': 1.8 } },
      { id: 'nodes-main', type: 'symbol', source: 'nodes', filter: ['all', ['!', ['has', 'dup']], ['!', ['in', ['get', 'kind'], ['literal', ['desal', 'desal_tank']]]]],
        layout: { 'icon-image': ['case', ['==', ['get', 'kind'], 'reservoir'], ['concat', 'ic-res-', ['get', 'st_no']], ['concat', 'ic-', ['get', 'kind']]], 'icon-allow-overlap': false, 'icon-padding': 3,
          'symbol-sort-key': ['match', ['get', 'kind'], 'reservoir', 1, 'weir', 2, 'plant', ['case', ['==', ['get', 'main'], true], 3, 5], 'intake', 4, 6],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 9, .78, 12, .96] } },
      { id: 'nodes-desal', type: 'symbol', source: 'nodes', filter: ['in', ['get', 'kind'], ['literal', ['desal', 'desal_tank']]], layout: { 'icon-image': ['concat', 'ic-', ['get', 'kind']], 'icon-allow-overlap': false, 'icon-padding': 2 } },
      { id: 'hpulse', type: 'circle', source: 'hpulse', paint: { 'circle-radius': 13, 'circle-color': '#dcc79f', 'circle-opacity': .4, 'circle-stroke-color': HIST_COL, 'circle-stroke-width': 1.4 } },
      { id: 'fl-pts-hist', type: 'symbol', source: 'fuliu', filter: FL_PT('hist'), layout: { 'icon-image': ['concat', 'ic-', ['get', 'kind']], 'icon-allow-overlap': false, 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, .7, 13, .95] } },
      { id: 'fl-pts-fuliu', type: 'symbol', source: 'fuliu', filter: FL_PT('fuliu'), layout: { 'icon-image': ['concat', 'ic-', ['get', 'kind']], 'icon-allow-overlap': false, 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, .78, 12, .96] } },
      { id: 'town-lbl', type: 'symbol', source: 'townpts', minzoom: 8.8, layout: { 'icon-image': ['concat', 'town-', ['get', 'code']], 'icon-allow-overlap': false, 'icon-padding': 4 } },
      { id: 'node-lbl', type: 'symbol', source: 'nodes', minzoom: 8.8, filter: MAIN_LBL,
        layout: { 'icon-image': ['concat', 'lbl-', ['get', 'id']], 'icon-anchor': 'top', 'icon-offset': [0, 14], 'icon-allow-overlap': false, 'icon-padding': 4,
          'symbol-sort-key': ['match', ['get', 'kind'], 'reservoir', 1, 'weir', 2, 3] } },
      { id: 'node-lbl2', type: 'symbol', source: 'nodes', minzoom: 11.2, filter: ['all', ['!', ['has', 'dup']], ['!', MAIN_LBL]],
        layout: { 'icon-image': ['concat', 'lbl-', ['get', 'id']], 'icon-anchor': 'top', 'icon-offset': [0, 14], 'icon-allow-overlap': false, 'icon-padding': 4 } },
      { id: 'subs-lbl', type: 'symbol', source: 'subs', minzoom: 10.4, filter: ['==', ['get', 'pid'], ''], layout: { 'icon-image': ['concat', 'sb-', ['to-string', ['get', 'id']]], 'icon-anchor': 'top', 'icon-offset': [0, 10], 'icon-allow-overlap': false, 'icon-padding': 3 } },
      { id: 'drinks', type: 'symbol', source: 'drinks', layout: { 'icon-image': ['concat', 'ic-drink-', ['get', 'kind']], 'icon-allow-overlap': false, 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, .76, 12, .95] } },
      { id: 'drinks-lbl', type: 'symbol', source: 'drinks', minzoom: 10.6, layout: { 'icon-image': ['concat', 'dl-', ['get', 'id']], 'icon-anchor': 'top', 'icon-offset': [0, 13], 'icon-allow-overlap': false, 'icon-padding': 3 } },
      { id: 'fl-lbl-hist', type: 'symbol', source: 'fuliu', minzoom: 11.6, filter: FL_PT('hist'), layout: { 'icon-image': ['concat', 'fl-', ['get', 'id']], 'icon-anchor': 'top', 'icon-offset': [0, 13], 'icon-allow-overlap': false, 'icon-padding': 3 } },
      { id: 'fl-lbl-fuliu', type: 'symbol', source: 'fuliu', minzoom: 10.6, filter: FL_PT('fuliu'), layout: { 'icon-image': ['concat', 'fl-', ['get', 'id']], 'icon-anchor': 'top', 'icon-offset': [0, 13], 'icon-allow-overlap': false, 'icon-padding': 3 } },
      { id: 'me', type: 'circle', source: 'me', paint: { 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 8, .7, 16, 180], 'circle-color': '#a63d2f', 'circle-opacity': .16, 'circle-blur': .5, 'circle-stroke-color': '#a63d2f', 'circle-stroke-width': 1, 'circle-stroke-opacity': .5 } }
    ]
  };
  if (!lowEnd) style.terrain = { source: 'dem', exaggeration: 1.35 };
  // 天空與霧：暖石膏紙質地平線
  style.sky = { 'sky-color': '#e6ecef', 'horizon-color': '#f7f5ef', 'fog-color': '#f2f0e9', 'sky-horizon-blend': .55, 'horizon-fog-blend': .6, 'fog-ground-blend': .35, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 8, 1, 12, .6] };
  const allTw = !location.hash;   // 沒有指定地區或村里：先看全台，四區的位置一次看得到
  map = window.__map = new maplibregl.Map({ container: 'map', style, ...REGIONS[REGION].view, ...(allTw ? { pitch: 0, bearing: 0 } : {}), maxPitch: 70, maxBounds: TW_LOCK, attributionControl: false, dragRotate: true, cooperativeGestures: false });
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '地形：內政部地政司 2026 年 20 公尺數值地形（部分 Copernicus DEM）｜地面：© ESA WorldCover 2021（CC BY 4.0）｜河川、道路：© OpenStreetMap 貢獻者（ODbL）｜其他：內政部、水利署、環境部' }), 'bottom-right');
  const foldAttr = () => { const at = document.querySelector('.maplibregl-ctrl-attrib'); if (at) { at.classList.remove('maplibregl-compact-show'); at.removeAttribute('open'); } };
  map.once('load', foldAttr); map.once('idle', foldAttr); map.once('styledata', foldAttr); map.once('sourcedata', foldAttr);   // 版權列預設收成 i 按鈕，不蓋住圖例
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
  if (allTw) map.fitBounds(TW_B, { padding: mapPad(), pitch: 0, bearing: 0, duration: 0 });
  map.on('styleimagemissing', e => makeImage(e.id));
  // 用 style.load，不用 load：load 要等畫面裡的底圖全部到齊，網路慢時水路會晚十幾秒才畫
  map.once('style.load', () => { MAP_READY = true; bindMapEvents(); buildMovMarkers(); buildBadges(); applyToggles(); startLoop(); if (STAGE1_DONE) { pushStage1Sources(); readHash(); } if (STAGE2_DONE) pushStage2Sources(); loadBaseVectors(); if (allTw && !SEL && !WANT && !PKS.on && !RG_MOVED) twView(0); renderCards(); paintFocus(); TEA_CBS.splice(0).forEach(fn => fn()); });
  map.on('zoom', syncMovMarkers); map.on('zoom', syncOver);
  map.on('moveend', autoRegion);
  map.on('error', e => { const m = e && e.error && e.error.message; (window.__errs ||= []).push(m); console.warn('地圖錯誤', m); });
  window.__style = style;
}

// 街區、道路、樹：檔案比較大，等地圖畫出來再讀，不拖慢第一個畫面
function loadBaseVectors() { if (!OVER() || SEL) loadDetail(REGION); }
// 樹的圖示：0–2 針葉（細長柏樹形），3–5 闊葉（幾團圓冠＋短樹幹），兩色平塗、腳下一片淡影
const TREE_COL = ['#2f4a35', '#3b5b3f', '#4a6a4b', '#5b7a43', '#7b8c4a', '#a3964f'];
function drawTree(g, k) {
  const c = TREE_COL[k], dark = mixHex(c, '#14201a', .35), lite = mixHex(c, '#ffffff', .18);
  g.fillStyle = 'rgba(40,52,38,.22)'; g.beginPath(); g.ellipse(k < 3 ? 7 : 10, k < 3 ? 31 : 23.5, k < 3 ? 5.5 : 8, 1.8, 0, 0, 7); g.fill();
  if (k < 3) {
    const body = () => { g.beginPath(); g.moveTo(7, 1); g.bezierCurveTo(9.5, 8, 12.6, 17, 12.4, 24); g.bezierCurveTo(12.2, 29.5, 9.5, 31, 7, 31); g.bezierCurveTo(4.5, 31, 1.8, 29.5, 1.6, 24); g.bezierCurveTo(1.4, 17, 4.5, 8, 7, 1); g.closePath(); };
    body(); g.fillStyle = c; g.fill();
    g.save(); body(); g.clip(); g.fillStyle = dark; g.fillRect(7, 0, 8, 32);
    g.strokeStyle = lite; g.lineWidth = .7; g.globalAlpha = .55;        // 幾道淡淡的枝層
    for (const y of [10, 15, 20, 25]) { g.beginPath(); g.moveTo(3, y + 2); g.quadraticCurveTo(7, y - 1.5, 11, y + 2); g.stroke(); }
    g.restore();
  } else {
    g.strokeStyle = '#6b5a43'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(10, 23.5); g.lineTo(10, 15); g.stroke();
    const lobes = [[10, 8, 6.4], [5.6, 12, 5], [14.4, 12, 5], [10, 14, 5.4]];
    g.fillStyle = c; for (const [x, y, r] of lobes) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.save(); g.beginPath(); for (const [x, y, r] of lobes) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.clip();
    g.fillStyle = dark; g.globalAlpha = .85; g.beginPath(); g.arc(15, 16.5, 9, 0, 7); g.fill();
    g.globalAlpha = .5; g.fillStyle = lite; g.beginPath(); g.arc(7.2, 6.8, 3.2, 0, 7); g.fill();
    g.restore();
  }
}
/* ================= 圖示（canvas 畫，含文字標籤） ================= */
function addImg(id, w, h, draw) {
  if (map.hasImage(id)) return;
  const R = 2, c = document.createElement('canvas'); c.width = Math.ceil(w * R); c.height = Math.ceil(h * R);
  const g = c.getContext('2d'); g.scale(R, R); draw(g, w, h);
  map.addImage(id, g.getImageData(0, 0, c.width, c.height), { pixelRatio: R });
}
const lineOf = c => mixHex(c, '#51465a', .53);
function mixHex(a, b, t) { const p = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v * (1 - t) + B[i] * t).toString(16).padStart(2, '0')).join(''); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function label(id, text, opt = {}) {
  const font = opt.font || '600 12px "Noto Sans TC", sans-serif';
  const m = document.createElement('canvas').getContext('2d'); m.font = font; const tw = Math.ceil(m.measureText(text).width);
  const pill = opt.pill === true;
  const w = tw + (pill ? 14 : 8), h = pill ? 20 : 18;
  addImg(id, w, h, g => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (pill) { rr(g, .5, .5, w - 1, h - 1, 3); g.fillStyle = opt.bg || 'rgba(252,251,248,.94)'; g.fill(); g.strokeStyle = opt.stroke || 'rgba(29,29,27,.16)'; g.lineWidth = .9; g.stroke(); }
    else { g.lineWidth = opt.halo || 3.4; g.strokeStyle = opt.haloCol || 'rgba(248,246,240,.94)'; g.lineJoin = 'round'; g.strokeText(text, w / 2, h / 2 + .5); }
    g.fillStyle = opt.color || '#1d1d1b'; g.fillText(text, w / 2, h / 2 + .5);
  });
}
const RES_ICON = g => { g.beginPath(); g.arc(12, 12, 9.2, 0, 7); g.fillStyle = '#fcfbf8'; g.fill(); g.beginPath(); g.arc(12, 12, 7.6, 0, 7); g.fillStyle = '#2d82a0'; g.fill(); g.strokeStyle = '#fcfbf8'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(6.8, 12); g.quadraticCurveTo(9.4, 9.8, 12, 12); g.quadraticCurveTo(14.6, 14.2, 17.2, 12); g.stroke(); g.beginPath(); g.arc(12, 12, 8.2, 0, 7); g.lineWidth = 1.2; g.strokeStyle = '#0f5c78'; g.stroke(); };
function makeImage(id) {
  if (map.hasImage(id)) return;
  if (id.startsWith('tree-')) { const k = +id.slice(5); addImg(id, k < 3 ? 14 : 20, k < 3 ? 33 : 26, g => drawTree(g, k)); return; }
  if (id.startsWith('sb-')) { const f = D.subs.features[+id.slice(3)]; if (f) label(id, f.properties.n.replace(/淨水場$/, ''), { font: '500 11px "Noto Sans TC", sans-serif', color: '#3b3a36' }); return; }
  if (id.startsWith('lbl-')) { const n = NODE.get(id.slice(4)); if (n) { const r = n.kind === 'reservoir' && RESV.get(n.id.slice(2)); label(id, n.name.replace('（興建中）', '') + (r && r.pct != null ? ` ${fmt1(r.pct)}%` : ''), n.kind === 'desal' ? { font: '600 11.5px "Noto Sans TC", sans-serif', color: '#a63d2f' } : r || n.kind === 'reservoir' ? { font: '700 12.5px "Noto Serif TC", Georgia, serif', color: '#0a4a63' } : n.kind === 'weir' ? { font: '600 12px "Noto Serif TC", Georgia, serif', color: '#1b3946' } : { font: '600 11.5px "Noto Sans TC", sans-serif', color: '#1d1d1b' }); } return; }
  if (id.startsWith('ic-res-')) {
    const r = RESV.get(id.slice(7));
    if (!r || r.pct == null) { addImg(id, 24, 24, RES_ICON); return; }   // 沒有蓄水率：畫極簡水庫圓章
    const pct = Math.max(0, Math.min(100, r.pct));   // 水位高度＝蓄水率（單一深水藍）
    addImg(id, 24, 24, g => {
      g.beginPath(); g.arc(12, 12, 10, 0, 7); g.fillStyle = 'rgba(252,251,248,.92)'; g.fill();
      g.beginPath(); g.arc(12, 12, 8.6, 0, 7); g.fillStyle = '#f6f4ee'; g.fill();
      g.save(); g.beginPath(); g.arc(12, 12, 8, 0, 7); g.clip();
      const y = 20 - 16 * pct / 100; g.fillStyle = '#1e7594'; g.fillRect(0, y, 24, 24); g.fillStyle = '#a8d5e5'; g.fillRect(0, y, 24, 1.3); g.restore();
      g.beginPath(); g.arc(12, 12, 8.6, 0, 7); g.lineWidth = 1.3; g.strokeStyle = '#0f5c78'; g.stroke();
    });
    return;
  }
  if (id.startsWith('sup-')) { const p = D.support.features.find(f => f.properties.id === id.slice(4))?.properties; if (p) label(id, supText(p), { font: '600 11px "Noto Sans TC", sans-serif', color: p.status === 'building' ? '#a63d2f' : '#355c73' }); return; }
  if (id.startsWith('dl-')) { const p = D.drinks?.features.find(f => f.properties.id === id.slice(3))?.properties; if (p) label(id, p.name, { font: '600 11.5px "Noto Sans TC", sans-serif', color: '#6b491f' }); return; }
  if (id.startsWith('ic-drink-')) { const k = id.slice(9); if (DRINK_DRAW[k]) addImg(id, 24, 24, g => drinkIcon(g, k)); return; }
  if (id.startsWith('ic-') && FL_DRAW[id.slice(3)]) { addImg(id, 26, 26, FL_DRAW[id.slice(3)]); return; }
  if (id.startsWith('fl-')) { const p = D.fuliu?.features.find(f => f.properties.id === id.slice(3))?.properties; if (p) label(id, p.short || p.name, { font: '600 11px "Noto Sans TC", sans-serif', color: p.grp === 'hist' ? '#6e5330' : '#a63d2f' }); return; }
  if (id.startsWith('town-')) { const f = D.towns.features.find(x => x.properties.code === id.slice(5)); if (f) label(id, f.properties.town, { font: '500 11.5px "Noto Sans TC", sans-serif', color: '#747067', halo: 3 }); return; }
  if (id.startsWith('cl-')) { const n = id.slice(3); addImg(id, 26, 26, g => { g.beginPath(); g.arc(13, 13, 10.5, 0, 7); g.fillStyle = '#fcfbf8'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = PAL.rust; g.stroke(); g.fillStyle = PAL.rust; g.font = '600 11px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 13, 13.5); }); return; }
  const S = 22;
  const draw = {
    // 淨水場：極簡幾何深水藍圓點＋細白光暈與中心點（取代粗框插座方塊）
    'ic-plant': g => { g.beginPath(); g.arc(11, 11, 7.2, 0, 7); g.fillStyle = '#fcfbf8'; g.fill(); g.beginPath(); g.arc(11, 11, 5.4, 0, 7); g.fillStyle = '#0f5c78'; g.fill(); g.beginPath(); g.arc(11, 11, 1.8, 0, 7); g.fillStyle = '#fcfbf8'; g.fill(); },
    'ic-reservoir': g => { g.save(); g.scale(22 / 24, 22 / 24); RES_ICON(g); g.restore(); },
    // 攔河堰：俐落水平水門短條＋細白光暈
    'ic-weir': g => { rr(g, 2.5, 6.5, 17, 9, 2.2); g.fillStyle = '#fcfbf8'; g.fill(); rr(g, 4, 8, 14, 6, 1.5); g.fillStyle = '#1b3946'; g.fill(); g.fillStyle = '#8cc7db'; g.fillRect(7.5, 9.5, 2, 3); g.fillRect(12.5, 9.5, 2, 3); },
    // 取水口：極簡水藍菱形
    'ic-intake': g => { g.save(); g.translate(11, 11); g.rotate(Math.PI / 4); g.fillStyle = '#fcfbf8'; g.fillRect(-5.6, -5.6, 11.2, 11.2); g.fillStyle = '#1e7594'; g.fillRect(-4.1, -4.1, 8.2, 8.2); g.restore(); },
    // 海淡廠（興建中）：赭紅虛線圓章
    'ic-desal': g => { g.beginPath(); g.arc(11, 11, 7.6, 0, 7); g.fillStyle = 'rgba(252,251,248,.94)'; g.fill(); g.setLineDash([2.5, 2]); g.strokeStyle = '#a63d2f'; g.lineWidth = 1.4; g.stroke(); g.setLineDash([]); g.fillStyle = '#a63d2f'; g.font = '700 6.5px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RO', 11, 11.5); },
    'ic-desal_tank': g => { rr(g, 5.5, 6.5, 11, 9, 1.8); g.fillStyle = 'rgba(252,251,248,.9)'; g.fill(); g.setLineDash([2, 1.8]); g.strokeStyle = '#a63d2f'; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]); },
    // 湧泉：細膩空心青圓＋內水滴感圓心
    'ic-spring': g => { g.beginPath(); g.arc(11, 11, 6.8, 0, 7); g.fillStyle = '#fcfbf8'; g.fill(); g.beginPath(); g.arc(11, 11, 5.2, 0, 7); g.fillStyle = '#d7ecf2'; g.fill(); g.strokeStyle = '#0f5c78'; g.lineWidth = 1.2; g.stroke(); g.beginPath(); g.arc(11, 11, 2, 0, 7); g.fillStyle = '#0f5c78'; g.fill(); },
    // 海淡場（營運）：水藍雙波圓章
    'ic-sea': g => { g.beginPath(); g.arc(11, 11, 7.6, 0, 7); g.fillStyle = '#fcfbf8'; g.fill(); g.beginPath(); g.arc(11, 11, 6.2, 0, 7); g.fillStyle = '#dcecf2'; g.fill(); g.strokeStyle = '#0f5c78'; g.lineWidth = 1.2; g.stroke(); g.strokeStyle = '#0f5c78'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(6.8, 11); g.quadraticCurveTo(9, 8.8, 11, 11); g.quadraticCurveTo(13, 13.2, 15.2, 11); g.stroke(); },
    // 深水井：輕巧同心細圓
    'ic-well': g => { g.beginPath(); g.arc(11, 11, 6.2, 0, 7); g.fillStyle = '#fcfbf8'; g.fill(); g.beginPath(); g.arc(11, 11, 4.6, 0, 7); g.strokeStyle = '#237996'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = '#237996'; g.beginPath(); g.arc(11, 11, 1.8, 0, 7); g.fill(); },
    'ic-sgw': g => { g.save(); g.translate(11, 11); g.rotate(Math.PI / 4); g.fillStyle = '#875e2b'; g.fillRect(-4.8, -4.8, 9.6, 9.6); g.strokeStyle = '#fcfbf8'; g.lineWidth = 1.2; g.strokeRect(-4.8, -4.8, 9.6, 9.6); g.restore(); },
    'ic-sgw-off': g => { g.save(); g.translate(11, 11); g.rotate(Math.PI / 4); g.fillStyle = 'rgba(135,94,43,.22)'; g.fillRect(-4.8, -4.8, 9.6, 9.6); g.strokeStyle = '#875e2b'; g.setLineDash([2, 2]); g.strokeRect(-4.8, -4.8, 9.6, 9.6); g.restore(); },
    'ev-official': g => { g.beginPath(); g.moveTo(11, 3); g.lineTo(19, 18); g.lineTo(3, 18); g.closePath(); g.fillStyle = '#fcfbf8'; g.fill(); g.strokeStyle = PAL.rust; g.lineWidth = 1.6; g.stroke(); g.fillStyle = PAL.rust; g.fillRect(10.2, 8.5, 1.6, 5); g.fillRect(10.2, 14.6, 1.6, 1.6); },
    'ev-academic': g => { g.beginPath(); g.moveTo(11, 3); g.lineTo(19, 18); g.lineTo(3, 18); g.closePath(); g.fillStyle = '#fcfbf8'; g.fill(); g.setLineDash([.6, 2.2]); g.lineCap = 'round'; g.strokeStyle = PAL.rust; g.lineWidth = 1.8; g.stroke(); g.setLineDash([]); g.fillStyle = PAL.rust; g.fillRect(10.2, 8.5, 1.6, 5); g.fillRect(10.2, 14.6, 1.6, 1.6); },
    'ev-civil': g => { g.beginPath(); g.moveTo(11, 3); g.lineTo(19, 18); g.lineTo(3, 18); g.closePath(); g.fillStyle = '#fcfbf8'; g.fill(); g.setLineDash([2.5, 1.8]); g.strokeStyle = PAL.rust; g.lineWidth = 1.6; g.stroke(); g.setLineDash([]); g.fillStyle = PAL.rust; g.fillRect(10.2, 8.5, 1.6, 5); g.fillRect(10.2, 14.6, 1.6, 1.6); }
  }[id];
  if (draw) { addImg(id, S, S, draw); return; }
  const pat = (fn) => addImg(id, 12, 12, fn);
  if (id === 'pat-sci') pat(g => { g.fillStyle = 'rgba(122,110,150,.14)'; g.fillRect(0, 0, 12, 12); g.strokeStyle = 'rgba(110,96,140,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 12); g.lineTo(12, 0); g.moveTo(-6, 6); g.lineTo(6, -6); g.moveTo(6, 18); g.lineTo(18, 6); g.stroke(); });
  if (id === 'pat-ind') pat(g => { g.fillStyle = 'rgba(150,110,90,.14)'; g.fillRect(0, 0, 12, 12); g.strokeStyle = 'rgba(140,96,76,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(12, 12); g.moveTo(-6, 6); g.lineTo(6, 18); g.moveTo(6, -6); g.lineTo(18, 6); g.stroke(); });
  if (id === 'pat-plan') pat(g => { g.fillStyle = 'rgba(176,137,107,.10)'; g.fillRect(0, 0, 12, 12); g.fillStyle = 'rgba(150,100,70,.6)'; g.beginPath(); g.arc(3, 3, 1.1, 0, 7); g.arc(9, 9, 1.1, 0, 7); g.fill(); });
  if (id === 'pat-prot') pat(g => { g.strokeStyle = 'rgba(79,158,149,.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 6); g.lineTo(6, 0); g.moveTo(6, 12); g.lineTo(12, 6); g.stroke(); });
  if (id === 'stripe') addImg(id, 10, 10, g => { g.fillStyle = PLANT_COL[0]; g.fillRect(0, 0, 10, 10); g.strokeStyle = PLANT_COL[1]; g.lineWidth = 3.2; g.beginPath(); g.moveTo(-2, 12); g.lineTo(12, -2); g.moveTo(-7, 7); g.lineTo(7, -7); g.moveTo(3, 17); g.lineTo(17, 3); g.stroke(); });
}

/* 飲品圖示：咖啡色外框＝飲品圖層（和淨水場的墨綠外框分開） */
const DRINK_COL = '#9a5b24';
/* 環境部飲用水取水口範圍（6377）：和水利署保護區的綠色斜線分開 */
const DWZ_COL = '#2f7f9e';
/* 農田水利署灌溉圳路（45224）：黃綠色，和河川的藍分開 */
const CANAL_COL = '#a9b2ad';     // 圳路退到背景：淺灰、細
const DRINK_DRAW = {
  water: g => { rr(g, 9, 10.5, 10, 12, 2.5); g.fillStyle = '#86c6cc'; g.fill(); g.strokeStyle = '#2f6f78'; g.lineWidth = 1.1; g.stroke(); g.fillStyle = '#86c6cc'; g.fillRect(12, 6.5, 4, 4.5); g.fillStyle = '#2f6f78'; g.fillRect(11.2, 5, 5.6, 2); g.strokeStyle = '#fffcf3'; g.lineWidth = 1; g.beginPath(); g.moveTo(10.5, 15); g.lineTo(17.5, 15); g.moveTo(10.5, 18.5); g.lineTo(17.5, 18.5); g.stroke(); },
  refill: g => { g.fillStyle = '#6b5a4a'; g.fillRect(6.5, 7, 11, 3); g.fillRect(14.5, 9.5, 3, 4); g.fillStyle = '#2e8ea0'; g.beginPath(); g.moveTo(16, 14.5); g.bezierCurveTo(16, 14.5, 12.2, 18.8, 12.2, 20.6); g.arc(16, 20.6, 3.8, Math.PI, 0, true); g.bezierCurveTo(19.8, 18.8, 16, 14.5, 16, 14.5); g.fill(); },
  coffee: g => { g.beginPath(); g.moveTo(7.5, 11); g.lineTo(19, 11); g.lineTo(17.6, 21.5); g.lineTo(8.9, 21.5); g.closePath(); g.fillStyle = '#c9a27a'; g.fill(); g.strokeStyle = '#6b4420'; g.lineWidth = 1.2; g.stroke(); g.beginPath(); g.arc(19.3, 15, 2.6, -1.3, 1.3); g.stroke(); g.strokeStyle = '#9b8670'; g.lineWidth = 1; g.beginPath(); g.moveTo(11, 9); g.quadraticCurveTo(9.8, 7, 11, 5.2); g.moveTo(15, 9); g.quadraticCurveTo(13.8, 7, 15, 5.2); g.stroke(); },
  bottle: g => { g.beginPath(); g.moveTo(12, 8.5); g.lineTo(16, 8.5); g.lineTo(18, 12); g.lineTo(18, 22); g.quadraticCurveTo(18, 23.2, 16.8, 23.2); g.lineTo(11.2, 23.2); g.quadraticCurveTo(10, 23.2, 10, 22); g.lineTo(10, 12); g.closePath(); g.fillStyle = '#d7ece9'; g.fill(); g.strokeStyle = '#2f6f78'; g.lineWidth = 1.1; g.stroke(); g.fillStyle = DRINK_COL; g.fillRect(12, 5, 4, 3.2); g.fillRect(10, 14.5, 8, 4); }
};
function drinkIcon(g, k) { g.save(); g.scale(24 / 28, 24 / 28); g.beginPath(); g.arc(14, 14, 11.5, 0, 7); g.fillStyle = '#fcfbf8'; g.fill(); g.strokeStyle = DRINK_COL; g.lineWidth = 1.5; g.stroke(); DRINK_DRAW[k](g); g.restore(); }
function drinkIconURL(k) { const R = 2, c = document.createElement('canvas'); c.width = c.height = 28 * R; const g = c.getContext('2d'); g.scale(R, R); drinkIcon(g, k); return c.toDataURL(); }

/* 伏流水圖示：深褐＝1929 年新竹水道（歷史），鏽紅虛線框＝油羅溪伏流水（興建中） */
const HIST_COL = '#8a6a3f';
const FL_PT = grp => ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'grp'], grp]];
const FL_DRAW = {
  'h-intake': g => { g.beginPath(); g.arc(14, 14, 10.5, 0, 7); g.fillStyle = '#fffcf3'; g.fill(); g.strokeStyle = '#6e5330'; g.lineWidth = 1.4; g.stroke();
    g.beginPath(); g.moveTo(8, 13); g.lineTo(14, 7.5); g.lineTo(20, 13); g.closePath(); g.fillStyle = '#b08a55'; g.fill();
    g.fillStyle = '#e8dcc3'; g.fillRect(9.5, 13, 9, 6.5); g.strokeStyle = '#6e5330'; g.lineWidth = .8; g.strokeRect(9.5, 13, 9, 6.5); g.fillStyle = '#6e5330'; g.fillRect(13, 15.5, 2, 4);
    g.strokeStyle = '#2e8ea0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(7.5, 21.8); g.quadraticCurveTo(10.75, 19.8, 14, 21.8); g.quadraticCurveTo(17.25, 23.8, 20.5, 21.8); g.stroke(); },
  'h-tank': g => { rr(g, 3, 6, 22, 16, 3); g.fillStyle = '#fffcf3'; g.fill(); g.strokeStyle = '#6e5330'; g.lineWidth = 1.4; g.stroke();
    g.fillStyle = '#c9b38a'; g.fillRect(6, 13, 4.5, 6); g.fillStyle = '#a9cfd1'; g.fillRect(11.75, 11, 4.5, 8); g.fillStyle = '#86c6cc'; g.fillRect(17.5, 9, 4.5, 10);
    g.strokeStyle = '#6e5330'; g.lineWidth = .7; g.strokeRect(6, 13, 4.5, 6); g.strokeRect(11.75, 11, 4.5, 8); g.strokeRect(17.5, 9, 4.5, 10); },
  'h-city': g => { g.beginPath(); g.arc(14, 14, 9, 0, 7); g.fillStyle = '#efe4cc'; g.fill(); g.strokeStyle = '#6e5330'; g.lineWidth = 1.3; g.stroke();
    g.fillStyle = '#6e5330'; g.fillRect(9.5, 9.5, 9, 9); g.fillRect(8.5, 8.2, 11, 1.8); g.fillStyle = '#efe4cc'; g.beginPath(); g.moveTo(12, 18.5); g.lineTo(12, 15); g.arc(14, 15, 2, Math.PI, 0); g.lineTo(16, 18.5); g.closePath(); g.fill(); },
  fuliu: g => { g.save(); g.beginPath(); g.arc(14, 14, 10.5, 0, 7); g.fillStyle = 'rgba(255,255,255,.96)'; g.fill(); g.clip();
    g.fillStyle = '#86c6cc'; g.fillRect(0, 8, 28, 5); g.fillStyle = '#ddcda9'; g.fillRect(0, 13, 28, 12); g.fillStyle = '#8e7a4e';
    for (const [x, y] of [[6, 15.5], [10, 22.5], [15.5, 15], [21, 22], [23, 15.8], [8, 19.5], [19, 19]]) { g.beginPath(); g.arc(x, y, 1.05, 0, 7); g.fill(); }
    g.strokeStyle = '#2e8ea0'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(6, 19); g.lineTo(19.5, 19); g.stroke(); g.beginPath(); g.moveTo(17, 16.3); g.lineTo(20.5, 19); g.lineTo(17, 21.7); g.stroke(); g.restore();
    g.beginPath(); g.arc(14, 14, 10.5, 0, 7); g.setLineDash([3, 2]); g.strokeStyle = PAL.rust; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); }
};
function flIconURL(k) { const R = 2, c = document.createElement('canvas'); c.width = c.height = 28 * R; const g = c.getContext('2d'); g.scale(R, R); FL_DRAW[k](g); return c.toDataURL(); }

/* ================= 圖層開關 ================= */
const TOGGLES = [
  ['water', '河川和水庫', ['rivers', 'riverA', 'resw', 'catch-line'], true, PAL.river],
  ['prot', '自來水水質水量保護區（水利署）', ['prot-fill', 'prot-line'], false, '#4f9e95'],
  ['dwz', '飲用水取水口範圍（環境部）', ['dwz-fill', 'dwz-line'], false, DWZ_COL],
  ['canal', '灌溉圳路（農田水利署）', ['canal-line', 'canal-hl'], false, CANAL_COL],
  ['plants', '淨水場和取水口', ['nodes-main', 'node-lbl', 'node-lbl2'], true, '#263c35'],
  ['desal', '海淡廠（興建中）', ['nodes-desal'], false, PAL.rust],
  ['hist', '新竹水道（1929 年抽伏流水）', ['fl-hist-hl', 'fl-hist-line', 'hpulse', 'fl-pts-hist', 'fl-lbl-hist'], false, HIST_COL],
  ['fuliu', '油羅溪伏流水（興建中）', ['fl-pipe', 'fl-pts-fuliu', 'fl-lbl-fuliu'], false, PAL.rust],
  ['drinks', '飲品（試做：新竹 2 家）', ['drinks', 'drinks-lbl'], false, DRINK_COL],
  ['fac', '飲料工廠', ['fac'], false, DRINK_COL],
  ['support', '跨區支援路徑', ['support-line', 'support-lbl'], true, PAL.support],
  ['building', '興建中管線', ['support-building', 'building-lbl'], false, PAL.rust],
  ['sci', '科學園區', ['parks-sci', 'parks-3d-sci'], false, PARK_COL.sci],
  ['ind', '工業區、科技園區', ['parks-ind', 'parks-3d-ind'], false, PARK_COL.ind],
  ['plan', '規劃中、擴建中園區', ['parks-plan', 'parks-3d-plan'], false, PARK_COL.plan],
  ['pen', '水污染裁罰（近十年）', ['pen-pt'], false, PEN_COL],
  ['mov', '環境運動（大致範圍）', ['mov-fill', 'mov-line'], false, '#c4501f'],
  ['sgw', '土壤／地下水污染場址（工廠）', ['sgw'], false, '#9a6b4a'],
  ['wq', '河川水質測站', ['wq'], false, '#6a6fa8'],
  ['alert', '水情燈號（最後一次通報）', ['alert-fill'], false, '#3f8f4f']
];
// 12-23 再刪減：清單只留三個。其他圖層不在清單裡，預設關著；污染裁罰由結果頁的按鈕打開
const LAYER_KEYS = ['water', 'plants', 'fac'];
// 只有某一區有資料的圖層：在另一區時，開關旁邊註明
const TOGGLE_RG = { desal: 'hc', building: 'hc', canal: 'hc', hist: 'hc', fuliu: 'hc', drinks: 'hc', sci: 'hc', ind: 'hc', plan: 'hc', pen: 'hc', mov: 'hc', sgw: 'hc', wq: 'hc', fac: ['ml', 'tn', 'kh'] };
const ON = {};
for (const [k, , , def] of TOGGLES) ON[k] = def;
function applyToggles() {
  if (!map || !MAP_READY) return;   // 不用 isStyleLoaded()：光點每格 setData，播放中它幾乎永遠是 false
  for (const [k, , layers] of TOGGLES) for (const id of layers) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', ON[k] ? 'visible' : 'none');
  if (map.getLayer('parks-line')) map.setLayoutProperty('parks-line', 'visibility', ON.sci || ON.ind ? 'visible' : 'none');
  if (map.getLayer('parks-line-plan')) map.setLayoutProperty('parks-line-plan', 'visibility', ON.plan ? 'visible' : 'none');
  syncMovMarkers();
  if (map.getLayer('alert-fill')) { map.setFilter('alert-fill', ALERT_F()); const last = ALERT()?.latest_record?.level; if (last && LIGHT[last]) map.setPaintProperty('alert-fill', 'fill-color', LIGHT[last].color); }
  syncLayerUI();
}
function syncLayerUI() {   // 開關與分組計數跟著 ON 走（其他地方直接改 ON 也會同步）
  for (const [k] of TOGGLES) {
    const cb = $('lay-' + k); if (cb) cb.checked = !!ON[k];
    const r = [TOGGLE_RG[k] || []].flat().filter(x => REGIONS[x]), row = null;
  }

}
function ensureOn(...ks) { let ch = false; for (const k of ks) if (!ON[k]) { ON[k] = true; ch = true; } if (ch) applyToggles(); }
/* 左側圖示列：一次只開一個面板 */
let PN = 'home';
function showPanel(name) {
  PN = name || null;
  document.body.classList.toggle('pn-closed', !PN);
  document.querySelectorAll('.pn').forEach(p => { p.hidden = p.id !== 'pn-' + PN; });
  if (PN === 'home' && WANT && STAGE1_DONE) setTimeout(settle, 0);
  if ($('grab')) { $('grab').hidden = !PN; if (narrow() && PN && PN !== 'home') sheet('mid'); else if (narrow() && PN) sheet(PVIEW === 'start' ? 'low' : 'mid'); }
  document.querySelectorAll('.rail [data-pn]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pn === (PN))));
}
/* 飛到一個點並避開面板：用 fitBounds 而不是 flyTo({padding})。
   flyTo 的 padding 會永久留在地圖上，之後 fitBounds 又把自己的 padding 疊上去，加總超過地圖寬度時 MapLibre 會直接不移動 */
function resetPad() { if (map.getPadding) { const q = map.getPadding(); if (q.top || q.bottom || q.left || q.right) map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); } }
/* 把一個範圍框進「面板以外、字幕以外」的區域：自己用 Web Mercator 算中心和縮放，再用 offset 把中心推到留白區的正中間。
   不用 fitBounds：它會受當下傾斜角、地形影響，實測大範圍時整個往左偏約 110 px，西邊被面板蓋住 */
function camBox(b, pad, maxZoom, dur, extra) {
  resetPad();
  const el = map.getContainer(), W = el.clientWidth, H = el.clientHeight;
  const mx = lon => (lon + 180) / 360, my = lat => { const s = Math.sin(lat * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  const dx = Math.max(1e-9, mx(b[1][0]) - mx(b[0][0])), dy = Math.max(1e-9, my(b[0][1]) - my(b[1][1]));
  const aw = Math.max(80, W - pad.left - pad.right), ah = Math.max(80, H - pad.top - pad.bottom);
  const z = Math.min(maxZoom, Math.log2(Math.min(aw / (dx * 512), ah / (dy * 512))) - .06);
  // 在目標縮放下，把範圍中心往留白較少的一側推，算出地圖中心（不用 offset：MapLibre 會依起訖縮放比例縮放 offset，換縮放時就偏掉）
  const ws = 512 * 2 ** z, cx = (mx(b[0][0]) + mx(b[1][0])) / 2 * ws - (pad.left - pad.right) / 2, cy = (my(b[0][1]) + my(b[1][1])) / 2 * ws - (pad.top - pad.bottom) / 2;
  const lon = cx / ws * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * cy / ws))) * 180 / Math.PI;
  map.flyTo({ center: [lon, lat], zoom: z, duration: dur, curve: 1.42, essential: true, ...(extra || {}) });
}
function flyPt(ll, zoom, pad, dur, extra) { camBox([ll, ll], pad, zoom, dur, extra); }
function mapPad(withInfo) {
  resetPad();   // 清掉舊的永久留白
  let p;
  if (narrow()) { const d = $('dock'), h = PN && d ? d.getBoundingClientRect().height : 0; p = { top: 74, bottom: Math.round(Math.max(h, withInfo ? map.getContainer().clientHeight * .5 : 0) + 40), left: 24, right: 24 }; }
  else p = { top: 76, bottom: 64, left: PN && $('dock') ? $('dock').offsetWidth + 36 : 44, right: withInfo ? 426 : 68 };
  // 留白加起來不能超過地圖（否則 fitBounds 會放棄移動）：至少留 160 px 給要框的範圍
  const el = map.getContainer(), fit = (a, b, room) => { const s = p[a] + p[b], m = Math.max(0, room - 160); if (s > m) { const f = m / s; p[a] = Math.round(p[a] * f); p[b] = Math.round(p[b] * f); } };
  fit('left', 'right', el.clientWidth); fit('top', 'bottom', el.clientHeight);
  return p;
}
/* 面板裡的可展開列：一次只開一個，打開時其他列、圖例、資訊卡都收起來 */
function accordion() {   // 用事件委派：水情卡每次重畫都會換新的 details
  document.addEventListener('toggle', e => {
    const d = e.target; if (!(d instanceof HTMLDetailsElement) || !d.open || !d.matches('.pn details.more')) return;
    d.closest('.pn').querySelectorAll('details.more').forEach(o => { if (o !== d) o.open = false; });
    if (!$('legend').hidden) $('legendBtn').click();
    if (!$('info').hidden) closeInfo();
    clearRipple();
    requestAnimationFrame(() => d.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }));
  }, true);
}
/* 紫色同心水波：標出旅程這一站在哪裡（鏡頭飛到之後才盪開） */
let RIP = null, RIP_T = 0, RIP_G = 0;
function clearRipple() { RIP_G++; clearTimeout(RIP_T); if (RIP) { RIP.remove(); RIP = null; } }   // RIP_G：讓還在等 moveend 的舊水波作廢
function ripple(lnglat, now) {
  clearRipple(); if (!lnglat) return;
  let done = false; const g = RIP_G;
  const go = () => {
    if (done || g !== RIP_G) return; done = true; clearTimeout(RIP_T);
    const el = document.createElement('div'); el.className = 'ripple'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i></i><i></i><i></i><b></b>';
    RIP = new maplibregl.Marker({ element: el, pitchAlignment: 'map', rotationAlignment: 'map' }).setLngLat(lnglat).addTo(map);
  };
  if (now) return go();
  map.once('moveend', go); RIP_T = setTimeout(go, 2600);
}
/* ================= 語音導覽：到站時播設施介紹（data/narration.json＋audio/narr/*.wav） ================= */
// 先播預錄音檔（每台裝置聽到的都一樣）；音檔播不出來才改用瀏覽器內建語音
const canTTS = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
const AUD = typeof Audio === 'function' ? new Audio() : null;
if (AUD) AUD.preload = 'auto';
const canSpeak = !!AUD || canTTS;
const VOICE = { on: (() => { try { return localStorage.getItem('voice') !== 'off'; } catch (e) { return true; } })(), v: null, tok: 0 };
function pickVoice() {
  if (!canTTS) return null;
  const vs = speechSynthesis.getVoices();
  return vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh[-_](Hant|HK)/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null;
}
if (canTTS) { VOICE.v = pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', () => { VOICE.v = pickVoice(); }); }
const narrOf = id => D.narr?.items?.[id];
// 手機與嵌入頁（iframe）只在使用者點按的當下允許出聲：按播放鈕時先播一小段靜音，之後程式自己播才不會被擋
const SILENT = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
function unlockAudio() {
  if (!VOICE.on) return;
  if (AUD) { try { AUD.src = SILENT; const p = AUD.play(); if (p) p.catch(() => {}); } catch (e) { /* 不支援就算了 */ } }
  if (canTTS) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* 同上 */ } }
}
function syncVoiceBtn() {
  const b = $('voiceBtn'); if (!b) return;
  b.hidden = !canSpeak;
  b.setAttribute('aria-pressed', VOICE.on ? 'true' : 'false');
  b.setAttribute('aria-label', VOICE.on ? '導覽語音：開（按一下關掉）' : '導覽語音：關（按一下打開）');
  b.title = VOICE.on ? '導覽時唸出設施介紹；按一下改成只顯示字幕' : '目前只顯示字幕；按一下打開語音';
  b.innerHTML = VOICE.on
    ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="currentColor"/><path d="M10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.3 6.3 0 0 1 0 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="currentColor"/><path d="M10.5 6l4 4M14.5 6l-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
}
function hush() { VOICE.tok++; if (AUD) AUD.pause(); if (canTTS) speechSynthesis.cancel(); }
function captionOff() { const c = $('caption'); if (c) c.hidden = true; }
function captionOn(n) { const c = $('caption'); if (!c) return; $('capName').textContent = n.name; $('capText').textContent = n.script; c.hidden = false; }
// 播音檔：播完回 true；被擋或載入失敗回 'fail'；被 hush 中斷也回 true（不要再改用內建語音）
function playFile(url, dur, tok) {
  return new Promise(res => {
    let ok = false;
    const fin = v => { if (ok) return; ok = true; clearTimeout(t); clearInterval(chk); AUD.onended = AUD.onerror = null; res(tok === VOICE.tok ? v : true); };
    const t = setTimeout(() => fin(true), (dur || 25) * 1000 + 5000);
    const chk = setInterval(() => { if (tok !== VOICE.tok) fin(true); }, 250);
    AUD.onended = () => fin(true); AUD.onerror = () => fin('fail');
    AUD.src = url;
    const p = AUD.play(); if (p) p.catch(() => fin('fail'));
  });
}
// 瀏覽器內建語音：切成一句一句排進佇列（Chrome 單句超過約 15 秒可能被截斷），全部唸完才 resolve
function speakTTS(text, tok) {
  const parts = text.split(/(?<=[。！？])/).map(s => s.trim()).filter(Boolean);
  return new Promise(res => {
    let left = parts.length, ok = false;
    const fin = () => { if (!ok) { ok = true; clearTimeout(t); res(true); } };
    const t = setTimeout(fin, text.length * 330 + 4000);   // 有些瀏覽器不觸發 end：照字數估時間保底
    parts.forEach(p => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = 'zh-TW'; if (VOICE.v) u.voice = VOICE.v;
      u.onend = u.onerror = () => { if (tok !== VOICE.tok) return fin(); if (--left <= 0) fin(); };
      speechSynthesis.speak(u);
    });
  });
}
async function speak(id, force) {
  hush();
  const n = narrOf(id); if (!n || (!VOICE.on && !force)) return false;
  const tok = VOICE.tok;
  if (AUD && n.audio) {
    const r = await playFile(n.audio, n.dur, tok);
    if (r !== 'fail') return true;
    console.warn('音檔播不出來，改用瀏覽器內建語音', n.audio);
  }
  return canTTS ? speakTTS(n.script, tok) : false;
}
// 導覽到站：顯示字幕＋播介紹；關掉語音時照字數留閱讀時間
async function narrate(id, token) {
  const n = narrOf(id); if (!n) return sleep(2000);
  captionOn(n);
  const spoken = await speak(id);
  if (token !== TOUR.id) return;
  return sleep(spoken ? 600 : Math.max(2000, n.script.length * 90));
}
function narrBlock(id) {
  const n = narrOf(id); if (!n) return '';
  return `<p class="story">${esc(n.script)}</p>` +
    (canSpeak ? `<div class="act"><button type="button" data-say="${esc(id)}">▶ 聽這段介紹</button></div>` : '') +
    `<p class="src">介紹出處：${n.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join('、')}</p>`;
}
/* ================= 旅程導覽：鏡頭沿著水路從頭走到尾（或倒著走） ================= */
const TOUR = { id: 0, on: false, rev: false };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const moveDone = ms => new Promise(r => { let ok = false; const f = () => { if (!ok) { ok = true; r(); } }; map.once('moveend', f); setTimeout(f, ms); });
const HOMEW = () => (SEL?.shop ? '店裡' : SEL?.kind === 'fac' || SEL?.drink ? '工廠' : '你家');
const pLabel = id => (CHAIN.has(id) ? `${CHAIN.get(id).short}（${plantName(id)}）` : plantName(id));
function syncTourBtns() {
  const f = $('replayBtn'), r = $('revBtn'); if (!f || !r) return;
  f.textContent = TOUR.on && !TOUR.rev ? '■ 停止' : narrow() ? '▶ 自動播放' : `▶ 從源頭走到${HOMEW()}`; syncWalk();
  const ab = $('allBtn'); if (ab) ab.hidden = !(SEL && SEL.chain && SEL.plants.length > 1);
  r.textContent = TOUR.on && TOUR.rev ? '■ 停止' : '◀ 倒著走回源頭';
  syncStepBar(); f.classList.toggle('playing', TOUR.on && !TOUR.rev); r.classList.toggle('playing', TOUR.on && TOUR.rev);
}
function jtStop() { plantTags(null); if (!TOUR.on) return; TOUR.id++; TOUR.on = false; if (map) map.stop(); hush(); captionOff(); syncTourBtns(); }
function markSel(i) { $('jSteps').querySelectorAll('li').forEach(li => li.classList.toggle('sel', +li.dataset.i === i)); scrollToStop(i); }
// 跨區支援這一站用到的路線（只取支援中的）
const supFeats = s => (s.refs || []).map(id => (D.support?.features || []).find(f => f.properties.id === id)).filter(f => f && f.properties.status === 'support');
function stepSegs(s, i) {   // 這一站的所有線段（河段要含每條支流）
  if (s.k === 'support') return supFeats(s);
  const mine = D.paths.features.filter(f => f.properties.plant === PRIMARY);
  let seg = mine.filter(f => f.properties.step === i);
  if (!seg.length && (s.k === 'river' || s.k === 'conduit')) seg = mine.filter(f => (s.k === 'river') === (f.properties.kind === 'river'));
  return seg;
}
function confluence(s, i) {   // 河段有好幾條支流時，回傳兩條以上匯成一條的點（例：上坪溪＋油羅溪在竹東匯成頭前溪）
  const ps = stepSegs(s, i).flatMap(f => lineParts(f.geometry)).filter(c => c.length > 1);
  for (const q of ps) if (ps.filter(p => p !== q && distM(p[p.length - 1], q[0]) < 400).length >= 2) return q[0];
  return null;
}
function stepLine(s, i) {   // 這一站的水路接成一條，方向照水流
  if (s.k === 'supply') return A.deliver ? A.deliver.geometry.coordinates : null;
  if (s.k === 'support') return null;
  const seg = stepSegs(s, i);
  const rest = seg.flatMap(f => lineParts(f.geometry)).filter(c => c.length > 1); if (!rest.length) return null;
  const near = (a, b) => distM(a, b) < 400, len = c => prepLine(c).L;
  const heads = rest.filter(p => !rest.some(q => q !== p && near(q[q.length - 1], p[0])));
  let cur = (heads.length ? heads : rest).reduce((a, b) => (len(a) >= len(b) ? a : b));
  const chain = cur.slice(); rest.splice(rest.indexOf(cur), 1);
  for (let k = 0; k < 8; k++) { const nx = rest.find(p => near(chain[chain.length - 1], p[0])); if (!nx) break; chain.push(...nx.slice(1)); rest.splice(rest.indexOf(nx), 1); }
  return chain;
}
// 定點俯視：每一站鏡頭停在正上方（北朝上、不傾斜），框住這一站再講解
const TOP = { pitch: 0, bearing: 0 };
// 導覽用的留白：避開左邊面板和字幕框（桌機字幕在右下、手機在上方），再確保留白不會大過地圖本身（太大 fitBounds 會整個不動）
function tourPad() {
  const p = mapPad(), el = map.getContainer(), W = el.clientWidth, H = el.clientHeight;
  const capH = Math.max(120, $('caption') && !$('caption').hidden ? $('caption').offsetHeight + 24 : 150);
  if (narrow()) p.top = Math.max(p.top, capH + 12); else p.bottom = Math.max(p.bottom, capH + 30);
  const fit = (a, b, room) => { const s = p[a] + p[b], m = Math.max(0, room - 160); if (s > m) { const f = m / s; p[a] = Math.round(p[a] * f); p[b] = Math.round(p[b] * f); } };
  fit('left', 'right', W); fit('top', 'bottom', H);
  return p;
}
const capRead = (name, text) => { captionOn({ name, script: text }); return sleep(Math.max(2800, text.length * 110)); };
async function fitTop(geoms, nodes, maxZoom, token) {   // 俯視框住一組範圍，等鏡頭停好
  const pts = (nodes || []).filter(Boolean).map(n => ({ type: 'Point', coordinates: [n.lon, n.lat] }));
  const b = bboxOf([...geoms, ...pts]); if (!b) return;
  const dur = reduceMotion ? 0 : 1800;
  camBox(b, tourPad(), maxZoom || 12.5, dur, TOP);
  await moveDone(dur + 400);
}
async function explain(s, token) {   // 有設施講稿就播語音；沒有就把這一站的說明當字幕，留閱讀時間
  if (s.k !== 'catchment' && s.ref && narrOf(s.ref)) return narrate(s.ref, token);
  const text = s.text || ''; if (!text) return sleep(1500);
  captionOn({ name: s.plain ? `${s.plain}：${afterColon(s.title)}` : s.title, script: text });
  return sleep(Math.max(2500, text.length * 110));
}
// 把鏡頭移到某一站：回傳 { mark } 是水波要放的位置；這一站沒有位置可以框就回傳 null
function stepCam(s, i, pad, dur, rev, nodeZoom) {
  const center = b => [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2], n = s.k !== 'catchment' && s.ref && NODE.get(s.ref);
  if (s.k === 'catchment') {   // 集水區：框住整片範圍，不放水波（範圍中心常離河道很遠）
    const b = bboxOf(catchFeats([s.ref, ...(s.refs || [])]).map(f => f.geometry)); if (!b) return null;
    camBox(b, pad, 12, dur, TOP); return { mark: null };
  }
  if (n) {                     // 取水口、水庫、淨水場：拉近到設施正上方（兩座水庫就一起框）
    const pts = [n, ...(s.refs || []).map(r => NODE.get(r))].filter(Boolean);
    camBox(bboxOf(pts.map(p => ({ type: 'Point', coordinates: [p.lon, p.lat] }))), pad, nodeZoom, dur, TOP);
    return { mark: [n.lon, n.lat] };
  }
  // 河段（含每條支流）、導水路、跨區支援、送水範圍：整段框進畫面
  const line = stepLine(s, i), geoms = s.k === 'supply' ? [...(SEL ? homeGeoms() : []), ...(A.deliver && nodeZoom < 13 ? [A.deliver.geometry] : [])] : stepSegs(s, i).map(f => f.geometry);
  let b = bboxOf(geoms.length ? geoms : line ? [{ type: 'LineString', coordinates: line }] : []);
  if (!b) { const p = NODE.get(PRIMARY); if (!p || nodeZoom > 13) return null; camBox([[p.lon, p.lat], [p.lon, p.lat]], pad, 11, dur, TOP); return { mark: null }; }   // 沒有公開位置的站：停在淨水場附近
  camBox(b, pad, s.k === 'supply' ? 14 : 13, dur, TOP);
  const sc = s.k === 'support' && geoms[0] && lineParts(geoms[0])[0];
  const home = s.k === 'supply' && SEL ? bboxOf(homeGeoms()) : null;
  return { mark: s.k === 'supply' ? (home ? center(home) : center(b)) : s.k === 'river' && confluence(s, i) ? confluence(s, i) : line ? (rev ? line[0] : line[line.length - 1]) : sc ? sc[sc.length - 1] : center(b) };   // 支援水波落在收水的那一端
}
async function tourStep(s, i, rev, token, pad) {
  captionOff();
  const dur = reduceMotion ? 0 : 1800, r = stepCam(s, i, pad, dur, rev, 13.6);
  if (!r) return sleep(400);
  await moveDone(dur + 400); if (token !== TOUR.id) return;
  if (r.mark) ripple(r.mark, true); else clearRipple();
  return explain(s, token);
}
const plantsWithJ = () => (SEL ? SEL.plants.filter(p => (D.J.journeys[p] || []).length) : []);
function switchPlant(pid) {   // 換到某座淨水場的水路（跟按淨水場按鈕一樣），但不自動依序點亮
  PRIMARY = pid; renderJourneyCard(); renderCards(); applyFocus(); playJourney();
  (A.timers || []).forEach(clearTimeout); A.timers = [];
}
const plantName = id => NODE.get(id)?.name || id;
// 淨水場名牌：導覽總覽與同時運作時標出每一座（編號、顏色和上面的淨水場按鈕一致）；走某一座時其他的變淡
let PTAGS = [];
function plantTags(pids, cur) {
  PTAGS.forEach(m => m.remove()); PTAGS = [];
  (pids || []).forEach((id, k) => {
    const n = NODE.get(id); if (!n) return;
    const el = document.createElement('div'); el.className = 'ptag' + (cur && cur !== id ? ' dim' : '');
    el.innerHTML = `<i style="background:${plantColor(id)}">${k + 1}</i>${esc(CHAIN.has(id) ? pLabel(id) : n.name)}`;
    // 兩座很近（例：第一、第二淨水場相距 1.5 km）時，後面那座的名牌放到圖示右邊，免得疊在一起
    const close = pids.slice(0, k).some(o => { const q = NODE.get(o); return q && distM([q.lon, q.lat], [n.lon, n.lat]) < 3000; });
    PTAGS.push(new maplibregl.Marker({ element: el, anchor: close ? 'left' : 'bottom', offset: close ? [16, 0] : [0, -16] }).setLngLat([n.lon, n.lat]).addTo(map));
  });
}
function plantSources(pid) {   // 「上坪溪、油羅溪→頭前溪」「寶山水庫…」：取水源那幾站的標題
  return (D.J.journeys[pid] || []).filter(s => ['river', 'reservoir', 'well'].includes(s.k)).map(s => s.title.replace(/^[^：]*：/, '')).join('，') || '';
}
async function runPlant(rev, token) {   // 一座淨水場：一站一站走
  if (rev) { applyStep(99); if (!A.supplyAt) A.supplyAt = performance.now(); }
  const order = A.steps.map((s, i) => ({ s, i })); if (rev) order.reverse();
  for (const { s, i } of order) {
    if (token !== TOUR.id) return;
    if (!rev) applyStep(i);
    setFocus(i); markSel(i);
    await tourStep(s, i, rev, token, tourPad());
  }
  if (token === TOUR.id) { setFocus(null); if (!rev) applyStep(99); }
}
async function journeyTour(rev) {
  if (TOUR.on) { const same = TOUR.rev === rev; jtStop(); if (same) return; }
  const pids = plantsWithJ(); if (!SEL || !pids.length) return;
  hidePens(); const token = ++TOUR.id; TOUR.on = true; TOUR.rev = rev; syncTourBtns();
  if (!$('info').hidden) closeInfo(); clearRipple(); if (!$('legend').hidden) $('legendBtn').click();
  const home = SEL.feats.map(f => f.geometry), all = () => showAll(pids).map(f => f.geometry);
  const nodes = pids.map(id => NODE.get(id));
  if (pids.length === 1) {   // 只有一座淨水場：正著走從全暗開始邊走邊點亮；倒著走先全部點亮
    if (PRIMARY !== pids[0]) switchPlant(pids[0]); else { playJourney(); (A.timers || []).forEach(clearTimeout); A.timers = []; }
    await runPlant(rev, token);
  } else {
    const list = pids.map(pLabel).join('、'), W = HOMEW(), fac = SEL.kind === 'fac';
    const each = async k => {
      if (token !== TOUR.id) return;
      switchPlant(pids[k]); plantTags(pids, pids[k]); clearRipple(); captionOff();
      await fitTop(pathFeats(pids[k]).map(f => f.geometry), [NODE.get(pids[k])], 12, token); if (token !== TOUR.id) return;
      const src = plantSources(pids[k]);
      await capRead(`第 ${k + 1} 條水路（共 ${pids.length} 條）`, `${pLabel(pids[k])}${src ? '：水取自' + src : ''}。${rev ? `從${W}倒著走回去。` : '從源頭開始走。'}`);
      if (token !== TOUR.id) return;
      await runPlant(rev, token);
    };
    if (!rev) {
      // 1. 總覽：你家和幾座淨水場的位置
      switchPlant(pids[0]); plantTags(pids); map.getSource('pulse').setData(FC(nodes.filter(Boolean).map(n => ({ type: 'Feature', properties: { id: n.id }, geometry: { type: 'Point', coordinates: [n.lon, n.lat] } }))));
      captionOff(); await fitTop(home, nodes, 12.5, token); if (token !== TOUR.id) return;
      await capRead(fac ? '工廠的水從哪裡來' : SEL.shop ? '這杯飲料的水從哪裡來' : '你的水從哪裡來', fac ? `${pids.length} 家工廠的水分別來自：${list}。下面一條一條從源頭畫到工廠，最後全部一起畫出來。` : `${SEL.name}的水來自 ${pids.length} 座淨水場：${list}。下面一條一條看它們的水路，最後看全部一起運作的樣子。`);
      // 2. 一條一條走
      for (let k = 0; k < pids.length; k++) await each(k);
      if (token !== TOUR.id) return;
      // 3. 同時運作
      clearRipple(); captionOff(); plantTags(pids); const g = all();
      await fitTop([...g, ...home], nodes, 12, token); if (token !== TOUR.id) return;
      await capRead(fac ? `${pids.length} 家工廠的水源` : `${pids.length} 座淨水場同時運作`, fac ? `${list}：所有源頭、河段、取水口、水庫和淨水場一起畫出來。` : `${list}的水路同時在流，處理好的水進入同一個配水管網送到${W}。每座各送多少，會依當天水量和調度變動。`);
    } else {
      // 倒著走：先看全部一起運作，再從你家一條一條走回源頭
      clearRipple(); captionOff(); plantTags(pids); const g = all();
      await fitTop([...g, ...home], nodes, 12, token); if (token !== TOUR.id) return;
      await capRead(fac ? `${pids.length} 家工廠的水源` : `${pids.length} 座淨水場同時運作`, `${SEL.name}：${list}。下面從${W}倒著，一條一條走回源頭。`);
      for (let k = 0; k < pids.length; k++) await each(k);
      if (token !== TOUR.id) return;
      clearRipple(); captionOff(); plantTags(pids); const g2 = all();
      await fitTop([...g2, ...home], nodes, 12, token);
    }
  }
  if (token !== TOUR.id) return;
  captionOff(); TOUR.on = false; syncTourBtns();
}
function bboxOf(geoms) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const walk = c => (typeof c[0] === 'number' ? (x0 = Math.min(x0, c[0]), x1 = Math.max(x1, c[0]), y0 = Math.min(y0, c[1]), y1 = Math.max(y1, c[1])) : c.forEach(walk));
  geoms.forEach(g => walk(g.coordinates));
  return x0 > x1 ? null : [[x0, y0], [x1, y1]];
}

/* ================= 介面 ================= */
function buildUI() {
  // 圖層清單：分組、開關
  const ll = $('layerList'), TG = new Map(TOGGLES.map(t => [t[0], t]));
  for (const k of LAYER_KEYS) {
    const [, name, , , col] = TG.get(k), lab = document.createElement('label'); lab.className = 'lrow';
    lab.innerHTML = `<i style="background:${col}"></i><span>${esc(name)}</span><input class="sw" type="checkbox" id="lay-${k}" ${ON[k] ? 'checked' : ''}>`;
    lab.querySelector('input').addEventListener('change', e => { ON[k] = e.target.checked; if (k === 'fac') USER_FAC = ON.fac; applyToggles(); }); ll.append(lab);
  }
  syncLayerUI();
  $('legend').innerHTML = `<div class="lg-h">水路</div>
    <span><s style="border-color:#0f5c78;border-top-width:3px"></s>你的水走的河段</span>
    <span><s style="border-color:#355c73;border-top-style:dashed"></s>導水路、管線（推定）</span>
    <span><s style="border-color:${PAL.support};border-top-style:dashed"></s>跨縣市支援（點路線顯示水流）</span>
    <span><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#0f5c78;box-shadow:0 0 0 2px #fcfbf8,0 0 5px #0f5c78"></i>水流方向光點</span>
    <em>管線多半未公開，地圖沿主要道路推定；隧道畫成直線。</em>
    <div class="lg-h">地形與底圖</div>
    <span><i style="display:inline-block;width:18px;height:12px;border-radius:2px;background:#dce0d5;border:1px solid #c4c0b4"></i>低飽和山坡與地表陰影</span>
    <span><i style="display:inline-block;width:18px;height:12px;border-radius:2px;background:#c4dde6"></i>河道、水庫與水體</span>
    <em>地面：ESA WorldCover 2021、OSM；地形：內政部 2026 年 20 公尺數值地形。</em>
    <div class="lg-h">區域與設施</div>
    <span><i style="display:inline-block;width:18px;height:12px;border-radius:2px;background:${HOME_COL}44;box-shadow:inset 0 0 0 1.6px ${HOME_EDGE}"></i>你選的地方</span>
    <span><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#0f5c78;box-shadow:inset 0 0 0 2.5px #0f5c78,0 0 0 1.5px #fcfbf8"></i>淨水場　<i style="display:inline-block;width:12px;height:5px;border-radius:1px;background:#1b3946"></i>攔河堰</span>
    <span>水庫圓章水位＝目前蓄水率</span>
    <span><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${PEN_COL};box-shadow:0 0 0 1.5px #fcfbf8"></i>上游水污染裁罰點（點「在地圖上看」顯示）</span>`;
  $('legendBtn2').onclick = () => $('legendBtn').click();
  $('legendBtn').onclick = () => { const h = !$('legend').hidden; $('legend').hidden = h; $('legendBtn').setAttribute('aria-expanded', String(!h)); };
  if ($('lgClose')) $('lgClose').onclick = () => { if (!$('legend').hidden) $('legendBtn').click(); };
  document.querySelectorAll('.rail [data-pn]').forEach(b => b.onclick = () => showPanel(PN === b.dataset.pn ? (narrow() ? 'home' : null) : b.dataset.pn));
  document.querySelectorAll('.pn [data-close]').forEach(b => b.onclick = () => showPanel(narrow() ? 'home' : null));
  buildPhone();
  for (const F of PEN().facilities) PENF.set(F.id, F);
  for (const F of D.pen2?.facilities || []) if (!PENF.has(F.id)) PENF.set(F.id, { ...F, p2: 1 });
  showPanel('home'); setView(PVIEW);
  $('backBtn').onclick = goBack;
  document.querySelectorAll('[data-pnback]').forEach(b => b.onclick = () => showPanel('home'));
  document.querySelectorAll('[data-res]').forEach(b => b.onclick = () => setView('result'));
  $('lastBtn').onclick = () => LAST && LAST.go();
  $('pn-home').addEventListener('scroll', followScroll, { passive: true });
  $('stPrev').onclick = () => (FOCUS ? goStep(FOCUS - 1, 'tap') : (showWhole(), PROG = performance.now() + 900, $('pn-home').scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })));
  $('stNext').onclick = () => goStep(FOCUS == null ? 0 : FOCUS + 1, 'tap');
  $('stAll').onclick = () => { jtStop(); showWhole(); };
  $('homeBtn').onclick = () => { resetPad(); twView(reduceMotion ? 0 : 1600); };
  buildEntries();
  // 選單：縣市清單照地區排；選了別區的縣市就換到那一區
  const sc = $('selCounty'), st = $('selTown'), sv = $('selVill');
  fillCounties();
  sc.onchange = () => {
    fillTowns();
    const rg = sc.value && countyRg(sc.value);
    if (rg && rg !== REGION) { clearSel(); setRegion(rg, true); syncDemoBtn(); history.replaceState(null, '', rg === 'hc' ? location.pathname + location.search : '#' + rg); }
  };
  st.onchange = () => { fillVills(); if (st.value) selectTown(sc.value, st.value); };
  sv.onchange = () => withPend(SEL?.shop ? { shop: SEL.shop } : null, () => { if (sv.value) selectVillage(sv.value); else if (st.value) selectTown(sc.value, st.value); });
  $('geoBtn').onclick = () => locate();
  buildFacList();
  $('replayBtn').onclick = () => { if (!TOUR.on) unlockAudio(); journeyTour(false); };
  $('revBtn').onclick = () => { if (!TOUR.on) unlockAudio(); journeyTour(true); };
  $('allBtn').onclick = () => {   // 完整水源：所有站一次點亮、一起流
    if (!SEL) return; jtStop(); clearRipple(); captionOff();
    const pids = plantsWithJ(), g = showAll(pids).map(f => f.geometry);
    plantTags(pids); const b = bboxOf([...g, ...SEL.feats.map(f => f.geometry)]); if (b) camBox(b, mapPad(), 12.5, reduceMotion ? 0 : 1600, { pitch: lowEnd ? 0 : 40, bearing: -12 });
  };
  syncTourBtns();
  $('voiceBtn').onclick = () => { VOICE.on = !VOICE.on; try { localStorage.setItem('voice', VOICE.on ? 'on' : 'off'); } catch (e) { /* 無痕模式 */ } if (!VOICE.on) hush(); else unlockAudio(); syncVoiceBtn(); };
  syncVoiceBtn();
  ['mousedown', 'touchstart', 'wheel'].forEach(ev => map.on(ev, () => { if (TOUR.on) jtStop(); }));   // 使用者自己動地圖就停
  $('iClose').onclick = closeInfo;
  $('playBtn').onclick = () => { A.playing = !A.playing; syncPlay(); };
  syncPlay();
  const openPanel = (id, btn) => { $(id).hidden = false; if (btn) btn.setAttribute('aria-expanded', 'true'); $(id).querySelector('.x').focus(); };
  $('aboutBtn').onclick = () => { fillAbout(); openPanel('about', $('aboutBtn')); };
  $('aboutBtn2').onclick = () => { fillAbout(); openPanel('about'); };
  $('aboutClose').onclick = () => { $('about').hidden = true; $('aboutBtn').setAttribute('aria-expanded', 'false'); };
  $('sceneClose').onclick = () => { $('scene').hidden = true; $('sceneFrame').src = 'about:blank'; };
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('scene').hidden) $('sceneClose').click(); else if (!$('about').hidden) $('aboutClose').click(); else if (!$('info').hidden) closeInfo();
  });
  window.addEventListener('hashchange', readHash);
  accordion(); buildFind(); buildSheet(); syncLegend();
  syncRegionUI();
  renderCards();   // 還沒選地方時，水情先列這一區相關的水庫
  buildParks(); buildBadges();   // 園區清單、縣市標籤不等底圖和其他資料
  keepState();
}
function fillVills() {
  const sv = $('selVill'), v = sv.value, list = (TOWN[$('selCounty').value] || {})[$('selTown').value] || [];
  sv.innerHTML = '<option value="">選村里（可不選）</option>' + list.map(f => `<option value="${f.properties.code}">${esc(f.properties.v)}</option>`).join('');
  sv.disabled = !list.length; if (list.some(f => f.properties.code === v)) sv.value = v;
}
function fillTowns() {
  const sc = $('selCounty'), st = $('selTown'), sv = $('selVill');
  st.innerHTML = '<option value="">選鄉鎮市區</option>' + townsOf(sc.value).map(t => `<option>${esc(t)}</option>`).join('');
  st.disabled = !sc.value; sv.innerHTML = '<option value="">選村里（可不選）</option>'; sv.disabled = true;
}
function syncPlay() {
  $('playBtn').innerHTML = A.playing ? '<svg viewBox="0 0 14 14" aria-hidden="true"><rect x="2.5" y="2" width="3" height="10" rx=".6" fill="currentColor"/><rect x="8.5" y="2" width="3" height="10" rx=".6" fill="currentColor"/></svg>'
    : '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 2 12 7 3.5 12Z" fill="currentColor"/></svg>';
  $('playBtn').setAttribute('aria-label', A.playing ? '暫停動畫' : '播放動畫');
}
function readHash() {
  const hr = hashRg(); if (hr) { if (REGION !== hr) switchRegion(hr); return; }
  const m = /^#v(\d{6,})$/.exec(location.hash);
  if (m && V.has(m[1]) && (!SEL || SEL.code !== m[1])) selectVillage(m[1], true);
}

/* ================= 選擇居住地 ================= */
let SEL = null;   // {kind, code?, county, town, name, plants, conf, note, feats}
function selectVillage(code, fromHash, label) {
  const f = V.get(code); if (!f) return; const p = f.properties;
  $('selCounty').value = p.c; fillTowns(); $('selTown').value = p.t;
  const list = TOWN[p.c][p.t]; $('selVill').innerHTML = '<option value="">選村里（可不選）</option>' + list.map(x => `<option value="${x.properties.code}">${esc(x.properties.v)}</option>`).join(''); $('selVill').disabled = false; $('selVill').value = code;
  SEL = { kind: 'vill', code, county: p.c, town: p.t, name: label ? `${label}（${p.t}${p.v}）` : `${p.c}${p.t}・${p.v}`, drink: label || '', plants: p.plants.slice(), conf: p.conf, note: p.note, feats: [f] };
  if (!fromHash) history.replaceState(null, '', '#v' + code);
  onSelect();
}
function selectTown(county, town) {
  if (!STAGE1_DONE) return waitFor({ title: (PEND?.shop ? `${shopName(PEND.shop)}・` : '') + county + town, ll: townAt(county, town), run: () => pickPlace(county, town) });
  const feats = (TOWN[county] || {})[town] || []; if (!feats.length) { $('geoMsg').textContent = `${county}${town}的資料沒有載到，請重新整理再試一次。`; return; }
  const plants = []; let anyTbd = false; const notes = new Set();
  for (const f of feats) { for (const p of f.properties.plants) if (!plants.includes(p)) plants.push(p); if (f.properties.conf !== '官方資料') anyTbd = true; if (f.properties.note) notes.add(f.properties.note); }
  const nIn = id => feats.filter(f => f.properties.plants.includes(id)).length; plants.sort((a, b) => nIn(b) - nIn(a));   // 供最多村里的淨水場排前面
  SEL = { kind: 'town', county, town, name: `${county}${town}`, plants, conf: anyTbd ? '部分待確認' : '官方資料', note: [...notes].join(' '), feats };
  history.replaceState(null, '', location.pathname + location.search);
  onSelect();
}
let PRIMARY = null;
function onSelect() {
  if (PEND) { SEL.product = PEND.product; SEL.fkey = PEND.fkey; SEL.shop = PEND.shop; }
  if (SEL.fkey === 'f-ml-21') { SEL.plants = []; SEL.sea = 1; }   // 台鹽通霄廠：用海水，不接自來水的水路
  hidePens();
  stopTour();
  { const g = SEL.feats.length ? rgOf(SEL.feats[0].properties) : rgOf(NODE.get(SEL.plants[0])); setRegion(g); loadDetail(g); }
  setTimeout(applyFocus, 0);
  clearRipple(); jtStop(); syncBadges();
  if (!$('info').hidden) closeInfo();
  ENTRY = isDrinkSel() ? 'drink' : 'home'; FOCUS = null;
  if (PN !== 'home') showPanel('home');
  setView('result');
  PRIMARY = SEL.plants[0] || null;
  renderJourneyCard(); renderCards();
  fitTo(homeGeoms(), SEL.sea ? [SEA] : SEL.plants.map(id => NODE.get(id)).filter(Boolean));
  playJourney(); if (SEL.sea) seaLine();
}
function fitTo(geoms, nodes) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  const walk = c => (typeof c[0] === 'number' ? add(c[0], c[1]) : c.forEach(walk));
  geoms.forEach(g => walk(g.coordinates)); nodes.forEach(n => add(n.lon, n.lat));
  const j = PRIMARY && D.J?.journeys?.[PRIMARY];
  if (j) for (const s of j) for (const r of [s.ref, ...(s.refs || [])]) { const n = r && NODE.get(r); if (n) add(n.lon, n.lat); }
  if (SEL?.chain) for (const pid of SEL.plants) for (const f of D.paths.features) if (f.properties.plant === pid) walk(f.geometry.coordinates);
  if (x0 > x1) return;
  const pad = mapPad();
  map.fitBounds([[x0, y0], [x1, y1]], { padding: pad, maxZoom: 12.2, pitch: lowEnd ? 0 : 50, bearing: -12, duration: reduceMotion ? 0 : 1800, essential: true });
}

/* ---------- 旅程卡 ---------- */
function plantColor(id) { const i = SEL ? SEL.plants.indexOf(id) : 0; return PLANT_COL[Math.max(0, i) % PLANT_COL.length]; }
function renderJourneyCard() {
  renderSummary(); syncTourBtns();
  const vp = $('villPick'); vp.hidden = !(SEL.kind === 'town' || (SEL.kind === 'vill' && !SEL.drink));
  const off = SEL.conf === '官方資料';
  $('jConfBox').querySelector('summary').innerHTML = `這個對應準不準？ ${confTag(off ? '官方資料' : SEL.conf)}`;
  $('jConf').textContent = `${noteTxt(SEL.note) || (off ? '淨水場對應來自台水公開的供水轄區資料（36602）。' : '')} 實際供水可能因調度而變動。`;
  const jp = $('jPlants'); jp.innerHTML = '';
  $('plantPick').hidden = SEL.plants.length < 2;
  $('plantSub').textContent = SEL.kind === 'fac' ? '換一家工廠看' : '換一座淨水場看它的水路';
  SEL.plants.forEach((id, i) => {
    const n = NODE.get(id), b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-pressed', String(id === PRIMARY));
    b.innerHTML = `<i style="background:${PLANT_COL[i % PLANT_COL.length]}"></i>${esc(CHAIN.has(id) ? pLabel(id) : n ? n.name : id)}`;
    b.onclick = () => { jtStop(); PRIMARY = id; FOCUS = null; clearRipple(); renderJourneyCard(); renderCards(); applyFocus(); playJourney(); };
    jp.append(b);
  });
  // 地圖色塊說明：選地方時只有那一塊（深色加框）；選淨水場時是它的供水村里；斜線是聯合供水
  const isPlace = SEL.kind !== 'plant', c0 = PLANT_COL[0], rows = [];
  if (isPlace) rows.push(`<span><i style="background:${HOME_COL}33;box-shadow:inset 0 0 0 2px ${HOME_EDGE}"></i>${SEL.kind === 'town' ? '你選的鄉鎮' : SEL.kind === 'fac' ? '工廠所在的村里' : '你選的村里'}</span>`);
  if (SEL.plants.length && !isPlace) rows.push(`<span><i style="background:${c0}2e"></i>這座淨水場供水的村里</span>`);
  if (SEL.plants.length > 1 && SEL.kind !== 'fac') rows.push(`<span><i style="background:repeating-linear-gradient(135deg,${PLANT_COL[0]}66 0 3px,${PLANT_COL[1]}66 3px 6px)"></i>兩座以上淨水場聯合供水</span>`);
  $('jKey').innerHTML = rows.join(''); $('jKey').hidden = !rows.length;
  A.steps = PRIMARY ? (D.J.journeys[PRIMARY] || []) : [];
  renderStops(A.steps); renderPens(); renderEvents(); $('jConfBox').hidden = !!SEL.sea;
  $('replayBtn').parentElement.hidden = !A.steps.length;
}
/* ---------- 水庫、燈號、跨區支援、上游 ---------- */
const CMP = () => D.cmp?.series || [];
const rocMonth = s => { const m = /(\d+)-(\d+)/.exec(s || ''); return m ? `民國 ${+m[1]} 年 ${+m[2]} 月` : (s || ''); };
function resRows(ids) {
  const one = ids.map(id => {
    const n = NODE.get(id), r = RESV.get(id.slice(2)); if (!n) return '';
    if (!r || r.pct == null) return `<div class="resone none"><div class="name"><span>${esc(n.name)}</span></div>${resNoteHTML(id)}</div>`;
    const pct = r ? r.pct : null, t = r ? r.observed.slice(5, 10).replace('-', '/') : '';
    return `<div class="resone"><div class="name"><span>${esc(n.name)}</span><b>${fmt1(pct)}%</b></div><div class="bar" aria-hidden="true"><i style="width:${pct ?? 0}%"></i></div><div class="fine">蓄水率${t ? '・' + esc(t) + ' 更新' : ''}</div></div>`;
  }).join('');
  const cmp = ids.filter(id => CMP().some(s => s.values[id.slice(2)] != null)).map(id => {
    const n = NODE.get(id), r = RESV.get(id.slice(2)); if (!n) return '';
    const pct = r ? r.pct : null;
    return `<b>${esc(n.name)}</b><span>今天</span><span class="bar" aria-hidden="true"><i style="width:${pct ?? 0}%;background:var(--water)"></i></span><span>${fmt1(pct)}%</span>` +
      CMP().map(s => { const v = s.values[id.slice(2)]; return `<span>${esc(s.label)}</span><span class="bar" aria-hidden="true"><i style="width:${v ?? 0}%"></i></span><span>${v == null ? '—' : fmt1(v) + '%'}</span>`; }).join('');
  }).join('');
  return one;   // 12-22 刪減：「和往年同一天比」拿掉
}
const MIX_NAME = { '高屏堰': '高屏溪攔河堰', '伏流水': '高屏溪伏流水', '地下水': '地下水（井）', '南化高屏聯通管': '南化水庫（經聯通管）', '鳳山水庫': '鳳山水庫（工業用）', '澄清湖': '澄清湖', '阿公店水庫': '阿公店水庫', '臺南清水南送': '臺南清水南送' };
const mLabel = p => { const [y, m] = String(p).split('/'); return `民國 ${+y} 年 ${+m} 月`; };
let MIX_I = -1;
function showUpstream(intake, id, kind) {
  const f = D.up.features.filter(x => x.properties.intake === intake && x.properties.id === id);
  map.getSource('up').setData(FC(f));
  const coords = []; f.forEach(x => (function w(c) { typeof c[0] === 'number' ? coords.push(c) : c.forEach(w); })(x.geometry.coordinates));
  if (coords.length) { const xs = coords.map(c => c[0]), ys = coords.map(c => c[1]); map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 70, maxZoom: 13, duration: reduceMotion ? 0 : 1200 }); }
  if (kind === 'park') ensureOn('sci', 'ind', 'plan'); else ensureOn('sgw');
  if (kind === 'park') openPark(id); else openSgw(id);
}

/* ================= 動畫 ================= */
const A = { playing: !reduceMotion, t0: 0, steps: [], k: -1, supplyAt: 0, maxD: 1, flows: [], last: 0 };
const STEP_MS = 1150;
function distM(a, b) { const k = Math.cos((a[1] + b[1]) / 2 * Math.PI / 180); const dx = (b[0] - a[0]) * 111320 * k, dy = (b[1] - a[1]) * 110540; return Math.hypot(dx, dy); }
function prepLine(coords) { const cum = [0]; for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distM(coords[i - 1], coords[i])); return { coords, cum, L: cum[cum.length - 1] }; }
function lineParts(g) { return g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []; }
function pointAt(pl, s) {
  const c = pl.cum; let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const seg = c[hi] - c[lo] || 1, t = (s - c[lo]) / seg, a = pl.coords[lo], b = pl.coords[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
const SUPPORT_FLOWS = [];
const FLOW_COL = '#1d5b79';   // 水流光點：深靛藍
let SUPPORT_ON = null;        // 跨區支援：點了哪一條才顯示那一條的水流
/* 光點遮擋：3D 時從鏡頭到水路上每 400 公尺取一點，沿視線取 9 個點比地形高度，被山擋住就不畫。
   每格只算約 350 次地形高度（約 2 毫秒），分好幾格輪流更新 */
const OCC = { on: false, i: 0 }, OCC_STEP = 400;
function occStep() {
  if (!map.terrain || map.getPitch() < 20 || !map.transform.getCameraPosition) { OCC.on = false; return; }
  OCC.on = true;
  const fls = [...(SEL ? A.flows : []), ...(ON.support && SUPPORT_ON ? SUPPORT_FLOWS.filter(f => f.id === SUPPORT_ON) : []), ...(H.on && ON.hist ? H.flows : []), ...(PKS.on ? PKS.flows : [])]; if (!fls.length) return;
  const cp = map.transform.getCameraPosition(), C = [cp.lngLat.lng, cp.lngLat.lat], Hc = cp.altitude, ter = map.terrain, z = Math.max(8, Math.min(12, Math.floor(map.getZoom())));
  const el = (x, y) => ter.getElevationForLngLatZoom(new maplibregl.LngLat(x, y), z) || 0;
  let budget = 350, guard = 0;
  while (budget > 0 && guard++ < fls.length) {
    const fl = fls[OCC.i % fls.length];
    if (!fl.vis) { fl.vis = new Uint8Array(Math.ceil(fl.pl.L / OCC_STEP) + 1).fill(1); fl.vj = 0; }
    for (; fl.vj < fl.vis.length && budget > 0; fl.vj++) {
      const p = pointAt(fl.pl, Math.min(fl.pl.L, fl.vj * OCC_STEP)), e = el(p[0], p[1]) + 30;
      let v = 1;
      if (distM(C, p) > 80000) v = 0;
      else for (let k = 2; k <= 9; k++) { const f = k / 10; if (el(C[0] + (p[0] - C[0]) * f, C[1] + (p[1] - C[1]) * f) > Hc + (e - Hc) * f) { v = 0; break; } }
      fl.vis[fl.vj] = v; budget -= 9;
    }
    if (fl.vj >= fl.vis.length) { fl.vj = 0; OCC.i++; }
  }
}
function initSupportFlows() {
  SUPPORT_FLOWS.length = 0;
  for (const f of D.support.features) {
    if (f.properties.status !== 'support') continue;
    const pl = prepLine(f.geometry.coordinates);
    SUPPORT_FLOWS.push({ id: f.properties.id, pl, speed: 1800, spacing: Math.max(3000, 24000 / (f.properties.amount || 1)), color: FLOW_COL, layer: 'support' });
  }
}
function playJourney() {
  if (!SEL) return;
  if (!MAP_READY) { clearTimeout(A.waitT); A.waitT = setTimeout(playJourney, 400); return; }   // 地圖還沒載好就選了地方：等一下再播
  const pid = PRIMARY;
  A.steps = pid ? (D.J.journeys[pid] || []) : [];
  A.t0 = performance.now(); A.k = -1; A.supplyAt = 0; A.catchIds = []; CATCH_MANUAL = false;
  // 水路線段
  A.deliver = deliverLine(pid);
  const hl = pathFeats(pid); A.hl = hl; FOCUS = null;
  map.getSource('hl').setData(FC(hl));
  map.setFilter('hl-line', NONE); map.setFilter('hl-pipe', NONE); map.setFilter('hl-glow', NONE);
  showCatchIds([]);
  map.getSource('up').setData(FC()); map.getSource('pulse').setData(FC());
  A.flows = flowsOf(hl);
  // 供水範圍：選到的淨水場供應的所有村里，距淨水場的距離決定漫開順序
  // 選村里或鄉鎮：只畫選的地方（深色加外框），不畫淨水場的其他供水範圍；選淨水場：整片同一個深淺
  const feats = [], isPlace = SEL.kind !== 'plant';
  const homeCodes = new Set(isPlace ? SEL.feats.map(f => f.properties.code) : []);
  let maxD = 0;
  for (const f of D.vill.features) {
    const ps = f.properties.plants.filter(p => SEL.plants.includes(p));
    if (isPlace ? !homeCodes.has(f.properties.code) : !ps.length) continue; if (!hasPoly(f)) { if (!isPlace) loadDetail(rgOf(f.properties)); continue; }
    const pidx = ps.length ? SEL.plants.indexOf(ps[0]) : 0;
    let d = 0; const n = NODE.get(ps[0] || pid);
    if (n) d = distM([n.lon, n.lat], [f.properties.lon, f.properties.lat]) / 1000;
    maxD = Math.max(maxD, d);
    feats.push({ type: 'Feature', properties: { pidx, d, multi: ps.length, home: homeCodes.has(f.properties.code) ? 1 : 0 }, geometry: f.geometry });
  }
  A.maxD = Math.max(1, maxD);
  map.getSource('supply').setData(FC(feats));
  const ring = SEL.kind === 'town' ? D.towns.features.filter(f => f.properties.county === SEL.county && f.properties.town === SEL.town) : SEL.kind === 'vill' || SEL.kind === 'fac' ? SEL.feats : [];
  map.getSource('homering').setData(FC(ring.filter(hasPoly).map(f => ({ type: 'Feature', properties: {}, geometry: f.geometry }))));
  A.supHi = isPlace ? .15 : .3; A.supLo = isPlace ? .1 : .22;
  setSupply(-1, 0);
  stepCards(-1); setFocus(null);
  // 依序點亮用計時器推進（不靠畫面更新，分頁在背景時也會照順序走完）
  (A.timers || []).forEach(clearTimeout); A.timers = [];
  if (reduceMotion) { applyStep(99); setSupply(A.maxD + 2, 1); return; }
  const lead = isDrinkSel() ? 1700 : 250;   // 飲料：先讓人看到摘要卡，再開始畫水路
  for (let i = 0; i <= A.steps.length; i++) A.timers.push(setTimeout(() => applyStep(i), lead + i * STEP_MS));
  A.timers.push(setTimeout(() => { if (A.supplyAt) setSupply(A.maxD + 2, 1); }, lead + (A.steps.length + 1) * STEP_MS + 2800));
}
function pathFeats(pid) {   // 一座淨水場的整條水路：河段、導水路、跨區支援、送到你家
  const hl = D.paths.features.filter(f => f.properties.plant === pid);
  const dl = deliverLine(pid); if (dl) hl.push(dl);
  for (const s of (D.J.journeys[pid] || [])) if (s.k === 'support') for (const f of supFeats(s)) hl.push({ type: 'Feature', properties: { plant: pid, kind: 'support', sid: f.properties.id, name: f.properties.name, amount: f.properties.amount }, geometry: f.geometry });
  return hl;
}
function flowsOf(hl) {
  const out = [];
  for (const f of hl) for (const c of lineParts(f.geometry)) {
    if (c.length < 2) continue; const pl = prepLine(c); if (pl.L < 50) continue; const k = f.properties.kind;
    out.push({ pl, f, kind: k, speed: k === 'river' ? 1400 : k === 'support' ? 1800 : 900, spacing: k === 'river' ? 2800 : k === 'support' ? Math.max(3000, 24000 / (f.properties.amount || 1)) : 1100, color: FLOW_COL });
  }
  return out;
}
// 幾座淨水場同時運作：所有水路一起亮、一起流（共用的河段只畫一次）
function showAll(pids) {
  (A.timers || []).forEach(clearTimeout); A.timers = [];
  const hl = [], seen = new Set();
  for (const p of pids) for (const f of pathFeats(p)) {
    const c = lineParts(f.geometry)[0] || [], key = `${f.properties.kind}|${f.properties.name || ''}|${(c[0] || []).join(',')}|${(c[c.length - 1] || []).join(',')}`;
    if (seen.has(key)) continue; seen.add(key); hl.push(f);
  }
  A.hl = hl; FOCUS = null;
  map.getSource('hl').setData(FC(hl));
  const fr = ['==', ['get', 'kind'], 'river'];
  map.setFilter('hl-line', fr); map.setFilter('hl-glow', fr); map.setFilter('hl-pipe', ['!=', ['get', 'kind'], 'river']);
  A.flows = flowsOf(hl); A.riverOn = A.pipeOn = A.supOn = true; setFocus(null);
  const pts = new Map();
  for (const p of pids) for (const s of (D.J.journeys[p] || [])) for (const r of [s.ref, ...(s.refs || [])]) { const n = r && NODE.get(r); if (n) pts.set(n.id, { type: 'Feature', properties: { id: n.id }, geometry: { type: 'Point', coordinates: [n.lon, n.lat] } }); }
  map.getSource('pulse').setData(FC([...pts.values()]));
  if (!A.supplyAt) A.supplyAt = performance.now();
  stepCards(99);
  return hl;
}
function deliverLine(pid) {   // 淨水場 → 你選的地方：沿主要道路推定（實際配水管網沒有公開）
  const n = pid && NODE.get(pid); if (!n || !SEL || SEL.kind === 'plant' || !SEL.feats.length) return null;
  const c = destPt(pid), a = supplyPt(pid).slice(0, 2); if (distM(a, c) < 300) return null;
  const co = roadPath(a, c, () => refreshDeliver(pid));
  return { type: 'Feature', properties: { plant: pid, kind: 'deliver', est: co ? 'road' : '', name: co ? '送水管（沿道路推定）' : '送水（示意）' }, geometry: { type: 'LineString', coordinates: co || [a, c] } };
}
function parkBoxes() {   // 在每個園區範圍裡排格子狀的廠房方塊（決定性亂數，每次載入長一樣）
  const out = []; if (!D.parks) return FC();
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const inPoly = (x, y, poly) => inRing(x, y, poly[0]) && !poly.slice(1).some(h => inRing(x, y, h));
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const f of D.parks.features) {
    const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; if (!polys.length) continue;
    const pr = f.properties, sci = String(pr.kind || '').includes('科學');
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90; for (const pg of polys) for (const [x, y] of pg[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const ky = 1 / 110540, kx = 1 / (111320 * Math.cos((y0 + y1) / 2 * Math.PI / 180)), STEP = 170;
    for (let y = y0 + STEP * ky / 2; y < y1; y += STEP * ky) for (let x = x0 + STEP * kx / 2; x < x1; x += STEP * kx) {
      if (!polys.some(pg => inPoly(x, y, pg))) continue;
      if (rnd() < .18) continue;   // 留空地，看起來不像棋盤
      const w = (70 + rnd() * 60) / 2, d = (40 + rnd() * 50) / 2, cx = x + (rnd() - .5) * 30 * kx, cy = y + (rnd() - .5) * 30 * ky;
      const tall = rnd() < (sci ? .22 : .1), h = pr.planned ? 10 + rnd() * 8 : tall ? 55 + rnd() * 35 : 18 + rnd() * 22;
      out.push({ type: 'Feature', properties: { id: pr.id, kind: pr.kind, planned: !!pr.planned, h, t: Math.floor(rnd() * 4) },
        geometry: { type: 'Polygon', coordinates: [[[cx - w * kx, cy - d * ky], [cx + w * kx, cy - d * ky], [cx + w * kx, cy + d * ky], [cx - w * kx, cy + d * ky], [cx - w * kx, cy - d * ky]]] } });
    }
  }
  return FC(out);
}
function stepIndexOf(kind) { return A.steps.findIndex(s => s.k === kind); }
function applyStep(k) {
  const reached = kind => { const i = stepIndexOf(kind); return i >= 0 && i <= k; };
  const steps = A.steps;
  // 集水區
  const cat = steps.find(s => s.k === 'catchment');
  if (cat && reached('catchment')) { A.catchIds = [cat.ref, ...(cat.refs || [])]; if (!CATCH_MANUAL) showCatchIds(A.catchIds); }
  // 河段與管線
  const riverOn = reached('river') || (!steps.some(s => s.k === 'river') && k >= 0);
  const pipeOn = reached('conduit') || reached('reservoir') || reached('plant');
  const supOn = reached('support');   // 跨區支援：走到這一站才亮
  const K = ['get', 'kind'];
  const fr = ['all', ['==', K, 'river'], riverOn], fp = ['any', ['all', ['!=', K, 'river'], ['!=', K, 'support'], pipeOn], ['all', ['==', K, 'support'], supOn]];
  map.setFilter('hl-line', fr); map.setFilter('hl-glow', fr); map.setFilter('hl-pipe', fp);
  A.riverOn = riverOn; A.pipeOn = pipeOn; A.supOn = supOn;
  // 節點脈動
  const pts = [];
  steps.forEach((s, i) => { if (i > k) return; for (const r of [s.ref, ...(s.refs || [])]) { const n = r && NODE.get(r); if (n && !pts.some(p => p.properties.id === n.id)) pts.push({ type: 'Feature', properties: { id: n.id }, geometry: { type: 'Point', coordinates: [n.lon, n.lat] } }); } });
  map.getSource('pulse').setData(FC(pts));
  // 供水漫開
  const sup = stepIndexOf('supply'), plant = stepIndexOf('plant');
  if ((sup >= 0 && k >= sup) || (sup < 0 && plant >= 0 && k >= plant) || (!steps.length && k >= 0)) { if (!A.supplyAt) A.supplyAt = performance.now(); }
  stepCards(k);
}
function stepCards(k) {
  $('jSteps').querySelectorAll('li').forEach(li => { const i = +li.dataset.i; li.classList.toggle('on', i <= k); li.classList.toggle('now', i === k); });
}
let lastSupply = '';
function setSupply(R, breath) {
  const hi = A.supHi ?? .3, lo = A.supLo ?? .22;
  const key = R.toFixed(2) + '|' + breath.toFixed(2) + '|' + hi; if (key === lastSupply) return; lastSupply = key;
  const base = hi * breath + lo * (1 - breath);
  const op = ['*', ['case', ['<=', ['get', 'd'], R], ['min', 1, ['/', ['-', R, ['get', 'd']], 1.6]], 0], ['case', ['==', ['get', 'home'], 1], .2, base]];
  map.setPaintProperty('supply-fill', 'fill-opacity', op);
  map.setPaintProperty('supply-multi', 'fill-opacity', ['*', op, .9]);
}
function startLoop() {
  initSupportFlows();
  const tick = now => {
    requestAnimationFrame(tick);
    if (document.hidden) return;
    if (lowEnd && now - A.last < 33) return; A.last = now;
    const hasFlow = !!(SEL || (H.on && ON.hist) || PKS.on || (ON.support && SUPPORT_ON));
    if (!hasFlow) {
      if (A.cleared !== true) { map.getSource('particles').setData(FC()); A.cleared = true; }
      return;
    }
    const t = now / 1000;
    // 旅程步驟
    if (SEL && !reduceMotion) {
      if (A.supplyAt) {
        const u = Math.min(1, (now - A.supplyAt) / 2400), R = u * (A.maxD + 2);
        const breath = u < 1 ? 1 : (A.playing ? .82 + .18 * Math.sin(t * Math.PI * .4) : 1);   // 0.2 Hz 呼吸
        setSupply(R, breath);
      }
      if (A.playing) map.setPaintProperty('pulse', 'circle-radius', 13 + 4 * Math.sin(t * Math.PI));   // 0.5 Hz
    }
    if (H.on && A.playing && !reduceMotion) map.setPaintProperty('hpulse', 'circle-radius', 13 + 4 * Math.sin(t * Math.PI));
    // 光點
    if (!A.playing || reduceMotion) { if (A.cleared !== true) { map.getSource('particles').setData(FC()); A.cleared = true; } return; }
    A.cleared = false;
    if (now - (A.lastP || 0) < 30) return; A.lastP = now;
    const feats = [];
    // 光束：頭最亮最粗（近白），往後 13 個點漸細漸淡成藍色，點距約 3 個螢幕像素，重疊成一條連續的光
    const mpp = 156543 * Math.cos(24.8 * Math.PI / 180) / 2 ** map.getZoom();
    const TRAIL = Array.from({ length: 14 }, (_, j) => [(1 - j / 14) ** 1.6, 1 - .65 * j / 14]);
    occStep();
    const push = (fl, color) => { const n = Math.max(1, Math.floor(fl.pl.L / fl.spacing)), gap = Math.min(mpp * 3, fl.spacing / 30), vis = OCC.on && fl.vis; for (let i = 0; i < n; i++) { const s = (i * fl.spacing + t * fl.speed) % fl.pl.L; if (vis && !vis[Math.round(s / OCC_STEP)]) continue; TRAIL.forEach(([a, r], j) => { const sj = s - j * gap; if (sj < 0) return; feats.push({ type: 'Feature', properties: { c: color, a, r }, geometry: { type: 'Point', coordinates: pointAt(fl.pl, sj) } }); }); } };
    if (SEL) for (const fl of A.flows) { if (!fl.dim) if (fl.kind === 'river' ? A.riverOn : fl.kind === 'support' ? A.supOn : A.pipeOn) push(fl, fl.color); }
    if (ON.support && SUPPORT_ON) for (const fl of SUPPORT_FLOWS) if (fl.id === SUPPORT_ON) push(fl, fl.color);
    if (H.on && ON.hist) for (const fl of H.flows) push(fl, fl.color);
    if (PKS.on) for (const fl of PKS.flows) if (!fl.dim) push(fl, fl.color);
    map.getSource('particles').setData(FC(feats));
  };
  requestAnimationFrame(tick);
}

/* ================= 事件簿：裁罰紀錄、環境運動、新聞 ================= */
const PEN = () => D.penD || { facilities: [], stats: {}, by_intake: {}, source: {}, detail_url: '' };
const PENF = new Map();
const wan = y => y >= 10000 ? `${(y / 10000).toLocaleString('zh-TW', { maximumFractionDigits: 1 })} 萬元` : `${Number(y || 0).toLocaleString('zh-TW')} 元`;
const extA = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ↗</a>`;
const penUrl = id => PEN().detail_url + encodeURIComponent(id);
const intakeName = k => NODE.get(k)?.name || k;
function flyHere(ll) {
  if (!map || !ll || ll.some(isNaN)) return;
  closeInfo();
  flyPt(ll, 13.2, mapPad(false), reduceMotion ? 0 : 1400, { pitch: 50 });
  ripple(ll);
}
/* 環境運動：地圖上的有機色塊＋同心圓＋引線標籤（參考手繪分區圖的標示法） */
const MOVS = () => (D.stories?.movements || []).filter(m => m.lnglat && m.area);
function movBlob(m) {
  if (m.area.ring) return m.area.ring;   // 有實際範圍（例如舊港島的島形）就直接用
  const [lng, lat] = m.lnglat, a = m.area, k = Math.cos(lat * Math.PI / 180), th = (a.rot || 0) * Math.PI / 180;
  let seed = 0; for (const c of m.id) seed = seed * 31 + c.charCodeAt(0);
  const p1 = (seed % 7) * .9, p2 = (seed % 5) * 1.3, ring = [];
  for (let i = 0; i <= 72; i++) {
    const t = i / 72 * Math.PI * 2, w = 1 + .11 * Math.sin(3 * t + p1) + .06 * Math.sin(5 * t + p2) + .03 * Math.sin(8 * t + p1 * 2);
    const x = a.rx * Math.cos(t) * w, y = a.ry * Math.sin(t) * w;
    const X = x * Math.cos(th) - y * Math.sin(th), Y = x * Math.sin(th) + y * Math.cos(th);
    ring.push([lng + X / (111320 * k), lat + Y / 110540]);
  }
  ring[ring.length - 1] = ring[0];
  return ring;
}
function movAreas() { return FC(MOVS().map(m => ({ type: 'Feature', properties: { id: m.id, col: m.area.col }, geometry: { type: 'Polygon', coordinates: [movBlob(m)] } }))); }
let MOV_MK = [];
function buildMovMarkers() {
  MOV_MK.forEach(x => x.remove()); MOV_MK = [];
  for (const m of MOVS()) {
    const a = m.area, el = document.createElement('div');
    el.className = 'mvk ' + (a.dir === 'down' ? 'down' : 'up');
    el.style.setProperty('--len', (a.len || 56) + 'px'); el.style.setProperty('--col', a.col);
    el.innerHTML = `<span class="rings" aria-hidden="true"><i></i><i></i><i></i><b></b></span><span class="leader" aria-hidden="true"></span><button type="button" class="tag">${esc(m.short || m.title)}</button>`;
    el.querySelector('.tag').onclick = e => { e.stopPropagation(); openMovement(m.id); };
    el.querySelector('.rings').onclick = e => { e.stopPropagation(); openMovement(m.id, true); };
    el.querySelector('.rings').title = m.title;
    MOV_MK.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(m.lnglat).addTo(map));
  }
  syncMovMarkers();
}
function syncMovMarkers() {
  if (!map) return;
  const z = map.getZoom(), show = ON.mov && z >= 9, far = z < 10.6;   // 拉遠只留同心圓，拉近才出現引線和標籤
  MOV_MK.forEach(x => { const el = x.getElement(); el.hidden = !show; el.classList.toggle('far', far); });
}
function openMovement(id, fly) {
  const m = (D.stories?.movements || []).find(x => x.id === id); if (!m) return;
  ensureOn('mov');
  openInfo('環境運動・' + m.when, m.title, dl([['地點', esc(m.place)], ['地圖位置', esc(m.where || '')]]) +
    `<p>${esc(m.summary)}</p><p class="fine">詳細背景：${m.links.map(l => extA(l.url, l.label)).join('、')}</p>` +
    '<p class="src">摘要由本站整理，細節以連結的原始報導、公文或論文為準。地圖上的色塊是大致範圍示意。</p>');
  if (fly && m.lnglat) {
    const ring = m.area ? movBlob(m) : [m.lnglat], xs = ring.map(c => c[0]), ys = ring.map(c => c[1]);
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: mapPad(true), maxZoom: 13.5, duration: reduceMotion ? 0 : 1400 });
    ripple(m.lnglat);
  }
}
/* ================= 點地圖 ================= */
const CLICK_ORDER = ['drinks', 'fac', 'fl-pts-hist', 'fl-pts-fuliu', 'pen-pt', 'sgw', 'wq', 'nodes-desal', 'nodes-main', 'subs-on', 'subs', 'fl-hist-line', 'fl-pipe', 'support-line', 'support-building', 'up-line', 'canal-line', 'dwz-fill', 'parks-sci', 'parks-ind', 'parks-plan', 'mov-fill', 'resw', 'rivers', 'vill-hit'];
function bindMapEvents() {
  map.on('click', e => {
    if (OVER()) { const f = map.queryRenderedFeatures(e.point, { layers: ['rg-fill'] })[0], rg = f && Object.keys(REGIONS).find(k => REGIONS[k].counties.includes(f.properties.name)); if (rg) goRegion(rg); return; }   // 全台視角：點色塊放大到那一區
    const layers = CLICK_ORDER.filter(id => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
    const hits = map.queryRenderedFeatures([[e.point.x - 5, e.point.y - 5], [e.point.x + 5, e.point.y + 5]], { layers });
    if (!hits.length) return;
    hits.sort((a, b) => layers.indexOf(a.layer.id) - layers.indexOf(b.layer.id));
    const h = hits[0], p = h.properties, L = h.layer.id;
    if (L === 'drinks') return openDrink(p.id);
    if (L === 'fac') return openFactory(p.id);
    if (L.startsWith('fl-')) return openFuliu(p.id);
    if (L === 'pen-pt') return openPen(p.id);
    if (L === 'mov-fill') return openMovement(p.id);
    if (L === 'sgw') return openSgw(p.id);
    if (L === 'wq') return openWq(p.id);
    if (L.startsWith('nodes')) return openNode(p.id);
    if (L.startsWith('subs')) return openSub(p.id);
    if (L.startsWith('support')) return openSupport(p.id);
    if (L === 'up-line') return;
    if (L === 'canal-line') return openCanal(p.id, false);
    if (L === 'dwz-fill') return openDwz(p.name, false);
    if (L.startsWith('parks')) return openPark(p.id);
    if (L === 'resw') return openNode(p.id);
    if (L === 'rivers') return openRiver(p.name, p.rg);
    if (L === 'vill-hit') return openVillage(p.code);
  });
  for (const id of CLICK_ORDER) { map.on('mouseenter', id, () => map.getCanvas().style.cursor = 'pointer'); map.on('mouseleave', id, () => map.getCanvas().style.cursor = ''); }
}

/* ================= 資訊卡 ================= */
function openInfo(eye, title, html) {
  stopTour(); hush(); canalHl(''); SUPPORT_ON = null;
  $('iEye').textContent = eye; $('iTitle').textContent = title; $('iBody').innerHTML = html; $('info').hidden = false;
  const sc = $('iBody').querySelector('[data-scene]'); if (sc) sc.onclick = () => openScene(sc.dataset.scene, sc.dataset.title);
  const jb = $('iBody').querySelector('[data-plant]'); if (jb) jb.onclick = () => plantOnly(jb.dataset.plant);
  const hb = $('iBody').querySelector('[data-home]'); if (hb) hb.onclick = () => { closeInfo(); withPend(hb.dataset.fkey ? { fkey: hb.dataset.fkey } : null, () => selectVillage(hb.dataset.home, false, hb.dataset.label)); };
  $('iBody').querySelectorAll('[data-fl]').forEach(b => { b.onclick = () => openFuliu(b.dataset.fl); });
  $('iBody').querySelectorAll('[data-catch]').forEach(b => { b.onclick = () => openCatch(b.dataset.catch); });
  $('iBody').querySelectorAll('[data-node]').forEach(b => { b.onclick = () => openNode(b.dataset.node); });
  $('iBody').querySelectorAll('[data-dwz]').forEach(b => { b.onclick = () => openDwz(b.dataset.dwz, true); });
  $('iBody').querySelectorAll('[data-canal]').forEach(b => { b.onclick = () => openCanalSys(b.dataset.canal); });
  $('iBody').querySelectorAll('[data-say]').forEach(b => { b.onclick = async () => {
    if (b.dataset.on) { hush(); return; }
    const n = narrOf(b.dataset.say); if (!n) return;
    b.dataset.on = '1'; b.textContent = '■ 停止';
    await speak(b.dataset.say, true); delete b.dataset.on; b.textContent = '▶ 聽這段介紹';
  }; });
}
function closeInfo() {
  if (PKS.on && !PKS.busy) pkClose();
  stopTour(); hush(); $('info').hidden = true; canalHl(''); SUPPORT_ON = null;
  if (CATCH_MANUAL) { CATCH_MANUAL = false; showCatchIds(A.catchIds || []); }   // 回到水路動畫原本的狀態
}

/* ---------- 取水口上游集水範圍（scripts/build_catchments.py） ---------- */
let CATCH_MANUAL = false;   // 使用者自己點開的範圍（關掉資訊卡就收回）
function showCatchIds(ids) {
  if (!map || !map.getLayer('icatch-hl')) return;
  const ic = ids.filter(r => r && r.startsWith('ic-')), c = ids.filter(r => r && r.startsWith('c-')), b = ids.filter(r => r && r.startsWith('b-')).map(r => r.slice(2));
  const inF = (key, arr) => ['in', ['get', key], ['literal', arr.length ? arr : ['']]];
  map.setFilter('icatch-hl', inF('id', ic)); map.setFilter('icatch-line', inF('id', ic)); map.setPaintProperty('icatch-hl', 'fill-opacity', ic.length ? .3 : 0);
  map.setFilter('catch-hl', inF('id', c)); map.setPaintProperty('catch-hl', 'fill-opacity', c.length ? .4 : 0);
  map.setFilter('basin-hl', inF('name', b)); map.setPaintProperty('basin-hl', 'fill-opacity', b.length ? .18 : 0);
}
function catchFeats(ids) {
  return ids.flatMap(r => r.startsWith('ic-') ? (D.icatch?.features || []).filter(f => f.properties.id === r)
    : r.startsWith('c-') ? D.catch.features.filter(f => f.properties.id === r) : D.basins.features.filter(f => f.properties.name === r.slice(2)));
}
function icOf(id) {   // 取水口或淨水場 id → 上游集水範圍
  const iid = D.J?.intakes?.[id] || id;
  return D.icatch?.features.find(f => f.properties.intake === iid)?.properties;
}
const insideText = x => x.inside == null ? '' : x.inside >= .05 ? (x.kind === 'park' && x.inside < .95 ? `約 ${Math.round(x.inside * 100)}% 面積在集水範圍內` : '在集水範圍內') : x.edge_m != null ? `在集水範圍邊界附近（差約 ${Math.max(x.edge_m, 10)} 公尺，平地判斷不準）` : '不在集水範圍內';
function openCatch(ref, refs, top) {   // top：旅程用，鏡頭改成正上方俯視
  const f = D.icatch?.features.find(x => x.properties.id === ref);
  refs = refs || (f && f.properties.intake === 'i-shangping' && PRIMARY === 'twc3-4' ? ['c-10401', 'c-10405'] : []);
  const ids = [ref, ...refs], all = catchFeats(ids);
  if (!all.length) return;
  CATCH_MANUAL = true; showCatchIds(ids);
  const xs = [], ys = []; all.forEach(g => (function w(c) { if (typeof c[0] === 'number') { xs.push(c[0]); ys.push(c[1]); } else c.forEach(w); })(g.geometry.coordinates));
  const cb = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], cp = narrow() ? { top: 20, bottom: Math.round(map.getContainer().clientHeight * .45), left: 20, right: 20 } : mapPad(true);
  if (top) camBox(cb, cp, 12, reduceMotion ? 0 : 1200, TOP);
  else map.fitBounds(cb, { padding: cp, maxZoom: 12, duration: reduceMotion ? 0 : 1200, essential: true });
  if (narrow()) $('stage').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  if (!f) { const p = all[0].properties; openInfo('集水區', p.name, `<p class="fine">${ref.startsWith('b-') ? '水利署河川流域範圍圖' : '水利署公告的水庫集水區'}。</p>`); CATCH_MANUAL = true; return; }
  const p = f.properties, n = NODE.get(p.intake), extra = all.filter(x => x !== f);
  openInfo('上游集水範圍', p.name, `<p>下在這片範圍裡的雨，地面上的水最後都會流到${esc(n ? n.name : '取水口')}。</p>` +
    dl([['面積', `約 ${Math.round(p.area_km2)} 平方公里`], ['河川', esc(p.river)], ['範圍怎麼來', esc(p.src)],
        ['取水口位置', esc(n?.pos || '') + (p.snap_m > 60 ? `；計算時移到旁邊的主河道（差 ${p.snap_m} 公尺）` : '')]]) +
    (extra.length ? `<p class="fine">一起標出：${extra.map(x => esc(x.properties.name)).join('、')}（水利署公告）。</p>` : '') +
    `<p class="fine">${esc(D.icatch.note)}</p>` +
    `<p class="src">算法：${esc(D.icatch.method)}和水利署官方範圍的對照見「資料與說明」。</p>` +
    (n ? `<div class="act"><button type="button" data-node="${esc(n.id)}">看${esc(n.name)}</button></div>` : ''));
  CATCH_MANUAL = true;   // openInfo 不會清掉，但保險起見再設一次
}
const gmap = (lat, lon) => `<a href="https://www.google.com/maps/search/?api=1&query=${lat},${lon}" target="_blank" rel="noopener">在 Google 地圖上看這裡</a>`;
const dl = rows => `<dl>${rows.filter(r => r[1]).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
const KIND = { plant: '淨水場', reservoir: '水庫', weir: '攔河堰', intake: '取水口', desal: '海水淡化廠', desal_tank: '海淡受水池', well: '地下水井', spring: '湧泉', fuliu: '伏流水', sea: '海水淡化廠' };
function openNode(id) {
  const n = NODE.get(id); if (!n) return;
  let body = '';
  if (n.kind === 'plant') {
    const area = String(n.area || '').replace(/\s+/g, ' ');
    body = (narrBlock(id) || `<p>${esc(n.name)}把原水經過混凝、沉澱、過濾、加氯消毒，變成自來水。</p>`) +
      dl([['營運', esc(n.operator)], ['水源', esc(n.raw)], ['處理量', esc(n.cap || '沒有公開的單場數字')], ['供水轄區', esc(area.length > 220 ? area.slice(0, 220) + '…' : area)]]) +
      `<p class="src">轄區文字：<a href="https://data.gov.tw/dataset/36602" target="_blank" rel="noopener">台水 36602</a>${n.cap_src ? '；處理量：' + esc(n.cap_src) : ''}；位置：台水公告座標${n.osm ? '、' + esc(n.osm) : ''}${n.rg ? '' : '；放大地圖可看到 OSM 的場區外框'}</p>` +
      `<div class="act"><button type="button" class="primary" data-plant="${esc(id)}">看這座淨水場的水路</button>${icOf(id) ? `<button type="button" data-catch="${esc(icOf(id).id)}">看取水口上游集水範圍</button>` : ''}${n.scene ? `<button type="button" data-scene="${esc(n.scene)}" data-title="${esc(n.name)}微縮模型">看微縮模型</button>` : ''}${flButtons(id)}${dwzButtons(id)}${canalButtons(id)}${gmap(n.lat, n.lon)}</div>`;
  } else if (n.kind === 'reservoir') {
    const r = RESV.get(id.slice(2)), cmpS = CMP().filter(s => s.values[id.slice(2)] != null);
    body = (narrBlock(id) || (n.note ? `<p>${esc(n.note)}</p>` : '')) + (r && r.pct != null ? `<div class="res"><span>蓄水率</span><span class="bar" aria-hidden="true"><i style="width:${r.pct}%"></i></span><span><b>${fmt1(r.pct)}%</b></span></div>
      <p class="fine">有效蓄水 ${Math.round(r.storage_10k_m3).toLocaleString()} 萬 m³ ／ 有效容量 ${Math.round(r.capacity_10k_m3).toLocaleString()} 萬 m³，資料時間 ${esc(r.observed.replace('T', ' '))}（水利署 45501、41568）。</p>` : resNoteHTML(id)) +
      (cmpS.length ? `<div class="cmp">${cmpS.map(s => { const v = s.values[id.slice(2)]; return `<span>${esc(s.label)}</span><span class="bar" aria-hidden="true"><i style="width:${v ?? 0}%"></i></span><span>${v == null ? '—' : fmt1(v) + '%'}</span>`; }).join('')}</div>` : '') + `
      ${resExtraHtml(id)}<p class="fine">蓄水率用藍色表示，不用紅、橙、黃、綠（水利署資料集規定）。</p><div class="act">${dwzButtons(id)}${gmap(n.lat, n.lon)}</div>`;
  } else {
    const up = (D.J.upstream[id] || []).filter(x => x.kind !== 'event'), ic = icOf(id);
    body = (narrBlock(id) || `<p>${esc(n.note || '')}</p>`) + dl([['位置', esc(n.pos || '')], ['狀態', esc(n.status || '')], ['上游集水範圍', ic ? `約 ${Math.round(ic.area_km2)} 平方公里` : '']]) +
      (up && up.length ? `<p class="fine">上游比對到 ${up.length} 處園區或污染紀錄，選一個由這裡供水的地方，結果頁最下面有清單。</p>` : '') +
      (n.kind.startsWith('desal') ? '<p class="src">資料：<a href="https://www.wra.gov.tw/wranb/cp.aspx?n=37866" target="_blank" rel="noopener">水利署北區水資源分署〈新竹海水淡化廠〉</a></p>' : '') +
      `<div class="act">${ic ? `<button type="button" class="primary" data-catch="${esc(ic.id)}">看上游集水範圍</button>` : ''}${dwzButtons(id)}${canalButtons(id)}${gmap(n.lat, n.lon)}</div>`;
  }
  if (n.src?.length) body = body.replace(/<p class="src">轄區文字：.*?<\/p>/, `<p class="src">位置：${esc(n.pos)}</p>`) + `<p class="src">資料：${n.src.map(x => extA(x.url, x.name)).join('、')}</p>`;
  openInfo(KIND[n.kind] || '設施', n.name, body);
}
function plantOnly(pid) {
  closeInfo();
  const feats = D.vill.features.filter(f => f.properties.plants.includes(pid));
  const n = NODE.get(pid);
  SEL = { kind: 'plant', county: '', town: '', name: `${n.name}的供水範圍`, plants: [pid], conf: feats.some(f => f.properties.conf !== '官方資料') ? '部分待確認' : '官方資料', note: '依台水公開的轄區文字。', feats: feats.length ? feats : [] };
  PRIMARY = pid; FOCUS = null; jtStop(); clearRipple(); if (PN !== 'home') showPanel('home'); ENTRY = 'home'; setView('result'); setRegion(rgOf(n)); renderJourneyCard(); renderCards(); applyFocus();
  fitTo(feats.map(f => f.geometry), [n]); playJourney();
}
function openVillage(code) {
  const f = V.get(code); if (!f) return; const p = f.properties;
  const names = p.plants.map(id => NODE.get(id)?.name).filter(Boolean).join('、') || '沒有公開資料';
  openInfo('村里', `${p.c}${p.t}${p.v}`, dl([['淨水場', esc(names)], ['對應', `<span class="tag ${p.conf === '官方資料' ? 'off' : 'tbd'}">${esc(p.conf)}</span>`]]) + (p.note ? `<p class="fine">${esc(p.note)}</p>` : '') +
    `<div class="act"><button type="button" class="primary" data-home="${esc(code)}">看這裡的水從哪裡來</button></div>`);
}
const CONF_CLS = c => c === '官方資料' ? 'off' : c === '不適用' ? 'na' : 'tbd';
function srcLinks(s) {
  const out = []; String(s || '').replace(/https?:\/\/[^\s；;、，）)]+|data\.gov\.tw\/dataset\/\d+/g, u => { const href = u.startsWith('http') ? u : 'https://' + u; try { out.push(`<a href="${esc(href)}" target="_blank" rel="noopener">${esc(new URL(href).hostname.replace('www.', ''))}</a>`); } catch (e) { /* 略過 */ } return u; });
  return [...new Set(out)].join('、');
}
/* ---------- 高雄、臺南、苗栗的飲料工廠（經濟部生產中工廠清冊 6569；用所在村里推定供水） ---------- */
const FAC_CAT = { gp: '高屏溪系統（高屏溪河水、伏流水，枯水期加南化水庫）', gw: '地下水（嶺口淨水場，手巾寮井群）', agd: '阿公店水庫（路竹淨水場）', mt: '山區溪水（小型淨水場）', mix: '井水和高屏溪系統都有可能', none: '對不到淨水場（轄區文字沒寫到）' };
const facCat = rg => D[rg]?.facCat || FAC_CAT;
const facOf = id => (D.facAll?.features || []).find(x => x.properties.id === id);
const CHAIN = new Map();   // 高雄四家工廠的完整水源（kh_app.json 的 chains，scripts/build_kh_chains.py）
const chainOfFac = fid => [...CHAIN.values()].find(c => c.fac === fid);
function openFactory(id, fly) {
  const f = facOf(id); if (!f) return;
  const p = f.properties, county = p.c || '高雄市', vf = (TOWN[county]?.[p.town] || []).find(x => x.properties.v === p.vill), [lon, lat] = f.geometry.coordinates;
  const ch = chainOfFac(id);
  ensureOn('fac');
  openInfo('飲料工廠', p.name, `<p>經濟部工廠登記裡${p.prod ? `生產飲料的工廠（${esc(String(p.prod).replace(/^\d+/, ''))}）` : '生產飲料的工廠'}${p.co ? `，屬於${esc(p.co)}` : ''}。${(w => (w ? esc(w.t) + `（${w.u ? extA(w.u, w.s) : esc(w.s)}）。` : '工廠用台水還是自己的水井沒有公開，下面用所在村里的台水供水推定。'))([PT().fw?.[id], PT().fw?.[chainOfFac(id)?.id]].find(w => w && w.k !== '?'))}</p>` +
    dl([['地址', esc(p.addr)], ['村里', esc(p.town + p.vill)], ['供水系統', `${esc(p.sys)}${p.sysb ? `<br><span class="fine">${esc(p.sysb)}</span>` : ''}`],
        ['候選淨水場', `${esc(p.plants || '—')} <span class="tag ${String(p.conf).includes('官方') || String(p.conf).startsWith('單一') ? 'off' : 'tbd'}">${esc(p.conf)}</span>`], ['原水', esc(p.raw)], ['水源分類', esc(facCat(rgOf(p))[p.cat] || '')]]) +
    (ch ? `<p class="fine"><b>團隊查證的水源：</b>${esc(ch.line)}</p>` : '') +
    `<p class="fine">${p.locOk ? `地圖上的點是${esc(p.loc)}。` : `地圖上的點是${esc(p.loc || '村里中心')}，不是工廠的確切位置。`}工廠登記不寫產品品牌，品項要另外查。</p>` +
    `<p class="src">資料：<a href="https://data.gov.tw/dataset/6569" target="_blank" rel="noopener">經濟部 生產中工廠清冊（6569）</a>；供水：台水 36602、16891。</p>` +
    `<div class="act">${ch ? `<button type="button" class="primary" data-chain="${esc(ch.id)}">看完整水源：從源頭畫到工廠</button>` : vf && (p.pids || []).length ? `<button type="button" class="primary" data-home="${esc(vf.properties.code)}" data-fkey="${esc(id)}" data-label="${esc(p.name)}">看這間工廠的水從哪裡來</button>` : ''}<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.addr)}" target="_blank" rel="noopener">在 Google 地圖上找這個地址</a></div>`);
  const cb = $('iBody').querySelector('[data-chain]'); if (cb) cb.onclick = () => selectChain([cb.dataset.chain]);
  if (fly && map) { flyPt([lon, lat], 13, mapPad(true), reduceMotion ? 0 : 1200, { pitch: 45 }); ripple([lon, lat]); }
}
function buildFacList() {
  const box = $('facBox'); if (!box) return;
  const rg = REGION, F = (D.facAll?.features || []).filter(f => rgOf(f.properties) === rg), CAT = facCat(rg);
  $('facSub').textContent = REGIONS[rg] ? `${REGIONS[rg].name}的飲料工廠` : '飲料工廠';
  buildChainList();
  $('facSub').hidden = rg === 'hc'; if (rg === 'hc') { box.innerHTML = ''; return; }
  if (!STAGE1_DONE) { box.innerHTML = SK('工廠名單載入中'); return; }
  if (!F.length) { box.innerHTML = '<p class="fine">這一區還沒有整理飲料工廠。</p>'; return; }
  const n = {}; F.forEach(f => { n[f.properties.cat] = (n[f.properties.cat] || 0) + 1; });
  const byTown = new Map(); F.forEach(f => { const t = f.properties.town; if (!byTown.has(t)) byTown.set(t, []); byTown.get(t).push(f.properties); });
  box.innerHTML = `<p class="fine">經濟部工廠登記裡，${esc(REGIONS[rg].name)}有 ${F.length} 間生產中的飲料工廠${rg === 'kh' ? '' : '（含主要飲料公司登記成其他業別的廠）'}。用所在村里的台水供水推定水源：${Object.keys(CAT).filter(k => n[k]).map(k => `${esc(CAT[k].replace(/（.*）/, ''))} ${n[k]} 間`).join('、')}。</p>
    <div class="act"><button type="button" class="primary" id="facShow">在地圖上看全部工廠</button></div>
    <details class="more"><summary>依行政區列出</summary><div class="faclist">${[...byTown].sort((a, b) => b[1].length - a[1].length).map(([t, L]) => `<p class="uph">${esc(t)}（${L.length}）</p><div class="dlist">${L.map(p => `<button type="button" data-fac="${esc(p.id)}"><span>${esc(p.name)}<small>${esc(p.vill)}・${esc(CAT[p.cat]?.replace(/（.*）/, '') || '')}</small></span></button>`).join('')}</div>`).join('')}</div></details>`;
  $('facShow').onclick = () => { ensureOn('fac'); $('homeBtn').click(); };
  box.querySelectorAll('[data-fac]').forEach(b => b.onclick = () => goFactory(b.dataset.fac));
}
/* ---------- 高雄四家工廠：把整個水源從源頭畫到工廠 ---------- */
function buildChainList() {
  const box = $('chainBox'); if (!box) return;
  const C = D.kh?.chains; if (!C) { box.innerHTML = ''; box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<div class="sub">已經查到源頭的 ${C.items.length} 家高雄工廠</div>
    <div class="dlist">${C.items.map((c, i) => `<button type="button" data-ch="${esc(c.id)}"><i class="chn" style="background:${PLANT_COL[i % PLANT_COL.length]}">${i + 1}</i><span>${esc(c.short)}<small>${esc(c.town)}・${esc(plantName(c.plant))}</small></span></button>`).join('')}</div>
    <div class="act"><button type="button" class="primary" id="chainAll">四家一起畫出來</button></div>
    <p class="fine">${esc(C.src)}</p>`;
  box.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => selectChain([b.dataset.ch]));
  $('chainAll').onclick = () => selectChain(C.items.map(c => c.id));
}
function selectChain(ids) {
  const C = ids.map(id => CHAIN.get(id)).filter(Boolean); if (!C.length) return;
  if (!$('info').hidden) closeInfo();
  const feats = C.map(c => (TOWN['高雄市']?.[c.town] || []).find(x => x.properties.v === c.vill)).filter(Boolean);
  ensureOn('fac', 'plants', 'water', 'support');
  SEL = { kind: 'fac', county: '高雄市', town: '', name: C.length === 1 ? `${C[0].name}的水，從源頭到工廠` : `${C.length} 家飲料工廠的水，從源頭到工廠`, drink: '',
          plants: C.map(c => c.id), conf: '官方資料', note: C.map(c => (C.length > 1 ? `${c.short}：` : '') + c.note).join(' ') + ' ' + D.kh.chains.src, feats, chain: C };
  history.replaceState(null, '', '#kh');
  onSelect();
}
function openDrink(id) {
  const f = D.drinks?.features.find(x => x.properties.id === id); if (!f) return;
  const p = f.properties, items = typeof p.items === 'string' ? JSON.parse(p.items) : p.items;
  const [lon, lat] = f.geometry.coordinates, flow = items.some(i => i.flow);
  const lis = items.filter(i => !/加水站/.test(i.name)).map(i => `<li><b>${esc(i.name)}</b>　<span class="fine">${esc([i.brand, i.spec].filter(Boolean).join('・'))}</span> <span class="tag ${CONF_CLS(i.conf)}">${esc(i.conf)}</span>
    <div class="fine">${esc(i.basis)}${i.note ? '。' + esc(i.note) : ''}</div><div class="src">出處：${srcLinks(i.src) || '—'}</div></li>`).join('');
  const why = { water: '桶裝水是在這座工廠把自來水再處理後充填的（推定，官網沒寫用水來源）。', refill: '加水站就地處理當地的自來水。',
    coffee: '這裡賣的主要是咖啡豆和濾掛包，水是喝的人自己加的；只有 2 樓咖啡館現煮的飲品用這裡的水。', bottle: '這座工廠替不同品牌代工飲料，下面只列出瓶身「製造廠商」寫著這裡的品項。' }[p.kind] || '';
  openInfo('飲品', p.name, `<p>${esc(why)}</p>` +
    dl([['製造／販售', esc(p.maker)], ['地點', esc(p.addr)], ['村里', `${esc(p.vtext)}　<span class="fine">${esc(p.vbasis)}</span>`],
        ['供水淨水場', `${esc(p.plant)} <span class="tag ${CONF_CLS(p.pconf)}">${esc(p.pconf)}</span>`], ['原水', esc(p.raw)]]) +
    (p.vnote ? `<p class="fine">${esc(p.vnote)}</p>` : '') +
    `<p><b>品項</b>（${items.length}）</p><ul class="items">${lis}</ul>` +
    (p.kind === 'coffee' ? '<p class="fine">濾掛和咖啡豆的水來自你家：在左邊選你住的村里，就是你泡這杯咖啡的水。</p>' : '') +
    (p.kind === 'bottle' ? '<p class="fine">工廠用台水還是自己的水井沒有公開，這裡用所在村的台水供水推定。代工品項會換廠，以瓶身標示為準。</p>' : '') +
    `<p class="src">查證日期 2026-12-04；位置精度：${esc(p.prec)}。</p>` +
    `<div class="act">${flow ? `<button type="button" class="primary" data-home="${esc(p.vcode)}" data-fkey="${esc(id)}" data-label="${esc(p.name)}">${({ water: '看這桶水從哪裡來', refill: '看加水站的水從哪裡來', coffee: '看這杯咖啡的水從哪裡來', bottle: '看這瓶飲料的水從哪裡來' })[p.kind]}</button>` : ''}${gmap(lat, lon)}</div>`);
  if (map) map.easeTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 11.5), duration: reduceMotion ? 0 : 900 });
}
/* ---------- 伏流水：1929 年新竹水道、油羅溪伏流水 ---------- */
const H = { on: false, flows: [], timers: [] };
function flFeat(id) { return D.fuliu?.features.find(f => f.properties.id === id); }
function flButtons(plantId) {
  return (D.fuliu?.features || []).filter(f => f.geometry.type === 'Point' && (f.properties.plant === plantId || (f.properties.near || []).includes(plantId)))
    .map(f => `<button type="button" data-fl="${esc(f.properties.id)}">${esc(f.properties.plant === plantId ? f.properties.name : '附近：' + f.properties.name)}</button>`).join('');
}
function openFuliu(id) {
  let f = flFeat(id); if (!f) return;
  if (f.properties.card) f = flFeat(f.properties.card) || f;
  const p = f.properties, [lon, lat] = f.geometry.coordinates, hist = p.grp === 'hist', T = D.fuliu.tour || [];
  const rows = (p.rows || []).map(([k, v]) => [k, esc(v)]);
  const use = D.use?.hsinchu_daily_avg_m3;
  if (p.amount && use) rows.push(['規模', `約為新竹縣市每日平均用水（${(use / 10000).toFixed(1)} 萬 m³，${esc(rocMonth(D.use.period))}）的 ${(p.amount * 10000 / use * 100).toFixed(1)}%；實際送的是竹東地區`]);
  const plant = p.plant && NODE.get(p.plant);
  openInfo(p.eye, p.name, `<p>${esc(p.lead)}</p>` + dl(rows) + (p.note ? `<p class="fine">${esc(p.note)}</p>` : '') +
    (hist ? `<p><b>1929 年的水路</b></p><ol class="steps" id="tourSteps">${T.map((s, i) => `<li data-i="${i}"><b>${esc(s.title)}</b><p>${esc(s.text)}</p></li>`).join('')}</ol>` : '') +
    `<p class="src">位置：${esc(p.prec)}。地圖上的管線都是示意。出處：${(p.src || []).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join('、')}。查證日期 2026-12-04。</p>` +
    `<div class="act">${hist ? '<button type="button" class="primary" id="tourBtn">播放 1929 年的水路</button>' : ''}${plant ? `<button type="button" class="primary" data-plant="${esc(plant.id)}">看${esc(plant.name)}現在的水路</button>` : ''}${gmap(lat, lon)}</div>`);
  if (hist) $('tourBtn').onclick = playTour;
  if (map) map.easeTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), hist ? 13 : 12), duration: reduceMotion ? 0 : 900 });
}
function playTour() {
  stopTour();
  const T = D.fuliu?.tour || []; if (!T.length || !map) return;
  if (!MAP_READY) { map.once('load', playTour); return; }   // 地圖還沒載入完就按了：等載入完再播
  if (!ON.hist) { ON.hist = true; const cb = $('lay-hist'); if (cb) cb.checked = true; applyToggles(); }
  const pts = ['h-intake', 'h-tank', 'h-city'].map(flFeat).filter(Boolean).map(f => f.geometry.coordinates);
  const xs = pts.map(c => c[0]), ys = pts.map(c => c[1]);
  map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: narrow() ? 50 : { top: 90, bottom: 90, left: 420, right: 90 }, maxZoom: 14.2, pitch: lowEnd ? 0 : 45, bearing: -12, duration: reduceMotion ? 0 : 1400, essential: true });
  H.on = true;
  const lines = [];
  const step = k => {
    const s = T[k]; if (!s) return;
    if (s.line && !lines.includes(s.line)) { lines.push(s.line); const f = flFeat(s.line); if (f) H.flows.push({ pl: prepLine(f.geometry.coordinates), speed: s.line === 'h-pump' ? 140 : 220, spacing: 95, color: HIST_COL }); }
    map.setFilter('fl-hist-hl', lines.length ? ['in', ['get', 'id'], ['literal', lines]] : NONE);
    const r = flFeat(s.ref); map.getSource('hpulse').setData(FC(r ? [{ type: 'Feature', properties: {}, geometry: r.geometry }] : []));
    document.querySelectorAll('#tourSteps li').forEach(li => { const i = +li.dataset.i; li.classList.toggle('on', i <= k); li.classList.toggle('now', i === k); });
  };
  if (reduceMotion) { T.forEach((_, k) => step(k)); return; }
  T.forEach((_, k) => H.timers.push(setTimeout(() => step(k), 700 + k * 1600)));
}
function stopTour() {
  H.timers.forEach(clearTimeout); H.timers = []; H.on = false; H.flows = [];
  if (MAP_READY && map.getLayer('fl-hist-hl')) { map.setFilter('fl-hist-hl', NONE); map.getSource('hpulse').setData(FC()); }
}
function openRiver(name, rg) {
  if (!name) return;
  const KH = !!rg && rg !== 'hc', near = n => name.startsWith(n) || n.startsWith(name);
  const st = KH ? [] : D.wq.features.map(f => f.properties).filter(x => near(x.river || ''));
  const RIV_INTAKE = KH ? ({ kh: { '高屏溪': ['kh-gp'], '旗山溪': ['kh-jx', 'kh-yuemei'] }, tn: { '曾文溪': ['i-yufeng'] }, ml: { '大安溪': ['i-shilin'], '南庄溪': ['i-tianmei'], '中港溪': ['i-tianmei'] } }[rg] || {}) : { '頭前溪': ['i-longen', 'i-nanya'], '上坪溪': ['i-shangping', 'i-zhudong'], '鳳山溪': ['i-guanxi', 'i-xinpu', 'twc3-11'], '油羅溪': ['i-jianshi', 'i-neiwan'], '梅花溪': ['i-meihua'] };
  const ins = (RIV_INTAKE[name] || []).map(id => NODE.get(id)).filter(Boolean);
  const fls = KH ? [] : (D.fuliu?.features || []).map(f => f.properties).filter(p => p.river === name);
  const kmv = x => (x.km == null ? Infinity : x.km);
  const ups = new Map(); for (const n of ins) for (const x of (D.J.upstream[n.id] || [])) if (x.kind !== 'event') if (!ups.has(x.id) || kmv(ups.get(x.id)) > kmv(x)) ups.set(x.id, { ...x, at: n.name });
  const basin = D.basins.features.find(f => f.properties.name === name && rgOf(f.properties) === (rg || 'hc'));
  const rows = st.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.date || '—')}</td><td>${x.rpi ? esc(x.rpi) + '（' + esc(x.rpi_class) + '）' : '—'}</td></tr>`).join('');
  openInfo('河川', name, (basin ? `<p class="fine">屬於${esc(name)}流域。</p>` : '') +
    (ins.length ? `<p>取水設施：${ins.map(n => esc(n.name)).join('、')}</p>` : fls.length ? '' : '<p class="fine">這條河上沒有本地圖標出的自來水取水口。</p>') +
    (fls.length ? `<p>伏流水取水：${fls.map(p => esc(p.name)).join('、')}，從河床底下的砂礫層取水。</p><div class="act">${fls.map(p => `<button type="button" data-fl="${esc(p.id)}">看${esc(p.name.replace(/（.*）/, ''))}</button>`).join('')}</div>` : '') +
    (rows ? `<p><b>最新水質</b>（環境部測站，河川污染指數 RPI）</p><div class="tablewrap"><table><tr><th>測站</th><th>採樣日</th><th>RPI</th></tr>${rows}</table></div>` : '') +
    (ups.size ? `<p><b>潛在污染源</b>（取水口上游）</p><ul>${[...ups.values()].sort((a, b) => kmv(a) - kmv(b)).map(x => `<li>${esc(x.name)}：${esc(x.at)}${x.km == null ? '上游支流沿岸' : '上游沿河道 ' + x.km + ' km'}${insideText(x) ? '，' + insideText(x) : ''}</li>`).join('')}</ul>` : '') +
    (KH ? (name === '高屏溪' ? '<p class="fine">河床底下還有伏流水取水站（竹寮、大泉、溪埔、翁公園、會結等），位置沒有公開。</p>' : '') + wip('這條河的水質測站和上游比對') : '<p class="fine">環境爭議新聞目前在待審清單，人工確認後才會放進這裡。</p>') + '<p class="src">河道線：© OpenStreetMap 貢獻者；河道範圍、流域：水利署；水質：<a href="https://data.gov.tw/dataset/6078" target="_blank" rel="noopener">環境部 6078</a></p>');
}
function openSupport(id) {
  const p = D.support.features.find(f => f.properties.id === id)?.properties; if (!p) return;
  const use = D.use?.hsinchu_daily_avg_m3, share = supShare(p), km = p.rg === 'kh' && khMonth(p);
  const shareTxt = !share ? '' : km ? `約 ${share}%（${p.amount} 萬 ÷ 高雄地區${esc(mLabel(km.p))}每天平均供水 ${fmt1(km.total)} 萬）。豐水期幾乎不用，枯水期比較多，月比例見「水情」` : `約 ${share}%（${p.amount} 萬 ÷ 新竹縣市日平均 ${(use / 10000).toFixed(1)} 萬，${esc(rocMonth(D.use.period))}；日期不同只看量級）`;
  openInfo(p.status === 'building' ? '興建中' : '跨區支援', p.name, dl([['水', esc(p.water)], ['狀態', esc(p.raw_status)], ['設計量', esc(p.capacity)], ['最新數字', `${esc(p.latest.figure)}（${esc(p.latest.date)}）`], ['來源', esc(p.latest.src)],
    ['占比', shareTxt], ['占水庫出水', resShareOne(p)], ['缺口', esc(p.gaps)]]) +
    `<p class="fine">${esc(p.route || '路線未公開，地圖上是示意線。')}${p.km ? `地圖上這條線長 ${p.km} 公里。` : ''}光點密度依支援量比例調整。</p>`);
  if (p.status === 'support') SUPPORT_ON = id;   // 開資訊卡時會清掉，所以放在 openInfo 之後
}
function openPark(id) {
  const p = D.parks.features.find(f => f.properties.id === id)?.properties; if (!p) return;
  const dists = Object.entries(D.J.upstream).flatMap(([k, L]) => L.filter(x => x.id === id).map(x => `${NODE.get(k)?.name || k}：${x.km == null ? '上游支流沿岸' : '上游沿河道 ' + x.km + ' km'}${insideText(x) ? '，' + insideText(x) : ''}`));
  // 園區地面在某取水口的集水範圍裡，但污水廠放流到別條河：說清楚兩件事不一樣
  const outRiver = String(p.river || '').replace(/（.*?）/g, '').trim();
  const split = outRiver ? Object.entries(D.J.upstream).flatMap(([k, L]) => L.filter(x => x.id === id && x.inside >= .05).map(() => k))
    .filter(k => { const r = (D.icatch?.features || []).find(f => f.properties.intake === k)?.properties.river; return r && !outRiver.includes(r); })
    .map(k => NODE.get(k)?.name || k) : [];
  openInfo(p.planned ? '規劃中／擴建中園區' : '園區', p.name, (p.focus ? '<p class="fine">這是你提到的「挖高」三處之一（湖口、五華、竹科）。</p>' : '') +
    dl([['類型', esc(p.kind)], ['狀態', esc(p.status)], ['主要產業', esc(p.industry)], ['所在', esc(p.towns)], ['放流河川', esc(p.river)], ['與取水口', esc(dists.join('；'))]]) +
    (split.length ? `<p class="fine">園區有一部分地面在${esc(split.join('、'))}的上游集水範圍裡，下雨時地面的水往那邊流；但園區污水廠處理過的放流水排進${esc(outRiver)}，不是同一條河。</p>` : '') +
    `<p class="src">範圍：© OpenStreetMap 貢獻者，非官方界線。查證：${esc(p.verify)}</p>`);
}
function linkList(s) { return String(s || '').split(/\s*;\s*/).filter(u => /^https?:/.test(u)).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace('www.', ''))}</a>`).join('、'); }
function openSgw(id) {
  const s = D.sgw.features.find(f => f.properties.id === id)?.properties; if (!s) return;
  openInfo(s.active ? '污染場址・仍列管' : '污染場址・已解除', s.name, dl([['地點', esc(s.county + s.town)], ['類別', esc(s.ctype)], ['公告', esc(s.anno)], ['解除', esc(s.deanno)], ['污染物', esc(s.pollutant)]]) +
    '<p class="src">資料：<a href="https://data.gov.tw/dataset/6351" target="_blank" rel="noopener">環境部 土壤及地下水污染場址基本資料</a></p>');
}
function openWq(id) {
  const s = D.wq.features.find(f => f.properties.id === id)?.properties; if (!s) return;
  const items = typeof s.items === 'string' ? JSON.parse(s.items) : s.items;
  openInfo('河川水質測站', s.name, dl([['河川', esc(s.river)], ['地點', esc(s.town)], ['採樣日', esc(s.date)], ['污染指數', s.rpi ? `${esc(s.rpi)}（${esc(s.rpi_class)}）` : '']]) +
    `<dl>${Object.entries(items || {}).filter(([k]) => k !== '河川污染分類指標').map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <p class="src">資料：<a href="https://data.gov.tw/dataset/6078" target="_blank" rel="noopener">環境部 河川水質監測資料</a></p>`);
}
/* ---------- 環境部 飲用水水源水質保護區／取水口一定距離（docs/geo/drinking_zones.geojson，data.gov.tw 6377） ---------- */
const dwzPractice = s => String(s || '').replace(/[()]/g, c => c === '(' ? '（' : '）').replace(/(\d+)m/g, '$1 公尺').replace(/,/g, '、').replace('下至', '下游到').replace(/至/g, '到').replace('（1000 公尺', '（上游 1000 公尺').replace('、400 公尺', '、下游 400 公尺');
const dwzOf = id => (D.dwz?.features || []).filter(f => f.properties.node === id);
function dwzButtons(id) { return dwzOf(id).map(f => `<button type="button" data-dwz="${esc(f.properties.name)}">看環境部${f.properties.ztype === '一定距離' ? '取水口範圍' : '飲用水保護區'}</button>`).join(''); }
function openDwz(name, fly) {
  const f = (D.dwz?.features || []).find(x => x.properties.name === name); if (!f) return;
  const p = f.properties, near = (typeof p.near === 'string' ? JSON.parse(p.near) : (p.near || [])).filter(x => x.kind !== 'event'), wra = typeof p.wra === 'string' ? JSON.parse(p.wra) : (p.wra || []);
  if (!ON.dwz) { ON.dwz = true; const cb = $('lay-dwz'); if (cb) cb.checked = true; applyToggles(); }
  if (fly) {
    const xs = [], ys = []; (function w(c) { if (typeof c[0] === 'number') { xs.push(c[0]); ys.push(c[1]); } else c.forEach(w); })(f.geometry.coordinates);
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: narrow() ? { top: 30, bottom: Math.round(map.getContainer().clientHeight * .45), left: 30, right: 30 } : { top: 80, bottom: 80, left: 440, right: 80 }, maxZoom: 14.5, duration: reduceMotion ? 0 : 1200, essential: true });
  }
  const n = p.node ? NODE.get(p.node) : null, isDist = p.ztype === '一定距離';
  const KN = { park: '園區', site: '列管污染場址' };
  openInfo(isDist ? '飲用水取水口一定距離（環境部）' : '飲用水水源水質保護區（環境部）', p.name,
    `<p>${isDist ? '取水口附近的一段河道和兩岸，依《飲用水管理條例》第 5 條公告。' : '依《飲用水管理條例》第 5 條公告的水源保護區。'}範圍內禁止工業區開發、設立污染性工廠、傾倒垃圾或廢棄物等足以污染水源的行為（完整項目見法條）。</p>` +
    dl([['取水口', esc(p.intake)], ['劃法', esc(dwzPractice(p.practice))], ['流域', esc(p.basin)], ['面積', `約 ${p.area_km2} 平方公里`], ['水體分類', esc(p.rclass)],
        ['水利署保護區', wra.length ? `也在${esc(wra.join('、'))}裡` : '不在水利署的自來水水質水量保護區裡'],
        ['範圍內或 500 公尺內', near.length ? near.map(x => `${esc(KN[x.kind] || '')}：${esc(x.name)}（${x.dist_m ? `離範圍約 ${x.dist_m} 公尺` : x.share != null && x.share < .95 ? `約 ${Math.round(x.share * 100)}% 面積在範圍內` : '在範圍內'}）`).join('<br>') : '沒有比對到本站盤點的園區或列管場址']]) +
    `<p class="fine">水利署依《自來水法》劃的「自來水水質水量保護區」是另一套：範圍大（例如整個頭前溪上游），管的是土地開發；環境部這套範圍小、貼著取水口，管制比較嚴。${p.basin === '鳳山溪' ? '鳳山溪目前只有關西、新埔兩塊取水口範圍，沒有水利署保護區。' : ''}</p>` +
    `<p class="src">資料：<a href="https://data.gov.tw/dataset/6377" target="_blank" rel="noopener">環境部 全國飲用水水源水質保護區範圍圖（6377）</a>，2026-07-20 版。</p>` +
    (n ? `<div class="act"><button type="button" data-node="${esc(n.id)}">看${esc(n.name)}</button></div>` : ''));
}
/* ---------- 農田水利署 灌排渠道（docs/geo/canals.geojson；WFS canal_public，data.gov.tw 45224；scripts/build_canals.py） ---------- */
const CANAL_LVL = { 1: '幹線', 2: '支線', 3: '分線、小給水路或排水路' };
const CANAL_ATTR = { '灌溉專用渠道': '只用來輸送灌溉用水的渠道', '下游具引灌需求': '這段渠道的下游還有農田要引水灌溉', '下游不具引灌需求': '這段渠道的下游沒有引水灌溉的需求' };
// 和取水口共用水源的圳路：卡片多一段說明，取水口與淨水場的卡片可以直接跳過來
const CANAL_NODE = { 'i-shangping': ['竹東圳'], 'i-zhudong': ['竹東圳'], 'twc3-5': ['竹東圳'], 'i-longen': ['隆恩圳', '汀甫圳'], 'twc3-2': ['隆恩圳', '汀甫圳'] };
const CANAL_LINK = { '竹東圳': ['i-shangping', 'twc3-5'], '隆恩圳': ['i-longen', 'twc3-2'], '汀甫圳': ['i-longen', 'twc3-2'] };
const LONGEN_SPLIT = '隆恩圳和汀甫圳的幹線從同一點分出，這一點在隆恩堰下游約 2.1 公里、第二淨水場上游約 1.6 公里。隆恩堰同時是第一、第二淨水場的取水口：頭前溪被攔下的水，一部分送淨水場，一部分進這兩條圳灌溉新竹市西邊到香山一帶的農田。渠道圖從分水點開始畫，隆恩堰到分水點的導水路不在圖裡。';
const CANAL_STORY = {
  '竹東圳': '竹東圳從上坪攔河堰旁起頭，經過員崠淨水場旁約 44 公尺，再往竹東方向灌溉沿途農田。上坪堰攔下的上坪溪水，除了進竹東圳灌溉，也經竹東圳與引水隧道送進寶山、寶二水庫；員崠淨水場的水源，台水寫的是「上坪溪及竹東圳」。同一道堰的水，分給農田、水庫和淨水場。',
  '隆恩圳': LONGEN_SPLIT, '汀甫圳': LONGEN_SPLIT
};
const DROUGHT = '2020 年二期稻作，農田水利署新竹管理處的頭前溪灌區在停灌範圍內（農委會公告）；停灌期間圳路不引水灌溉，河水留給民生與工業用水。';
function canalHl(sys) { if (map && map.getLayer('canal-hl')) map.setFilter('canal-hl', ['==', ['get', 'sys'], sys || '__none__']); }
function canalButtons(id) { return (CANAL_NODE[id] || []).filter(s => D.canal?.systems?.[s]).map(s => `<button type="button" data-canal="${esc(s)}">看${esc(s)}</button>`).join(''); }
function canalFit(sys) {
  const xs = [], ys = [];
  for (const f of D.canal.features) if (f.properties.sys === sys) for (const [x, y] of f.geometry.coordinates) { xs.push(x); ys.push(y); }
  if (!xs.length) return;
  map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: narrow() ? { top: 30, bottom: Math.round(map.getContainer().clientHeight * .45), left: 30, right: 30 } : { top: 80, bottom: 80, left: 440, right: 80 }, maxZoom: 14, duration: reduceMotion ? 0 : 1200, essential: true });
}
function openCanalSys(sys) {
  const fs = (D.canal?.features || []).filter(f => f.properties.sys === sys); if (!fs.length) return;
  const main = fs.find(f => f.properties.lvl === 1) || fs[0];
  openCanal(main.properties.id, true);
}
function openCanal(id, fly) {
  const f = (D.canal?.features || []).find(x => x.properties.id === id); if (!f) return;
  const p = f.properties, sys = p.sys, st = sys ? D.canal.systems?.[sys] : null;
  if (!ON.canal) { ON.canal = true; const cb = $('lay-canal'); if (cb) cb.checked = true; applyToggles(); }
  if (fly && sys) canalFit(sys);
  const story = CANAL_STORY[sys];
  openInfo('灌溉圳路（農田水利署）', p.name || '未命名的渠道',
    (story ? `<p>${esc(story)}</p><p class="fine">${esc(DROUGHT)}</p>` : `<p>農田水利署管理的灌溉、排水渠道。${sys ? '同一個圳路系統的渠道已在地圖上加亮。' : ''}</p>`) +
    dl([['圳路系統', sys ? `${esc(sys)}${st ? `（本站範圍內約 ${Math.round(st.km)} 公里、${st.n} 段，含支線與分線）` : ''}` : ''], ['這一段', esc(CANAL_LVL[p.lvl] || '')],
        ['屬性', p.attr ? `${esc(p.attr)}${CANAL_ATTR[p.attr] ? `：${esc(CANAL_ATTR[p.attr])}` : ''}` : ''], ['管理', p.office ? `農田水利署${esc(p.office)}管理處` : '']]) +
    `<p class="fine">圳路線是農田水利署灌排渠道圖 2026-12-04 的版本，簡化到約 4 公尺精度，只收新竹縣市範圍。名稱與屬性照原圖，沒有另外查證。</p>` +
    `<p class="src">資料：<a href="https://data.gov.tw/dataset/45224" target="_blank" rel="noopener">農業部農田水利署 農田水利灌排渠道系統圖（45224）</a>，政府資料開放授權條款第 1 版。${story ? '停灌：農委會 110 年 3 月 18 日立法院經濟委員會書面報告。' : ''}</p>` +
    `<div class="act">${(CANAL_LINK[sys] || []).filter(n => NODE.get(n)).map(n => `<button type="button" data-node="${esc(n)}">看${esc(NODE.get(n).name)}</button>`).join('')}</div>`);
  canalHl(sys || '');   // openInfo 之後再設，避免被別的流程清掉
}
function openScene(src, title) {
  $('sceneTitle').textContent = title || '微縮場景';
  $('sceneFrame').src = src; $('scene').hidden = false; $('sceneClose').focus();
}

/* ================= 定位 ================= */
function inRing(pt, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function inGeom(pt, g) { const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; return polys.some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h))); }
function locate(shop) {   // shop：在手搖飲的表單裡按定位
  const btn = $(shop ? 'shopGeo' : 'geoBtn'), msg = t => { const m = $(shop ? 'shopMsg' : 'geoMsg'); if (m) m.textContent = t; };
  if (!navigator.geolocation) { msg('這個瀏覽器不支援定位，請用上面的選單。'); return; }
  btn.disabled = true; msg('定位中…（只在你的裝置上判斷，不會記錄）');
  navigator.geolocation.getCurrentPosition(async pos => {
    btn.disabled = false;
    const pt = [pos.coords.longitude, pos.coords.latitude];
    if (!STAGE1_DONE) { msg('知道你在哪裡了，正在載入村里資料…'); if (map) { flyPt(pt, 11, mapPad(), reduceMotion ? 0 : 1500, { pitch: 0, bearing: 0 }); } await loadStage1(); }
    const tw = D.towns.features.find(x => inGeom(pt, x.geometry)); if (tw) await loadDetail(rgOf(tw.properties));
    const f = D.vill.features.find(x => hasPoly(x) && inGeom(pt, x.geometry));
    const snap = [Math.round(pt[0] / .005) * .005, Math.round(pt[1] / .005) * .005];
    if (!f) { msg('定位到的地方不在台灣，請用上面的選單選一個地方。'); return; }
    const k = Math.cos(snap[1] * Math.PI / 180), px = z => 500 / (156543.03 * k / Math.pow(2, z));
    map.setPaintProperty('me', 'circle-radius', ['interpolate', ['exponential', 2], ['zoom'], 8, px(8), 16, px(16)]);
    map.getSource('me').setData(FC([{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: snap } }]));
    msg('定位只在你的裝置上用來判斷所在村里，不會被記錄或上傳；地圖上只畫出約 500 公尺的範圍。');
    withPend(shop ? { shop } : null, () => selectVillage(f.properties.code));
  }, () => { btn.disabled = false; msg('沒有取得定位（可能被瀏覽器或這個頁面擋下），請用上面的選單。'); }, { enableHighAccuracy: false, timeout: 9000, maximumAge: 600000 });
}

/* ================= 資料說明 ================= */
function fillAbout() {
  const srcs = new Map();
  for (const k of Object.keys(D)) { const s = D[k] && D[k].source; for (const x of (Array.isArray(s) ? s : s ? [s] : [])) if (x && x.name) srcs.set(x.name, x.url || ''); }
  const st = D.status;
  $('aboutBody').innerHTML = `
  <h3>這是什麼</h3>
  <p>「茶水表」的原型，全台 22 個縣市都查得到。新竹、苗栗、臺南、高雄做得最細，可以看到園區用水和裁罰紀錄；其他 16 區在 2026-12-25 加上，資料到鄉鎮市區：同一個鄉鎮的村里用同一組淨水場。</p>
  <h3>位置從哪裡來</h3>
  <p>取水口和堰壩：水利署<a href="https://web.wra.gov.tw/wratppr/sencad/" target="_blank" rel="noopener">水庫集水區暨自來水水質水量保護區查詢系統</a>的圖層，誤差約 10 公尺；台水說過其中一部分已經和現況不同。淨水場和水井：台水 36602 的官方座標。臺北、金門、馬祖的淨水場：環境部列管事業的登記座標。還有少數查不到，點開設施會寫「約略位置」。</p>
  <h3>怎麼讀這張地圖</h3>
  <ul>
    <li>村里對淨水場的對應來自台水公開的供水轄區文字（36602）。沒有寫到的村里標「待確認」；新竹市東區多數里、香山區全區只能確定屬於新竹系統。實際供水可能因調度而變動。</li>
    <li>導水路、管線多數沒有公開路線。水圳用水利署和 OpenStreetMap 的線；其他管線沿主要道路算最短路，標「推定」；隧道畫成直線。有官方長度的拿來核對：曾文南化聯通管官方 25.4 公里、地圖 26.9；石門新竹聯通管 25.1、地圖 27.7；南化高屏聯通管 57.7、地圖 62。</li>
    <li>手搖飲：店家在店裡現泡，所以用你選的鄉鎮供水推定，不是總公司的地址。門市怎麼過濾，來自一位淨水業者在 2023 年報導裡的說法，店家沒有自己公布；地圖也沒有分店名單。</li>
    <li>結果頁的數字：「全程」是河道長度（沿 OSM 線量）加上管線（沿道路推定）、再加上淨水場到你家或工廠的道路距離，只看量級；「占幾成」是整個地區的月平均，沒有到每一戶的公開資料。白話站名是本站取的，原本的名稱寫在下面一行。</li>
    ${D.icatch ? `<li>取水口的「上游集水範圍」是本站用內政部 20 公尺 DEM 依地形算的：下在範圍裡的雨，地面上的水會流到取水口。內政部 2026 年版在${esc(D.icatch.dem_gap?.where || '')}缺一塊（約 ${esc(D.icatch.dem_gap?.km2 ?? '')} 平方公里），大多在上坪堰集水區裡，所以上坪堰以上改用水利署公告的範圍。同樣的算法和水利署官方範圍對照如下（重疊率＝兩塊範圍的交集÷聯集）：
      <div class="tablewrap"><table><tr><th>範圍</th><th>官方</th><th>本站計算</th><th>重疊率</th></tr>${(D.icatch.validation || []).map(v => `<tr><td>${esc(v.name)}<br><span class="fine">${esc(v.kind)}</span></td><td>${fmt1(v.official_km2)}</td><td>${fmt1(v.dem_km2)}</td><td>${v.iou == null ? '—' : Math.round(v.iou * 100) + '%'}<br><span class="fine">${esc(v.compare)}</span></td></tr>`).join('')}</table></div>
      單位：平方公里。頭前溪整條流域少掉的部分集中在河口附近的平地市區，那裡有堤防和排水系統，地形算不準，但都在隆恩堰下游。</li>` : ''}
    <li>新增 16 區的淨水場位置、供水鄉鎮和水源，來自台水公開資料（36602、供水系統行政區對照表、25687）、臺北自來水事業處、金門和連江自來水廠，以及水利署和新聞；每座設施點開都有出處。小型水井場依地區合併成一筆。</li>
    <li>金門、馬祖離台灣本島太遠，全台畫面上的名牌是示意位置，點下去才會飛到真的地方。</li>
    <li>全台的地表用同一套資料畫：山的起伏是內政部 2026 年版 20 公尺數值地形模型，重新取樣到約 58 公尺；苗栗山區內政部檔案缺的一小塊用 Copernicus DEM 補。地面顏色是 ESA WorldCover 2021，河、溪、路是 OpenStreetMap（2026-12-21）。新竹原本用國土利用現況調查，細節比較多，為了四區一致也改成這一套。</li>
    <li>苗栗、臺南、高雄的上游範圍，也是用這份地形推算。拿水利署公告的集水區核對：曾文水庫 483.6 對 487.2 平方公里，南化水庫 108.2 對 110.6，阿公店水庫 30.0 對 30.1。田美、士林、玉峰攔河堰的點位是推定。</li>
    <li>四區的飲料工廠：臺南、苗栗、高雄 217 家裡，165 家找到環境部列管事業的座標或同一條路的門牌，其他仍放在村里或區的中心。</li>
    ${D.dwz ? `<li>保護區有兩套：水利署依《自來水法》劃的「自來水水質水量保護區」範圍大、管土地開發；環境部依《飲用水管理條例》劃的「飲用水水源水質保護區」和「取水口一定距離」範圍小、貼著取水口，管制較嚴。湳雅、關西、新埔、內灣取水口的位置是用環境部範圍反推的（範圍是取水口上游 1000 公尺、下游 400 公尺或到指定橋梁）；尖石、梅花、五峰的範圍只往上游畫（到源頭或 1000 公尺），取水口放在範圍最下游端、用地形判斷。都仍是推估。北埔淨水場（大坪溪）沒有環境部範圍，取水口沒有畫。新埔的範圍包含霄裡溪匯流口，和經濟部曾說取水口已改到匯流口上游的說法矛盾，待台水確認。</li>` : ''}
    ${D.canal ? `<li>灌溉圳路來自農田水利署的灌排渠道圖（45224 的向量服務，2026-12-04 下載），新竹縣市範圍內 ${D.canal.features.length.toLocaleString()} 段。竹東圳從上坪攔河堰旁起頭、經過員崠淨水場；隆恩圳、汀甫圳從隆恩堰下游約 2.1 公里處分出。這三條和淨水場共用同一道堰的水，資訊卡裡有寫。圳路的「屬性」欄照原圖顯示。</li>` : ''}
    <li>水污染裁罰來自環境部「列管事業污染源裁處資料」，取 ${esc((D.penD?.since || '').slice(0, 4))} 年以來新竹縣市工廠的水污染案件；放流口位置用環境部事業放流水申報資料，再用本站算的集水範圍判斷是不是在取水口上游。${P2().official ? '其他縣市用同一份資料，改用工廠登記的座標判斷。' : '苗栗、臺南、高雄用同一份資料的 2024 年 2 月版本（綠色公民行動聯盟整理公開，CC BY-NC 4.0），改用工廠登記的座標判斷，2024 年以後的案件還沒有補。'}</li>
    <li>蓄水率用藍色表示；紅、橙、黃、綠只用在供水情勢燈號。</li>
    ${D.kh ? (() => { const vs = D.kh.vill.features, off = vs.filter(f => f.properties.conf === '官方資料').length; return `<li>高雄市：村里對淨水場的對應同樣來自台水 36602 的轄區文字，${vs.length} 個村里裡 ${off} 個有官方文字、${vs.length - off} 個待確認；大社、仁武、橋頭、梓官、彌陀五區沒有出現在任何淨水場的轄區文字裡。結果頁的每月水源比例來自南區水資源分署〈高雄地區自來水源供需〉月報（民國 111 年 1 月起）；伏流水取水站、原水管、聯通管的位置沒有公開，都是示意。上游園區、污染場址、水污染裁罰、環境運動和語音導覽目前只有新竹。</li>`; })() : ''}
    ${['ml', 'tn'].filter(rg => D[rg]).map(rg => { const R0 = D[rg], vs = R0.vill.features, c = {}; vs.forEach(f => { c[f.properties.conf] = (c[f.properties.conf] || 0) + 1; }); return `<li>${esc(R0.name)}（12-18 新增）：村里對淨水場的對應照台水 36602 轄區文字和 16891 供水系統手動寫成規則（scripts/build_region_tn_ml.py），${vs.length} 個村里裡${Object.entries(c).map(([k, v]) => `「${esc(k)}」${v} 個`).join('、')}。${rg === 'tn' ? '結果頁的每月水源比例來自南區水資源分署〈臺南地區自來水源供需〉月報（民國 111 年 1 月起）。' : '苗栗沒有每月的水源組成，「水情」放的是中區水資源分署的代表值。'}${esc(R0.gaps || '')}村里界用內政部 2021 年版（taiwan-atlas 轉檔），之後村里合併的地方可能對不上。</li>`; }).join('')}
    ${D.kh?.chains ? `<li>高雄「四家飲料工廠」的完整水源：${esc(D.kh.chains.src)}荖濃溪、旗山溪、後堀溪的河道是 OSM 線；月眉攔河堰的位置是示意，越域引水路畫成直線，聯通管沿道路推定。</li>` : ''}
  </ul>
  <h3>資料更新</h3>
  <ul>
    <li>每天自動更新：全台 ${(D.res?.items || []).filter(r => r.wra).length} 座水庫的蓄水率和營運（水利署 45501、41568）、供水情勢燈號（36695）、台水每月供水量（152911）。這次的資料時間：${esc((D.res?.updated_at || '—').slice(0, 16).replace('T', ' '))}${st?.failed?.length ? `；這幾項太久沒有更新，用的是舊的：${esc(st.failed.join('、'))}` : ''}。</li>
    <li>每月自動更新：水污染裁罰、新竹的河川水質（環境部）。裁罰目前到 ${esc(dTxt(PEN().updated_at))}（新竹）、${esc(dTxt(P2().until))}（其他縣市）。</li>
    <li>有新紀錄才改：淨水場、供水範圍、水路和新聞要人看過才會更新，程式只負責提醒。</li>
    <li>枯旱預警只在燈號變動時才有新的一筆，解除時不一定會補。最後一筆是很久以前的「限水」、之後沒有解除紀錄的地區，不顯示燈號。</li>
  </ul>
  <h3>資料來源</h3>
  <ul>${[...srcs].map(([n, u]) => `<li>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>` : esc(n)}</li>`).join('')}
    <li>供水情勢燈號定義：<a href="https://ec.ltn.com.tw/article/breakingnews/5381326" target="_blank" rel="noopener">自由時報 2026-03</a>、<a href="https://www.cna.com.tw/news/ahel/202106070175.aspx" target="_blank" rel="noopener">中央社 2021-06</a></li>
    <li>淨水場簡介與設計水量：<a href="https://www.water.gov.tw/dist3/Culture/Detail/19855?nodeId=6254" target="_blank" rel="noopener">台水第三區管理處</a></li></ul>
  <h3>免責聲明</h3>
  <p>本站為非營利的公共教育原型，資料整理自政府開放資料與公開報導，可能有遺漏或延遲。停水、限水與水質請以台灣自來水公司（客服 1910）與經濟部水利署公告為準。第二淨水場微縮模型畫風依 April Zhu 的 Pocket City（PolyForm Noncommercial 1.0.0），授權聲明見模型頁。</p>`;
}

/* ================= 修正第一輪：支援標籤、水庫出水占比、淡化、事件篩選 ================= */
const khMonth = p => { const ms = D[p?.rg]?.mix?.months || []; return ms.find(m => m.p === p?.latest?.date) || ms[ms.length - 1]; };
function supShare(p) {
  if (p.rg) { const m = khMonth(p); return m && p.amount ? Math.round(p.amount / m.total * 100) : null; }
  const use = D.use?.hsinchu_daily_avg_m3; return use && p.amount ? Math.round(p.amount * 10000 / use * 100) : null;
}
function supText(p) {
  const short = { 's-taozhu': '桃竹備援（石門）', 's-yonghe': '永和山支援', 's-shimen-pipe': '石門至新竹聯通管', 's-desal': '海淡送水管', 'kh-s-nhgp': '南化高屏聯通管', 'tn-s-nhtn': '南化淨水場→臺南市區', 'tn-s-zwnh': '曾文南化聯通管' }[p.id] || p.name;
  if (p.status === 'building') return `${short}・興建中・${p.latest.date}`;
  const sh = supShare(p); return `${short}・${p.amount} 萬噸/日${sh ? `・約 ${sh}%` : ''}・${p.latest.date}`;
}
function supLabels() {
  return FC(D.support.features.map(f => { const c = f.geometry.coordinates, i = Math.max(1, Math.floor(c.length / 2)), a = c[i - 1], b = c[i];
    return { type: 'Feature', properties: { id: f.properties.id, status: f.properties.status }, geometry: { type: 'Point', coordinates: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } }; }));
}
const RES_OF = { 's-taozhu': '10201', 's-yonghe': '10501', 'kh-s-nhgp': '30503' };
function rday(st) { return (D.rday?.items || []).find(i => i.id === st); }
function resShareOne(p) {
  const r = rday(RES_OF[p.id]); if (!r || !p.amount || !r.withdrawal_10k_m3) return '';
  return `約為${esc(r.name)} ${esc(r.date.slice(5))} 取用水量 ${r.withdrawal_10k_m3} 萬 m³ 的 ${Math.round(p.amount / r.withdrawal_10k_m3 * 100)}%（日期不同，只看量級）`;
}
function resShareHtml() {
  const t = D.support.features.map(f => f.properties).filter(p => RES_OF[p.id] && !p.rg).map(p => resShareOne(p) ? `${esc(p.name.split('（')[0].split('→')[0])}：${resShareOne(p)}` : '').filter(Boolean);
  return t.length ? `<p class="fine">對照支援水庫自己的出水（水利署 41568）：${t.join('；')}。</p>` : '';
}
function resExtraHtml(id) {
  const r = rday(id.slice(2)), c = D.catch.features.find(f => f.properties.res === id);
  return (r ? `<p class="fine">${esc(r.date)} 取用水量 ${r.withdrawal_10k_m3} 萬 m³、進水量 ${r.inflow_10k_m3} 萬 m³（水利署 41568）。</p>` : '') +
    (c ? `<p class="fine">集水區：${esc(c.properties.name)}（地圖上的虛線範圍）。</p>` : '');
}
function applyFocus() {
  if (!map || !MAP_READY) { setTimeout(applyFocus, 400); return; }
  const intake = PRIMARY && D.J.intakes[PRIMARY];
  const ids = intake ? (D.J.upstream[intake] || []).map(x => x.id) : null;
  const fo = (on, off) => (ids ? ['case', ['in', ['get', 'id'], ['literal', ids]], on, off] : on);
  for (const l of ['parks-sci', 'parks-ind']) map.setPaintProperty(l, 'fill-opacity', fo(.5, .2));
  map.setPaintProperty('parks-plan', 'fill-opacity', fo(.35, .15));
  for (const l of ['parks-3d-sci', 'parks-3d-ind']) map.setPaintProperty(l, 'fill-extrusion-color', ids ? ['case', ['in', ['get', 'id'], ['literal', ids]], PARK_BOX_COL, '#eb9a5c'] : PARK_BOX_COL);
  map.setPaintProperty('parks-line', 'line-opacity', fo(1, .3)); map.setPaintProperty('parks-line-plan', 'line-opacity', fo(1, .3));
 
  map.setPaintProperty('sgw', 'icon-opacity', fo(1, .35));
  paintFocus();
}

/* ================= 12-23：全台一張地圖 =================
   不再分頁切地區：開站看全台，地圖上每區一個水情徽章；鏡頭移到哪一區，面板就換成那一區的內容。
   REGION 仍然存在，但由「選的地方」或「鏡頭中心」自動決定 */
const OVER_Z = 8.1;   // 縮到這個比例以下＝全台視角
const OVER = () => !SEL && !!map && map.getZoom() < OVER_Z;
function twView(dur) { if (map) map.fitBounds(TW_B, { padding: mapPad(), pitch: 0, bearing: 0, duration: dur }); }
let CORE = null;   // 每區鄉鎮的外框，用來判斷鏡頭中心在哪一區
function coreBoxes() {
  if (CORE) return CORE; CORE = {};
  const walk = (c, b) => { if (typeof c[0] === 'number') { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else c.forEach(x => walk(x, b)); };
  for (const f of D.towns?.features || []) { const rg = rgOf(f.properties); if (!REGIONS[rg]) continue; walk(f.geometry.coordinates, CORE[rg] ||= [180, 90, -180, -90]); }
  return CORE;
}
function rgAt(ll) {
  const c0 = rgOfPt([ll.lng, ll.lat]); if (c0 && REGIONS[c0]) return c0;   // 先看縣市界，落在海上才用外框估
  const C = coreBoxes(); let best = null, bd = Infinity;
  for (const [rg, b] of Object.entries(C)) {
    const dx = Math.max(b[0] - ll.lng, 0, ll.lng - b[2]), dy = Math.max(b[1] - ll.lat, 0, ll.lat - b[3]), d = dx * dx + dy * dy;
    const area = (b[2] - b[0]) * (b[3] - b[1]);
    if (d < bd - 1e-9 || (d === 0 && bd === 0 && area < best.a)) { bd = d; best = { rg, a: area }; }
  }
  return best && bd < 0.36 ? best.rg : null;   // 離每一區都超過約 60 公里就不換
}
let WAS_OVER = null;
function autoRegion() {
  if (!map || SEL || TOUR.on) return;
  const ov = OVER();
  if (!ov) { const rg = rgAt(map.getCenter()); if (rg && rg !== REGION) setRegion(rg, false); else loadDetail(REGION); }
  syncBadges();
  if (ov !== WAS_OVER) { WAS_OVER = ov; renderCards(); syncLayerUI(); }
}
const ALERT_OF = rg => (rg === 'hc' ? D.alert : D[rg]?.alert || D.alerts?.regions?.[rg]);
const RES_IDS = rg => (rg === 'hc' ? ['r-10401', 'r-10405', 'r-10201', 'r-10501'] : D[rg]?.resIntro?.ids || (rg === 'kh' ? ['r-30503', 'r-30802', 'r-kh-cq', 'r-kh-fs'] : [])).filter(id => NODE.has(id));
const BADGE_AT = { hc: [121.42, 24.98], ml: [121.2, 24.4], tn: [121.0, 23.28], kh: [121.0, 22.72] };   // 徽章放在各區東邊的山區（全台視角時那裡沒有畫水路），不被左邊面板蓋住
const MAIN_RES = { hc: 'r-10405', ml: 'r-10501', tn: 'r-30502', kh: 'r-30503' };
const DEMO = { hc: ['新竹市', '東區'], ml: ['苗栗縣', '苗栗市'], tn: ['臺南市', '中西區'], kh: ['高雄市', '三民區'] };
const RG_ORDER = () => RG_ALL.filter(rg => REGIONS[rg]);
function resPct(id) { const r = RESV.get(id.slice(2)); return r && r.pct != null ? r.pct : null; }
let BADGES = [];
function syncBadges() { const on = OVER(), pin = PVIEW === 'drink' && PN === 'home' && !SEL; BADGES.forEach(b => { b.el.hidden = !on || pin; }); PINS.forEach(e => { e.hidden = !pin; }); }
function demoJourney(rg) {
  const [c, t] = DEMO[rg] || []; if (!TOWN[c]?.[t]) return;
  showPanel('home'); pickPlace(c, t);
  setTimeout(() => { if (SEL && SEL.town === t) { unlockAudio(); journeyTour(false); } }, 2200);
}
/* ================= 兩個入口：我家的水、飲料的水 ================= */
var ENTRY = 'home';
const PKG = [
  { k: 'cup', name: '手搖杯', svg: '<path d="M6 7h12l-1.500 14h-9Z"/><path d="M5 7h14M13 7l1.500-5M7 12h10"/>' },
  { k: 'pet', name: '寶特瓶・塑膠瓶', svg: '<path d="M10 3h4v3l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3Z" /><path d="M8 12h8M8 16h8"/>' },
  { k: 'can', name: '罐裝', svg: '<path d="M8 5h8l1 2v12l-1 2H8l-1-2V7Z"/><path d="M7 8h10M7 18h10"/>' },
  { k: 'carton', name: '紙盒・鋁箔包', svg: '<path d="M7 7l3-3h4l3 3v14H7Z"/><path d="M7 7h10M14 4v-1h2"/>' },
  { k: 'glass', name: '玻璃瓶', svg: '<path d="M10.5 2.5h3v4c2 1 3 2.5 3 4.5v9.5h-9V11c0-2 1-3.5 3-4.5Z"/><circle cx="12" cy="14.5" r="1.6"/>' },
  { k: 'jug', name: '桶裝水', svg: '<path d="M10 3h4v2h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2Z"/><path d="M6 11h12M6 15h12"/>' }
];
function pkgOf(spec, type) {
  const t = `${spec || ''} ${type || ''}`;
  if (/自備/.test(t)) return 'refill';
  if (/玻璃/.test(t)) return 'glass';
  if (/罐/.test(t)) return 'can';
  if (/紙箱|紙盒|鋁箔|利樂/.test(t)) return 'carton';
  if (/桶|\d+(\.\d+)?\s*L\b/.test(t)) return 'jug';
  if (/PET|寶特|塑膠/.test(t)) return 'pet';
  return null;
}
// 高雄四家（邱浤睿查證的水源）：品項和包裝另外查；查不到的不列進包裝
const CHAIN_ITEMS = {
  'fc-rongquan': [{ name: '榮泉彈珠汽水（原味、水蜜桃等口味）', brand: '榮泉', spec: '250ml 塑膠瓶', conf: '包裝確認／水源團隊查證', basis: '原本是玻璃瓶，第二代接手後改用塑膠瓶、引進日本清洗充填設備。', src: 'https://news.tvbs.com.tw/life/111437' }]
};
const FAC_ITEMS = {
  'f-tn-39': ['麥香紅茶', '麥香奶茶', '麥香綠茶'].map(name => ({ name, brand: '統一', spec: '300ml 鋁箔包', conf: '推定', two: '楊梅廠也有做', pre: '新市廠做的', note: '麥香在臺南新市廠和桃園楊梅廠都有做。包裝上的製造廠寫「新市廠」，走的才是這條水路。', basis: '通路商品頁列出的製造廠是新市廠和楊梅廠。', src: 'https://www.etmall.com.tw/i/7338552' }))
};
let ALLFAC = null;
function allFactories() {   // 可搜尋的工廠：新竹 2 家飲品、高雄 4 家查證、苗栗臺南高雄工廠登記
  if (ALLFAC) return ALLFAC;
  const L = [];
  for (const f of D.drinks?.features || []) { const p = f.properties; L.push({ key: 'd:' + p.id, name: p.name, sub: `${p.vtext.replace(/（.*）/, '')}・${p.plant.replace(/（.*/, '')}`, rg: 'hc', go: () => goDrink(p.id), maker: p.maker }); }
  for (const c of D.kh?.chains?.items || []) L.push({ key: 'c:' + c.id, name: c.short, sub: `${c.town}・團隊查證完整水源`, rg: 'kh', go: () => selectChain([c.id]), maker: c.name });
  const inChain = new Set((D.kh?.chains?.items || []).map(c => c.fac));
  for (const f of D.facAll?.features || []) { const p = f.properties; if (inChain.has(p.id)) continue; L.push({ key: 'f:' + p.id, name: p.name, sub: `${REGIONS[rgOf(p)]?.name || ''}・${p.town}${p.vill || ''}`, rg: rgOf(p), go: () => goFactory(p.id) }); }
  return (ALLFAC = L);
}
function drinkProducts() {
  const out = [];
  for (const f of D.drinks?.features || []) {
    const p = f.properties, items = typeof p.items === 'string' ? JSON.parse(p.items) : p.items;
    for (const i of items) { const k = pkgOf(i.spec, i.type); if (k && !/加水站/.test(i.name)) { const o = { ...i, pkg: k, fac: p.name, fid: p.id, rg: 'hc' }; o.go = () => goDrink(p.id, o); out.push(o); } }
  }
  for (const [cid, items] of Object.entries(CHAIN_ITEMS)) { const c = CHAIN.get(cid); if (!c) continue; for (const i of items) { const o = { ...i, pkg: pkgOf(i.spec), fac: c.short, cid, rg: 'kh' }; o.go = () => withPend({ product: o }, () => selectChain([cid])); out.push(o); } }
  for (const [fid, items] of Object.entries(FAC_ITEMS)) { const f = facOf(fid)?.properties; if (!f) continue; for (const i of items) { const o = { ...i, pkg: pkgOf(i.spec), fac: f.name.replace(/股份有限公司/, ''), fid, rg: rgOf(f) }; o.go = () => goFactory(fid, o); out.push(o); } }
  for (const q of PT().prod || []) {   // 12-23 補查的產品
    const o = { ...q, conf: '推定', pkg: pkgOf(q.spec) };
    if (q.c) { const c = CHAIN.get(q.c); if (!c) continue; Object.assign(o, { cid: q.c, fac: c.short, rg: 'kh' }); o.go = () => withPend({ product: o }, () => selectChain([q.c])); }
    else if (q.v) { if (!V.has(q.v)) continue; Object.assign(o, { fid: q.key, rg: rgOf(V.get(q.v).properties) }); o.go = () => withPend({ fkey: q.key, product: o }, () => selectVillage(q.v, false, q.fac)); }
    else { const f = facOf(q.f)?.properties; if (!f) continue; Object.assign(o, { fid: q.f, fac: f.name.replace(/股份有限公司/, ''), rg: rgOf(f) }); o.go = () => goFactory(q.f, o); }
    out.push(o);
  }
  return out;
}
function showPkg(k) {
  if (k === 'cup') {
    $('pkgGrid').querySelectorAll('[data-pkg]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pkg === k)));
    $('pkgList').innerHTML = `<div class="sub">手搖杯</div><p class="fine">先選哪一家，再選你在哪裡買的。</p><div class="cogrid">${SHOP().list.map(s => `<button type="button" data-shop="${esc(s.k)}"><b>${esc(s.n)}</b><small>${s.items ? s.items.length + ' 個品項' : '選地方'}</small></button>`).join('')}</div>`;
    $('pkgList').querySelectorAll('[data-shop]').forEach(b => b.onclick = () => openShop(b.dataset.shop)); return;
  }
  if (!STAGE1_DONE) { $('pkgGrid').querySelectorAll('[data-pkg]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pkg === k))); $('pkgList').innerHTML = SK('這種包裝的飲料載入中'); LATE.set('pkg', () => showPkg(k)); return; }
  const P = PKG.find(x => x.k === k), items = drinkProducts().filter(i => i.pkg === k);
  $('pkgGrid').querySelectorAll('[data-pkg]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pkg === k)));
  const nUnknown = allFactories().length - new Set(drinkProducts().map(i => i.fac)).size;
  $('pkgList').innerHTML = `<div class="sub">${esc(P.name)}</div>` + (items.length
    ? `<div class="dlist">${items.map((i, n) => `<button type="button" data-pi="${n}"><span>${esc(i.name)}<small>${esc([i.brand, i.spec].filter(Boolean).join('・'))}｜${esc(i.fac)}（${esc(REGIONS[i.rg]?.name || '')}）</small>${waterTag(i)}</span></button>`).join('')}</div>`
    : '<p class="fine">目前查到的產品裡，還沒有這種包裝的。</p>') +
    `<p class="fine">還有 ${nUnknown} 間工廠沒查到產品包裝。翻到包裝上的「製造廠」，在下面輸入名稱找。</p>`;
  $('pkgList').querySelectorAll('[data-pi]').forEach(b => b.onclick = () => items[+b.dataset.pi].go());
}
function facSearch() {
  const q = $('facSearch').value.trim().replace(/股份有限公司|有限公司|公司/g, ''), box = $('facResults');
  if (!q) { box.innerHTML = ''; return; }
  if (!STAGE1_DONE) { box.innerHTML = SK('工廠名單載入中'); LATE.set('fac', facSearch); return; }
  const hit = allFactories().filter(x => x.name.includes(q) || (x.maker || '').includes(q)).slice(0, 30);
  box.innerHTML = hit.length ? hit.map((x, n) => `<button type="button" data-fi="${n}"><span>${esc(x.name)}<small>${esc(x.sub)}</small></span></button>`).join('')
    : '<p class="fine">找不到。目前只收新竹、苗栗、臺南、高雄登記生產飲料的工廠；製造廠也可能登記在其他縣市。</p>';
  box.querySelectorAll('[data-fi]').forEach(b => b.onclick = () => hit[+b.dataset.fi].go());
}
function buildEntries() {
  $('pkgGrid').innerHTML = PKG.map(P => `<button type="button" data-pkg="${P.k}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${P.svg}</svg><span>${esc(P.name)}</span><small></small></button>`).join('');
  const NP = drinkProducts().reduce((a, i) => (a[i.pkg] = (a[i.pkg] || 0) + 1, a), {});
  $('pkgGrid').querySelectorAll('[data-pkg]').forEach(b => { const cup = b.dataset.pkg === 'cup', n = cup ? SHOP().list.length - 1 : NP[b.dataset.pkg] || 0; b.classList.toggle('none', !n); b.querySelector('small').textContent = n ? `目前收錄 ${n} ${cup ? '家店' : '項'}` : STAGE1_DONE ? '還沒有收錄' : '載入中'; if (!STAGE1_DONE) b.classList.remove('none'); });
  $('pkgGrid').querySelectorAll('[data-pkg]').forEach(b => b.onclick = () => showPkg(b.dataset.pkg));
  $('facSearch').oninput = facSearch; buildDrinkTabs();
  const F = allFactories(), by = {}; F.forEach(x => { by[x.rg] = (by[x.rg] || 0) + 1; });
  $('facCount').textContent = !STAGE1_DONE ? '工廠名單載入中。' : `可以找 ${F.length} 間工廠：` + RG_ORDER().filter(rg => by[rg]).map(rg => `${REGIONS[rg].name} ${by[rg]}`).join('、') + '。';
}

/* ================= 12-23 改版：首頁兩個入口、結果頁「先講結論，再講過程」 =================
   文字放在 data/plain.json（水源名稱、每一站為什麼重要、對應的事件）；數字都在這裡從既有資料算出來 */
const PT = () => D.plain || { src: {}, why: {}, ev: {}, riverKm: {} };
const realPid = pid => CHAIN.get(pid)?.plant || pid;
const srcOf = pid => PT().src?.[realPid(pid)] || { n: String(NODE.get(pid)?.raw || '').replace(/^地面水體[(（](.*)[)）]$/, '$1') || '查不到的水源' };
let PVIEW = 'start', LAST = null;   // LAST：剛才看過的結果（回首頁後可以再打開）
let PEND = null;   // 選飲料時一起帶進來的產品、工廠資料
const withPend = (o, fn) => { PEND = o; try { fn(); } finally { PEND = null; } };
const reSel = s => () => withPend(s.product || s.fkey || s.shop ? { product: s.product, fkey: s.fkey, shop: s.shop } : null, reSel0(s));
const reSel0 = s => (s.kind === 'fac' ? () => selectChain(s.plants) : s.kind === 'plant' ? () => plantOnly(s.plants[0]) : s.kind === 'vill' ? () => selectVillage(s.code, false, s.drink) : () => selectTown(s.county, s.town));
const prodName = p => String(p?.name || '').replace(/（.*）/, '');
const selName = s => (s.shop ? `${shopName(s.shop)}（${s.town}）` : prodName(s.product) || s.drink || (s.kind === 'fac' ? (s.plants.length > 1 ? `${s.plants.length} 家飲料工廠` : CHAIN.get(s.plants[0])?.short) : s.kind === 'plant' ? plantName(s.plants[0]) : s.kind === 'vill' ? s.name.replace('・', '') : s.name));
function setView(v) {
  if (v !== 'wait' && WANT) { if (WANT.hash) dropHash(); WANT = null; clearRipple(); }
  PVIEW = v; if (v === 'home' || v === 'drink') ENTRY = v;
  $('startBox').hidden = v !== 'start'; $('entryHome').hidden = v !== 'home'; $('entryDrink').hidden = v !== 'drink'; $('entryPark').hidden = v !== 'park'; $('journeyCard').hidden = v !== 'result'; $('pendCard').hidden = v !== 'wait';
  $('dock').dataset.view = v;
  $('backBtn').hidden = v === 'start'; $('backTxt').textContent = v === 'result' || v === 'wait' ? (ENTRY !== 'drink' ? '換一個地方' : SEL?.shop || WANT?.pend?.shop ? '換一杯飲料' : '換一瓶飲料') : '首頁';
  syncDemoBtn(); if (narrow()) sheet(v === 'start' ? 'low' : 'mid');
  $('lastBtn').hidden = !(v === 'start' && LAST); if (LAST) $('lastBtn').textContent = `回到剛才看的：${LAST.name}`;
  document.querySelectorAll('[data-res]').forEach(b => { b.hidden = !SEL; if (SEL) b.textContent = `回到剛才的結果：${selName(SEL)}`; });
  PROG = performance.now() + 500; $('pn-home').scrollTop = 0; syncWalk(); syncBadges();
  if (v === 'drink' && !SEL && MAP_READY && OVER()) twView(reduceMotion ? 0 : 900);
  syncWait();
}
function goBack() {
  if (PKS.on) closeInfo();
  if (PVIEW === 'result' || PVIEW === 'wait') { jtStop(); setView(ENTRY); return; }
  if (SEL) { LAST = { name: selName(SEL), go: reSel(SEL) }; clearSel(); }
  setView('start'); resetPad(); twView(reduceMotion ? 0 : 1400);
}
function tryDemo(k) {   // 首頁的「試試」：直接看到結果
  if (k === 'park') { setView('park'); if (!D.pk) { PARK0 = true; return; } return openPk('pk-hsp'); }
  if (k === 'drink' && !STAGE1_DONE) return waitFor({ title: '榮泉彈珠汽水', ll: [120.294, 22.638], drink: 1, run: () => tryDemo('drink') });
  if (k === 'drink') { const it = drinkProducts().find(i => i.cid === 'fc-rongquan'); return it ? it.go() : selectChain(['fc-rongquan']); }
  pickPlace('高雄市', '三民區');
}

/* ---------- 數字 ---------- */
const mAD = p => { const [y, m] = String(p).split('/'); return `${+y + 1911} 年 ${+m} 月`; };   // 月報是民國年，結果頁一律寫西元
const kmTxt = v => (v == null || isNaN(v) ? null : v < .95 ? { v: String(Math.max(1, Math.round(v * 10)) * 100), u: '公尺' } : v < 10 ? { v: String(+v.toFixed(1)), u: '公里' } : v < 100 ? { v: String(Math.round(v)), u: '公里' } : { v: String(Math.round(v / 10) * 10), u: '公里' });
const kmStr = v => { const k = kmTxt(v); return k ? `${k.v} ${k.u}` : ''; };
const lineKm = c => (c && c.length > 1 ? prepLine(c).L / 1000 : 0);
// 中心用中位數：旗津區的里包含東沙、南沙，用平均會跑到海上
const selCenter = () => { if (!SEL || SEL.kind === 'plant' || !SEL.feats.length) return null; const mid = k => { const a = SEL.feats.map(f => f.properties[k]).sort((x, y) => x - y), n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; }; return [mid('lon'), mid('lat')]; };
const homeGeoms = () => { const c = selCenter(); return (c ? SEL.feats.filter(f => distM(c, [f.properties.lon, f.properties.lat]) < 6e4) : SEL?.feats || []).map(f => f.geometry); };
const toHomeKm = n => { const c = selCenter(), q = n && subsOf(n.id).length ? supplyPt(n.id) : n && [n.lon, n.lat]; return c && n ? distM(q.slice(0, 2), c) / 1000 : null; };
function ringKm2(r) { let s = 0; const R = 6371.0088, d = Math.PI / 180; for (let i = 0; i < r.length - 1; i++) s += (r[i + 1][0] - r[i][0]) * d * (2 + Math.sin(r[i][1] * d) + Math.sin(r[i + 1][1] * d)); return Math.abs(s * R * R / 2); }
function catchKm2(id) {
  if (id === 'c-10201') return 763.4;   // 地圖只畫了石門水庫集水區的一部分，面積用整個集水區的
  return catchFeats([id]).reduce((t, f) => t + (f.properties.area_km2 || (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).reduce((a, p) => a + ringKm2(p[0]) - p.slice(1).reduce((h, r) => h + ringKm2(r), 0), 0)), 0);
}
function routeKm(pid) {   // 從起點到你選的地方：河道（沿 OSM 線）＋管線（示意線）＋淨水場到你家（直線）
  const S = srcOf(pid), J = D.J.journeys[pid] || [], mine = D.paths.features.filter(f => f.properties.plant === pid);
  const ri = J.findIndex(s => s.k === 'river'), ri0 = S.noRiver || ri < 0 ? 0 : lineKm(stepLine(J[ri], ri)); let river = ri0;
  if (!OLD_RG.includes(rgOf(NODE.get(pid)))) river = mine.filter(f => f.properties.kind === 'river').reduce((a, f) => a + lineKm(f.geometry.coordinates), 0);   // 經過兩段河（水庫放水再取）就都算
  let pipe = S.pipe;
  if (pipe == null) {
    const by = {};
    const skip = pid === 'fc-jiachen' ? [7] : S.skip || [];   // 嘉辰的第二路水源（南化）不算進全程
    for (const f of mine) { const p = f.properties; if (p.kind === 'river' || skip.includes(p.step)) continue; by[p.step] = Math.max(by[p.step] || 0, lineParts(f.geometry).reduce((a, c) => a + lineKm(c), 0)); }
    pipe = Object.values(by).reduce((a, b) => a + b, 0);
  }
  const dl = deliverLine(pid), road = !!dl?.properties.est, home = road ? lineKm(dl.geometry.coordinates) : toHomeKm(NODE.get(pid)) || 0;
  const pp = mine.filter(f => f.properties.kind !== 'river'); return { river, pipe, home, road, spec: pp.length > 0 && pp.every(f => f.properties.est === 'spec'), all: river + pipe + home };
}
function mixNow(rg) { const M = D[rg]?.mix, m = M?.months?.[M.months.length - 1]; if (!m) return null; const pos = M.keys.reduce((a, k) => a + Math.max(0, m.v[k] || 0), 0) || 1; return { M, m, pct: k => Math.max(0, m.v[k] || 0) / pos * 100 }; }
const mixAt = (rg, best) => { const M = D[rg]?.mix; let o = null; for (const m of M?.months || []) { const pos = M.keys.reduce((a, k) => a + Math.max(0, m.v[k] || 0), 0) || 1, p = k => Math.max(0, m.v[k] || 0) / pos * 100; const s = best(p); if (!o || s > o.s) o = { s, m, p }; } return o; };
function hcShares() { const use = D.use?.hsinchu_daily_avg_m3, a = id => D.support?.features.find(f => f.properties.id === id)?.properties.amount || 0; return use ? { tao: a('s-taozhu') * 1e6 / use, yon: a('s-yonghe') * 1e6 / use } : null; }
function shareFact(pid) {   // 摘要卡第一個數字：這個水源占多少
  const S = srcOf(pid), n = NODE.get(realPid(pid)), rg = rgOf(n);
  if (S.share) return S.share;
  if (S.all) return { v: '100%', t: `${n?.name || ''}的水全部來自${S.n}`, s: '台水公開的原水資料（36602）', c: '官方資料' };
  if (S.mix) {
    const x = mixNow(rg); if (!x) return null;
    const p = Math.round(S.mix.reduce((a, k) => a + x.pct(k), 0)), o = x.M.keys.filter(k => !S.mix.includes(k)).sort((a, b) => x.pct(b) - x.pct(a))[0];
    return { v: p + '%', t: `${x.M.area || '高雄地區'}的水來自${S.mixName}`, s: `${mAD(x.m.p)}平均${x.pct(o) >= 20 ? `；另外 ${Math.round(x.pct(o))}% 來自${x.M.names?.[o] || MIX_NAME[o] || o}` : ''}。這是整個地區，不是${SEL.shop ? '這家店' : SEL.kind === 'fac' || SEL.drink ? '這間工廠' : '你家一戶'}`, c: '官方資料' };
  }
  if (S.hcShare) { const h = hcShares(); if (h) return { v: `約 ${Math.round((100 - h.tao - h.yon) / 10)} 成`, t: '新竹的水由本地的河川和水庫供應', s: `其他可能來自石門水庫（約 ${Math.round(h.tao)}%）和永和山水庫（約 ${Math.round(h.yon)}%）；只看量級`, c: '推定' }; }
  return null;
}
const ymTxt = d => { const m = /^(\d{4})-(\d{2})/.exec(d || ''); return m ? `${m[1]} 年 ${+m[2]} 月` : d || ''; };
function resIdsOf(pid) {
  if (srcOf(pid).hcShare) return ['r-10405'];   // 頭前溪水少時，新竹靠寶山、寶二水庫
  const J = D.J.journeys[pid] || [], ids = J.filter(s => s.k === 'reservoir').flatMap(s => s.refs || [s.ref]);
  if (!ids.length) for (const s of J) if (s.k === 'support') for (const r of s.refs || []) { const id = { ...RES_OF, 'tn-s-nhtn': '30503' }[r]; if (id) ids.push('r-' + id); }
  return ids;
}
function waterFact(pid) {   // 摘要卡第三個數字：水情。燈號是事件型通報，只能說「最後一次通報是什麼、之後有沒有新的」
  const rg = SEL?.feats?.length ? rgOf(SEL.feats[0].properties) : rgOf(NODE.get(realPid(pid))), AL = ALERT_OF(rg), lr = AL?.latest_record, L = lr && LIGHT[lr.level];
  const id = resIdsOf(pid).filter(i => resPct(i) != null).pop(), r = id && RESV.get(id.slice(2));
  const res = r ? `${NODE.get(id).name.replace(/（.*?）/g, '')}蓄水 ${Math.round(r.pct)}%（${r.observed.slice(5, 10).replace('-', '/')}）。` : '';
  if (!L) return r ? { v: `${Math.round(r.pct)}%`, t: `${NODE.get(id).name}的蓄水率`, s: '水利署', c: '官方資料' } : null;
  const since = noCutSince(rg);
  return { v: since ? '沒有限水' : L.name.split('・')[1], t: `${since ? `自 ${since}起沒有限水通報。` : ''}${res}`, s: `最近一次通報：${dTxt(lr.date)}「${L.name.split('・')[1]}」。資料到 ${dTxt(alertTo(rg))}；今天的狀況看水利署公告`, c: '官方資料' };
}
const confTag = c => `<span class="tag ${c === '官方資料' || c === '公司公開' ? 'off' : c === '示意' ? 'sch' : 'tbd'}">${esc(c)}</span>`;

/* ---------- 摘要卡 ---------- */
function renderSummary() {
  paintSubs();
  const fac = SEL.kind === 'fac', H = SEL.shop, drink = fac || !!SEL.drink || !!H, fw = drink ? fwNow() : null, P = SEL.product, sub = H ? shopName(H) : P ? (P.pre || '') + prodName(P) : fac ? CHAIN.get(PRIMARY)?.short : SEL.drink || (SEL.kind === 'plant' ? plantName(PRIMARY) : '你家');
  const pids = fac ? [PRIMARY] : SEL.plants, off = SEL.conf === '官方資料';
  const sure = off && !H && !P?.two && !fw?.soft && (!drink || fw.k !== '?');   // 手搖飲、兩個工廠都做的產品，水源只能推定
  $('jTitle').textContent = H ? `在${SEL.county}${SEL.town}${SEL.kind === 'vill' ? SEL.feats[0].properties.v : ''}買的` : P ? `${String(P.spec || '').replace(/（.*）/, '')}・${P.fac}` : fac ? `高雄${CHAIN.get(PRIMARY)?.town || ''}的飲料工廠${SEL.plants.length > 1 ? `（${SEL.plants.length} 家之一）` : ''}` : SEL.kind === 'plant' ? '淨水場' : SEL.drink ? `${SEL.county.replace(/[市縣]$/, '')}${SEL.town}的飲料工廠` : selName(SEL);
  $('sumTag').innerHTML = pids.length ? confTag(sure ? '官方資料' : '推定') : '';
  $('sumTag').title = H ? '這家店用哪裡的水，有多確定' : drink ? '這家工廠用哪裡的水，有多確定' : '「這個地方由哪座淨水場供水」的可信度';
  const note = $('sumNote'); note.hidden = true; if (SEL.sea) return seaSummary(P);
  if (!pids.length) {
    $('sumH').textContent = '還查不到這裡是哪一座淨水場供水';
    $('sumP').textContent = noteTxt(SEL.note) || '這裡沒有列在台水公開的任何淨水場轄區。';
    const x = mixNow(REGION), k = x && [...x.M.keys].sort((a, b) => x.pct(b) - x.pct(a))[0];
    $('sumFacts').innerHTML = [H && fw, H && cupFact(), x && { v: Math.round(x.pct(k)) + '%', t: `${x.M.area || '高雄地區'}最大的水源：${x.M.names?.[k] || MIX_NAME[k] || k}`, s: `${mAD(x.m.p)}平均，整個地區`, c: '官方資料' }, waterFact(null)].filter(Boolean).map(factHTML).join('');
    $('facMore').hidden = true; note.hidden = false; note.textContent = '想確定可以打台水客服 1910，報地址就能問到供水的淨水場。';
    return;
  }
  let names = [...new Set(pids.map(p => srcOf(p).n))]; names = names.filter(n => !names.some(o => o !== n && n.includes(o)));
  const only = pids.every(p => srcOf(p).all);
  const nm = names.length === 1 ? names[0] : names.length === 2 ? names.join('，還有') : `${names[0]}等 ${names.length} 種水源`;
  const mix = drink && fw.k === 'mix', sb = String(sub).replace(/(股份)?有限公司/, '') || sub;
  $('sumH').textContent = `${P?.milk ? `做${sb}的工廠，` : sb}${/[A-Za-z0-9]$/.test(sb) ? ' ' : ''}${P?.milk ? (mix ? '自來水' : '用水') : mix ? '用的自來水' : '的水'}${sure ? '' : '可能'}${only ? '' : '主要'}來自${nm}`;
  const pn = [...new Set(pids.map(p => plantName(p).replace(/淨水場$/, '')))], R = routeKm(PRIMARY), S = srcOf(PRIMARY);
  // 鄉鎮裡各村里的淨水場不一樣時，不能說「一起供水」
  const key = f => [...f.properties.plants].sort().join(), mixed = SEL.kind === 'town' && new Set(SEL.feats.map(key)).size > 1, cnt = id => SEL.feats.filter(f => f.properties.plants.includes(id)).length;
  $('sumP').textContent = mixed && pn.length > 1 ? `各村里的淨水場不一樣：${SEL.plants.slice(0, 4).map(p => `${plantName(p).replace(/淨水場$/, '')} ${cnt(p)} 個`).join('、')}${pn.length > 4 ? '…' : ''}。下面先看${plantName(PRIMARY)}這條。`
    : SEL.kind === 'plant' ? `供水範圍有 ${SEL.feats.length} 個村里，在地圖上標出來了。`
    : pn.length === 1 ? `水在${plantName(pids[0])}處理乾淨，再送到${HOMEW()}。`
      : `${off ? '' : '可能'}由${pn.slice(0, 4).join('、')}${pn.length > 4 ? '等' : ''} ${pn.length} 座淨水場一起供水，今天哪一座送得多，看當天調度。`;
  const wait = roadWait(PRIMARY), parts = [R.river >= .1 && `河道 ${kmStr(R.river)}`, R.pipe >= .1 && `管線 ${kmStr(R.pipe)}`, R.home >= .1 && `淨水場到${HOMEW()} ${kmStr(R.home)}`].filter(Boolean);
  const F = [P?.milk && MILK, fw, H && cupFact(), shareFact(PRIMARY), R.all >= .3 && { v: wait ? '計算中' : `約 ${kmStr(R.all)}`, t: `從${S.from || '取水的地方'}到${SEL.kind === 'plant' ? '淨水場' : HOMEW()}${pids.length > 1 ? `（走${plantName(PRIMARY)}這條）` : ''}`, s: wait ? '街道資料載入中，好了會自動補上距離。' : `${parts.length > 1 ? parts.join('＋') + '。' : ''}${R.spec ? '原水管照官方說明的路線量；送到' + HOMEW() + '的管線沒有公開，' : '管線沒有公開，'}${R.road ? '沿道路推定' : '用直線估'}`, c: '推定' }, waterFact(PRIMARY)];
  $('sumFacts').innerHTML = F.filter(Boolean).map(factHTML).join('');
  const src = Array.isArray(P?.src) ? P.src : /^https?:[^；\s]+$/.test(P?.src || '') ? ['產品頁', P.src] : null, nt = [P?.note && esc(P.note), drink && fw.x && esc(fw.x) + (fw.xu ? `（${extA(fw.xu[1], fw.xu[0])}）` : ''), src && `哪間工廠做的：${extA(src[1], src[0])}`].filter(Boolean);
  if (nt.length) { note.hidden = false; note.innerHTML = nt.join('<br>'); }
  const mb = $('facMore'); mb.hidden = !drink || !!H || String(SEL.fkey || '').startsWith('x-'); mb.onclick = () => { const k = fac ? CHAIN.get(PRIMARY)?.fac : SEL.fkey; if (!k) return; if (k.startsWith('d-')) openDrink(k); else openFactory(k); };
}
const factHTML = f => `<li${f.fw ? ' class="fw"' : ''}><b>${esc(f.v)}</b><div><p>${esc(f.t)} ${f.c ? confTag(f.c) : ''}</p><small>${f.u ? extA(f.u, f.s) : esc(f.s)}</small></div></li>`;
function fwNow() {   // 工廠用的是自來水，還是自己抽的水
  if (SEL.shop) return shopWater();
  const key = SEL.kind === 'fac' ? PRIMARY : SEL.fkey, w = PT().fw?.[key] || { k: '?' }, P = SEL.product;
  if (w.k === '?') return { ...w, fw: 1, v: '查不到', t: '工廠用自來水，還是自己抽地下水，沒有公開資料；下面先假設是自來水', s: '如果是包裝水，瓶身依規定要標「水源別」，翻到背面就看得到', c: '' };
  return { ...w, fw: 1, ...(key === 'd-fw' && P?.pkg === 'refill' ? { t: '登記的水源別就是自來水', c: '官方資料' } : {}) };
}
const noteTxt = s => String(s || '').replace(/「水庫水情」/g, '「水情」');

/* ---------- 每一站的小卡：白話名稱、一個數字、為什麼重要、可信度 ---------- */
const STOP_SVG = {
  catchment: '<path d="M2.500 19 9 7l4 7 2.500-4 6 9Z"/><path d="M15 3.500v2M18.500 4.500v2M12 4v1.500"/>', river: '<path d="M4 6c4-3 6 3 10 0 2.500-2 4-1 6 0M4 12c4-3 6 3 10 0 2.500-2 4-1 6 0M4 18c4-3 6 3 10 0 2.500-2 4-1 6 0"/>',
  intake: '<path d="M4 5v14M9 5v14M14 5v14M19 5v14M2.500 9.500h19"/>', fuliu: '<path d="M3 6c3-2 5 2 8 0s5 2 10 0"/><path d="M12 10v9m-3-3 3 3 3-3"/><path d="M5 12h.01M7 16h.01M18 12h.01M17 17h.01"/>',
  well: '<path d="M7 9h10v10H7ZM5 9l7-5 7 5"/><path d="M12 9v5"/>', conduit: '<path d="M3 8h9a4 4 0 0 1 4 4v8M3 13h7a1 1 0 0 1 1 1v6M9 20h9"/>', reservoir: '<path d="M4 7v9a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7"/><path d="M4 11.500c2.500-2 5 2 8 0s5.500 2 8 0"/>',
  plant: '<path d="M3.500 6h7v12h-7ZM13.500 6h7v12h-7Z"/><path d="M3.500 11h7M13.500 11h7"/>', support: '<path d="M3 8h13m-3.500-3.500L16 8l-3.500 3.500M21 16H8m3.500-3.500L8 16l3.500 3.500"/>', supply: '<path d="M4 9h9a4 4 0 0 1 4 4v1h-4v-1H4ZM8.500 9V5M6 5h5"/><path d="M15 17.500c1 1.200 1.300 1.700 1.300 2.300a1.300 1.300 0 0 1-2.600 0c0-.6.300-1.100 1.300-2.300Z"/>'
};
const afterColon = t => String(t || '').replace(/^[^：]*：/, '');
function riverTitle(t) {
  t = afterColon(t).replace(/（源頭 ?→ ?(.+?)）/, '，從源頭流到$1').replace(/（(流進.+?)）/, '，$1').replace(/（下游）/, '下游').replace(/（(中港溪上游)）/, '（$1）');
  const m = /^(.+?) ?→ ?(.+)$/.exec(t); if (!m) return t;
  return m[1].includes('、') ? `${m[1]}匯成${m[2]}` : `${m[1]}流進${m[2]}`;
}
function stopInfo(s, i, pid) {
  const W = PT().why || {}, n = s.ref && s.k !== 'catchment' ? NODE.get(s.ref) : null, rp = realPid(pid), plant = NODE.get(pid), txt = s.text || '', fac = SEL?.kind === 'fac' || !!SEL?.drink;
  const o = { ic: s.k, was: afterColon(s.title), why: W[s.ref] || W[s.k] || '', c: '官方資料', cap: '', more: '' };
  const num = (v, u, cap, pct) => Object.assign(o, { v, u, cap, pct }), dist = (km, cap) => { const k = kmTxt(km); if (k) num('約 ' + k.v, k.u, cap); };
  const nx1 = D.J.journeys[pid]?.[i + 1], segKm = () => lineKm(stepLine(s, i)) + (s.k === 'conduit' && nx1?.k === 'plant' ? D.paths.features.filter(f => f.properties.plant === pid && f.properties.kind !== 'river' && f.properties.step === i + 1).reduce((a, f) => a + lineParts(f.geometry).reduce((x, c) => x + lineKm(c), 0), 0) : 0), region = x => (x.M.area || '高雄地區');
  if (s.k === 'catchment') {
    const ids = [s.ref, ...(s.refs || [])], ic = (D.icatch?.features || []).find(f => f.properties.id === s.ref)?.properties, a = ids.reduce((t, r) => t + catchKm2(r), 0);
    o.name = '接雨水的山區'; num('約 ' + (a >= 100 ? Math.round(a / 10) * 10 : Math.round(a)).toLocaleString(), '平方公里', s.ref === 'c-10201' ? '整個集水區（維基百科）；地圖只畫了一部分' : ids.length > 1 ? '幾片集水區加起來' : '這片山的面積');
    o.c = ic && ic.how !== 'official' ? '推定' : '官方資料'; o.was = s.title.replace('集水區：', '').replace(/以上/, '以上的集水區'); o.more = 'catch';
  } else if (s.k === 'river') {
    const rk = PT().riverKm?.[rp], km = segKm(), pens = REGION === 'hc' ? (PEN().by_intake || {})[D.J.intakes[pid]] : null;
    o.name = riverTitle(s.title); o.was = '河川'; o.c = '推定';
    if (rk) { num('約 ' + Math.round(rk[0]), '公里', rk[1]); o.c = rk[2]; } else if (km) { const partial = /只標出河川|附近的河段/.test(txt); dist(km, partial ? '地圖上標出的河段' : '從上游沿著河道量到取水的地方'); if (partial) o.c = '示意'; }
    else { const k = o.name.split(/[、及]/).length; num(String(k), '條溪', '台水公開的水源名稱'); o.c = '官方資料'; }
    if (km && km < 15 || /支流|白蘭溪|梅花溪/.test(txt + s.title)) o.why = W['river-mount'];
    if (pens) o.why = pens.length ? `取水口上游，近十年有 ${pens.length} 家工廠被罰過水污染。${W.river}` : `${o.why}取水口上游近十年沒有比對到被罰的工廠。`;
    o.more = 'river'; if (S_noRiver(rp)) o.why = '水井打在這條溪旁邊，抽的是溪水滲進地下的水。';
  } else if (s.k === 'intake') {
    const fl = /伏流/.test(s.title);
    o.ic = fl ? 'fuliu' : 'intake'; o.name = fl ? '從河床底下抽的水' : /越域/.test(s.title) ? '從別條溪引水過來' : n?.kind === 'weir' ? '把河水攔下來的堰' : '從溪裡取水的地方';
    if (fl) { o.why = W.fuliu; o.c = '示意'; const x = REGION === 'kh' && mixNow('kh'); if (x) { const p = Math.round(x.pct('伏流水')); num(p + '%', '', `占高雄地區的水（${mAD(x.m.p)}）`, p); } else dist(toHomeKm(plant), `取水站離${HOMEW()}（直線）`); }
    else if (s.ref === 'kh-gp') { const x = mixNow('kh'); if (x) { const p = Math.round(x.pct('高屏堰')); num(p + '%', '', `占高雄地區的水（${mAD(x.m.p)}）`, p); } }
    else if (s.ref === 'i-longen') num('22–24', '萬噸／日', '平均可以取的水量（台水三區）');
    else { const nx = D.paths.features.find(f => f.properties.plant === pid && f.properties.kind !== 'river' && f.properties.step >= i), km = nx ? lineParts(nx.geometry).reduce((a, c) => a + lineKm(c), 0) : 0; if (km && nx1?.k !== 'conduit') dist(km, s.ref === 'i-shangping' ? '到水庫的引水路' : /越域/.test(s.title) ? '到水庫的引水路' : '離淨水場'); else dist(toHomeKm(n), `離${HOMEW()}（直線）`); o.c = '推定'; }
    if (n && /示意/.test(n.pos || '')) o.c = '示意';
    o.more = n ? 'node' : '';
  } else if (s.k === 'well') {
    const bed = /伏流|寬口/.test(s.title), m = /(\d+) ?口/.exec(s.title + txt), list = /([\d、–\-]+) ?號井/.exec(s.title + txt), x = /深井水/.test(s.title) && mixNow('kh');
    o.name = bed ? '從河床旁邊的井抽的水' : '從地底下抽的水'; o.why = bed ? W.fuliu : W.well; if (bed) o.ic = 'fuliu';
    if (x) { const p = Math.round(x.pct('地下水')); num(p + '%', '', `占高雄地區的水（${mAD(x.m.p)}）`, p); }
    else if (m) num(m[1], '口井', '台水 36602；位置沒有公開'); else if (list) num(String(list[1].split('、').length), '口井', '台水 36602；位置沒有公開');
    else dist(toHomeKm(n), `離${HOMEW()}（直線）`);
    o.c = '示意';
  } else if (s.k === 'conduit') {
    const tn = /隧道|越域/.test(s.title), km = segKm();
    o.name = /竹東圳/.test(s.title) ? '沿著灌溉水圳流過來' : /阿公店/.test(s.title) || tn ? '穿過山的引水路' : /第二淨水場轉送/.test(s.title) ? '先經過第二淨水場再轉送' : /澄清湖/.test(s.title) ? '把河水送進澄清湖的水管' : /潭頂/.test(s.title) ? '送去再處理一次' : '把水送到淨水場的水管';
    o.why = /竹東圳/.test(s.title) ? W.canal : /阿公店/.test(s.title) ? W['tunnel-agd'] : /烏山頭/.test(s.title) ? W['tunnel-wst'] : /甲仙/.test(s.title) ? W['tunnel-jx'] : W.conduit;
    const e5 = s.est || stepSegs(s, i)[0]?.properties.est;
    if (/15 座隧道/.test(txt + s.title)) num('15', '座隧道', '引水路約 15 公里（水利署）'); else dist(km, e5 === 'spec' ? '沿官方說明的道路量' : e5 === 'road' ? '沿道路量，實際管線可能不同' : e5 === 'osm' ? '沿著地圖上的水圳、隧道量' : /竹東圳/.test(s.title) ? '沿著水圳量' : /東口/.test(s.title) ? '溪沿著河道量，隧道用直線量' : e5 === 'tunnel' ? '隧道用直線量' : '路線沒有公開，用示意線量');
    if (/東口/.test(s.title)) { o.name = '順著溪走一段，再穿過山'; } else if (/士林/.test(s.title)) o.name = '穿過山的引水路'; else if (/田美/.test(s.title)) o.name = '把溪水引進水庫的水路'; else if (/南幹線/.test(s.title)) o.name = '沿著灌溉水圳流過來'; else if (/石門大圳/.test(s.title)) o.name = '把水送到淨水場的水路';
    o.was = s.title.replace(/（示意）/, ''); o.c = /竹東圳/.test(s.title) ? '官方資料' : ['road', 'osm', 'canal', 'dem'].includes(e5) ? '推定' : '示意';
  } else if (s.k === 'reservoir') {
    const ids = s.refs || [s.ref], rs = ids.map(id => RESV.get(id.slice(2))).filter(r => r && r.pct != null), x = mixNow('kh');
    o.name = '把水存起來的水庫';
    if (rs.length) { const p = rs.reduce((a, r) => a + r.storage_10k_m3, 0) / rs.reduce((a, r) => a + r.capacity_10k_m3, 0) * 100; num(Math.round(p) + '%', '', `${rs.length > 1 ? '兩座合計的' : '目前的'}蓄水（${rs[0].observed.slice(5, 10).replace('-', '/')}）`, p); }
    else if (s.ref === 'r-kh-fs' && x) num(fmt1(x.m.v['鳳山水庫']), '萬噸／日', `供水量（${mAD(x.m.p)}）`);
    else if (s.ref === 'r-kh-cq' && x) num(fmt1(x.m.v['澄清湖']), '萬噸／日', `直接從湖裡供的水（${mAD(x.m.p)}）`);
    else if (s.ref === 'r-ml-md') num('3.6', '萬噸／日', '供水量（中水分署代表值）');
    else { const r = RESV.get(s.ref.slice(2)), cap = /有效容量 ([\d,]+) 萬/.exec(r?.note || ''); if (r?.storage_10k_m3) num(Math.round(r.storage_10k_m3).toLocaleString(), '萬噸', `目前的存水量（${r.observed.slice(5, 10).replace('-', '/')}）`); else if (cap) num(cap[1], '萬噸', '裝滿時的水量，沒有公開即時蓄水'); }
    o.more = 'node';
  } else if (s.k === 'plant') {
    const cap = /([\d.,]+) ?(萬)? ?CMD/.exec(n?.cap || ''), c0 = srcOf(pid).cap || (cap && (cap[2] ? +cap[1] : +cap[1].replace(/,/g, '') / 1e4));
    o.name = '把水變乾淨的地方'; const by = srcOf(pid).capBy || (/^(所屬)?([^\d；、]+?給水廠)/.exec(n?.cap || '') || [])[2];
    if (c0) num(String(+c0.toFixed(1)), '萬噸／日', by ? `${by}每天能送出的水` : '設計上每天能送出的水'); else {
      const nv = D.vill.features.filter(f => f.properties.plants.includes(rp) && f.properties.conf === '官方資料').length;   // 處理量沒有公開：改列供水的村里數
      if (nv) num(String(nv), '個村里', '由這裡供水（台水轄區）'); else if (toHomeKm(n)) { dist(toHomeKm(n), `離${HOMEW()}（直線）`); o.c = '推定'; }
    }
    o.more = 'node';
  } else if (s.k === 'support') {
    const id = (s.refs || [])[0], p = D.support?.features.find(f => f.properties.id === id)?.properties;
    o.why = W['s-' + id] || W.support; o.c = '推定'; o.was = afterColon(s.title); o.more = 'support';
    o.name = id === 'kh-s-nhgp' ? '從臺南南化水庫送來的水' : id === 'tn-s-zwnh' ? '從曾文水庫補進來的水' : id === 'tn-s-nhtn' ? '同一個管網裡的另一路水' : '別的縣市送來的水';
    const h = id === 's-taozhu' && hcShares(), x = p?.key && mixNow(id.slice(0, 2));
    if (h) { num('約 ' + Math.round(h.tao + h.yon) + '%', '', '新竹縣市用水的估算，日期不同只看量級', h.tao + h.yon); o.c = '推定'; }
    else if (x) { const v = Math.round(x.pct(p.key)); num(v + '%', '', `占${region(x)}的水（${mAD(x.m.p)}）`, v); }
  } else {
    if (SEL?.shop) o.shop = 1;
    o.name = o.shop ? '送進店裡' : SEL?.kind === 'plant' ? '送進每一戶的水龍頭' : fac ? '送進工廠' : '流進你家水龍頭'; o.was = fac ? (SEL.drink || afterColon(s.title).replace(/^送水到/, '')) : '配水管網'; o.why = o.shop ? (fwNow().k === '?' ? '自來水管把水送到街上，每家店從自己的水表接水。這家店有沒有再過濾，查不到公開資料。' : fwNow().t + '。泡成茶之前，這是最後一站。') : fac ? (fwNow().k === '?' ? W['supply-fac'] : fwNow().t + '。') : W.supply; o.c = '示意';
    if (toHomeKm(plant)) dist(toHomeKm(plant), `淨水場到${HOMEW()}的直線距離`); else num(String(SEL?.feats?.length || 0), '個村里', '由這座淨水場供水');
  }
  if (s.tag && s.k !== 'catchment') { o.c = s.k === 'conduit' && !['road', 'spec'].includes(s.est) && s.tag !== '官方資料' ? '示意' : s.tag; if (s.text) o.why = s.k === 'supply' ? o.why : s.text; if (s.src) o.src = s.src; if (s.k === 'intake' && n && ['well', 'spring', 'fuliu', 'sea'].includes(n.kind)) { o.ic = n.kind === 'fuliu' ? 'fuliu' : n.kind === 'sea' ? 'river' : 'well'; o.name = { well: '從地底下抽的水', spring: '從地裡湧出來的水', fuliu: '從河床底下抽的水', sea: '從海裡抽的水' }[n.kind]; } }
  if (o.was === o.name) o.was = '';
  return o;
}
const S_noRiver = pid => !!PT().src?.[pid]?.noRiver;
function renderStops(steps) {
  const ol = $('jSteps'); ol.innerHTML = '';
  steps.forEach((s, i) => {
    const o = stopInfo(s, i, PRIMARY), li = document.createElement('li'); li.dataset.i = i; s.plain = o.name;
    const moreTxt = { catch: '看這片範圍的資料', river: '看這條河的資料', node: '看完整資料', support: '看這條支援路線' }[o.more];
    li.innerHTML = `<div class="box"><button type="button" class="go" aria-label="第 ${i + 1} 站：${esc(o.name)}，地圖移到這裡"><i class="dot"><svg viewBox="0 0 24 24" aria-hidden="true">${STOP_SVG[o.ic] || ''}</svg></i>
        <span class="st-h"><b>${esc(o.name)}</b>${o.was ? `<small>${esc(o.was)}</small>` : ''}</span>${confTag(o.c)}
        ${o.v ? `<span class="st-n"><strong>${esc(o.v)}</strong>${o.u ? `<em>${esc(o.u)}</em>` : ''}<small>${esc(o.cap)}</small></span>` : ''}
        ${o.pct != null ? `<span class="bar" aria-hidden="true"><i style="width:${Math.min(100, Math.max(1.5, o.pct))}%"></i></span>` : ''}
        <span class="st-w">${esc(o.why)}</span></button>
      ${s.text || moreTxt ? `<details class="st-d"><summary>細節</summary>${s.text ? `<p>${esc(s.text)}</p>` : ''}${moreTxt ? `<button type="button" class="linkbtn" data-more>${moreTxt}</button>` : ''}</details>` : ''}</div>`;
    li.querySelector('.go').onclick = () => goStep(i, 'tap');
    const mb = li.querySelector('[data-more]'); if (mb) mb.onclick = () => { goStep(i, 'more'); openStepInfo(s); };
    ol.append(li);
  });
  $('jEye').textContent = isDrinkSel() ? `從源頭到${HOMEW()}，水走過 ${steps.length} 站` : `水走過的 ${steps.length} 站`;
  $('jStepsBox').hidden = !steps.length; syncStepBar();
}
function openStepInfo(s) {
  if (s.k === 'catchment') return openCatch(s.ref, s.refs || [], true);
  if (s.k === 'river') { const nm = afterColon(s.title).replace(/（.*?）/g, '').split(/→|、|及/).map(x => x.trim()).filter(Boolean).pop().replace(/上游$/, ''); return openRiver(nm, REGION); }
  if (s.k === 'support') return openSupport((s.refs || [])[0]);
  if (s.ref && NODE.has(s.ref)) openNode(s.ref);
}

/* ---------- 地圖跟著目前這一站走，其他站淡化 ---------- */
let FOCUS = null, PROG = 0, FOLLOW_T = 0;   // PROG：這個時間以前的捲動是程式捲的，不跟
function syncStepBar() {
  const n = A.steps.length || (PRIMARY ? (D.J.journeys[PRIMARY] || []).length : 0), bar = $('stepBar'); if (!bar) return;
  bar.hidden = !n; const s = FOCUS == null ? null : A.steps[FOCUS];
  $('walkBtn').textContent = `一站一站看（${n} 站）`; $('stDots').innerHTML = Array.from({ length: n }, (_, k) => `<i${FOCUS != null && k <= FOCUS ? ' class="on"' : ''}></i>`).join('');
  $('stTxt').textContent = s && narrow() ? `第 ${FOCUS + 1} 站，共 ${n} 站` : s ? `第 ${FOCUS + 1} 站／${n}　${s.plain || s.title}` : `共 ${n} 站，看完整水路`;
  $('stPrev').disabled = FOCUS == null; $('stNext').disabled = FOCUS != null && FOCUS >= n - 1; $('stAll').hidden = FOCUS == null && !TOUR.on; $('stAll').textContent = TOUR.on ? '停止' : '看全程'; if (TOUR.on && !s) $('stTxt').textContent = '自動播放中';
}
const refsOf = pid => (D.J.journeys[pid] || []).flatMap(s => [s.ref, ...(s.refs || [])]).filter(Boolean);
function paintFocus() {
  if (!map || !MAP_READY) return;
  const s = SEL && FOCUS != null ? A.steps[FOCUS] : null, ALL = SEL ? [...new Set([...SEL.plants.flatMap(refsOf), ...SEL.plants.map(realPid)])] : [];
  const F = s ? [s.ref, ...(s.refs || [])].filter(r => r && NODE.has(r) && s.k !== 'catchment') : [], In = a => ['in', ['get', 'id'], ['literal', a.length ? a : ['']]];
  // 節點：目前這一站最亮，同一條水路的淡一點，不相關的幾乎看不到
  const ov = OVER(), op = ov ? 0 : !SEL ? 1 : s ? ['case', In(F), 1, In(ALL), .45, .12] : ['case', In(ALL), 1, .22], opL = ov ? 0 : !SEL ? 1 : s ? ['case', In(F), 1, In(ALL), .5, 0] : ['case', In(ALL), 1, 0];
  map.setPaintProperty('nodes-main', 'icon-opacity', op); for (const l of ['node-lbl', 'node-lbl2']) map.setPaintProperty(l, 'icon-opacity', opL);
  map.setPaintProperty('nodes-desal', 'icon-opacity', ov ? 0 : SEL ? .12 : 1);
  map.setPaintProperty('support-line', 'line-opacity', SEL ? .14 : .75); map.setPaintProperty('support-building', 'line-opacity', SEL ? .14 : .85);
  map.setPaintProperty('support-lbl', 'icon-opacity', SEL ? ['case', In(ALL), s && s.k !== 'support' ? .4 : 1, 0] : 1); map.setPaintProperty('building-lbl', 'icon-opacity', SEL ? 0 : 1);
  map.setPaintProperty('rivers', 'line-opacity', ov ? ['match', ['get', 'rank'], 1, .95, 0] : SEL ? ['match', ['get', 'rank'], 3, .2, .45] : ['match', ['get', 'rank'], 3, .55, .95]); map.setPaintProperty('rivers-glow', 'line-opacity', ov ? ['match', ['get', 'rank'], 1, .8, 0] : SEL ? .3 : .8);
  syncLegend();
  const fo = SEL ? ['case', In(SEL.kind === 'fac' ? SEL.plants.map(p => CHAIN.get(p)?.fac).filter(Boolean) : [SEL.fkey || '']), 1, .1] : .92;
  map.setPaintProperty('fac', 'circle-opacity', fo); map.setPaintProperty('fac', 'circle-stroke-opacity', fo);
  // 水路線段
  const seg = s ? new Set(stepSegs(s, FOCUS)) : null;
  const hit = f => !s || (f.properties.kind === 'deliver' ? s.k === 'supply' : f.properties.kind === 'support' ? s.k === 'support' && (s.refs || []).includes(f.properties.sid) : seg.has(f));
  const any = s && (A.hl || []).some(hit);
  if (A.hl) map.getSource('hl').setData(FC(A.hl.map(f => ({ ...f, properties: { ...f.properties, dim: hit(f) ? 0 : any ? 2 : 1, on: s && hit(f) ? 1 : 0 } }))));
  A.flows.forEach(fl => { fl.dim = !hit(fl.f) && !!s; });
  if (SEL && s) {
    map.getSource('pulse').setData(FC(F.map(id => NODE.get(id)).map(n => ({ type: 'Feature', properties: { id: n.id }, geometry: { type: 'Point', coordinates: [n.lon, n.lat] } }))));
    if (!CATCH_MANUAL) showCatchIds(s.k === 'catchment' ? [s.ref, ...(s.refs || [])] : []);
  }
}
function setFocus(i) {
  FOCUS = i; $('jSteps').querySelectorAll('li').forEach(li => li.classList.toggle('sel', +li.dataset.i === i));
  $('jSteps').classList.toggle('focusing', i != null); syncWalk(); paintFocus(); syncStepBar();
}
function showWhole() {   // 看全程：整條水路一起亮
  if (!SEL) return; if (!$('info').hidden) closeInfo(); clearRipple(); CATCH_MANUAL = false; setFocus(null);
  if (MAP_READY) applyStep(99); showCatchIds(A.catchIds || []); fitTo(homeGeoms(), SEL.plants.map(id => NODE.get(id)).filter(Boolean));
}
function goStep(i, how) {   // how：tap 點小卡或上下站、scroll 捲動帶到、more 要開資訊卡
  if (!SEL) return; jtStop(); hidePens(); const s = A.steps[i]; if (!s) return showWhole();
  if (!$('info').hidden && how !== 'more') closeInfo();
  if (!$('legend').hidden) $('legendBtn').click();
  if (how === 'tap') scrollToStop(i);
  if (!MAP_READY) return setFocus(i);
  (A.timers || []).forEach(clearTimeout); A.timers = []; CATCH_MANUAL = false; applyStep(99); setFocus(i); clearRipple();
  const dur = reduceMotion ? 0 : how === 'scroll' ? 1100 : 1500, r = stepCam(s, i, mapPad(how === 'more'), dur, false, 12.4);
  if (r && r.mark) ripple(r.mark);
}
function scrollToStop(i) {
  if (narrow()) return;
  const li = $('jSteps').querySelector(`li[data-i="${i}"]`), pn = $('pn-home'); if (!li) return;
  PROG = performance.now() + 900;
  const a = li.getBoundingClientRect(), b = pn.getBoundingClientRect(), max = pn.scrollHeight - pn.clientHeight, mid = pn.scrollTop + a.top - b.top - Math.max(12, (pn.clientHeight - a.height) * .3);
  pn.scrollTo({ top: Math.max(0, Math.min(max, mid)), behavior: reduceMotion ? 'auto' : 'smooth' });
}
function followScroll() {   // 手機改成一站一張卡，不跟捲動
  if (narrow()) return;
  followScroll2();
}
function followScroll2() {   // 捲到哪一站，地圖就移到哪一站。對照線從面板頂端慢慢移到底端，所以頭尾的站都輪得到
  if (PVIEW !== 'result' || !SEL || TOUR.on || performance.now() < PROG) return;
  clearTimeout(FOLLOW_T);
  FOLLOW_T = setTimeout(() => {
    if (PVIEW !== 'result' || !SEL || TOUR.on || performance.now() < PROG || !$('info').hidden) return;
    const pn = $('pn-home'), H = pn.clientHeight, max = pn.scrollHeight - H; if (max < 60) return;
    const y = pn.getBoundingClientRect().top + H * Math.min(1, pn.scrollTop / max), L = [...$('jSteps').children]; if (!L.length) return;
    let k = null; for (const li of L) { const r = li.getBoundingClientRect(); if (y >= r.top - 6 && y <= r.bottom + 6) k = +li.dataset.i; }
    if (k === FOCUS) return;
    if (k == null) showWhole(); else goStep(k, 'scroll');
  }, 170);
}

/* ---------- 這條水路上發生過的事（原本的「事件簿」「延伸故事」） ---------- */
function cutEvents(rg) {   // 最近兩次限水（供水情勢通報 36695）
  const by = {}; for (const h of ALERT_OF(rg)?.history || []) { const d = h.date || h.d, lv = h.level || h.lv; if (/限水/.test(lv)) (by[d.slice(0, 4)] ||= []).push({ d, lv }); }
  const RK = ['一階限水', '二階限水', '三階限水'];
  return Object.keys(by).sort().slice(-2).map(y => { const L = by[y], w = L.reduce((a, b) => (RK.indexOf(b.lv) > RK.indexOf(a.lv) ? b : a)); return { sort: L[0].d, when: ymTxt(L[0].d) + '起', t: `${REGIONS[rg].name}限水，最嚴重到「${LIGHT[w.lv].name.split('・')[1]}」`, p: LIGHT[w.lv].text.replace(/；2021 年.*$/, '。') }; });
}
function mixEvents(pid) {
  const S = srcOf(pid), out = [], w = m => m.p.split('/').map(Number), when = m => `${w(m)[0] + 1911} 年 ${w(m)[1]} 月`, st = m => `${w(m)[0] + 1911}-${String(w(m)[1]).padStart(2, '0')}`, r = Math.round;
  if (!S.mix) return out;
  if (rgOf(NODE.get(realPid(pid))) === 'kh') {
    const a = mixAt('kh', p => -p('高屏堰')), b = mixAt('kh', p => p('南化高屏聯通管'));
    if (a) out.push({ sort: st(a.m), when: when(a.m), t: `攔河堰只供得出 ${r(a.p('高屏堰'))}% 的水`, p: `${a.m.p === '113/08' ? '颱風後高屏溪太濁，取不了水。' : ''}那個月改靠河床底下的伏流水（${r(a.p('伏流水'))}%）和南化水庫（${r(a.p('南化高屏聯通管'))}%）撐住。` });
    if (b) out.push({ sort: st(b.m), when: when(b.m), t: `高雄有 ${r(b.p('南化高屏聯通管'))}% 的水從臺南南化水庫送來`, p: '這是 2022 年以來，高雄用南化水庫的水最多的一個月。' });
  } else {
    const a = mixAt('tn', p => -p('南化水庫')), b = mixAt('tn', p => p('高雄清水北送'));
    if (a) out.push({ sort: st(a.m), when: when(a.m), t: `南化水庫只供得出 ${r(a.p('南化水庫'))}% 的水`, p: `曾文水庫經聯通管補了 ${r(a.p('曾文南化聯通管'))}%，高雄也反過來送了 ${r(a.p('高雄清水北送'))}%。` });
    if (b && b.m !== a?.m) out.push({ sort: st(b.m), when: when(b.m), t: `臺南有 ${r(b.p('高雄清水北送'))}% 的水從高雄送來`, p: '這是 2022 年以來，高雄支援臺南最多的一個月。' });
  }
  return out;
}
/* ================= 12-23 改版 C～F ================= */
/* ---------- 水情的說法：沒有限水就寫沒有限水 ---------- */
const dTxt = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${m[1]}/${+m[2]}/${+m[3]}` : d || ''; };
function alertTo(rg) { const AL = ALERT_OF(rg), d = AL?.latest_record?.date; if (!d) return ''; const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() + (AL.days_since_latest || 0)); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }
function noCutSince(rg) {   // 最後一次限水通報之後、第一筆「不是限水」的通報在哪個月；最新一筆還在限水就回傳空字串
  const H = (ALERT_OF(rg)?.history || []).map(h => ({ d: h.date || h.d, lv: h.level || h.lv })); let k = -1;
  H.forEach((h, i) => { if (/限水/.test(h.lv)) k = i; });
  const n = H[k + 1]; return n ? ymTxt(n.d) : '';
}
const wip = t => `<p class="wipline"><span class="wip">資料整理中</span>${esc(t)}</p>`;
// 沒有蓄水率的水庫：說清楚是不公布，還是本站還沒整理
function resNote(id) {
  const r = RESV.get(id.slice(2));
  if (['r-kh-cq', 'r-kh-fs'].includes(id)) return { t: '這座水庫不公布即時蓄水。' };
  if (id === 'r-ml-md') return { t: '水利署的每日資料常常缺這座水庫。' };
  if (r?.storage_10k_m3) return { t: `目前存水 ${Math.round(r.storage_10k_m3).toLocaleString()} 萬噸（${r.observed.slice(5, 10).replace('-', '/')}）。官方的容量數字對不上，算不出幾成滿。` };
  const cap = /有效容量 ([\d,]+) 萬/.exec(r?.note || ''); return { wip: 1, t: `蓄水率${cap ? `（裝滿時 ${cap[1]} 萬噸）` : ''}` };
}
const resNoteHTML = id => { const n = resNote(id); return n.wip ? wip(n.t) : `<p class="fine">${esc(n.t)}</p>`; };

/* ---------- 全台視角：每區一種淡色、一個圓點、一張白話小卡 ---------- */
const RG_COL = { hc: ['#b9e0dc', '#2a7d78'], ml: ['#efd3de', '#a34f74'], tn: ['#ecd9bd', '#8a5d33'], kh: ['#d9cdec', '#7454a1'] };
const RG_DOT = { hc: [121.06, 24.74], ml: [120.86, 24.49], tn: [120.34, 23.17], kh: [120.57, 22.93] };
const RG_DRINK = { hc: '主要喝頭前溪和寶山、寶二水庫', ml: '主要喝永和山、明德水庫', tn: '主要喝曾文、烏山頭、南化水庫', kh: '主要喝高屏溪' };
const RG_RES = { hc: ['r-10401', 'r-10405'], ml: ['r-10501'], tn: ['r-30502', 'r-30503', 'r-30504'], kh: ['r-30503'] };   // 有蓄水率、這區在喝的水庫
function resAvg(rg) { const ids = RG_RES[rg] || D[rg]?.resIntro?.ids || D.places?.regions?.[rg]?.r || []; if (!STAGE1_DONE && ids.some(id => !RESV.has(id.slice(2)))) return null; const L = ids.map(id => RESV.get(id.slice(2))).filter(r => r && r.pct != null); return L.length ? L.reduce((a, r) => a + r.storage_10k_m3, 0) / L.reduce((a, r) => a + r.capacity_10k_m3, 0) * 100 : null; }
const fullTxt = p => (p == null ? '' : p >= 95 ? '水庫幾乎全滿' : `水庫約 ${Math.round(p / 10)} 成滿`);
function rgWord(rg) { const lr = ALERT_OF(rg)?.latest_record, L = lr && LIGHT[lr.level], f = fullTxt(resAvg(rg)); const a = L ? (noCutSince(rg) ? '沒有限水' : L.name.split('・')[1]) : ''; return { col: L?.color || '#8e8e93', a, f, t: [a, f].filter(Boolean).join('，'), tip: L ? `燈號是最近一次通報（${dTxt(lr.date)}，${L.name}）` : '' }; }
const rgCount = rg => {   // 用位置算：南化、曾文水庫的資料放在高雄檔裡，但人在臺南
  const P = D.counties.features.filter(f => REGIONS[rg].counties.includes(f.properties.name));
  return D.nodes.features.filter(f => !String(f.properties.kind).startsWith('desal') && P.some(c => inGeom(f.geometry.coordinates, c.geometry))).length;
};
function goRegion(rg) {
  setRegion(rg, true); if (PVIEW !== 'start' && PVIEW !== 'home') return;
  if (PN !== 'home') return; setView('home');
  const cs = REGIONS[rg].counties; $('selCounty').value = cs.length === 1 && townsOf(cs[0]).length ? cs[0] : ''; fillTowns(); syncDemoBtn();
}
const RG_LBL = { kl: [121.86, 25.24], tp: [121.55, 25.1], nt: [121.72, 24.9], ty: [121.2, 24.97], hc: [121.13, 24.7], ph: [119.6, 23.38], km: [120.02, 24.62], lc: [120.42, 25.2] };   // 擠在一起的、離太遠的挪開一點
const RG_FAR = { km: '在地圖左邊海外', lc: '在地圖上方海外' };
function buildBadges() {
  BADGES.forEach(b => b.m.remove()); BADGES = [];
  for (const rg of RG_ORDER()) {
    const w = rgWord(rg), el = document.createElement('button'); el.type = 'button'; el.className = 'rgpill' + (RG_FAR[rg] ? ' far' : '');
    el.style.setProperty('--c', RG_COL[rg][1]); el.innerHTML = `<b>${esc(REGIONS[rg].name)}</b><span>${esc(RG_DRINK[rg])}</span>`; el.dataset.rg = rg;
    el.setAttribute('aria-label', `${REGIONS[rg].name}：${RG_DRINK[rg]}${w.t ? '，' + w.t : ''}。點一下放大${RG_FAR[rg] ? '（實際位置' + RG_FAR[rg] + '）' : ''}`);
    el.onclick = e => { e.stopPropagation(); goRegion(rg); };
    BADGES.push({ rg, el, m: new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(RG_LBL[rg] || RG_DOT[rg]).addTo(map) });
  }
  buildPins(); syncBadges(); document.body.classList.toggle('over', OVER());
}
let OV = null;
function syncOver() {
  const o = OVER();   // 縮到太小時小卡會互相蓋住，只留圓點
  document.body.classList.toggle('over', o); document.body.classList.toggle('tight', o && map.project([121, 24]).y - map.project([121, 25]).y < 130);
  if (o === OV) return; OV = o; syncBadges(); paintFocus(); $('stage')?.setAttribute('aria-label', o ? '台灣水路地圖' : `${REGIONS[REGION].name}水路地圖`);
}
function syncDemoBtn() { const b = $('demoGo'), d = DEMO[REGION]; if (!b || !d) return; b.textContent = `先看範例：${d[0]}${d[1]}`; b.hidden = !!SEL; b.onclick = () => pickPlace(d[0], d[1]); }

/* ---------- 常駐圖例：跟著目前畫面換內容 ---------- */
const LG = {
  dot: ['<text x="9" y="12.5" text-anchor="middle" font-size="10.5" font-weight="700" fill="#182026" font-family="serif">臺</text>', '點縣市名看水源'],
  lamp: ['<circle cx="9" cy="9" r="4.5" fill="#387a52"/>', '供水燈號'],
  river: ['<path d="M1 11c4-6 6 3 16-4" fill="none" stroke="#1a6d8a" stroke-width="2.2" stroke-linecap="round"/>', '河川'],
  res: ['<circle cx="9" cy="9" r="6.8" fill="#f6f4ee" stroke="#0f5c78" stroke-width="1.3"/><path d="M2.6 8h12.8a6.4 6.4 0 0 1-12.8 0Z" fill="#1e7594"/>', '水庫（水位＝蓄水率）'],
  plant: ['<circle cx="9" cy="9" r="5.2" fill="#0f5c78"/><circle cx="9" cy="9" r="1.8" fill="#fcfbf8"/>', '淨水場'],
  intake: ['<rect x="2" y="6" width="14" height="6" rx="1.5" fill="#1b3946"/><path d="M6.5 7.5v3M11.5 7.5v3" stroke="#8cc7db" stroke-width="1.6"/>', '攔河堰'],
  path: ['<path d="M1 11c4-6 6 3 16-4" fill="none" stroke="#0f5c78" stroke-width="3" stroke-linecap="round"/>', '你的水路'],
  pipe: ['<path d="M1 9h16" stroke="#355c73" stroke-width="2.2" stroke-dasharray="4 2.5"/>', '管線（推定）'],
  home: ['<rect x="2" y="3.5" width="14" height="11" rx="1.5" fill="#e8c85e" fill-opacity=".35" stroke="#9e7914" stroke-width="1.5"/>', '所選區域']
};
let LGK = '';
function syncLegend() {
  const el = $('lgItems'); if (!el) return; const fac = SEL && (SEL.kind === 'fac' || SEL.drink);
  const ks = OVER() ? ['dot', 'river'] : SEL ? ['path', 'pipe', 'plant', 'res', 'home'] : ['river', 'res', 'plant', 'intake'], key = ks.join() + (fac ? 'f' : ''); if (key === LGK) return; LGK = key;
  el.innerHTML = ks.map(k => `<span><svg viewBox="0 0 18 18" aria-hidden="true">${LG[k][0]}</svg>${esc(fac && k === 'home' ? '工廠所在的村里' : fac && k === 'path' ? '水走的河段' : LG[k][1])}</span>`).join('');
}

/* ---------- 飲料：點產品先看摘要卡 ---------- */
function goFactory(id, product) {   // 對得到淨水場就直接看結果；對不到才開工廠資料
  const f = facOf(id), p = f?.properties, v = p && (TOWN[p.c || '高雄市']?.[p.town] || []).find(x => x.properties.v === p.vill);
  if (!v || !(p.pids || []).length) return openFactory(id, true);
  ensureOn('fac'); withPend({ fkey: id, product }, () => selectVillage(v.properties.code, false, p.name));
}
function goDrink(id, product) {
  const p = D.drinks?.features.find(x => x.properties.id === id)?.properties; if (!p) return;
  ensureOn('drinks'); withPend({ fkey: id, product }, () => selectVillage(p.vcode, false, p.name));
}
function waterTag(i) {   // 產品清單上的標籤：用哪一種水
  if (i.milk) return '<em class="tag off">鮮乳不加水</em>';
  const w = PT().fw?.[i.cid || i.fid] || { k: '?' }, made = i.two ? `<em class="tag tbd">${esc(i.two)}</em>` : i.conf === '推定' && i.fid === 'd-zt' ? '<em class="tag tbd">製造地推定</em>' : '';
  if (w.k === '?') return made + '<em class="tag sch">用哪種水查不到</em>';
  return made + (i.fid === 'd-fw' && i.pkg !== 'refill' ? '<em class="tag tbd">推定用自來水</em>' : `<em class="tag off">${esc(/^主要是/.test(w.v) ? w.v.replace('主要是', '主要用') : '用' + w.v)}</em>`);
}

/* ---------- 頂端搜尋：地名、飲料、工廠、淨水場、水庫 ---------- */
let FIDX = null, FHIT = [], FCUR = -1;
const fNorm = s => String(s || '').replace(/台/g, '臺').replace(/[\s・（）()]/g, '').toLowerCase();
function findIndex() {
  if (FIDX) return FIDX; const L = [], add = (t, k, w, keys, go, sub) => L.push({ t, k, w, keys: keys.map(fNorm), go, sub });
  for (const c of RG_ORDER().flatMap(k => REGIONS[k].counties)) for (const t of townsOf(c)) {
    add(`${c}${t}`, '地方', 0, [c + t, c.replace(/[市縣]$/, '') + t, t], () => pickPlace(c, t));
    for (const f of TOWN[c]?.[t] || []) { const p = f.properties; add(`${c}${t}${p.v}`, '地方', 3, [p.v, t + p.v, c + t + p.v, c.replace(/[市縣]$/, '') + t + p.v], () => selectVillage(p.code)); }
  }
  for (const i of drinkProducts()) add(prodName(i), '飲料', 1, [i.name, i.brand], i.go, `${String(i.spec).replace(/（.*）/, '')}・${i.fac}`);
  for (const s of SHOP().list) {
    add(s.n, '手搖飲', 0, [s.n, ...s.al], () => openShop(s.k), '下一步選在哪裡買的');
    for (const [n] of s.items || []) add(`${s.n} ${n}`, '手搖飲', 1, [n, s.n + n, ...s.al.map(a => a + n)], () => openShop(s.k, n), '下一步選在哪裡買的');
  }
  for (const n of SHOP().more) add(n, '手搖飲', 0, [n], () => openShop('ot', '', n), '下一步選在哪裡買的');
  for (const f of allFactories()) add(f.name, '工廠', 2, [f.name, f.maker || ''], f.go, f.sub);
  for (const n of D.nodes.features.map(f => f.properties)) if (!n.dup && !String(n.kind).startsWith('desal')) add(n.name.replace(/（.*?）/g, ''), KIND[n.kind] || '設施', 2, [n.name], () => { openNode(n.id); if (map) { flyPt([n.lon, n.lat], 12.6, mapPad(true), reduceMotion ? 0 : 1400, TOP); ripple([n.lon, n.lat]); } }, REGIONS[rgOf(n)]?.name);
  return (FIDX = L);
}
function pickPlace(c, t) { if (PN !== 'home') showPanel('home'); $('selCounty').value = c; fillTowns(); $('selTown').value = t; fillVills(); selectTown(c, t); }
function findRun() {
  const q = fNorm($('find').value), box = $('findList'); let L;
  if (!q) { const I = findIndex(), pick = (t, k) => I.find(x => x.t === t && x.k === k); L = [pick('高雄市三民區', '地方'), pick('新竹市東區', '地方'), pick('臺南市中西區', '地方'), pick('50嵐', '手搖飲'), I.find(x => x.k === '飲料' && x.t.includes('榮泉'))].filter(Boolean); }
  else {
    const sc = x => { let b = 99; for (const k of x.keys) { if (!k) continue; const s = k === q ? 0 : k.startsWith(q) ? 1 : k.includes(q) ? 2 : 99; if (s < b) b = s; } return b === 99 ? 99 : b * 2 + x.w + x.t.length / 100; };
    L = findIndex().map(x => [sc(x), x]).filter(a => a[0] < 99).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    const n = {}; L = L.filter(x => { const g = x.k === '地方' || x.k === '飲料' || x.k === '手搖飲' || x.k === '工廠' ? x.k : '設施'; return (n[g] = (n[g] || 0) + 1) <= (g === '地方' ? 6 : 4); }).slice(0, 12);
  }
  FHIT = L; FCUR = q && L.length ? 0 : -1; box.hidden = false; $('find').setAttribute('aria-expanded', 'true');
  box.innerHTML = (q ? '' : '<li class="fh" role="presentation">試試看</li>') + (L.length ? L.map((x, i) => `<li role="option" id="fo-${i}" data-i="${i}" aria-selected="${i === FCUR}"><b>${esc(x.t)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}<em>${esc(x.k)}</em></li>`).join('') : !STAGE1_DONE ? '' : `<li class="fh" role="presentation">找不到「${esc($('find').value.trim())}」。可以試試縣市、鄉鎮市區、淨水場、飲料或工廠名稱。手搖飲找不到店名時，搜尋「手搖飲」。</li>`) + (STAGE1_DONE ? '' : `<li class="fh" role="presentation">${q && !L.length ? `還沒找到「${esc($('find').value.trim())}」。` : ''}村里、瓶裝飲料、工廠和淨水場還在載入，好了會自動補上。</li>`);
  box.querySelectorAll('[data-i]').forEach(li => { li.onpointerdown = e => e.preventDefault(); li.onclick = () => findGo(+li.dataset.i); });
  findMark();
}
function findMark() { $('findList').querySelectorAll('[data-i]').forEach(li => { const on = +li.dataset.i === FCUR; li.setAttribute('aria-selected', String(on)); if (on) li.scrollIntoView({ block: 'nearest' }); }); if (FCUR >= 0) $('find').setAttribute('aria-activedescendant', 'fo-' + FCUR); else $('find').removeAttribute('aria-activedescendant'); }
function findClose() { $('findList').hidden = true; $('find').setAttribute('aria-expanded', 'false'); }
function findGo(i) { const x = FHIT[i]; if (!x) return; $('find').value = ''; $('find').blur(); findClose(); if (!$('info').hidden) closeInfo(); if (!$('about').hidden) $('aboutClose').click(); x.go(); }
function buildFind() {
  const f = $('find'); f.onfocus = findRun; f.oninput = findRun; f.onblur = () => setTimeout(findClose, 120);
  f.onkeydown = e => {
    if (e.isComposing || e.keyCode === 229) return;   // 注音、拼音選字時不攔
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if ($('findList').hidden) return findRun(); const n = FHIT.length; if (n) { FCUR = (FCUR + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; findMark(); } }
    else if (e.key === 'Enter') { e.preventDefault(); findGo(FCUR < 0 ? 0 : FCUR); }
    else if (e.key === 'Escape') { e.stopPropagation(); f.value = ''; f.blur(); findClose(); }
  };
}

/* ---------- 手機面板：1/3、一半、拉高 ---------- */
const SHEET = { peek: .1, low: .4, mid: .6, high: .9 };
function sheet(h) { const d = $('dock'); d.dataset.h = h; d.style.maxHeight = ''; const g = $('grab'); if (g) g.setAttribute('aria-label', h === 'high' ? '收低面板' : '拉高面板'); }
function buildSheet() {
  const g = $('grab'), d = $('dock'); let y0 = 0, h0 = 0, mv = 0, H = 1;
  sheet(PVIEW === 'start' ? 'low' : 'mid');
  g.onpointerdown = e => { y0 = e.clientY; h0 = d.getBoundingClientRect().height; H = $('stage').clientHeight; mv = 0; g.setPointerCapture(e.pointerId); };
  g.onpointermove = e => { if (!g.hasPointerCapture(e.pointerId)) return; const dy = y0 - e.clientY; if (Math.abs(dy) > 5) mv = 1; if (mv) d.style.maxHeight = Math.max(90, Math.min(H * .88, h0 + dy)) + 'px'; };
  g.onpointerup = e => {
    if (!mv) return; const want = Math.max(90, h0 + y0 - e.clientY) / H;
    if (want < .2) { sheet('peek'); return; }
    sheet(Object.keys(SHEET).reduce((a, b) => (Math.abs(SHEET[b] - want) < Math.abs(SHEET[a] - want) ? b : a)));
  };
  g.onclick = () => { if (mv) { mv = 0; return; } sheet({ peek: 'mid', walk: 'high', low: 'mid', mid: 'high', high: 'peek' }[d.dataset.h] || 'mid'); };
}

/* ---------- 換新版時記住正在看的地方 ---------- */
function keepState() {
  const h = window.claude?.hot; if (!h) return;
  try {
    h.snapshot?.(() => ({ sel: SEL && { kind: SEL.kind, county: SEL.county, town: SEL.town, code: SEL.code, plants: SEL.plants, drink: SEL.drink, fkey: SEL.fkey, shop: SEL.shop, product: SEL.product && { ...SEL.product, go: undefined } }, q: $('find').value }));
    const back = d => { if (d?.q) $('find').value = d.q; if (d?.sel && !SEL) reSel(d.sel)(); };
    if (h.ready) h.ready(back); else back(h.data);
  } catch (e) { /* 沒有這個功能就算了 */ }
}

/* ================= 飲料三種找法：公司、品項、包裝 =================
   瓶裝、桶裝飲料看製造廠；手搖飲在店裡現泡，看買的那家店在哪裡。店家資料在 data/plain.json 的 shop */
const SHOP = () => PT().shop || { list: [], more: [], cup: {} };
const shopOf = k => SHOP().list.find(x => x.k === k);
const shopName = s => `${s.n}${s.i ? ' ' + s.i : ''}`;
const isDrinkSel = () => !!SEL && (SEL.kind === 'fac' || !!SEL.drink || !!SEL.shop);
function shopWater() {   // 手搖飲：這家店用什麼水
  const s = SEL.shop, w = shopOf(s.k)?.w || { k: '?' }, R = SHOP().rule;
  const t = s.k === 'ot' && s.n !== shopOf('ot').n ? String(w.t || '').replace('這家店', s.n) : w.t;
  return { ...w, t, fw: 1, x: R?.[0], xu: R && [R[1], R[2]] };
}
function cupFact() {
  const s = SEL.shop, g = s?.i && shopOf(s.k)?.items?.find(x => x[0] === s.i)?.[1], c = g && SHOP().cup[g];
  return c ? { v: c.v, t: c.t, s: c.s || SHOP().ice, u: c.u, c: c.c } : null;
}
const CATS = [
  { k: 'tea', name: '茶', svg: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z"/><path d="M16 10.500h1.500a2 2 0 0 1 0 5H16M8 3v3M12 3v3"/>' },
  { k: 'milk', name: '奶茶・拿鐵', svg: '<path d="M6 7h12l-1.500 14h-9Z"/><path d="M5 7h14M13 7l1.500-5"/><circle cx="10" cy="17.500" r=".9"/><circle cx="13.500" cy="18" r=".9"/><circle cx="12" cy="15" r=".9"/>' },
  { k: 'fruit', name: '果茶・蔬果汁', svg: '<circle cx="12" cy="13" r="7.500"/><path d="M12 5.500V13M12 13l6.500 3.700M12 13l-6.500 3.700M12 5.500c0-2 1.500-3 3.500-3"/>' },
  { k: 'soda', name: '汽水・氣泡飲', svg: '<path d="M10 3h4v3l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3Z"/><circle cx="11" cy="17" r=".9"/><circle cx="13.300" cy="14" r=".9"/><circle cx="11" cy="11.500" r=".9"/>' },
  { k: 'cafe', name: '咖啡・乳品', svg: '<path d="M7 9l2-4h6l2 4v12H7Z"/><path d="M7 9h10M9 5V3h6v2M7 14h10"/>' },
  { k: 'beer', name: '啤酒', svg: '<path d="M6 8h9v12H6Z"/><path d="M15 11h2.500a1.500 1.500 0 0 1 1.500 1.500v3a1.500 1.500 0 0 1-1.500 1.500H15M9 12v5M12 12v5M6 8c-1-2.500 1-4 2.500-3.500C9.500 2.500 13 3 13 4.500c2-.5 3 1.500 2 3.500"/>' },
  { k: 'water', name: '飲用水・冰塊', svg: '<path d="M12 3c3.500 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-11Z"/>' }
];
const catOf = i => (i.cat ? i.cat : i.fid === 'd-fw' ? 'water' : /奶茶|拿鐵/.test(i.name) ? 'milk' : /汽水|氣泡/.test(i.name) ? 'soda' : /咖啡|乳品/.test(i.name) ? 'cafe' : 'tea');
const cupCat = g => (g === 'tea' || g === 'fruit' ? g : 'milk');
const cupItems = () => SHOP().list.flatMap(s => (s.items || []).map(([n, g]) => ({ s, n, cat: cupCat(g) })));
// 瓶裝、桶裝飲料的公司：產品看品牌，工廠看工廠登記名稱
const COS = [
  { k: 'uni', n: '統一', b: '統一', f: /^統一企業/ }, { k: 'wc', n: '味全', b: '味全', f: /^味全/ }, { k: 'tt', n: '臺灣菸酒', b: '臺灣菸酒', f: /^臺灣菸酒/ },
  { k: 'ty', n: '台鹽', b: '台鹽', f: /^臺鹽/ }, { k: 'kg', n: '可果美', b: '可果美', f: /^臺灣可果美/ }, { k: 'rq', n: '榮泉', b: '榮泉', f: /^榮泉/ },
  { k: 'hm', n: '黑面蔡', b: '黑面蔡' }, { k: 'xx', n: '惜惜', b: '惜惜' }, { k: 'sf', n: '四方鮮乳', b: '四方', f: /^四方乳品/ }, { k: 'fw', n: '鮮喝水', b: '鮮喝水', f: /^鮮喝水/ }
];
const coItems = c => (c.b ? drinkProducts().filter(i => String(i.brand || '').includes(c.b)) : []);
const coFacs = c => (c.f ? allFactories().filter(f => c.f.test(f.name)) : []);
let DTAB = 'co', COK = null, CUPSEL = null;
const prodRow = (i, n) => `<button type="button" data-pi="${n}"><span>${esc(i.name)}<small>${esc([i.brand, i.spec].filter(Boolean).join('・'))}｜${esc(i.fac)}（${esc(REGIONS[i.rg]?.name || '')}）</small>${waterTag(i)}</span></button>`;
const tile = (k, name, sub, on) => `<button type="button" data-co="${esc(k)}" aria-pressed="${!!on}"><b>${esc(name)}</b><small>${esc(sub)}</small></button>`;
function setDTab(k) {
  DTAB = k;
  document.querySelectorAll('[data-dtab]').forEach(b => { const on = b.dataset.dtab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll('[data-dpane]').forEach(p => { p.hidden = p.dataset.dpane !== k; });
  syncMaker();
}
const syncMaker = () => { $('makerBox').hidden = DTAB === 'co' && String(COK || '').startsWith('s:'); };   // 選手搖飲時不用找製造廠
function renderCo() {
  $('coShops').innerHTML = SHOP().list.map(s => tile('s:' + s.k, s.n, s.items ? `${s.items.length} 個品項` : '選地方', COK === 's:' + s.k)).join('');
  $('coBrands').innerHTML = COS.map(c => { const p = coItems(c).length, f = coFacs(c).length; return p || f || !STAGE1_DONE ? tile('b:' + c.k, c.n, !STAGE1_DONE ? '載入中' : p ? `${p} 項產品` : `${f} 間工廠`, COK === 'b:' + c.k) : ''; }).join('');
  document.querySelectorAll('[data-co]').forEach(b => b.onclick = () => pickCo(b.dataset.co, true));
}
function pickCo(key, scroll, name, item) {
  COK = key; renderCo(); syncMaker();
  const shop = key.startsWith('s:'), box = $(shop ? 'shopPanel' : 'brandPanel'); $('shopPanel').innerHTML = ''; $('brandPanel').innerHTML = '';
  if (shop) shopPanel(shopOf(key.slice(2)), name, item); else brandPanel(COS.find(c => c.k === key.slice(2)));
  if (scroll) box.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
}
function brandPanel(c) {
  if (!STAGE1_DONE) { $('brandPanel').innerHTML = `<div class="sub">${esc(c.n)}</div>${SK(c.n + '的產品載入中')}`; LATE.set('co', () => { if (COK === 'b:' + c.k) brandPanel(c); }); return; }
  const P = coItems(c), F = coFacs(c), el = $('brandPanel');
  el.innerHTML = `<div class="sub">${esc(c.n)}</div>` + (P.length ? `<div class="dlist">${P.map(prodRow).join('')}</div>` : '')
    + (F.length > (P.length ? 1 : 0) ? `<p class="fine cosub">${P.length ? '這家公司在地圖上的工廠' : '還沒查到哪些產品在這裡做，先從工廠看'}</p><div class="dlist">${F.map((f, n) => `<button type="button" data-fi="${n}"><span>${esc(f.name.replace(/股份有限公司/, ''))}<small>${esc(f.sub)}</small></span></button>`).join('')}</div>` : '');
  el.querySelectorAll('[data-pi]').forEach(b => b.onclick = () => P[+b.dataset.pi].go());
  el.querySelectorAll('[data-fi]').forEach(b => b.onclick = () => F[+b.dataset.fi].go());
}
function shopPanel(s, name, item) {
  const el = $('shopPanel'), cty = countiesAll();
  CUPSEL = { k: s.k, n: name || s.n, i: item || '' };
  const other = s.k === 'ot', c0 = SEL?.county || $('selCounty').value || '', t0 = SEL?.town || $('selTown').value || '';
  el.innerHTML = `<div class="sub" id="shopTtl"></div><p class="fine">手搖飲在店裡現泡，所以水要看你買的那家店，不看總公司。</p>`
    + (other ? `<p class="fine cosub">哪一家？（可不選）</p><div class="chips" id="shopWho">${SHOP().more.map(n => `<button type="button" data-who="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : '')
    + (s.items ? `<p class="fine cosub">喝哪一杯？（可不選）</p><div class="chips" id="shopCup">${s.items.map(([n]) => `<button type="button" data-cup="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : '')
    + `<p class="fine cosub">在哪裡買的？</p><div class="sels"><select id="shopCounty" aria-label="買飲料的縣市"><option value="">選縣市</option>${cty.map(c => `<option>${esc(c)}</option>`).join('')}</select><select id="shopTown" aria-label="買飲料的鄉鎮市區"></select></div>
      <button type="button" class="shopgo" id="shopGo">看這杯水從哪裡來</button><button type="button" class="linkbtn" id="shopGeo">用我現在的位置</button>
      <p class="fine" id="shopMsg">地圖沒有分店名單，選你買飲料的地方就好。${s.src ? `品項整理自${s.src.map(x => extA(x[1], x[0])).join('、')}，以店裡菜單為準。` : ''}</p>`;
  const sc = $('shopCounty'), st = $('shopTown');
  const fill = () => { st.innerHTML = '<option value="">選鄉鎮市區</option>' + townsOf(sc.value).map(t => `<option>${esc(t)}</option>`).join(''); st.disabled = !sc.value; };
  const sync = () => {
    $('shopTtl').textContent = shopName(CUPSEL); $('shopGo').hidden = !st.value;
    el.querySelectorAll('[data-cup]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cup === CUPSEL.i)));
    el.querySelectorAll('[data-who]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.who === CUPSEL.n)));
  };
  sc.value = cty.includes(c0) ? c0 : ''; fill(); if (sc.value && townsOf(c0).includes(t0)) st.value = t0;
  const go = () => { if (st.value) goShop(CUPSEL, sc.value, st.value); };
  sc.onchange = () => { fill(); sync(); }; st.onchange = () => { sync(); go(); }; $('shopGo').onclick = go; $('shopGeo').onclick = () => locate(CUPSEL);
  el.querySelectorAll('[data-cup]').forEach(b => b.onclick = () => { CUPSEL = { ...CUPSEL, i: CUPSEL.i === b.dataset.cup ? '' : b.dataset.cup }; sync(); });
  el.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { CUPSEL = { ...CUPSEL, n: CUPSEL.n === b.dataset.who ? s.n : b.dataset.who }; sync(); });
  sync();
}
function goShop(shop, c, t) { withPend({ shop: { ...shop } }, () => pickPlace(c, t)); }
function openShop(k, item, name) {   // 從搜尋或品項清單進來
  if (PN !== 'home') showPanel('home');
  jtStop(); setView('drink'); setDTab('co'); pickCo('s:' + k, false, name, item);
  requestAnimationFrame(() => $('shopPanel').scrollIntoView({ block: 'nearest' }));
}
function showCat(k) {
  if (!STAGE1_DONE) LATE.set('cat', () => showCat(k));
  const C = CATS.find(x => x.k === k), P = drinkProducts().filter(i => catOf(i) === k), U = cupItems().filter(x => x.cat === k), el = $('catList');
  $('catGrid').querySelectorAll('[data-cat]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === k)));
  el.innerHTML = `<div class="sub">${esc(C.name)}</div>`
    + (U.length ? `<p class="fine cosub">手搖飲：下一步選你在哪裡買的</p><div class="dlist">${U.map((x, n) => `<button type="button" data-ui="${n}"><span>${esc(x.n)}<small>${esc(x.s.n)}</small></span></button>`).join('')}</div>` : '')
    + (P.length ? `${U.length ? '<p class="fine cosub">瓶裝、盒裝：看製造廠</p>' : ''}<div class="dlist">${P.map(prodRow).join('')}</div>` : '') + (STAGE1_DONE ? '' : SK('瓶裝飲料載入中'));
  el.querySelectorAll('[data-ui]').forEach(b => b.onclick = () => { const x = U[+b.dataset.ui]; openShop(x.s.k, x.n); });
  el.querySelectorAll('[data-pi]').forEach(b => b.onclick = () => P[+b.dataset.pi].go());
}
function buildDrinkTabs() {
  const T = [...document.querySelectorAll('[data-dtab]')];
  T.forEach((b, i) => { b.onclick = () => setDTab(b.dataset.dtab); b.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const n = T[(i + d + T.length) % T.length]; setDTab(n.dataset.dtab); n.focus(); }; });
  const n = {}; drinkProducts().forEach(i => { const k = catOf(i); n[k] = (n[k] || 0) + 1; }); cupItems().forEach(x => { n[x.cat] = (n[x.cat] || 0) + 1; });
  $('catGrid').innerHTML = CATS.map(C => `<button type="button" data-cat="${C.k}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${C.svg}</svg><span>${esc(C.name)}</span><small>${STAGE1_DONE ? `目前收錄 ${n[C.k] || 0} 項` : '載入中'}</small></button>`).join('');
  $('catGrid').querySelectorAll('[data-cat]').forEach(b => b.onclick = () => showCat(b.dataset.cat));
  renderCo(); setDTab(DTAB); renderTops();
}

/* ================= 12-23 刪減：水情、圖層極簡；裁罰改成跟著你的水路看；重點飲料；手機版 ================= */
/* ---------- 水情：一行狀態，加上水庫 ---------- */
function waterIds() {   // 這條水路會用到的水庫；涵蓋主／聯合供水淨水場與所有水庫節點
  if (!PRIMARY) return RES_IDS(REGION).slice(0, 3);
  const ids = [], pids = SEL?.plants?.length ? [PRIMARY, ...SEL.plants.filter(p => p !== PRIMARY)] : [PRIMARY];
  for (const pid of pids) for (const s of D.J.journeys[pid] || []) {
    for (const r of (s.refs || [s.ref]).filter(Boolean)) if (s.k === 'reservoir' || NODE.get(r)?.kind === 'reservoir') ids.push(r);
  }
  if (ids.length) return [...new Set(ids)];
  if (REGION === 'kh') return A.steps.some(s => s.k === 'support') ? ['r-30503'] : [];
  return ['twc3-1', 'twc3-2', 'twc3-3'].includes(PRIMARY) ? ['r-10405', 'r-10401'] : [];
}
const ovStat = w => `<span class="wst"><i style="background:${w.col}"></i>${esc(w.a || '沒有整理通報')}</span>`;
function renderCards() {
  const box = $('resBody'); if (!box) return; const wra = '<a href="https://www.wra.gov.tw/" target="_blank" rel="noopener">今天的狀況看水利署 ↗</a>';
  if (OVER() || (SEL && SEL.sea)) {
    box.innerHTML = `<ul class="wlist">${RG_ORDER().map(rg => { const w = rgWord(rg); return `<li><button type="button" data-ovgo="${rg}"><b>${esc(REGIONS[rg].name)}</b>${ovStat(w)}<em>${esc(w.f || '')}</em></button></li>`; }).join('')}</ul><p class="fine">${wra}</p>`;
    box.querySelectorAll('[data-ovgo]').forEach(b => b.onclick = () => goRegion(b.dataset.ovgo)); return;
  }
  if (!STAGE1_DONE) { box.innerHTML = `<p class="wnow">${ovStat(rgWord(REGION))}<em>${esc(REGIONS[REGION].name)}</em></p>${SK('水庫資料載入中')}<p class="fine">${wra}</p>`; return; }
  const w = rgWord(REGION), resAll = waterIds().filter(id => NODE.has(id) && NODE.get(id).kind === 'reservoir'), ids = resAll.filter(id => resPct(id) != null), day = ids.map(id => RESV.get(id.slice(2))?.observed?.slice(5, 10).replace('-', '/')).filter(Boolean)[0];
  box.innerHTML = `<p class="wnow">${ovStat(w)}<em>${esc(REGIONS[REGION].name)}</em></p>`
    + (ids.length ? ids.map(id => { const p = resPct(id); return `<div class="ovres"><span>${esc(NODE.get(id).name.replace(/（.*?）/g, ''))}</span><span class="bar" aria-hidden="true"><i style="width:${p}%"></i></span><b>${Math.round(p)}%</b></div>`; }).join('') : `<p class="wno">${resAll.length ? `這條水路經過${esc(resAll.map(id => NODE.get(id).name.replace(/（.*?）/g, '')).join('、'))}，但目前查不到即時蓄水率。` : '這條水路不經過水庫。'}</p>`)
    + `<p class="fine">${day ? `蓄水率 ${esc(day)}。` : ''}${wra}</p>`;
}
const renderOverview = renderCards;

/* ---------- 裁罰：只看你的取水口上游，先講多不多、為什麼被罰，名單收起來 ---------- */
const LAW = [[/第7條/, '放流水超過標準', 0], [/第14條/, '沒有許可，或沒照許可排放', 1], [/第18條/, '廢水設施沒照規定操作', 1], [/第20條/, '沒有許可就貯留或稀釋廢水', 1], [/第19條/, '排進下水道的水不符規定', 1], [/第22條/, '沒照規定檢測或申報', 2], [/第21條/, '沒設專責人員', 2]];
const lawOf = s => LAW.find(l => l[0].test(s)) || [0, '其他違規', 3], LAWG = ['放流水超過標準', '沒照許可或規定處理廢水', '沒照規定檢測、申報', '其他'];
/* 新竹用放流口座標，其他縣市用工廠登記的座標。每月更新（scripts/fetch_monthly.py）之後 pen2.official＝1，全台一起算；之前是 2024-02 的舊檔，只有苗栗、臺南、高雄 */
const penY1 = () => (P2().official ? +P2().until.slice(0, 4) : 2023), penDone = ks => ks.some(k => P2().by_intake?.[k] || P2().compared?.includes(k) || (!P2().official && D.flow?.NM?.[k]));
const P2 = () => D.pen2 || { facilities: [], by_intake: {}, stats: {} };
const penKeys = pid => { const rp = realPid(pid), k = D.J.intakes[rp]; return D.flow?.PI?.[rp] || (k ? [k] : []); };
const penName = k => D.flow?.NM?.[k] || intakeName(k);
const penHC = pid => (PEN().by_intake || {})[D.J.intakes[pid]] !== undefined;
const pensOf = pid => {
  if (!pid) return [];
  const ids = penHC(pid) ? PEN().by_intake[D.J.intakes[pid]] : [...new Set(penKeys(pid).flatMap(k => P2().by_intake?.[k] || []))];
  return ids.map(id => PENF.get(id)).filter(Boolean);
};
function renderPens() {
  const box = $('penBox'), pid = PRIMARY, ks = pid ? penKeys(pid) : []; box.hidden = !pid; if (box.hidden) return;
  if (!STAGE2_DONE && ks.length) { $('penBody').innerHTML = SK('裁罰紀錄載入中'); return; }   // 還沒讀到，不能寫成沒有
  if (!ks.length) { $('penBody').innerHTML = (D.J.journeys[pid] || []).some(x => x.k === 'well') ? '<p class="penlead">這座淨水場抽地下水，沒有河的上游可以比對。</p>' : wip('這條水路的污染裁罰'); return; }
  if (!penHC(pid) && !penDone(ks)) { $('penBody').innerHTML = wip('這條水路的污染裁罰'); return; }   // 還沒比對過，不能寫成「沒有裁罰」
  const hc = penHC(pid), R = hc ? PEN() : P2(), nm = ks.map(penName).join('、'), L = pensOf(pid).sort((a, b) => b.n - a.n || String(b.last).localeCompare(a.last)), y0 = +(R.since || '2016').slice(0, 4), y1 = hc ? +String(PEN().updated_at || '2026').slice(0, 4) : penY1();
  const nol = hc ? null : ks.map(k => P2().noloc?.[k]).find(x => x && x[0]), src = hc ? `資料：${extA(R.source.url, '環境部裁處資料')}，到 ${esc(dTxt(PEN().updated_at))}。用放流口的位置判斷是不是在上游。`
    : `資料：${P2().official ? `${extA(R.source.url, '環境部裁處資料')}，到 ${esc(dTxt(P2().until))}。` : `環境部裁處資料的 2024 年 2 月版本，由${extA(R.source.url || '#', '綠色公民行動聯盟')}整理公開，2024 年以後的案件還沒有補。`}用工廠登記的位置判斷，不是放流口；上游範圍是本站用地形推算。${P2().unlocated ? `全台還有 ${P2().unlocated.toLocaleString()} 個場所查不到座標，沒有算進來。` : ''}`;
  const extra = nol ? `<p class="fine">另外有 ${nol[0]} 家（${nol[1]} 次）登記在${ks.includes('kh-gp') ? '屏東里港、高樹、鹽埔、九如和三地門、霧台、瑪家' : '嘉義阿里山、大埔'}，資料裡沒有座標，沒有算進來。</p>` : '';
  if (!L.length) { $('penBody').innerHTML = `<p class="penlead">${hc ? `${y0} 年以來` : `${y0} 到 ${y1} 年`}，${esc(nm)}上游沒有比對到水污染裁罰。</p>${extra}<p class="fine">${src}</p>`; return; }
  const total = L.reduce((a, F) => a + F.n, 0), byLaw = hc ? null : L.reduce((o, F) => { for (const k in F.laws) o[k] = (o[k] || 0) + F.laws[k]; return o; }, {}), its = L.flatMap(F => F.items);
  const cnt = i => (hc ? its.filter(x => lawOf(x.law)[2] === i).length : Object.entries(byLaw).reduce((a, [k, n]) => a + (lawOf(k)[2] === i ? n : 0), 0)), g = LAWG.map((n, i) => [n, cnt(i)]).filter(x => x[1]);
  const by = hc ? Array.from({ length: y1 - y0 + 1 }, (_, i) => its.filter(x => +x.d.slice(0, 4) === y0 + i).length) : null, mx = by && Math.max(...by), top = L.slice(0, 40);
  $('penBody').innerHTML = `<p class="penlead">${esc(nm)}上游有 <b>${L.length} 處</b>被罰過，${hc ? '近十年' : `${y0} 到 ${y1} 年`}共 <b>${total} 次</b>。</p>`
    + (by ? `<div class="penbars" role="img" aria-label="每年被罰的次數：${by.map((n, i) => `${y0 + i} 年 ${n} 次`).join('、')}">${by.map((n, i) => `<span title="${y0 + i} 年 ${n} 次"><em>${n || ''}</em><i style="height:${n ? Math.max(4, Math.round(n / mx * 40)) : 1}px"></i><small>${i === 0 || i === by.length - 1 || (y0 + i) % 5 === 0 ? y0 + i : ''}</small></span>`).join('')}</div>` : '')
    + `<ul class="penwhy">${g.map(([n, c]) => `<li><span>${esc(n)}</span><b>${c} 次</b></li>`).join('')}</ul>
    <p class="fine">包括工廠、牧場、社區和學校的污水。淨水場會再處理，這些紀錄不代表自來水不合格。</p>
    <button type="button" class="mini penmap" id="penMap">在地圖上看這 ${L.length} 處</button>
    <details class="more"><summary>看名單</summary><ul class="penls">${top.map(F => `<li><button type="button" data-pen="${esc(F.id)}"><span>${esc(F.name.replace(/股份有限公司|有限公司/, ''))}${hc ? '' : `<small>${esc(F.town)}</small>`}</span><b>${F.n} 次</b></button></li>`).join('')}</ul>${L.length > top.length ? `<p class="fine">只列次數最多的 ${top.length} 處，其他在地圖上看。</p>` : ''}${extra}<p class="fine">${src}</p></details>`;
  const k0 = ks.find(k => NODE.get(k)) || ks[0];
  $('penMap').onclick = () => showPens(L, k0, false, ks); $('penBody').querySelectorAll('[data-pen]').forEach(b => b.onclick = () => { showPens(L, k0, true); openPen(b.dataset.pen, true); });
}
function showPens(L, k, keep, ks) {
  if (!MAP_READY) return; map.setFilter('pen-pt', ['in', ['get', 'id'], ['literal', L.map(F => F.id)]]); ensureOn('pen'); if (keep) return;
  if (ks) { const ic = ks.map(x => 'ic-' + x).filter(x => D.icatch?.features.some(f => f.properties.id === x)), c = ks.filter(x => x.startsWith('r-')).map(x => 'c-' + x.slice(2)); if (ic.length + c.length) showCatchIds([...ic, ...c]); }
  const n = NODE.get(k), pts = L.filter(F => F.lon != null).map(F => [F.lon, F.lat]); if (n) pts.push([n.lon, n.lat]); if (!pts.length) return;
  const b = bboxOf([{ coordinates: pts }]); if (narrow()) sheet('low'); camBox(b, mapPad(), 12.5, reduceMotion ? 0 : 1300, { pitch: 0, bearing: 0 }); if (n) ripple([n.lon, n.lat]);
}
var USER_FAC = false;   // 自己打開飲料工廠圖層的，回首頁時不要關掉
function hidePens() { if (ON.pen) { ON.pen = false; applyToggles(); } }
function hideAuto() { hidePens(); if (!USER_FAC && ON.fac) { ON.fac = false; applyToggles(); } if (ON.drinks) { ON.drinks = false; applyToggles(); } }
function openPen(id, fly) {
  const F = PENF.get(id); if (!F) return; if (F.p2) return openPen2(F, fly); const L = [...F.items].sort((a, b) => b.d.localeCompare(a.d));
  openInfo('水污染裁罰', F.name, `<p>${esc(F.town)}，廢水放流到${esc(F.river)}。${F.intakes.length ? `在${esc(F.intakes.map(intakeName).join('、'))}上游。` : ''}</p><p>${(PEN().since || '').slice(0, 4)} 年以來被罰 <b>${F.n} 次</b>，共 ${wan(F.total)}。</p>`
    + `<ol class="penlist">${L.slice(0, 3).map(i => `<li><small>${esc(dTxt(i.d))}・${wan(i.y)}</small>${esc(lawOf(i.law)[1])}</li>`).join('')}</ol>${L.length > 3 ? `<p class="fine">另外 ${L.length - 3} 次看環境部資料。</p>` : ''}`
    + `<p class="act">${extA(penUrl(F.id), '環境部的完整紀錄')}</p><p class="fine">日期是違規日。後來有沒有撤銷或減免，以環境部資料為準。</p>`);
  if (fly && F.lon != null) { flyPt([F.lon, F.lat], 13, mapPad(true), reduceMotion ? 0 : 1300, { pitch: 40 }); ripple([F.lon, F.lat]); }
}

/* ---------- 缺水的紀錄：最多三件 ---------- */
function renderEvents() {
  const box = $('evBox'), pid = PRIMARY; box.hidden = !pid; if (!pid) return;
  const rp = realPid(pid), rg = SEL.feats.length ? rgOf(SEL.feats[0].properties) : rgOf(NODE.get(rp)), L = [...cutEvents(rg), ...mixEvents(pid)], first = t => String(t || '').split('。')[0] + '。';
  const n = (PT().ev?.[rp] || []).includes('N8') && (D.stories?.news || []).find(x => x.id === 'N8'); if (n) L.push({ sort: n.date, when: ymTxt(n.date), t: n.title, p: first(n.summary), act: extA(n.url, n.media) });
  L.sort((a, b) => String(b.sort).localeCompare(String(a.sort))); box.hidden = !L.length;
  $('evBody').innerHTML = `<ol class="evs">${L.slice(0, 3).map(e => `<li><small>${esc(e.when)}</small><b>${esc(e.t)}</b><p>${esc(e.p)}</p>${e.act ? `<div class="evact">${e.act}</div>` : ''}</li>`).join('')}</ol>`;
}

/* ---------- 重點飲料：入口最上面的卡片，加上地圖上的標籤 ---------- */
const MILK = { v: '鮮乳不加水', t: '鮮乳只用生乳做。這條水路的水，用在工廠清洗和冷卻', s: '鮮乳的定義看國家標準 CNS 3056；用水去向是本站推定', c: '推定' };
const topGo = x => () => { if (x.shop) { setDTab('co'); pickCo('s:50', true); return; } if (!STAGE1_DONE) return waitFor({ title: x.i, ll: x.p, drink: 1, run: topGo(x) }); drinkProducts().find(i => i.name === x.i)?.go(); };
function renderTops() {
  const L = (PT().top || []).filter(x => x.shop || !STAGE1_DONE || drinkProducts().some(i => i.name === x.i));
  $('topPicks').innerHTML = L.map((x, n) => `<button type="button" data-top="${n}"><b>${esc(x.s)}</b><em>${esc(x.w)}</em><small>${esc(x.y)}</small></button>`).join('');
  $('topSrc').innerHTML = `出處：${(PT().top || []).filter(x => x.u).map(x => extA(x.u[1], x.u[0])).join('、')}`;
  $('topPicks').querySelectorAll('[data-top]').forEach(b => b.onclick = topGo(L[+b.dataset.top]));
}
var PINS = [];
function buildPins() {
  PINS.forEach(e => e.remove()); PINS = [];
  for (const x of PT().top || []) { if (!x.p) continue; const el = document.createElement('button'); el.type = 'button'; el.className = 'dpin' + (x.a === 'right' ? ' rt' : ''); el.innerHTML = `<i></i><span>${esc(x.s)}</span>`; el.setAttribute('aria-label', `${x.i}，${x.f}，水來自${x.w}`); el.onclick = e => { e.stopPropagation(); topGo(x)(); };
    new maplibregl.Marker({ element: el, anchor: x.a === 'right' ? 'right' : 'left', offset: [x.a === 'right' ? 7 : -7, 0] }).setLngLat(x.p).addTo(map); PINS.push(el); }
}

/* ---------- 台鹽：海水做的水 ---------- */
const SEA = { lon: 120.6905, lat: 24.561 }, SEA_PATH = [[120.6905, 24.561], [120.7052, 24.556], [120.7194, 24.5513]];
function seaSummary(P) {
  const fw = PT().fw['f-ml-21'], u = 'https://www.taiyen.tw/products/133-20221031001221';
  $('sumTag').innerHTML = confTag('公司公開'); $('sumH').textContent = `${P ? prodName(P) : '台鹽通霄廠的包裝水'}來自台灣海峽`;
  $('sumP').textContent = '水管伸到外海抽海水，送回通霄精鹽廠做成淡水。不經過河、水庫，也不經過自來水的淨水場。';
  $('sumFacts').innerHTML = [{ ...fw, fw: 1 }, { v: '約 1.6 公里', t: '海水管伸出海岸的長度，在海面下 12 公尺取水', s: '台鹽官方商店', u, c: '公司公開' }, { v: '每天 5.4 萬噸', t: '引進廠裡的海水，製鹽和做水一起用', s: 'VERSE 走訪通霄精鹽廠', u: fw.u, c: '公司公開' }].map(factHTML).join('');
  const mb = $('facMore'); mb.hidden = true; const n = $('sumNote'); n.hidden = false; n.textContent = '地圖上的海水管是示意，實際位置沒有公開。';
}
function seaLine() {
  if (!SEL?.sea) return; if (!MAP_READY) { setTimeout(seaLine, 500); return; }
  setTimeout(() => {
    if (!SEL?.sea) return; const f = { type: 'Feature', properties: { plant: 'sea', kind: 'conduit', name: '海水管（示意）' }, geometry: { type: 'LineString', coordinates: SEA_PATH } };
    A.hl = [f]; map.getSource('hl').setData(FC([f])); A.flows = flowsOf([f]); A.pipeOn = true; map.setFilter('hl-pipe', ['!=', ['get', 'kind'], 'river']); ripple([SEA.lon, SEA.lat]);
  }, reduceMotion ? 60 : 2100);
}

/* ---------- 手機：地圖滿版，一張面板，一站一張卡 ---------- */
let WALK = false;
function syncWalk() {
  const on = narrow() && PVIEW === 'result' && !!SEL && PN === 'home' && (FOCUS != null || TOUR.on); document.body.classList.toggle('walk', on);
  if (on === WALK) return; WALK = on; if (!narrow()) return; sheet(on ? 'walk' : PVIEW === 'start' ? 'low' : 'mid'); $('pn-home').scrollTop = 0;
}
function renderStat() {   // 資料到齊後會再算一次
  const known = RG_ORDER().filter(rg => rgWord(rg).a), bad = known.filter(rg => rgWord(rg).a !== '沒有限水'), sr = $('statRow'); sr.hidden = !known.length; if (!known.length) return;
  sr.innerHTML = `<i style="background:${bad.length ? rgWord(bad[0]).col : rgWord(known[0]).col}"></i><span>${bad.length ? esc(bad.map(rg => `${REGIONS[rg].name}${rgWord(rg).a}`).join('、')) : `有資料的 ${known.length} 個地方都沒有限水`}</span><em>看水情</em>`; sr.onclick = () => showPanel('water');
}
function buildPhone() {
  const menu = on => { document.body.classList.toggle('menu', on); $('menuBtn').setAttribute('aria-expanded', String(on)); };
  $('menuBtn').onclick = e => { e.stopPropagation(); menu(!document.body.classList.contains('menu')); };
  document.addEventListener('click', () => menu(false)); document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  $('menuLegend').onclick = () => $('legendBtn').click();
  $('brandBtn').onclick = () => { if (!$('info').hidden) closeInfo(); if (PN !== 'home') showPanel('home'); if (PVIEW !== 'start') { if (SEL) { LAST = { name: selName(SEL), go: reSel(SEL) }; clearSel(); } setView('start'); } resetPad(); twView(reduceMotion ? 0 : 1200); };
  $('walkBtn').onclick = () => goStep(0, 'tap');
  renderStat();
  let x0 = null, y0 = 0; const js = $('jSteps');
  js.addEventListener('touchstart', e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  js.addEventListener('touchend', e => { if (x0 == null || !WALK || FOCUS == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null; if (Math.abs(dx) < 48 || Math.abs(dy) > 60) return; const k = FOCUS + (dx < 0 ? 1 : -1); if (k >= 0 && k < A.steps.length) goStep(k, 'tap'); }, { passive: true });
}


/* ================= 12-25：全台 22 縣市 =================
   新增的 16 區由 skill/tea-water-map-county 的 build.py 產生：tw/r/<rg>.json 一開站載；tw/r/<rg>_d.json（村里界、支流、道路、樹）點進那一區才載 */
const DET = {}, OLD_RG = ['hc', 'ml', 'tn', 'kh'];
function expandRg(R) {   // 精簡格式 → 和舊四區一樣的圖徵
  if (!R?.vx) return;
  const rg = R.region; R.vill = FC(); R.code0 = {};
  for (const [c, t, conf, note, plants, vs, code] of R.vx) for (const [k, v, lon, lat] of vs) R.vill.features.push({ type: 'Feature', properties: { c, t, v, code: code + k, plants, conf, note, lon, lat, rg }, geometry: { type: 'Point', coordinates: [lon, lat] } });   // 村里界還沒載：先用中心點頂著
  for (const f of R.towns.features) f.properties.rg = rg;
  RG_COL[rg] = R.col; RG_DOT[rg] = R.dot; RG_DRINK[rg] = R.line; DEMO[rg] = R.demo;
  if (D.plain) Object.assign(D.plain.src ||= {}, R.src);
  (D.icatch ||= FC()).features.push(...(R.icatch?.features || []));
}
const hasPoly = f => !!f.geometry && f.geometry.type !== 'Point', villFC = () => FC(D.vill.features.filter(hasPoly));
const unenc = a => { let x = a[0], y = a[1]; const co = [[x / 1e5, y / 1e5]]; for (let i = 2; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; co.push([x / 1e5, y / 1e5]); } return co; };
function topoGeoms(t) {   // TopoJSON 解碼（村里界）
  const { scale: k, translate: b } = t.transform || { scale: [1, 1], translate: [0, 0] };
  const arcs = t.arcs.map(a => { let x = 0, y = 0; return a.map(p => { x += p[0]; y += p[1]; return [+(x * k[0] + b[0]).toFixed(5), +(y * k[1] + b[1]).toFixed(5)]; }); });
  const ring = ids => { const o = []; for (const i of ids) { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; o.push(...(o.length ? a.slice(1) : a)); } return o; };
  const m = new Map(); for (const g of t.objects.x.geometries) if (g.type) m.set(g.properties.i, g.type === 'Polygon' ? { type: 'Polygon', coordinates: g.arcs.map(ring) } : { type: 'MultiPolygon', coordinates: g.arcs.map(p => p.map(ring)) });
  return m;
}
const BV = { trees: [], rivers: null, t: 0 };
function pushBase() {   // 幾個地區連著載時只重畫一次
  clearTimeout(BV.t); BV.t = setTimeout(() => { if (!MAP_READY) return; map.getSource('rivers').setData(D.rivers); map.getSource('trees').setData(FC(BV.trees)); map.getSource('vill').setData(villFC()); }, 60);
}
const treeF = (x, y, k, z, s) => ({ type: 'Feature', properties: { k, z: z / 10, s: s / 100 }, geometry: { type: 'Point', coordinates: [x / 1e5, y / 1e5] } });
function loadDetail(rg) {
  if (OLD_RG.includes(rg)) {
    return DET.old ||= (async () => {
      if (!STAGE1_DONE) await loadStage1();   // 主要資料先走，街道和小溪後面再載，不搶網路
      const get = async u => { try { const r = await fetch(u); return r.ok ? r.json() : null; } catch (e) { return null; } };
      // 略過未顯示的 tw/trees.json（省下 1.22MB 下載與解析）
      const [st] = await Promise.all([get('tw/streams.geojson'), ...OLD_RG.map(loadRoads)]);
      if (st) D.rivers.features.push(...st.features); pushBase();
    })();
  }
  return DET[rg] ||= (async () => {
    if (!STAGE1_DONE) await loadStage1(); if (!D[rg]?.vill) return;
    let j; try { const r = await fetch(`tw/r/${rg}_d.json`); if (!r.ok) throw new Error(r.status); j = await r.json(); } catch (e) { DET[rg] = null; return; }
    if (j.v) { const g = topoGeoms(j.v); for (const f of D[rg].vill.features) f.geometry = g.get(f.properties.code) || f.geometry; }
    D.rivers.features.push(...(j.r2 || []).map(([n, a]) => ({ type: 'Feature', properties: { name: n, rank: 2, rg }, geometry: { type: 'LineString', coordinates: unenc(a) } })), ...(j.r3 || []).map(a => ({ type: 'Feature', properties: { name: '', rank: 3, rg }, geometry: { type: 'LineString', coordinates: unenc(a) } })));
    pushBase();
    if (SEL && MAP_READY && SEL.feats.some(f => rgOf(f.properties) === rg)) paintPlace();
    return j;
  })();
}
function paintPlace() {   // 村里界晚到：把「你選的地方」補畫上去
  if (SEL.kind === 'plant') return;
  const fs = map.getSource('supply')._data?.features, by = new Map(SEL.feats.map(f => [f.properties.code, f]));
  map.getSource('supply').setData(FC(SEL.feats.filter(hasPoly).map(f => ({ type: 'Feature', properties: { pidx: 0, d: 0, multi: 1, home: 1 }, geometry: f.geometry }))));
  if (SEL.kind === 'vill') map.getSource('homering').setData(FC([...by.values()].filter(hasPoly).map(f => ({ type: 'Feature', properties: {}, geometry: f.geometry }))));
}
/* 圖磚：z6–9 一張一檔；z10、z11 五張打包成一檔。清單裡沒有的（海上）直接當空的，不發請求 */
const TILES = { has: null, pk: new Map() };
function initTiles() {
  const T = D.tiles || { low: [], pack: [], dem: [] }; TILES.has = { b: new Set(T.low), p: new Set(T.pack), d: new Set(T.dem) }; const v = '?v=' + (D.tb?.version || 1);
  const yieldNet = async () => { while (WANT && !STAGE1_DONE) await sleep(120); };   // 有人在等結果：底圖讓資料先走，地圖先用已經有的粗底圖
  const bin = async u => { await yieldNet(); const r = await fetch(u); if (!r.ok) throw new Error('tile ' + r.status); return r.arrayBuffer(); };
  const pack = k => { let p = TILES.pk.get(k); if (!p) { p = yieldNet().then(() => fetch(`tw/base/p/${k}.json${v}`)).then(r => { if (!r.ok) throw new Error('tile ' + r.status); return r.json(); }).then(j => new Map(Object.entries(j).map(([id, s]) => [id, Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer]))); p.catch(() => TILES.pk.delete(k)); TILES.pk.set(k, p); if (TILES.pk.size > 40) TILES.pk.delete(TILES.pk.keys().next().value); } return p; };
  maplibregl.addProtocol('twt', async q => {
    const [, kind, z, x, y] = /^twt:\/\/(\w)\/(\d+)\/(\d+)\/(\d+)/.exec(q.url), id = `${z}/${x}/${y}`, none = () => { const e = new Error('no tile'); e.status = 404; throw e; };
    if (kind === 'd') return TILES.has.d.has(id) ? { data: await bin(`tw/dem/${id}.png${v}`) } : none();
    if (+z < 10) return TILES.has.b.has(id) ? { data: await bin(`tw/base/${id}.jpg${v}`) } : none();
    const k = +z === 10 ? `${x}_${y}` : `${x >> 1}_${y >> 1}`; if (!TILES.has.p.has(k)) none();
    const t = (await pack(k)).get(id); if (!t) none(); return { data: t.slice(0) };
  });
}
/* 路網：用淨水場和目的地所在的地區（可能跨縣市） */
const CTY_RG = new Map();
function rgOfPt(p) {
  const k = p[0].toFixed(3) + p[1].toFixed(3); if (CTY_RG.has(k)) return CTY_RG.get(k);
  const c = D.counties.features.find(f => inGeom(p, f.geometry)), rg = c ? countyRg(c.properties.name) : null; CTY_RG.set(k, rg); return rg;
}
const roadsOf = rg => OLD_RG.includes(rg) ? loadRoads(rg) : (ROADS[rg] ||= loadDetail(rg).then(j => {
  const L = (j?.roads || []).map(a => ({ r: a[0], co: unenc(a.slice(1)) })); addRoads(L); return L;
}));

/* ================= 12-25 下午：找準位置 =================
   合併成一筆的小淨水場、水井，每一處都用台水公開的官方座標標成小圓點；選了淨水場，屬於它的點會變大、出現名字 */
function addSubs(R) {
  if (!R?.subs) return; const F = (D.subs ||= FC()).features;
  for (const [n, lon, lat, raw, pid] of R.subs) F.push({ type: 'Feature', properties: { id: F.length, n, raw, pid, k: /井/.test(n + raw) && !/溪|水庫|海水/.test(raw) ? 'well' : 'plant', rg: R.region }, geometry: { type: 'Point', coordinates: [lon, lat] } });
}
const subsOf = pid => (D.subs?.features || []).filter(f => f.properties.pid === pid);
function supplyPt(pid) {   // 合併場：用離你最近的那一座當起點，不用代表點
  const n = NODE.get(pid); if (!n) return null; const L = subsOf(pid), c = SEL && SEL.kind !== 'plant' && SEL.feats?.length ? destPt(pid) : null; if (!L.length || !c) return [n.lon, n.lat, ''];
  let b = null; for (const f of L) { const d = distM(f.geometry.coordinates, c); if (!b || d < b.d) b = { d, f }; } return b.d < distM([n.lon, n.lat], c) ? [...b.f.geometry.coordinates, b.f.properties.n] : [n.lon, n.lat, ''];
}
function paintSubs() {
  if (!MAP_READY || !map.getLayer('subs-on')) return; const on = PRIMARY && SEL ? PRIMARY : ''; map.setFilter('subs-on', ['==', ['get', 'pid'], on]); map.setFilter('subs-lbl', ['==', ['get', 'pid'], on]);
}
function openSub(i) {
  const f = D.subs.features[i]; if (!f) return; const p = f.properties, n = NODE.get(p.pid);
  openInfo(p.k === 'well' ? '水井' : '小淨水場', p.n, dl([['水從哪裡來', esc(p.raw || '官方沒有寫')], ['位置', '台水公開的官方座標']]) + (n ? `<p>這裡和附近幾處一起，在地圖上合併成「${esc(n.name)}」。</p><p class="act"><button class="btn sm" type="button" data-plant="${esc(p.pid)}">看它供水到哪裡</button></p>` : '') + `<p class="fine">資料：${extA('https://data.gov.tw/dataset/36602', '台水 供水轄區資訊')}</p>`);
}
// 分層 3D 地圖：帶著現在看的縣市、鄉鎮和淨水場過去
function layerHref() { const t = SEL?.town || '', p = SEL && PRIMARY || ''; return 'layers/index.html?rg=' + REGION + (t ? '&town=' + encodeURIComponent(t) : '') + (p ? '&plant=' + encodeURIComponent(p) : ''); }
for (const ev of ['pointerdown', 'focusin', 'click']) document.addEventListener(ev, e => { const a = e.target.closest?.('a[href^="layers/"]'); if (a) a.setAttribute('href', layerHref()); }, true);

/* ================= 12-24：水實際走的路、四區同一套地表、園區的水 ================= */
/* ---------- 併進新的水路、取水口、集水範圍、工廠座標 ---------- */
function mergeFlow() {
  const W = D.water2, Fl = D.flow;
  if (W) for (const k of ['riverA', 'resw', 'catch']) (D[k] ||= FC()).features.push(...(W[k] || []));
  if (D.pen2) (D.pen ||= FC()).features.push(...D.pen2.facilities.map(F => ({ type: 'Feature', properties: { id: F.id, name: F.name, n: F.n, up: 1, rg: 'x' }, geometry: { type: 'Point', coordinates: [F.lon, F.lat] } })));
  if (!Fl) return;
  const rm = new Set(Fl.rm); D.paths.features = D.paths.features.filter(f => !rm.has(f.properties.plant)); D.paths.features.push(...Fl.paths);
  Object.assign(D.J.journeys, Fl.J); D.nodes.features.push(...Fl.nodes);
  for (const [pid, ks] of Object.entries(Fl.PI)) if (!D.J.intakes[pid]) { const k = ks.find(x => !x.startsWith('r-')); if (k) D.J.intakes[pid] = k; }
  for (const [k, v] of Object.entries(Fl.from)) if (D.plain?.src?.[k]) D.plain.src[k].from = v;
  for (const k of ['ml-liyutan', 'ml-houlong', 'ml-miao3', 'ml-miao4']) if (D.plain?.riverKm) delete D.plain.riverKm[k];   // 改用地圖上從源頭量到取水處的長度
  (D.icatch ||= FC()).features.push(...Fl.icatch);
  for (const f of D.support?.features || []) { const x = Fl.support[f.properties.id]; if (!x) continue; f.geometry = { type: 'LineString', coordinates: x.co }; f.properties.route = x.txt; f.properties.km = x.km; }
  for (const f of D.facAll?.features || []) { const x = Fl.fac[f.properties.id]; if (!x) continue; f.geometry = { type: 'Point', coordinates: [x[0], x[1]] }; f.properties.loc = x[2] === 1 ? '環境部列管事業的座標' : '同一條路的鄰近門牌（推定）'; f.properties.locOk = 1; }
}
/* ---------- 沿道路找路：管線多半埋在路面下，用主要道路的最短路推定 ---------- */
const ROADS = {}, NETS = {};
const loadRoads = rg => (ROADS[rg] ||= fetch(`tw/roads_${rg}.json`).then(r => (r.ok ? r.json() : null)).then(j => {
  const L = (j?.d || []).map(a => { let x = a[1], y = a[2]; const co = [[x / 1e5, y / 1e5]]; for (let i = 3; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; co.push([x / 1e5, y / 1e5]); } return { r: a[0], co }; });
  addRoads(L);
  return L;
}).catch(() => []));
function addRoads(L) {
  loadRoads.all = [...(loadRoads.all || []), ...L];
  clearTimeout(loadRoads.t); loadRoads.t = setTimeout(() => { if (!MAP_READY) return; const by = {}; for (const e of loadRoads.all) (by[e.r] ||= []).push(e.co); map.getSource('roads').setData(FC(Object.entries(by).map(([r, c]) => ({ type: 'Feature', properties: { r: +r }, geometry: { type: 'MultiLineString', coordinates: c } })))); }, 60);
}
const kmLen = c => { let s = 0; for (let i = 1; i < c.length; i++) s += distM(c[i - 1], c[i]); return s; };
function netOf(z) {   // z：地區代號用 + 連起來（跨縣市的管線要兩邊的路）
  const N = (NETS[z] ||= {}); if (N.g || N.p) return N;
  N.p = Promise.all(z.split('+').map(roadsOf)).then(A => {
    const key = p => Math.round(p[0] * 1e5) + ',' + Math.round(p[1] * 1e5), adj = new Map(), E = [], seen = new Set(), W = { 1: 3, 2: .9, 3: 1, 4: 1.12 };
    for (const e of A.flat()) {
      const a = key(e.co[0]), b = key(e.co[e.co.length - 1]), id = a + b + e.co.length; if (seen.has(id)) continue; seen.add(id);
      const i = E.length, w = kmLen(e.co) * (W[e.r] || 1.2); E.push({ ...e, a, b, w }); (adj.get(a) || adj.set(a, []).get(a)).push([b, i]); (adj.get(b) || adj.set(b, []).get(b)).push([a, i]);
    }
    N.E = E; N.adj = adj; N.g = 1;
  });
  return N;
}
function roadPath(p, q, later) {
  const z = [...new Set([rgOfPt(p), rgOfPt(q)])].filter(Boolean).sort().join('+') || REGION, N = netOf(z); if (!N.g) { N.p.then(later); return null; }
  const near = pt => { let best = null; for (let i = 0; i < N.E.length; i++) { const c = N.E[i].co; if (Math.abs(c[0][0] - pt[0]) + Math.abs(c[0][1] - pt[1]) > .12) continue; for (let j = 0; j < c.length; j++) { const d = (c[j][0] - pt[0]) ** 2 * .84 + (c[j][1] - pt[1]) ** 2; if (!best || d < best.d) best = { d, i, j }; } } return best; };
  const s = near(p), t = near(q); if (!s || !t) return null;
  const cut = (e, j, end) => (end ? e.co.slice(j) : e.co.slice(0, j + 1).reverse()), Es = N.E[s.i], Et = N.E[t.i];
  if (s.i === t.i) { const m = Es.co.slice(Math.min(s.j, t.j), Math.max(s.j, t.j) + 1); return [p, ...(s.j <= t.j ? m : m.reverse()), q]; }
  const dist = new Map(), prev = new Map(), H5 = [], up = (k, d) => { H5.push([d, k]); let i = H5.length - 1; while (i) { const u = (i - 1) >> 1; if (H5[u][0] <= H5[i][0]) break; [H5[u], H5[i]] = [H5[i], H5[u]]; i = u; } };
  const pop = () => { const o = H5[0], l = H5.pop(); if (H5.length) { H5[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < H5.length && H5[a][0] < H5[m][0]) m = a; if (b < H5.length && H5[b][0] < H5[m][0]) m = b; if (m === i) break; [H5[m], H5[i]] = [H5[i], H5[m]]; i = m; } } return o; };
  for (const [k, end] of [[Es.a, 0], [Es.b, 1]]) { const d = kmLen(cut(Es, s.j, end)); if (d < (dist.get(k) ?? 1e12)) { dist.set(k, d); prev.set(k, end); up(k, d); } }
  const goal = new Map([[Et.a, kmLen(cut(Et, t.j, 0))], [Et.b, kmLen(cut(Et, t.j, 1))]]); let best = null; const done = new Set();
  while (H5.length) {
    const [d, k] = pop(); if (done.has(k)) continue; done.add(k); if (best && d >= best.d) break;
    if (goal.has(k) && (!best || d + goal.get(k) < best.d)) best = { d: d + goal.get(k), k };
    for (const [n, i] of N.adj.get(k) || []) { const e = d + N.E[i].w; if (e < (dist.get(n) ?? 1e12)) { dist.set(n, e); prev.set(n, [k, i]); up(n, e); } }
  }
  if (!best) return null;
  const segs = []; let k = best.k; while (Array.isArray(prev.get(k))) { const [u, i] = prev.get(k), e = N.E[i]; segs.push(e.a === u ? e.co : [...e.co].reverse()); k = u; }
  const out = [p, ...cut(Es, s.j, prev.get(k)), ...segs.reverse().flat(), ...cut(Et, t.j, best.k === Et.a && Et.a !== Et.b ? 0 : best.k === Et.b ? 1 : 0).reverse(), q];
  const L = out.filter((c, i) => !i || c[0] !== out[i - 1][0] || c[1] !== out[i - 1][1]); return kmLen(L) > Math.max(4000, distM(p, q) * 3.2) ? null : L;
}
function destPt(pid) {   // 工廠用工廠自己的位置，其他用你選的村里或鄉鎮中心
  const id = CHAIN.get(pid)?.fac || (String(SEL?.fkey || '').startsWith('f-') ? SEL.fkey : null), f = id && D.facAll?.features.find(x => x.properties.id === id);
  if (f && f.properties.locOk) return f.geometry.coordinates;
  const d = String(SEL?.fkey || '').startsWith('d-') && D.drinks?.features.find(x => x.properties.id === SEL.fkey); return d ? d.geometry.coordinates : selCenter();
}
const roadWait = pid => {   // 路網還在載：這段距離先不寫數字，免得寫了又改
  const n = NODE.get(pid); if (!n || !SEL || SEL.kind === 'plant' || !SEL.feats.length) return false;
  const c = destPt(pid), a = supplyPt(pid).slice(0, 2); if (distM(a, c) < 300) return false;
  return !netOf([...new Set([rgOfPt(a), rgOfPt(c)])].filter(Boolean).sort().join('+') || REGION).g;
};
function refreshDeliver(pid) {   // 路網讀好了：把直線換成沿道路的線
  if (!SEL || PRIMARY !== pid) return; const old = A.deliver, nw = deliverLine(pid); if (!nw?.properties.est || !MAP_READY) { renderSummary(); return; }
  A.deliver = nw; A.hl = A.hl.map(f => (f === old || (f.properties.kind === 'deliver' && f.properties.plant === pid) ? nw : f)); map.getSource('hl').setData(FC(A.hl)); A.flows = flowsOf(A.hl); renderSummary();
}
function openPen2(F, fly) {
  const ks = F.intakes.filter(k => D.flow?.NM?.[k]);
  openInfo('水污染裁罰', F.name, `<p>${esc(F.c.replace('臺', '台') + F.town)}。${ks.length ? `在${esc([...new Set(ks.map(penName))].slice(0, 3).join('、'))}上游。` : ''}</p><p>2016 到 ${penY1()} 年被罰 <b>${F.n} 次</b>，共 ${wan(F.total)}。</p>`
    + `<ol class="penlist">${F.items.slice(0, 3).map(i => `<li><small>${esc(dTxt(i.d))}・${wan(i.y)}</small>${esc(lawOf(i.law)[1])}</li>`).join('')}</ol>${F.n > 3 ? `<p class="fine">另外 ${F.n - 3} 次看環境部資料。</p>` : ''}`
    + `<p class="act">${extA(penUrl(F.id), '環境部的完整紀錄')}</p><p class="fine">資料到 ${P2().official ? esc(dTxt(P2().until)) : '2024 年 2 月'}，之後的案件請看環境部。地圖上的點是${F.loc === 'ems' ? '工廠登記的座標' : F.loc === 'addr' ? '同一條路的鄰近門牌（推定）' : '村里中心（概略）'}。後來有沒有撤銷或減免，以環境部資料為準。</p>`);
  if (fly && F.lon != null) { flyPt([F.lon, F.lat], 13, mapPad(true), reduceMotion ? 0 : 1300, { pitch: 40 }); ripple([F.lon, F.lat]); }
}
/* ---------- 園區的水：淨水場 → 園區 → 廠內循環 → 污水廠 → 河或再生水 ---------- */
const PKS = { on: null, flows: [], marks: [], busy: false }, PK_C = { raw: '#467a73', tap: '#0f5c78', waste: '#875e2b', out: '#875e2b', reuse: '#2b7a68', plan: '#6e9c8f' };
const PK_N = { raw: '原水', tap: '自來水', waste: '用過的水', out: '處理後放流', reuse: '再生水', plan: '還沒完工' }, PK_RO = { plant: '淨水場', park: '園區', ww: '污水廠', rw: '再生水廠', weir: '取水站', res: '水庫' };
function buildParks() {   // 「園區的水」這個入口裡的清單，依地方分組
  const box = $('pkList'); if (!box) return; if (!D.pk) { box.innerHTML = '<p class="fine">園區資料沒有載到，請重新整理。</p>'; return; }
  box.innerHTML = ['hc', 'ml', 'tn', 'kh'].map(rg => [rg, D.pk.filter(p => p.rg === rg)]).filter(x => x[1].length).map(([rg, L]) => `<div class="sub">${esc(REGIONS[rg]?.name || '')}</div><div class="pkls">${L.map(p => `<button type="button" data-pk="${p.id}"><span><b>${esc(p.name)}</b><small>${esc(/^每天/.test(p.use) ? '用水' + p.use : p.use)}</small></span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('')}</div>`).join('');
  box.querySelectorAll('[data-pk]').forEach(b => { b.onclick = () => openPk(b.dataset.pk); }); pkNow();
}
function pkNow() { document.querySelectorAll('#pkList [data-pk]').forEach(b => { if (PKS.on?.id === b.dataset.pk) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); }
const srcA = a => (a || []).filter(Boolean).map(x => extA(x[1], x[0])).join('、');
function loopSVG(P) {   // 廠內怎麼循環：示意圖，不是某一家廠的管線圖
  const R = P.rec || {}, st = P.id === 'pk-linhai', a = st ? ['水處理', '冷卻、清洗', '沉澱、過濾', '其他用途'] : ['純水設備', '洗晶圓等製程', '回收設備', '冷卻塔、洗滌塔'];
  const bx = (x, y, t, c) => `<g><rect x="${x}" y="${y}" width="112" height="34" rx="9" fill="${c}" stroke="#51465a" stroke-width="1"/><text x="${x + 56}" y="${y + 21.500}" text-anchor="middle">${t}</text></g>`;
  return `<svg class="pkloop" viewBox="0 0 300 214" role="img" aria-label="自來水進廠後，經過${a.join('、')}，回收後再用，剩下的排到污水處理廠">
    <defs><marker id="pkA" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="3.600" markerHeight="3.600" orient="auto"><path d="M0 0 8 4 0 8Z" fill="#51465a"/></marker></defs><g fill="none" stroke-width="3.200" ><path class="f t" d="M70 4v17" marker-end="url(#pkA)"/><path class="f t" d="M126 43h42" marker-end="url(#pkA)"/><path class="f u" d="M230 60v27" marker-end="url(#pkA)"/><path class="f u" d="M174 109h-42" marker-end="url(#pkA)"/><path class="f u" d="M56 92V65" marker-end="url(#pkA)"/><path class="f u" d="M84 126v21" marker-end="url(#pkA)"/><path class="f w" d="M126 169h42" marker-end="url(#pkA)"/><path class="f w" d="M252 126v21" marker-end="url(#pkA)"/></g>
    ${bx(14, 26, a[0], '#d9ecf7')}${bx(174, 26, a[1], '#fff3d9')}${bx(174, 92, a[2], '#e8dff5')}${bx(14, 92, '回收水', '#e8dff5')}${bx(14, 152, a[3], '#e3f0e4')}${bx(174, 152, '廢水處理', '#eadfd3')}
    <text x="80" y="17" class="l">自來水、再生水</text><text x="230" y="205" text-anchor="middle" class="l">送到園區污水廠</text><text x="149" y="101" text-anchor="middle" class="l">回收</text></svg>
    ${R.a ? `<p class="pknum"><b>${st ? '' : '超過 '}${R.a}%</b>${st ? '用水循環率' : `製程用水要回收${R.b ? `，全廠超過 ${R.b}%` : ''}`}</p>` : ''}${R.t ? `<p>${esc(R.t)}</p>` : ''}<p class="fine">這張是一般流程的示意圖，各廠的管線沒有公開。${R.src ? srcA([R.src]) : ''}</p>`;
}
function openPk(id) {
  const P = D.pk.find(x => x.id === id); if (!P) return; if (SEL) clearSel(); pkClose(); PKS.busy = true;
  const KM = f => `${f.km} 公里${f.off ? `（官方 ${f.off}）` : ''}`, E5 = { spec: '官方說明的路線', road: '沿道路推定', dem: '沿河道' };
  openInfo('園區的水', P.name, `<p class="pkuse"><b>${esc(P.use)}</b><small>${esc(P.useSrc[0])}　${srcA([P.useSrc[1]])}</small></p>
    <ul class="pkkey">${[...new Set(P.paths.map(f => (f.k === 'out' ? 'waste' : f.k)))].map(k => `<li><i style="background:${PK_C[k]}"${k === 'plan' ? ' class="dash"' : ''}></i>${PK_N[k]}</li>`).join('')}</ul>
    <ol class="pksteps">${P.steps.map((s, i) => `<li><button type="button" data-ps="${i}"${s.p.length ? '' : ' disabled'}><b>${esc(s.t)}</b>${s.p.length ? '<span>看地圖</span>' : ''}</button>${s.loop ? loopSVG(P) : `<p>${esc(s.x)}</p>`}${s.p.length ? `<ul class="pkln">${s.p.map(j => P.paths[j]).map(f => `<li><i style="background:${PK_C[f.k]}"></i>${esc(f.n)}<small>${KM(f)}・${esc(f.say || E5[f.est] || '')}</small></li>`).join('')}</ul>` : ''}${s.src?.length ? `<p class="fine">${srcA(s.src)}</p>` : ''}</li>`).join('')}</ol>
    <p class="fine">管線實際埋在哪裡，多半沒有公開。標「沿道路推定」的線，是用主要道路算出來的可能走法。</p>`);
  PKS.busy = false; PKS.on = P; pkNow(); $('info').classList.add('pk'); $('iBody').scrollTop = 0;
  $('iBody').querySelectorAll('[data-ps]').forEach(b => { b.onclick = () => pkStep(+b.dataset.ps); });
  const go = () => { if (PKS.on !== P) return; if (!MAP_READY) { setTimeout(go, 400); return; } if (REGION !== P.rg) setRegion(P.rg, false); PKS.was = { plants: ON.plants, support: ON.support, fac: ON.fac }; ON.plants = ON.support = ON.fac = false; ensureOn('water'); applyToggles(); pkDraw(-1); pkMarks(P); pkFit(P.paths); }; go();
}
function pkDraw(i) {
  const P = PKS.on; if (!P) return; const on = i < 0 ? null : new Set(P.steps[i].p);
  map.getSource('pkf').setData(FC(P.paths.map((f, j) => ({ type: 'Feature', properties: { k: f.k, c: PK_C[f.k], on: on?.has(j) ? 1 : 0, dim: on && !on.has(j) ? 1 : 0 }, geometry: { type: 'LineString', coordinates: f.co } }))));
  PKS.flows = P.paths.map((f, j) => ({ pl: prepLine(f.co), speed: 900, spacing: 1100, color: PK_C[f.k], dim: f.k === 'plan' || (on && !on.has(j)) })).filter(f => f.pl.L > 50);
}
function pkStep(i) { const P = PKS.on; if (!P) return; pkDraw(i); $('iBody').querySelectorAll('[data-ps]').forEach((b, j) => b.classList.toggle('on', j === i)); if (narrow()) sheet('low'); pkFit(P.steps[i].p.map(j => P.paths[j])); }
function pkFit(L) { const b = bboxOf(L.map(f => ({ type: 'LineString', coordinates: f.co }))); if (b) camBox(b, mapPad(true), 14, reduceMotion ? 0 : 1500, { pitch: 0, bearing: 0 }); }
function pkMarks(P) {
  PKS.marks.forEach(m => m.remove()); PKS.marks = P.pts.map(p => { const el = document.createElement('div'); el.className = `pkm r-${p.r} a-${p.a || 'b'}`; el.innerHTML = `<i></i><span>${esc(p.n)}</span>`; el.title = `${PK_RO[p.r]}・位置：${p.src}`; return new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(p.p).addTo(map); });
}
function pkClose() { if (!PKS.on) return; PKS.on = null; pkNow(); PKS.flows = []; PKS.marks.forEach(m => m.remove()); PKS.marks = []; $('info').classList.remove('pk'); if (MAP_READY) map.getSource('pkf').setData(FC()); if (PKS.was) { Object.assign(ON, PKS.was); PKS.was = null; applyToggles(); } }

window.__tea = {
  get map() { return map; },
  get ready() { return MAP_READY; },
  get region() { return REGION; },
  get primary() { return PRIMARY; },
  get sel() { return SEL; },
  get regions() { return REGIONS; },
  get terrain() { return lowEnd ? null : { source: 'dem', exaggeration: 1.35 }; },
  pad: () => mapPad(),
  showPanel,
  setRegion,
  applyToggles,
  resPct: id => { const r = RESV.get(id.slice(2)); return r ? r.pct ?? null : undefined; },
  readyP: () => loadStage1(),
  onReady: fn => { if (MAP_READY) fn(); else TEA_CBS.push(fn); },
  onRegion: fn => { TEA_RG_CBS.push(fn); }
};

boot().catch(e => { console.error(e); $('updated').textContent = '地圖打不開'; LOAD.dead = true; syncWait(); });
})();
