/* ==========================================================================
   茶水表｜原地圖內嵌行政區 3D 五層立體分層引擎（MapLibre WebGL + Three.js）
   點「圖層／分層 3D」時，直接從台灣原地圖精準裁切出該行政區輪廓，
   垂直向上拉出五層水文剖面（地形→河川→取水水庫→淨水場→供水範圍），
   周邊所有縣市、河川與海洋維持原樣，鏡頭旋轉縮放完全鎖定同步。
   ========================================================================== */
(() => {
'use strict';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const LAYER_META = [
  { num: '01', n: '地形', c: '#8d846c' },
  { num: '02', n: '河川', c: '#2e7c9b' },
  { num: '03', n: '取水水庫', c: '#1d5b79' },
  { num: '04', n: '淨水場', c: '#9b6d34' },
  { num: '05', n: '供水範圍', c: '#3f7c6b' }
];
const PAL = ['#1d5b79', '#3d7c8f', '#527e6a', '#8c6230', '#4f6885', '#6e7c58', '#995843', '#2e7b7b', '#6d627d', '#a17c42'];
const GREY = '#9a988e';
const isWell = k => k === 'well';
const isBall = k => k === 'spring' || k === 'sea' || k === 'fuliu' || k === 'desal';

let THREE_P = null;
function loadThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  return (THREE_P ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
    s.onload = () => res(window.THREE);
    s.onerror = () => { THREE_P = null; rej(new Error('無法載入 Three.js')); };
    document.head.appendChild(s);
  }));
}

let IX = null, CACHE = new Map();
async function getIndex() {
  if (IX) return IX;
  const r = await fetch('tw/l/index.json');
  if (!r.ok) throw new Error('index ' + r.status);
  return (IX = await r.json());
}
async function getDistrict(code) {
  if (CACHE.has(code)) return CACHE.get(code);
  const r = await fetch(`tw/l/${code}.json`);
  if (!r.ok) throw new Error('district ' + r.status);
  const j = await r.json();
  CACHE.set(code, j);
  return j;
}

/* ---------- 狀態 ---------- */
const S = {
  active: false,
  closing: false,
  busy: false,
  code: 'hc',
  D: null,
  NODE: new Map(),
  plant: '',
  solo: -1,
  gapRatio: 1,
  curGap: 0,
  targetGap: 0,
  spanM: 30000,
  stepH: 4800,
  topM: 2500,
  exScale: 1,
  mc: null,
  scale: 1,
  box: null,
  x0: 0, x1: 0, z0: 0, z1: 0,
  demN: 160,
  demH: null,
  demTop: 0,
  // Three.js objects
  scene: null,
  camera: null,
  renderer: null,
  groups: [],
  selMeshes: [],
  beams: [],
  posts: [],
  flowPts: null,
  flowPath: null,
  flowRun: 0,
  lastT: 0,
  labels: [],
  involved: new Set(),
  wholeTxt: '',
  layerTxt: [],
  layerAdded: false,
  savedTerrain: null,
  savedVis: null,
  loadTok: 0
};

const QUIET_2D_LAYERS = [
  'nodes-main', 'nodes-desal', 'node-lbl', 'node-lbl2',
  'subs', 'subs-on', 'subs-lbl',
  'drinks', 'drinks-lbl',
  'fl-pts-hist', 'fl-pts-fuliu', 'fl-lbl-hist', 'fl-lbl-fuliu',
  'support-lbl', 'building-lbl', 'town-lbl'
];
function setQuiet2D(map, quiet) {
  if (!map) return;
  if (quiet) {
    if (!S.savedVis) {
      S.savedVis = new Map();
      for (const id of QUIET_2D_LAYERS) {
        if (map.getLayer(id)) S.savedVis.set(id, map.getLayoutProperty(id, 'visibility') || 'visible');
      }
    }
    for (const id of QUIET_2D_LAYERS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none');
    }
  } else {
    if (S.savedVis) {
      for (const [id, vis] of S.savedVis.entries()) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
      }
      S.savedVis = null;
    }
    window.__tea?.applyToggles?.();
  }
}

/* ---------- 精確 Web Mercator 座標轉換（與原 MapLibre 地圖 100% 對齊） ---------- */
function llToLocal(lon, lat) {
  const p = maplibregl.MercatorCoordinate.fromLngLat([lon, lat], 0);
  return [(p.x - S.mc.x) / S.scale, (p.y - S.mc.y) / S.scale];
}
function elevM(lon, lat) {
  if (!S.demH) return 0;
  const N = S.demN, B = S.box;
  const u = lim((lon - B[0]) / (B[2] - B[0]) * (N - 1), 0, N - 1.001);
  const v = lim((B[3] - lat) / (B[3] - B[1]) * (N - 1), 0, N - 1.001);
  const i = u | 0, j = v | 0, f = u - i, k = v - j, h = S.demH;
  return (h[j * N + i] * (1 - f) + h[j * N + i + 1] * f) * (1 - k)
       + (h[(j + 1) * N + i] * (1 - f) + h[(j + 1) * N + i + 1] * f) * k;
}
function localY(lon, lat) { return elevM(lon, lat) * S.exScale; }

async function loadDemForDistrict(D) {
  const B = D.box, n = 512, T = 1024;
  const tx = l => (l + 180) / 360 * n;
  const ty = l => (1 - Math.asinh(Math.tan(l * Math.PI / 180)) / Math.PI) / 2 * n;
  const X0 = Math.floor(tx(B[0]) * T) - 2, Y0 = Math.floor(ty(B[3]) * T) - 2;
  const W = Math.ceil(tx(B[2]) * T) + 2 - X0, H = Math.ceil(ty(B[1]) * T) + 2 - Y0;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, W, H);
  await Promise.all((D.dem || []).map(([x, y]) =>
    fetch(`tw/dem/9/${x}/${y}.png`)
      .then(r => (r.ok ? r.blob() : null))
      .then(b => b && createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
      .then(bm => { if (bm) g.drawImage(bm, x * T - X0, y * T - Y0); })
      .catch(() => {})
  ));
  const px = g.getImageData(0, 0, W, H).data;
  const at = (x, y) => {
    const idx = (lim(y, 0, H - 1) * W + lim(x, 0, W - 1)) * 4;
    return Math.max(0, px[idx] * 256 + px[idx + 1] + px[idx + 2] / 256 - 32768);
  };
  const N = S.demN, h = new Float32Array(N * N);
  let top = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const lon = B[0] + (B[2] - B[0]) * i / (N - 1);
    const lat = B[3] - (B[3] - B[1]) * j / (N - 1);
    const u = tx(lon) * T - X0 - .5, v = ty(lat) * T - Y0 - .5;
    const a = Math.floor(u), b = Math.floor(v), f = u - a, k = v - b;
    const val = (at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - k)
              + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * k;
    h[j * N + i] = val;
    if (val > top) top = val;
  }
  S.demH = h;
  S.demTop = top;
  // 地形垂直誇張比例：讓山脈起伏雕塑感清晰、又不撞到第 2 層
  const wantTop = S.spanM * (['ph', 'km', 'lc'].includes(D.main) ? 0.04 : 0.075);
  S.exScale = top > 20 ? lim(wantTop / top, 1.2, 12) : 2;
  S.topM = top * S.exScale;
}

/* ---------- 僅裁切該行政區輪廓的暖紙感地圖貼圖 ---------- */
function createClipPath(g, B, W, H, towns) {
  const x = l => (l - B[0]) / (B[2] - B[0]) * W;
  const y = l => (B[3] - l) / (B[3] - B[1]) * H;
  g.beginPath();
  for (const t of towns) {
    for (const poly of t[3]) {
      for (const ring of poly) {
        ring.forEach((c, idx) => (idx ? g.lineTo(x(c[0]), y(c[1])) : g.moveTo(x(c[0]), y(c[1]))));
        g.closePath();
      }
    }
  }
}

function makeSheetTex(T3, drawFn, res = 1024) {
  const wSpan = Math.abs(S.x1 - S.x0), hSpan = Math.abs(S.z1 - S.z0);
  const W = Math.round(wSpan >= hSpan ? res : res * wSpan / hSpan);
  const H = Math.round(wSpan >= hSpan ? res * hSpan / wSpan : res);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.lineJoin = g.lineCap = 'round';
  const B = S.box;
  const x = l => (l - B[0]) / (B[2] - B[0]) * W;
  const y = l => (B[3] - l) / (B[3] - B[1]) * H;
  const pen = {
    poly(ps, fill, stroke, lw) {
      g.beginPath();
      for (const p of ps) for (const r of p) {
        r.forEach((c, i) => (i ? g.lineTo(x(c[0]), y(c[1])) : g.moveTo(x(c[0]), y(c[1]))));
        g.closePath();
      }
      if (fill) { g.fillStyle = fill; g.fill('evenodd'); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
    },
    line(l, stroke, lw) {
      g.beginPath();
      l.forEach((c, i) => (i ? g.lineTo(x(c[0]), y(c[1])) : g.moveTo(x(c[0]), y(c[1]))));
      g.strokeStyle = stroke; g.lineWidth = lw; g.stroke();
    }
  };
  const u = Math.max(W, H) / 1024;
  drawFn(g, W, H, u, pen);
  const tex = new T3.CanvasTexture(cv);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// 暖紙感高程分色（匹配茶水表現代地圖誌美學）
const HYP = [
  [0, 241, 238, 229], [100, 226, 228, 214], [350, 202, 212, 193],
  [900, 178, 191, 171], [1600, 165, 173, 159], [2400, 196, 192, 182], [3400, 235, 233, 226]
];
function hypCol(m) {
  let i = 1; while (i < HYP.length - 1 && m > HYP[i][0]) i++;
  const a = HYP[i - 1], b = HYP[i], t = lim((m - a[0]) / (b[0] - a[0]), 0, 1);
  return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t);
}

function buildGroundTex(T3, D) {
  return makeSheetTex(T3, (g, W, H, u, pen) => {
    g.save();
    createClipPath(g, S.box, W, H, D.towns);
    g.clip('evenodd');
    // 在行政區輪廓內繪製暖紙高程與立體暈渲
    const N = 320, c = document.createElement('canvas'); c.width = c.height = N;
    const cg = c.getContext('2d'), im = cg.createImageData(N, N);
    const B = S.box, dLon = (B[2] - B[0]) / N, dLat = (B[3] - B[1]) / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const lon = B[0] + (i + .5) * dLon, lat = B[3] - (j + .5) * dLat;
      const e = elevM(lon, lat), col = hypCol(e);
      const sx = (elevM(lon + dLon, lat) - elevM(lon - dLon, lat));
      const sy = (elevM(lon, lat + dLat) - elevM(lon, lat - dLat));
      const shade = lim(1 + (sx - sy) * 0.0022, 0.72, 1.18);
      const k = (j * N + i) * 4;
      im.data[k] = lim(col[0] * shade, 0, 255);
      im.data[k + 1] = lim(col[1] * shade, 0, 255);
      im.data[k + 2] = lim(col[2] * shade, 0, 255);
      im.data[k + 3] = 255;
    }
    cg.putImageData(im, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, W, H);
    for (const l of D.roads || []) pen.line(l, 'rgba(249,248,244,0.65)', 1.2 * u);
    for (const t of D.towns) pen.poly(t[3], null, 'rgba(24,32,38,0.22)', 1.1 * u);
    for (const [r, l] of D.riv || []) if (r === 1) pen.line(l, 'rgba(29,91,121,0.72)', 2.2 * u);
    for (const r of D.resw || []) pen.poly(r[1], 'rgba(29,91,121,0.78)');
    g.restore();
    // 外圍輪廓細線
    for (const t of D.towns) pen.poly(t[3], null, 'rgba(24,32,38,0.42)', 1.3 * u);
  }, 1024);
}

function buildPlateTex(T3, D, accentHex, extraFn) {
  return makeSheetTex(T3, (g, W, H, u, pen) => {
    g.save();
    createClipPath(g, S.box, W, H, D.towns);
    g.clip('evenodd');
    g.fillStyle = 'rgba(249, 248, 244, 0.66)';
    g.fillRect(0, 0, W, H);
    for (const t of D.towns) pen.poly(t[3], null, 'rgba(24,32,38,0.12)', 0.9 * u);
    if (extraFn) extraFn(g, W, H, u, pen);
    g.restore();
    for (const t of D.towns) pen.poly(t[3], null, accentHex, 1.4 * u);
  }, 1024);
}

/* ---------- 幾何建構工具（精準貼合 Mercator 座標） ---------- */
function buildReliefGeo(T3, step, flat) {
  const N = Math.floor((S.demN - 1) / step) + 1;
  const pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), idx = [];
  const B = S.box;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, a = i / (N - 1), b = j / (N - 1);
    const lon = B[0] + (B[2] - B[0]) * a, lat = B[3] - (B[3] - B[1]) * b;
    const [lx, lz] = llToLocal(lon, lat);
    const gi = Math.min(S.demN - 1, Math.round(a * (S.demN - 1)));
    const gj = Math.min(S.demN - 1, Math.round(b * (S.demN - 1)));
    pos[k * 3] = lx;
    pos[k * 3 + 1] = flat ? 0 : S.demH[gj * S.demN + gi] * S.exScale;
    pos[k * 3 + 2] = lz;
    uv[k * 2] = a;
    uv[k * 2 + 1] = 1 - b;
  }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a = j * N + i;
    idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1);
  }
  const geo = new T3.BufferGeometry();
  geo.setAttribute('position', new T3.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T3.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeMat(T3, col, opacity = 1, emissive = 0) {
  return new T3.MeshLambertMaterial({
    color: col, transparent: opacity < 1, opacity,
    emissive: col, emissiveIntensity: emissive, side: T3.DoubleSide
  });
}

function makeShapes(T3, ps) {
  return ps.map(p => {
    const to2 = r => r.map(c => { const [lx, lz] = llToLocal(c[0], c[1]); return new T3.Vector2(lx, -lz); });
    const sh = new T3.Shape(to2(p[0]));
    for (const h of p.slice(1)) { const q = to2(h); if (q.length > 3) sh.holes.push(new T3.Path(q)); }
    return sh;
  });
}

function polyCenter(ps) {
  let a = 0, b = 0, n = 0;
  for (const p of ps) for (const c of p[0]) { a += c[0]; b += c[1]; n++; }
  return [a / Math.max(1, n), b / Math.max(1, n)];
}

function drapeCurve(T3, cs, upM, flat = false) {
  const minD = S.spanM * 0.008;
  const pts = [];
  let prev = null;
  for (const c of cs) {
    const [lx, lz] = llToLocal(c[0], c[1]);
    if (prev && Math.hypot(lx - prev.x, lz - prev.z) < minD) continue;
    const v = new T3.Vector3(lx, (flat ? 0 : localY(c[0], c[1])) + upM, lz);
    pts.push(v); prev = v;
  }
  if (cs.length) {
    const last = cs[cs.length - 1], [lx, lz] = llToLocal(last[0], last[1]);
    const lv = new T3.Vector3(lx, (flat ? 0 : localY(last[0], last[1])) + upM, lz);
    if (!pts.length || pts[pts.length - 1].distanceTo(lv) > 1) pts.push(lv);
  }
  return pts;
}

function makeTube(T3, pts, radius, mat, seg) {
  if (pts.length < 2) return null;
  const curve = new T3.CatmullRomCurve3(pts, false, 'centripetal');
  return new T3.Mesh(new T3.TubeGeometry(curve, seg || Math.min(260, Math.max(8, pts.length * 2)), radius, 6), mat);
}

function makePlantModel(T3, colHex, big) {
  const g = new T3.Group();
  const s = S.spanM * (big ? 0.017 : 0.011);
  const wall = makeMat(T3, '#f7f5ef', 1, 0.15);
  const roof = makeMat(T3, colHex, 1, big ? 0.35 : 0.15);
  const pool = makeMat(T3, '#2d82a0', 1, 0.3);
  const b = new T3.Mesh(new T3.BoxGeometry(1.5, 0.85, 1.0), wall); b.position.set(-0.5, 0.425, 0);
  const r = new T3.Mesh(new T3.CylinderGeometry(0.01, 0.96, 0.52, 4), roof); r.rotation.y = Math.PI / 4; r.scale.set(1.12, 1, 0.78); r.position.set(-0.5, 1.1, 0);
  g.add(b, r);
  for (const z of [-0.52, 0.52]) {
    const rim = new T3.Mesh(new T3.CylinderGeometry(0.45, 0.45, 0.32, 16), wall); rim.position.set(0.82, 0.16, z);
    const wtr = new T3.Mesh(new T3.CylinderGeometry(0.36, 0.36, 0.35, 16), pool); wtr.position.set(0.82, 0.18, z);
    g.add(rim, wtr);
  }
  g.scale.setScalar(s);
  return g;
}

function makeMark(T3, kind, mult, mat) {
  const s = S.spanM * 0.009 * mult;
  const geo = isWell(kind)
    ? new T3.CylinderGeometry(0.5 * s, 0.5 * s, 1.2 * s, 12)
    : isBall(kind)
      ? new T3.SphereGeometry(0.65 * s, 12, 10)
      : new T3.ConeGeometry(0.62 * s, 2.0 * s, 6);
  const m = new T3.Mesh(geo, mat);
  m.userData.h = (isWell(kind) ? 0.6 : isBall(kind) ? 0.65 : 1.0) * s;
  return m;
}

/* ---------- 3D 標籤 DOM 疊層 ---------- */
function ensureLabelHost() {
  let host = $('l3Labels');
  if (!host) {
    host = document.createElement('div');
    host.id = 'l3Labels';
    host.className = 'l3-labels';
    host.setAttribute('aria-hidden', 'true');
    $('stage').appendChild(host);
  }
  return host;
}
function clearLabels(onlySel) {
  const keep = [];
  for (const l of S.labels) {
    if (onlySel && !l.sel) { keep.push(l); continue; }
    l.el.remove();
  }
  S.labels = keep;
}
function addLabel(layer, lon, lat, upM, html, cls, accent, whenFn, sel) {
  const host = ensureLabelHost();
  const el = document.createElement('span');
  el.className = cls;
  if (accent) el.style.setProperty('--c', accent);
  el.innerHTML = html;
  host.appendChild(el);
  const [lx, lz] = llToLocal(lon, lat);
  const kind = cls.includes('l3-lb-layer') ? 'layer' : 'pt';
  const main = cls.includes('l3-lb-main');
  const o = { el, layer, kind, main, lx, lz, baseY: (layer === 4 ? 0 : localY(lon, lat)) + upM, when: whenFn, sel: !!sel, w: 0, h: 0 };
  S.labels.push(o);
  return o;
}

/* ---------- 建構該行政區五層 3D 場景 ---------- */
function buildScene(T3, D) {
  S.scene = new T3.Scene();
  S.camera = new T3.Camera();
  S.scene.add(new T3.HemisphereLight('#f9f8f4', '#6b757d', 0.82));
  const sun = new T3.DirectionalLight('#fffbf2', 0.55);
  sun.position.set(-S.spanM, S.spanM * 1.8, -S.spanM * 0.8);
  S.scene.add(sun);

  S.groups = LAYER_META.map(() => { const g = new T3.Group(); S.scene.add(g); return g; });
  S.selMeshes = []; S.beams = []; S.posts = []; S.flowPath = null;
  clearLabels(false);

  const fineGeo = buildReliefGeo(T3, 1, false);
  const roughGeo = buildReliefGeo(T3, 2, false);
  const flatGeo = buildReliefGeo(T3, 3, true);
  const plantCol = pid => PAL[D.P.indexOf(pid) % PAL.length] || GREY;

  // 01 地形基底（精確裁切行政區輪廓，透明切出周圍）
  const gMesh = new T3.Mesh(fineGeo, new T3.MeshLambertMaterial({
    map: buildGroundTex(T3, D), transparent: true, alphaTest: 0.08, side: T3.DoubleSide
  }));
  gMesh.renderOrder = 2;
  S.groups[0].add(gMesh);

  // 02 河川與集水區
  const rivPlate = new T3.Mesh(roughGeo, new T3.MeshBasicMaterial({
    map: buildPlateTex(T3, D, 'rgba(46,124,155,0.65)', (g, W, H, u, pen) => {
      for (const c of D.cat || []) pen.poly(c[1], 'rgba(29,91,121,0.12)', 'rgba(29,91,121,0.38)', 1.5 * u);
      for (const [r, l] of D.riv || []) pen.line(l, r === 1 ? 'rgba(29,91,121,0.92)' : 'rgba(46,124,155,0.45)', (r === 1 ? 3.2 : 1.3) * u);
    }),
    transparent: true, depthWrite: false, side: T3.DoubleSide
  }));
  rivPlate.renderOrder = 4;
  S.groups[1].add(rivPlate);
  const rivMat = makeMat(T3, '#1d5b79', 0.95, 0.2);
  const rivR = S.spanM * 0.0024;
  for (const [r, l] of D.riv || []) if (r === 1) {
    const m = makeTube(T3, drapeCurve(T3, l, S.spanM * 0.002), rivR, rivMat);
    if (m) S.groups[1].add(m);
  }

  // 03 取水與水庫
  const intakePlate = new T3.Mesh(roughGeo, new T3.MeshBasicMaterial({
    map: buildPlateTex(T3, D, 'rgba(29,91,121,0.55)'),
    transparent: true, depthWrite: false, side: T3.DoubleSide
  }));
  intakePlate.renderOrder = 6;
  S.groups[2].add(intakePlate);
  const resMat = new T3.MeshPhongMaterial({ color: '#1d5b79', emissive: '#134259', emissiveIntensity: 0.35, transparent: true, opacity: 0.88, shininess: 65, side: T3.DoubleSide });
  const fullH = S.stepH * 0.42;
  const seenRes = new Set();
  for (const [id, ps] of D.resw || []) {
    const n = S.NODE.get(id), c = polyCenter(ps), y0 = localY(c[0], c[1]), pct = n?.pct;
    for (const sh of makeShapes(T3, ps)) {
      const geo = new T3.ExtrudeGeometry(sh, { depth: fullH, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const m = new T3.Mesh(geo, resMat);
      m.position.y = y0 + S.spanM * 0.001;
      m.scale.y = pct == null ? 0.16 : Math.max(0.08, pct / 100);
      S.groups[2].add(m);
      if (pct != null) {
        const edge = new T3.LineSegments(new T3.EdgesGeometry(geo, 80), new T3.LineBasicMaterial({ color: '#1d5b79', transparent: true, opacity: 0.38 }));
        edge.position.y = y0 + S.spanM * 0.001;
        S.groups[2].add(edge);
      }
    }
    if (n && !seenRes.has(id)) {
      seenRes.add(id);
      addLabel(2, n.lon, n.lat, pct == null ? S.stepH * 0.25 : fullH + S.stepH * 0.18,
        `${esc(n.name)}${pct != null ? `<small>${Math.round(pct)}%</small>` : ''}`,
        'l3-lb-pt', '#1d5b79', () => S.solo === 2 || (S.solo < 0 && S.involved.has(id)), false);
    }
  }
  const nodeMat = makeMat(T3, '#2d7a96', 0.95, 0.22);
  for (const n of S.NODE.values()) if (n.kind !== 'plant') {
    if (n.kind === 'reservoir') {
      if (!seenRes.has(n.id)) {
        const m = makeMark(T3, 'sea', 1, makeMat(T3, '#1d5b79', 0.95, 0.25));
        const [lx, lz] = llToLocal(n.lon, n.lat);
        m.position.set(lx, localY(n.lon, n.lat) + m.userData.h, lz);
        S.groups[2].add(m);
        addLabel(2, n.lon, n.lat, S.stepH * 0.28, esc(n.name), 'l3-lb-pt', '#1d5b79', () => S.solo === 2 || (S.solo < 0 && S.involved.has(n.id)), false);
      }
      continue;
    }
    const m = makeMark(T3, n.kind, 1, nodeMat);
    const [lx, lz] = llToLocal(n.lon, n.lat);
    m.position.set(lx, localY(n.lon, n.lat) + m.userData.h, lz);
    S.groups[2].add(m);
  }
  const pipeMat = makeMat(T3, '#4c768a', 0.78, 0.1);
  for (const [, isRiv, l] of D.paths || []) if (!isRiv) {
    const m = makeTube(T3, drapeCurve(T3, l, S.spanM * 0.004), S.spanM * 0.0014, pipeMat);
    if (m) S.groups[2].add(m);
  }

  // 04 淨水場與跨區支援弧線
  const plantPlate = new T3.Mesh(roughGeo, new T3.MeshBasicMaterial({
    map: buildPlateTex(T3, D, 'rgba(155,109,52,0.55)'),
    transparent: true, depthWrite: false, side: T3.DoubleSide
  }));
  plantPlate.renderOrder = 8;
  S.groups[3].add(plantPlate);
  for (const id of D.P || []) {
    const n = S.NODE.get(id); if (!n) continue;
    const h = makePlantModel(T3, plantCol(id), false);
    const [lx, lz] = llToLocal(n.lon, n.lat);
    h.position.set(lx, localY(n.lon, n.lat) + S.spanM * 0.001, lz);
    h.userData.id = id;
    S.groups[3].add(h);
  }
  const arcMat = makeMat(T3, '#4b6882', 0.82, 0.2);
  for (const [a, b] of D.arc || []) {
    const [ax, az] = llToLocal(a[0], a[1]), [bx, bz] = llToLocal(b[0], b[1]);
    const p = new T3.Vector3(ax, localY(a[0], a[1]) + S.spanM * 0.005, az);
    const q = new T3.Vector3(bx, localY(b[0], b[1]) + S.spanM * 0.005, bz);
    if (p.distanceTo(q) < S.spanM * 0.02) continue;
    const mid = p.clone().add(q).multiplyScalar(0.5); mid.y += p.distanceTo(q) * 0.25;
    const m = makeTube(T3, [p, mid, q], S.spanM * 0.0018, arcMat, 40);
    if (m) S.groups[3].add(m);
  }

  // 05 供水範圍（水平行政區色塊擠出）
  const supPlate = new T3.Mesh(flatGeo, new T3.MeshBasicMaterial({
    map: buildPlateTex(T3, D, 'rgba(63,124,107,0.55)'),
    transparent: true, depthWrite: false, side: T3.DoubleSide
  }));
  supPlate.renderOrder = 10;
  S.groups[4].add(supPlate);
  const baseThick = S.stepH * 0.08;
  for (const [pi, cnt, ps, tName] of D.sup || []) {
    const geo = new T3.ExtrudeGeometry(makeShapes(T3, ps), { depth: baseThick, bevelEnabled: false });
    const m = new T3.Mesh(geo, makeMat(T3, pi.length ? PAL[pi[0] % PAL.length] : GREY, 0.86, 0.12));
    m.rotation.x = -Math.PI / 2;
    m.userData = { ps: pi.map(i => D.P[i]), cnt, tName, c: polyCenter(ps), baseThick };
    S.groups[4].add(m);
  }

  // 五層側邊編號標籤（掛在該縣市東側肩線，避免緊貼視窗最右緣）
  const eastLon = S.box[0] + (S.box[2] - S.box[0]) * 0.94, midLat = (S.box[1] + S.box[3]) / 2;
  LAYER_META.forEach((L, i) => {
    addLabel(i, eastLon, midLat, S.stepH * 0.08,
      `<i>${L.num}</i>${esc(L.n)}`, 'l3-lb-layer', L.c,
      () => S.curGap > 0.12 && (S.solo < 0 || S.solo === i), false);
  });

  // 流動水珠粒子
  const NP = still ? 22 : 56;
  const pGeo = new T3.BufferGeometry();
  pGeo.setAttribute('position', new T3.BufferAttribute(new Float32Array(NP * 3), 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 64;
  const dg = dc.getContext('2d'), gr = dg.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, 'rgba(45,146,184,0.95)'); gr.addColorStop(1, 'rgba(29,91,121,0)');
  dg.fillStyle = gr; dg.fillRect(0, 0, 64, 64);
  S.flowPts = new T3.Points(pGeo, new T3.PointsMaterial({
    size: 10, sizeAttenuation: false, map: new T3.CanvasTexture(dc),
    transparent: true, depthWrite: false, depthTest: false
  }));
  S.flowPts.frustumCulled = false; S.flowPts.renderOrder = 30;
  S.scene.add(S.flowPts);

  buildNarratives(D);
}

function buildNarratives(D) {
  const kinds = new Set([...S.NODE.values()].map(n => n.kind));
  const top = S.demTop >= 500 ? Math.round(S.demTop / 100) * 100 : Math.round(S.demTop / 10) * 10;
  const isl = ['ph', 'km', 'lc'].includes(D.main);
  S.layerTxt = [
    `此區最高點約 ${top.toLocaleString()} 公尺。雨水從山脊往低谷匯流，決定整個縣市的取水地形。`,
    isl ? '離島缺少大型河川，水源仰賴水庫、深井與海水淡化。' : `深藍線為主幹河川，淡青色範圍是上游集水區。`,
    `水庫方塊高度對應該區最新蓄水率，幾何稜柱標示攔河堰與取水口位置。`,
    `每座微型建築代表一座淨水場；深灰藍弧線為跨區支援輸水示意。`,
    `色塊代表各村里或鄉鎮對應的供水淨水場，較凸起的區塊為目前選定淨水場的供水範圍。`
  ];
}

function selectPlant(pid) {
  const T3 = window.THREE, D = S.D; if (!T3 || !D || !S.scene) return;
  if (!D.ch?.[pid]) pid = D.best || D.P?.[0];
  S.plant = pid;
  for (const o of S.selMeshes) o.g.remove(o.m);
  S.selMeshes = [];
  for (const b of S.beams) S.scene.remove(b.m);
  S.beams = [];
  clearLabels(true);
  S.involved = new Set(); S.flowPath = null;

  const n = S.NODE.get(pid), ch = D.ch?.[pid]; if (!n || !ch) return;
  const pi = D.P.indexOf(pid), colHex = PAL[pi % PAL.length] || '#1d5b79';
  const add = (i, m) => { S.groups[i].add(m); S.selMeshes.push({ g: S.groups[i], m }); return m; };
  const steps = (ch.seq || []).map(s => s.map(i => S.NODE.get(i)).filter(Boolean)).filter(s => s.length);
  const all = [...new Set(steps.flat())], inks = all.filter(x => x.kind !== 'reservoir');
  all.forEach(x => S.involved.add(x.id));

  // 亮顯該淨水場的集水區、河段與管線
  const cs = new Set(ch.cat || []), cm = makeMat(T3, '#1d5b79', 0.9, 0.35);
  for (const [id, ps] of D.cat || []) if (cs.has(id)) {
    for (const p of ps) { const m = makeTube(T3, drapeCurve(T3, [...p[0], p[0][0]], S.spanM * 0.003), S.spanM * 0.0018, cm); if (m) add(1, m); }
  }
  const rivs = (D.paths || []).filter(p => p[0] === pi && p[1]).map(p => p[2]);
  const pipes = (D.paths || []).filter(p => p[0] === pi && !p[1]).map(p => p[2]);
  const rHot = makeMat(T3, '#0e4e6a', 1, 0.45), pHot = makeMat(T3, '#9e3f33', 0.95, 0.35);
  for (const l of rivs) { const m = makeTube(T3, drapeCurve(T3, l, S.spanM * 0.004), S.spanM * 0.004, rHot); if (m) add(1, m); }
  for (const l of pipes) { const m = makeTube(T3, drapeCurve(T3, l, S.spanM * 0.005), S.spanM * 0.0028, pHot); if (m) add(2, m); }

  const hiInkMat = makeMat(T3, '#9e3f33', 1, 0.35);
  for (const ik of inks) {
    const m = add(2, makeMark(T3, ik.kind, 1.45, hiInkMat));
    const [lx, lz] = llToLocal(ik.lon, ik.lat);
    m.position.set(lx, localY(ik.lon, ik.lat) + m.userData.h, lz);
  }
  // 放大突顯選定淨水場
  const bigHouse = add(3, makePlantModel(T3, colHex, true));
  const [px, pz] = llToLocal(n.lon, n.lat);
  bigHouse.position.set(px, localY(n.lon, n.lat) + S.spanM * 0.001, pz);
  S.groups[3].children.forEach(k => { if (k.userData.id) k.visible = k.userData.id !== pid; });

  // 供水層凸起目前淨水場服務區
  let sx = 0, sz = 0, cnt = 0; const tw = new Set();
  for (const k of S.groups[4].children) if (k.userData.ps) {
    const on = k.userData.ps.includes(pid);
    k.scale.z = on ? 2.8 : 0.45;
    k.material.opacity = on ? 0.95 : 0.28;
    if (on) {
      const [cx, cz] = llToLocal(k.userData.c[0], k.userData.c[1]);
      sx += cx * k.userData.cnt; sz += cz * k.userData.cnt; cnt += k.userData.cnt; tw.add(k.userData.tName);
    }
  }

  // 選定水路的精準標籤
  addLabel(3, n.lon, n.lat, S.stepH * 0.24, esc(n.name), 'l3-lb-pt l3-lb-main', '#1d5b79', () => S.solo < 0 || S.solo === 3, true);
  for (const ik of inks.slice(0, 3)) {
    addLabel(2, ik.lon, ik.lat, S.stepH * 0.22, esc(ik.name), 'l3-lb-pt', '#9e3f33', () => S.solo < 0 || S.solo === 2, true);
  }

  // 垂直對齊光柱（從原地圖一路向上串起五層）
  const cyl = new T3.CylinderGeometry(1, 1, 1, 8);
  const addBeam = (lon, lat, a, b, hex) => {
    const [lx, lz] = llToLocal(lon, lat);
    const m = new T3.Mesh(cyl, new T3.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.48, depthWrite: false }));
    m.renderOrder = 22;
    S.scene.add(m);
    S.beams.push({ m, lx, lz, a, b, y0: localY(lon, lat), y1: b === 4 ? 0 : localY(lon, lat) });
  };
  for (const q of all) { addBeam(q.lon, q.lat, 0, 1, '#2e7c9b'); addBeam(q.lon, q.lat, 1, 2, '#1d5b79'); }
  addBeam(n.lon, n.lat, 2, 3, '#9b6d34');
  addBeam(n.lon, n.lat, 3, 4, '#3f7c6b');

  // 水珠 3D 流動路徑
  const fp = [], pushP = (lon, lat, layer, up = 0) => {
    const [lx, lz] = llToLocal(lon, lat);
    fp.push({ lx, lz, h: (layer === 4 ? S.stepH * 0.14 : localY(lon, lat)) + up, layer });
  };
  for (const s of steps) { const t = s[0]; pushP(t.lon, t.lat, 1, S.spanM * 0.004); pushP(t.lon, t.lat, 2, S.stepH * 0.14); }
  pushP(n.lon, n.lat, 2, S.spanM * 0.004);
  pushP(n.lon, n.lat, 3, S.stepH * 0.12);
  pushP(n.lon, n.lat, 4, S.stepH * 0.1);
  if (cnt) fp.push({ lx: sx / cnt, lz: sz / cnt, h: S.stepH * 0.16, layer: 4 });
  S.flowPath = fp.length > 2 ? fp : null;

  // 說明文案
  const nm = [], pushN = x => { if (nm[nm.length - 1] !== x) nm.push(x); };
  for (const s of steps) pushN(s[0].kind === 'sea' ? '海水' : s.length > 3 ? `${esc(s[0].name)}等 ${s.length} 處` : [...new Set(s.map(x => esc(x.name)))].join('、'));
  pushN(esc(n.name));
  const area = !cnt ? '' : D.vill ? `供水涵蓋 <b>${cnt} 個村里</b>` : D.only ? `供應 <b>${esc(D.only)}</b>` : tw.size <= 3 ? `供應 <b>${[...tw].map(esc).join('、')}</b>` : `供水涵蓋 <b>${tw.size} 個鄉鎮市區</b>`;
  S.wholeTxt = `${nm.length > 1 ? `水從 ${nm.map(x => `<b>${x}</b>`).join(' → ')}` : ch.gw ? `地下水抽升至 <b>${esc(n.name)}</b>` : `水在 <b>${esc(n.name)}</b> 淨化`}${area ? '，' + area : ''}。垂直軸線對齊原地圖位置。`;
  syncLayerUI();
  window.__tea?.map?.triggerRepaint();
}

/* ---------- MapLibre 平面凹槽（標示該行政區是從哪裡被拉出來的） ---------- */
function setFootprint(map, D) {
  const feats = D ? D.towns.map(t => ({
    type: 'Feature', properties: { name: t[0] },
    geometry: { type: 'MultiPolygon', coordinates: t[3] }
  })) : [];
  const data = { type: 'FeatureCollection', features: feats };
  if (!map.getSource('l3-foot')) {
    map.addSource('l3-foot', { type: 'geojson', data });
    map.addLayer({ id: 'l3-foot-fill', type: 'fill', source: 'l3-foot', paint: { 'fill-color': '#e2dfd5', 'fill-opacity': 0.72 } });
    map.addLayer({ id: 'l3-foot-line', type: 'line', source: 'l3-foot', paint: { 'line-color': '#1d5b79', 'line-width': 1.4, 'line-dasharray': [3, 2], 'line-opacity': 0.85 } });
  } else {
    map.getSource('l3-foot').setData(data);
  }
}

/* ---------- MapLibre CustomLayerInterface ---------- */
const CUSTOM_LAYER_ID = 'tea-3d-explode';
function createCustomLayer(T3) {
  return {
    id: CUSTOM_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      S.renderer = new T3.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      S.renderer.autoClear = false;
      S.lastT = performance.now();
    },
    render(gl, matrix) {
      if (!S.scene || !S.renderer || !S.mc) return;
      const now = performance.now();
      const dt = Math.min(60, now - (S.lastT || now));
      S.lastT = now;

      // 平滑展開／收合動畫
      const k = still ? 1 : 1 - Math.exp(-dt * 0.008);
      S.curGap += (S.targetGap - S.curGap) * k;
      if (S.closing && S.curGap < 0.015) {
        finishUnmount();
        return;
      }

      const layerY = i => {
        if (S.solo >= 0) return i === 0 ? S.spanM * 0.004 : (i === S.solo ? S.stepH * 0.85 * S.curGap : 0);
        return S.spanM * 0.004 + i * S.stepH * S.curGap;
      };
      S.groups.forEach((g, i) => {
        g.visible = S.solo < 0 || S.solo === i || i === 0;
        g.position.y = layerY(i);
      });

      const showBeams = S.solo < 0 && S.curGap > 0.1;
      const beamR = S.spanM * 0.0014;
      for (const b of S.beams) {
        const yA = layerY(b.a) + b.y0, yB = layerY(b.b) + b.y1;
        b.m.position.set(b.lx, (yA + yB) / 2, b.lz);
        b.m.scale.set(beamR, Math.max(1, yB - yA), beamR);
        b.m.visible = showBeams;
      }

      // 流動水珠
      if (S.flowPts && S.flowPath && S.solo < 0 && S.curGap > 0.15) {
        const q = S.flowPath.map(p => [p.lx, layerY(p.layer) + p.h, p.lz]);
        const L = [0];
        for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]));
        const total = L[L.length - 1];
        if (total > 1) {
          if (!still) S.flowRun += dt * S.spanM * 0.00018;
          const pos = S.flowPts.geometry.attributes.position.array, NP = pos.length / 3;
          for (let i = 0; i < NP; i++) {
            const dist = (S.flowRun + total * i / NP) % total;
            let j = 1; while (j < L.length - 1 && L[j] < dist) j++;
            const f = (dist - L[j - 1]) / Math.max(1e-6, L[j] - L[j - 1]);
            pos[i * 3] = q[j - 1][0] + (q[j][0] - q[j - 1][0]) * f;
            pos[i * 3 + 1] = q[j - 1][1] + (q[j][1] - q[j - 1][1]) * f;
            pos[i * 3 + 2] = q[j - 1][2] + (q[j][2] - q[j - 1][2]) * f;
          }
          S.flowPts.geometry.attributes.position.needsUpdate = true;
        }
        S.flowPts.visible = true;
      } else if (S.flowPts) {
        S.flowPts.visible = false;
      }

      // 精確套用 MapLibre 攝影機矩陣
      const raw = (matrix && matrix.defaultProjectionData && matrix.defaultProjectionData.mainMatrix) || matrix;
      const m = new T3.Matrix4().fromArray(raw);
      const l = new T3.Matrix4()
        .makeTranslation(S.mc.x, S.mc.y, S.mc.z)
        .scale(new T3.Vector3(S.scale, -S.scale, S.scale))
        .multiply(new T3.Matrix4().makeRotationX(Math.PI / 2));
      S.camera.projectionMatrix = m.multiply(l);

      S.renderer.resetState();
      S.renderer.render(S.scene, S.camera);

      // 同步投影 3D DOM 標籤位置（自動夾限於可視安全區＋避免彼此重疊）
      const canvas = window.__tea.map.getCanvas();
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      const wide = cw > 860;
      const dock = $('dock');
      const minX = (dock && wide && !document.body.classList.contains('pn-closed'))
        ? Math.min(cw * 0.44, dock.getBoundingClientRect().right + 14) : 14;
      const maxRight = cw - (wide ? 64 : 14);
      const minY = wide ? 72 : 66, maxY = wide ? ch - 62 : dock && !document.body.classList.contains('pn-closed') ? dock.getBoundingClientRect().top - canvas.getBoundingClientRect().top - 8 : ch - 24;
      const v4 = new T3.Vector4();
      const layerVis = [], ptVis = [];

      for (const lb of S.labels) {
        if (!lb.when()) { lb.el.hidden = true; continue; }
        v4.set(lb.lx, layerY(lb.layer) + lb.baseY, lb.lz, 1).applyMatrix4(S.camera.projectionMatrix);
        if (v4.w <= 0) { lb.el.hidden = true; continue; }
        const nx = v4.x / v4.w, ny = v4.y / v4.w;
        if (nx < -1.1 || nx > 1.15 || ny < -1.1 || ny > 1.1) { lb.el.hidden = true; continue; }
        lb.el.hidden = false;
        if (!lb.w) { lb.w = lb.el.offsetWidth || 86; lb.h = lb.el.offsetHeight || 24; }
        const item = { lb, px: (nx * 0.5 + 0.5) * cw, py: (-ny * 0.5 + 0.5) * ch };
        if (lb.kind === 'layer') layerVis.push(item); else ptVis.push(item);
      }

      const placed = [];
      const pad = 5;
      const hits = (x0, y0, w, h) => placed.some(r => x0 < r[2] + pad && x0 + w > r[0] - pad && y0 < r[3] + pad && y0 + h > r[1] - pad);

      // 1) 右側 01–05 分層標籤：夾限於右側安全區，並由下而上保持等距不重疊
      layerVis.sort((a, b) => a.lb.layer - b.lb.layer);
      let prevTop = maxY + 40;
      for (const it of layerVis) {
        const { lb, px, py } = it;
        const x = lim(px + 10, minX, Math.max(minX, maxRight - lb.w));
        let y = lim(py - lb.h / 2, minY, Math.max(minY, maxY - lb.h));
        if (y + lb.h + 5 > prevTop) y = Math.max(minY, prevTop - lb.h - 5);
        prevTop = y;
        lb.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        placed.push([x, y, x + lb.w, y + lb.h]);
      }

      // 2) 地標／水庫／取水口標籤：依重要度排序，自動避讓碰撞
      ptVis.sort((a, b) => (b.lb.main - a.lb.main) || (b.lb.layer - a.lb.layer) || (a.py - b.py));
      for (const it of ptVis) {
        const { lb, px, py } = it;
        const bx = lim(px - lb.w / 2, minX, Math.max(minX, maxRight - lb.w));
        const by = lim(py - lb.h - 4, minY, Math.max(minY, maxY - lb.h));
        const dx = lb.w * 0.58, dy = lb.h + 7;
        const tries = [
          [0, 0], [0, -dy], [0, dy],
          [-dx, -4], [dx, -4], [-dx, dy], [dx, dy],
          [0, -2 * dy], [0, 2 * dy], [-2 * dx, 0], [-2 * dx, -dy], [-2 * dx, dy]
        ];
        let fx = bx, fy = by;
        for (const [ox, oy] of tries) {
          const cx = lim(bx + ox, minX, Math.max(minX, maxRight - lb.w));
          const cy = lim(by + oy, minY, Math.max(minY, maxY - lb.h));
          if (!hits(cx, cy, lb.w, lb.h)) { fx = cx; fy = cy; break; }
        }
        lb.el.style.transform = `translate(${fx.toFixed(1)}px,${fy.toFixed(1)}px)`;
        placed.push([fx, fy, fx + lb.w, fy + lb.h]);
      }

      // 僅在展開動畫中或水珠流動時要求重繪
      if (Math.abs(S.targetGap - S.curGap) > 0.004 || (S.flowPts?.visible && !still)) {
        window.__tea.map.triggerRepaint();
      }
    },
    onRemove() {
      S.renderer = null;
      S.layerAdded = false;
    }
  };
}

function finishUnmount() {
  const tea = window.__tea, map = tea?.map;
  S.active = false; S.closing = false; S.curGap = 0; S.targetGap = 0;
  clearLabels(false);
  if (map) {
    if (map.getLayer(CUSTOM_LAYER_ID)) map.removeLayer(CUSTOM_LAYER_ID);
    setFootprint(map, null);
    setQuiet2D(map, false);
    if (S.savedTerrain && !map.getTerrain?.()) {
      try { map.setTerrain(S.savedTerrain); } catch (e) { /* ignore */ }
    }
    S.savedTerrain = null;
  }
  S.scene = null; S.layerAdded = false;
  document.body.classList.remove('l3-on');
  syncLayerUI();
}

/* ---------- 公開控制：從原地圖拉出某行政區五層分層 / 收合回平面 ---------- */
const nameOf = c => IX?.find(a => a[0] === c)?.[1] || window.__tea?.regions?.[c]?.name || '這一區';
function leanTo(code) {   // 按下去鏡頭就先靠過去，不等立體模型；記住原來的位置，取消或失敗時退回
  const map = window.__tea?.map; if (!map) return;
  if (!S.cam) S.cam = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
  const rg = IX?.find(a => a[0] === code)?.[2] || code, v = window.__tea.regions?.[rg]?.view;
  if (v) map.easeTo({ center: v.center, zoom: v.zoom, pitch: 50, bearing: -16, duration: still ? 0 : 1100, essential: true });
}
function undoPull(msg) {   // 退回按之前的畫面
  S.loadTok++; S.busy = false; S.want = null;
  if (S.cam) window.__tea?.map?.easeTo({ ...S.cam, duration: still ? 0 : 700, essential: true });
  S.cam = null; syncLayerUI(msg);
}
async function pullDistrict(code, plantId) {
  const tea = window.__tea; if (!tea) return;
  const tok = ++S.loadTok;
  S.busy = true; S.closing = false; S.want = code;
  syncLayerUI(); leanTo(code);

  try {
    if (!tea.ready) await new Promise(go => tea.onReady(go));
    if (!IX) { await getIndex(); if (tok !== S.loadTok) return; code = S.want = codeForRegion(code); }
    const [T3, ix, D] = await Promise.all([loadThree(), getIndex(), getDistrict(code)]);
    if (tok !== S.loadTok) return;
    S.code = code; S.D = D; S.box = D.box;
    S.NODE.clear();
    for (const [id, kind, name, lon, lat, p0] of D.nodes || []) { const live = tea.resPct?.(id); S.NODE.set(id, { id, kind, name, lon, lat, pct: live === undefined ? p0 : live }); }   // 蓄水率用每天更新的，不用檔案裡的舊值

    const cLon = (D.box[0] + D.box[2]) / 2, cLat = (D.box[1] + D.box[3]) / 2;
    S.mc = maplibregl.MercatorCoordinate.fromLngLat([cLon, cLat], 0);
    S.scale = S.mc.meterInMercatorCoordinateUnits();
    [S.x0, S.z1] = llToLocal(D.box[0], D.box[1]);
    [S.x1, S.z0] = llToLocal(D.box[2], D.box[3]);
    S.spanM = Math.max(Math.abs(S.x1 - S.x0), Math.abs(S.z1 - S.z0), 5000);
    S.stepH = S.spanM * 0.128;

    await loadDemForDistrict(D);
    if (tok !== S.loadTok) return;

    const map = tea.map;
    // 暫時關閉 MapLibre 原生地形與 2D 零碎點位圖示（保留底圖、山勢、河川、縣市界原樣），收合時完整復原
    if (!S.active) {
      S.savedTerrain = map.getTerrain?.() || tea.terrain;
      if (map.getTerrain?.()) map.setTerrain(null);
    }
    setQuiet2D(map, true);

    buildScene(T3, D);
    setFootprint(map, D);

    const pickPlant = plantId && D.P?.includes(plantId) ? plantId : (tea.primary && D.P?.includes(tea.primary) ? tea.primary : D.best || D.P?.[0]);
    if (pickPlant) selectPlant(pickPlant);

    if (!map.getLayer(CUSTOM_LAYER_ID)) {
      map.addLayer(createCustomLayer(T3));
      S.layerAdded = true;
    }

    S.active = true; S.busy = false; S.want = null; S.cam = null; S.solo = -1;
    S.targetGap = S.gapRatio;
    document.body.classList.add('l3-on');
    fillPlantSelect(D);
    syncLayerUI();

    // 鏡頭平滑傾斜對準被拉出分層的行政區（上方與右側預留空間給五層展開與編號標籤）
    const isWide = window.innerWidth > 860;
    if (!isWide && !$('pn-layers').hidden) tea.showPanel('layers');   // 手機：面板拉高過的話先放回矮的高度（app.css 的 body.l3-on），模型才有地方放
    const pad = tea.pad(), room = map.getContainer().clientHeight - pad.top - pad.bottom;
    map.fitBounds([[D.box[0], D.box[1]], [D.box[2], D.box[3]]], {
      padding: isWide
        ? { top: Math.max(pad.top + 185, 245), bottom: pad.bottom + 34, left: pad.left + 28, right: pad.right + 118 }
        : { top: pad.top + Math.round(room * .35), bottom: pad.bottom - 24, left: pad.left, right: pad.right },   // 手機：上面三成五留給拉開的五層，按看得到的高度算，不用固定像素
      pitch: 56, bearing: -16, duration: still ? 0 : 1200, essential: true
    });
    map.triggerRepaint();
  } catch (err) {
    if (tok !== S.loadTok) return;
    console.error('3D 分層載入失敗', err);
    undoPull(`${nameOf(code)}的立體分層沒有載到，已經退回原本的地圖。網路正常後再按一次。`);
  }
}

function foldBack() {
  if (!S.active) return;
  S.closing = true;
  S.targetGap = 0;
  S.solo = -1;
  clearLabels(false);
  const map = window.__tea?.map;
  if (map) {
    map.easeTo({ pitch: 32, bearing: 0, duration: still ? 0 : 750 });
    map.triggerRepaint();
  }
  syncLayerUI();
}

/* ---------- 面板 UI 綁定 ---------- */
function codeForRegion(rg) {
  if (!IX) return rg || 'hc';
  const exact = IX.find(a => a[0] === rg || a[2] === rg);
  return exact ? exact[0] : 'hc';
}

function fillPlantSelect(D) {
  const sel = $('l3Plant'); if (!sel || !D) return;
  sel.innerHTML = (D.P || []).map(id => `<option value="${esc(id)}">${esc(S.NODE.get(id)?.name || id)}</option>`).join('');
  sel.value = S.plant;
}

function syncLayerUI(msg) {
  const btn = $('l3Toggle'), ctrl = $('l3Controls'), topBtn = $('l3TopBtn');
  const active = S.active && !S.closing;
  if (btn) {
    btn.setAttribute('aria-busy', String(!!S.busy));
    btn.setAttribute('aria-pressed', String(active || S.busy));
    btn.textContent = S.busy ? `正在拉出${nameOf(S.want)}，按一下取消` : active ? '收合回平面地圖' : '從地圖拉出此區五層分層';
  }
  if (topBtn) topBtn.setAttribute('aria-pressed', String(active || S.busy));
  if (ctrl) ctrl.hidden = !active;
  const rgSel = $('l3Rg'); if (rgSel && (S.want || S.code)) rgSel.value = S.want || S.code;
  document.querySelectorAll('#l3Tabs button').forEach(b => {
    const v = +b.dataset.l3i;
    b.setAttribute('aria-pressed', String(S.solo === v));
  });
  const say = $('l3Say');
  if (say) {
    if (msg) say.textContent = msg;
    else if (S.busy) say.textContent = `鏡頭先靠過去，${nameOf(S.want)}的五層資料載入中。`;
    else if (!active) say.textContent = '選定任一行政區後，將該區地形、河川、水庫、淨水場與供水範圍直接從地圖垂直拉出，周邊縣市維持原樣。';
    else say.innerHTML = S.solo < 0 ? S.wholeTxt : esc(S.layerTxt[S.solo] || '');
  }
}

async function initUI() {
  const rgSel = $('l3Rg'), plantSel = $('l3Plant'), toggle = $('l3Toggle'), gap = $('l3Gap'), tabs = $('l3Tabs'), topBtn = $('l3TopBtn');
  if (!toggle) return;

  try {
    const ix = await getIndex();
    if (rgSel) {
      rgSel.innerHTML = ix.map(a => `<option value="${esc(a[0])}">${esc(a[1])}</option>`).join('');
      if (!S.busy) S.code = codeForRegion(window.__tea?.region || 'hc');
      rgSel.value = S.want || S.code;
    }
  } catch (e) { /* fallback */ }

  if (tabs) {
    tabs.innerHTML = `<button type="button" data-l3i="-1" aria-pressed="true">全部五層</button>`
      + LAYER_META.map((L, i) => `<button type="button" data-l3i="${i}" aria-pressed="false" style="--lc:${L.c}"><i>${L.num}</i>${esc(L.n)}</button>`).join('');
    tabs.querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        S.solo = +b.dataset.l3i;
        if (S.targetGap < 0.25) { S.gapRatio = S.targetGap = 1; if (gap) gap.value = '100'; }
        syncLayerUI();
        window.__tea?.map?.triggerRepaint();
      };
    });
  }

  toggle.onclick = () => {
    if (S.busy) undoPull();
    else if (S.active && !S.closing) foldBack();
    else pullDistrict(rgSel?.value || S.code);
  };

  if (rgSel) {
    rgSel.onchange = () => {
      if (S.busy || (S.active && !S.closing)) pullDistrict(rgSel.value);
      else S.code = rgSel.value;
    };
  }

  if (plantSel) {
    plantSel.onchange = () => {
      S.solo = -1;
      selectPlant(plantSel.value);
    };
  }

  if (gap) {
    gap.oninput = () => {
      S.gapRatio = Math.max(0.05, +gap.value / 100);
      S.targetGap = S.gapRatio;
      window.__tea?.map?.triggerRepaint();
    };
  }

  // 當使用者在原地圖切換縣市，若尚未鎖定拉出其他區，自動同步下拉選項
  window.__tea?.onRegion(rg => {
    const c = codeForRegion(rg);
    if (!S.active && !S.busy) { S.code = c; if (rgSel) rgSel.value = c; }
  });

  window.addEventListener('resize', () => {
    for (const lb of S.labels) { lb.w = 0; lb.h = 0; }
    if (S.active) window.__tea?.map?.triggerRepaint();
  });

  syncLayerUI();
}

function bindTop() {   // 右上角和手機選單的「分層 3D」：地圖還沒好也能按
  const topBtn = $('l3TopBtn'), mobBtn = $('l3MobBtn');
  if (topBtn) topBtn.onclick = () => {
    const tea = window.__tea; if (!tea) return;
    if (S.busy) return undoPull();
    if (S.active && !S.closing) return foldBack();
    tea.showPanel('layers');
    pullDistrict(codeForRegion(tea.region || S.code), tea.primary);
  };
  if (mobBtn) mobBtn.onclick = () => { document.body.classList.remove('menu'); topBtn?.click(); };
}
function boot3D() {
  if (!window.__tea) { setTimeout(boot3D, 80); return; }
  bindTop();
  window.__tea.onReady(() => initUI());
}
boot3D();
window.__layers3d = { pullDistrict, foldBack };
})();
