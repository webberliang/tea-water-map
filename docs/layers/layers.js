/* 茶水表｜分層 3D 地圖（12-25：從新竹擴到全台 22 縣市）
   同一塊地形疊五層：地形、河川與集水區、取水和水庫、淨水場、供水範圍。選一座淨水場，水沿著光柱一層一層往上走。
   網址 ?rg=縣市代號&plant=淨水場代號。每個縣市讀一個檔 ../tw/l/<代號>.json（lpack.py 產生）和 ../tw/dem 的地形圖磚，不動主地圖的程式。 */
(() => {
'use strict';
const $ = id => document.getElementById(id), T3 = window.THREE, QS = new URLSearchParams(location.search);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = () => innerWidth <= 860;
const get = u => fetch(u, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
const fail = t => { $('loading').hidden = false; $('loading').textContent = t; };
const LAYERS = [{ n: '地形', c: '#c9b98a' }, { n: '河川', c: '#4fb8e8' }, { n: '取水', c: '#5fe0ef' }, { n: '淨水場', c: '#ffc46b' }, { n: '供水範圍', c: '#8fe3a5' }];
const PAL = ['#3fb3c9', '#8d92f0', '#f0a354', '#4fcf9d', '#ee84a4', '#8ac65a', '#c58df0', '#d0a56c', '#6fa8dc', '#dd8f7d', '#bccb58', '#51c3c3', '#e3c04f', '#93b4ef', '#c79a55', '#92a4cc', '#7fd08a', '#d98fc6', '#a7b7a0', '#e08a5a'];
const GREY = '#6d7f83', isWell = k => k === 'well', isBall = k => k === 'spring' || k === 'sea' || k === 'fuliu' || k === 'desal';
let D, BOX, KX, KM, S = 100, SZ = 100, EX = 2, HM = 1, F = 1, TOP = 0; const KY = 110.6, NODE = new Map();   // KM＝1 公里幾個單位；HM＝1 公尺高幾個單位；F＝模型比新竹大多少（調鏡頭）
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const X = lon => ((lim(lon, BOX[0], BOX[2]) - BOX[0]) / (BOX[2] - BOX[0]) - .5) * S, Z = lat => (.5 - (lim(lat, BOX[1], BOX[3]) - BOX[1]) / (BOX[3] - BOX[1])) * SZ;
const ST = { gap: 0, want: 21, solo: -1, plant: '', spin: !still, th: -.62, ph: 1.16, d: 260, ty: 36, twant: 36, dwant: 260 };
const col = p => PAL[D.P.indexOf(p) % PAL.length] || GREY;
function setBox() {   // 長的縣市（屏東、臺東）和寬的縣市（雲林）都縮放到差不多大
  BOX = D.box; KX = Math.cos((BOX[1] + BOX[3]) / 2 * Math.PI / 180) * 111.32;
  const w = (BOX[2] - BOX[0]) * KX, h = (BOX[3] - BOX[1]) * KY; S = 100 / Math.sqrt(h / w); SZ = S * h / w; KM = S / w; F = Math.hypot(S, SZ) / 141;
}

/* ---------- 地形 ---------- */
const G = { n: 256, h: null };
async function loadDem() {   // z9 高程圖磚（1024 像素、terrarium 編碼）取需要的一塊，再取樣成 256×256
  const n = 512, T = 1024, tx = l => (l + 180) / 360 * n, ty = l => (1 - Math.asinh(Math.tan(l * Math.PI / 180)) / Math.PI) / 2 * n;
  const X0 = Math.floor(tx(BOX[0]) * T) - 2, Y0 = Math.floor(ty(BOX[3]) * T) - 2, W = Math.ceil(tx(BOX[2]) * T) + 2 - X0, H = Math.ceil(ty(BOX[1]) * T) + 2 - Y0;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, W, H);
  const ok = await Promise.all(D.dem.map(([x, y]) => fetch(`../tw/dem/9/${x}/${y}.png`).then(r => (r.ok ? r.blob() : null)).then(b => b && createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(b => { if (b) g.drawImage(b, x * T - X0, y * T - Y0); return !!b; }).catch(() => false)));
  const px = g.getImageData(0, 0, W, H).data, at = (x, y) => { const i = (lim(y, 0, H - 1) * W + lim(x, 0, W - 1)) * 4; return Math.max(0, px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768); };
  const N = G.n, h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const lon = BOX[0] + (BOX[2] - BOX[0]) * i / (N - 1), lat = BOX[3] - (BOX[3] - BOX[1]) * j / (N - 1), u = tx(lon) * T - X0 - .5, v = ty(lat) * T - Y0 - .5, a = Math.floor(u), b = Math.floor(v), f = u - a, k = v - b;
    h[j * N + i] = (at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - k) + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * k; if (h[j * N + i] > TOP) TOP = h[j * N + i];
  }
  G.h = h; EX = Math.round(lim((D.main === 'ph' || D.main === 'km' ? 4.5 : 11) / Math.max(.01, TOP / 1000 * KM), 1, 8) * 2) / 2; HM = KM / 1000 * EX; return ok.every(Boolean);
}
const elev = (lon, lat) => { const N = G.n, u = Math.max(0, Math.min(N - 1.001, (lon - BOX[0]) / (BOX[2] - BOX[0]) * (N - 1))), v = Math.max(0, Math.min(N - 1.001, (BOX[3] - lat) / (BOX[3] - BOX[1]) * (N - 1))), i = u | 0, j = v | 0, f = u - i, k = v - j, h = G.h; return (h[j * N + i] * (1 - f) + h[j * N + i + 1] * f) * (1 - k) + (h[(j + 1) * N + i] * (1 - f) + h[(j + 1) * N + i + 1] * f) * k; };
const Y = (lon, lat) => elev(lon, lat) * HM;
function reliefGeo(step) {
  const N = Math.floor((G.n - 1) / step) + 1, pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = i / (N - 1), b = j / (N - 1); pos[k * 3] = (a - .5) * S; pos[k * 3 + 1] = G.h[Math.min(G.n - 1, Math.round(b * (G.n - 1))) * G.n + Math.min(G.n - 1, Math.round(a * (G.n - 1)))] * HM; pos[k * 3 + 2] = (b - .5) * SZ; uv[k * 2] = a; uv[k * 2 + 1] = 1 - b; }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('uv', new T3.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function skirt(depth) {   // 模型的四面側邊
  const N = G.n, P = [], I = [], C = [], edge = (f, n) => { const s = P.length / 3; for (let i = 0; i < n; i++) { const [x, y, z] = f(i); const sea = y < .02; P.push(x, y, z, x, -depth, z); C.push(...(sea ? [.2, .4, .5] : [.62, .53, .42]), ...(sea ? [.06, .14, .19] : [.2, .17, .15])); if (i) { const a = s + i * 2; I.push(a - 2, a - 1, a, a, a - 1, a + 1); } } };
  const p = (i, j) => [(i / (N - 1) - .5) * S, G.h[j * N + i] * HM, (j / (N - 1) - .5) * SZ];
  edge(i => p(i, N - 1), N); edge(i => p(N - 1, N - 1 - i), N); edge(i => p(N - 1 - i, 0), N); edge(i => p(0, i), N);
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  return new T3.Mesh(g, new T3.MeshLambertMaterial({ vertexColors: true, side: T3.DoubleSide }));
}

/* ---------- 每一層的貼圖：同一塊地形，畫上不同的東西 ---------- */
function sheet(draw, k = 1) {   // 長邊固定像素，長條形的縣市也一樣清楚
  const L = (narrow() ? 1024 : 1536) * k, w = Math.round(S >= SZ ? L : L * S / SZ), cv = document.createElement('canvas'); cv.width = w; cv.height = Math.round(w * SZ / S);
  const g = cv.getContext('2d'); g.lineJoin = g.lineCap = 'round'; draw(g, cv.width, cv.height, w / 1536 * 100 / S); const t = new T3.CanvasTexture(cv); t.anisotropy = 4; return t;
}
const pen = (g, w, h) => {
  const x = l => (l - BOX[0]) / (BOX[2] - BOX[0]) * w, y = l => (BOX[3] - l) / (BOX[3] - BOX[1]) * h, trace = cs => cs.forEach((c, i) => (i ? g.lineTo(x(c[0]), y(c[1])) : g.moveTo(x(c[0]), y(c[1]))));
  return { poly(ps, fill, stroke, lw) { g.beginPath(); for (const p of ps) for (const r of p) { trace(r); g.closePath(); } if (fill) { g.fillStyle = fill; g.fill('evenodd'); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } },
    line(l, stroke, lw) { g.beginPath(); trace(l); g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
};
const HYP = [[0, 196, 207, 168], [80, 176, 196, 146], [300, 140, 168, 116], [800, 112, 138, 98], [1500, 122, 124, 100], [2200, 160, 150, 132], [3200, 232, 228, 220]];
const hyp = m => { let i = 1; while (i < HYP.length - 1 && m > HYP[i][0]) i++; const a = HYP[i - 1], b = HYP[i], t = Math.max(0, Math.min(1, (m - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t); };
const groundTex = () => sheet((g, W, H, u) => {
  const N = 512, c = document.createElement('canvas'), m = document.createElement('canvas'); c.width = c.height = m.width = m.height = N;
  const mg = m.getContext('2d'), mp = pen(mg, N, N); mg.fillStyle = '#000'; mg.fillRect(0, 0, N, N); mp.poly(D.land, 'rgb(90,0,0)', 'rgb(90,0,0)', 1); for (const t of D.towns) mp.poly(t[3], 'rgb(255,0,0)', 'rgb(255,0,0)', 1);
  const M = mg.getImageData(0, 0, N, N).data, cg = c.getContext('2d'), im = cg.createImageData(N, N), q = .17 / KM, qx = q / KX, qy = q / KY;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const lon = BOX[0] + (BOX[2] - BOX[0]) * i / N, lat = BOX[3] - (BOX[3] - BOX[1]) * j / N, k = (j * N + i) * 4, land = M[k];
    let cc = land < 40 ? [38, 82, 104] : hyp(elev(lon, lat));
    if (land >= 40) { const s = lim(1 + (Y(lon + qx, lat - qy) - Y(lon - qx, lat + qy)) * .55, .62, 1.25); cc = cc.map(v => v * s); if (land < 180) { const y = (cc[0] + cc[1] + cc[2]) / 3; cc = cc.map(v => (v * .25 + y * .75) * .5 + 14); } }
    im.data[k] = cc[0]; im.data[k + 1] = cc[1]; im.data[k + 2] = cc[2]; im.data[k + 3] = 255;
  }
  cg.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H);
  const p = pen(g, W, H);
  for (const l of D.roads) p.line(l, 'rgba(255,250,235,.5)', 1.5 * u);
  for (const t of D.towns) p.poly(t[3], null, 'rgba(30,48,40,.5)', 1.8 * u);
  for (const [r, l] of D.riv) if (r === 1) p.line(l, 'rgba(70,150,190,.75)', 2.6 * u);
  for (const r of D.resw) p.poly(r[1], 'rgba(70,150,190,.9)');
});
function holo(g, W, H, u, c) {   // 每一層淡淡的底：鄉鎮界和外框，看得出是同一塊地
  const p = pen(g, W, H); for (const t of D.towns) p.poly(t[3], c + '17', c + '66', 1.8 * u); return p;
}
/* ---------- 立體物件 ---------- */
const mat = (c, o = 1, e = 0) => new T3.MeshLambertMaterial({ color: c, transparent: o < 1, opacity: o, emissive: c, emissiveIntensity: e });
function tube(pts, r, m, seg) { const c = new T3.CatmullRomCurve3(pts, false, 'centripetal'); return new T3.Mesh(new T3.TubeGeometry(c, seg || Math.min(400, Math.max(8, pts.length * 3)), r, 6), m); }
const thin = (cs, un) => { const o = [], km = un / KM; let l = null; for (const c of cs) { if (l && Math.hypot((c[0] - l[0]) * KX, (c[1] - l[1]) * KY) < km) continue; o.push(c); l = c; } if (cs.length && o[o.length - 1] !== cs[cs.length - 1]) o.push(cs[cs.length - 1]); return o; };   // un＝模型上隔多少單位取一點
const drape = (cs, up) => thin(cs, .6).map(([x, y]) => new T3.Vector3(X(x), Y(x, y) + up, Z(y)));
function dashes(pts, r, m) {   // 推定的管線：一段一段的管子
  const g = new T3.Group(); if (pts.length < 2) return g; const c = new T3.CatmullRomCurve3(pts, false, 'centripetal'), L = c.getLength(), n = Math.max(1, Math.round(L / 1.5)); if (!(L > .05)) return g;
  for (let i = 0; i < n; i++) { const a = c.getPointAt(i / n), b = c.getPointAt((i + .6) / n), d = b.clone().sub(a), k = new T3.Mesh(CYL, m); k.position.copy(a).addScaledVector(d, .5); k.scale.set(r, d.length(), r); k.quaternion.setFromUnitVectors(UP, d.normalize()); g.add(k); }
  return g;
}
let CYL, UP, GROUPS = [], SEL3 = null, FLOW = null, LB = [];
const shapes = ps => ps.map(p => { const f = r => thin(r, .1).map(c => new T3.Vector2(X(c[0]), -Z(c[1]))), s = new T3.Shape(f(p[0])); for (const h of p.slice(1)) { const q = f(h); if (q.length > 3) s.holes.push(new T3.Path(q)); } return s; });
const cen = ps => { let a = 0, b = 0, n = 0; for (const p of ps) for (const c of p[0]) { a += c[0]; b += c[1]; n++; } return [a / n, b / n]; };
function plantHouse(c, big) {   // 淨水場：廠房加兩個沉澱池
  const g = new T3.Group(), s = big ? 2 : 1.3, w = mat('#f4efe2', 1, .25), r = mat(c, 1, big ? .55 : .2), wtr = mat('#58cfe6', 1, .5);
  const b = new T3.Mesh(new T3.BoxGeometry(1.5, .8, 1), w); b.position.set(-.55, .4, 0); const t = new T3.Mesh(new T3.CylinderGeometry(.01, .98, .55, 4), r); t.rotation.y = Math.PI / 4; t.scale.set(1.12, 1, .78); t.position.set(-.55, 1.07, 0); g.add(b, t);
  for (const z of [-.55, .55]) { const k = new T3.Mesh(new T3.CylinderGeometry(.46, .46, .34, 20), w), q = new T3.Mesh(new T3.CylinderGeometry(.38, .38, .36, 20), wtr); k.position.set(.85, .17, z); q.position.set(.85, .19, z); g.add(k, q); }
  g.scale.setScalar(s); return g;
}
function mark(kind, k, m) {   // 尖塔＝河裡取水、圓筒＝水井、圓球＝湧泉、伏流水和海水
  const g = isWell(kind) ? new T3.CylinderGeometry(.5 * k, .5 * k, 1.1 * k, 14) : isBall(kind) ? new T3.SphereGeometry(.62 * k, 14, 10) : new T3.ConeGeometry(.55 * k, 1.9 * k, 6), h = new T3.Mesh(g, m); h.userData.h = (isWell(kind) ? .55 : isBall(kind) ? .62 : .95) * k; return h;
}
const LY = [0, 0, 0, 0, 0], layerY = i => LY[i] + (i ? .25 : 0);
function label(layer, lon, lat, up, html, cls, c, when) { const el = document.createElement('span'); el.className = cls; if (c) el.style.setProperty('--c', c); el.innerHTML = html; $('labels').append(el); const o = { el, layer, x: X(lon), y: (layer === 4 ? 0 : Y(lon, lat)) + up, z: Z(lat), when, sm: cls === 'lb-sm' }; LB.push(o); return o; }
const short = n => n.name.replace(/淨水場(群)?$/, '') || n.name;

function build(scene) {
  CYL = new T3.CylinderGeometry(1, 1, 1, 7); UP = new T3.Vector3(0, 1, 0);
  const fine = reliefGeo(1), rough = reliefGeo(2);
  GROUPS = LAYERS.map(() => { const g = new T3.Group(); scene.add(g); return g; });
  const put = (i, tex) => { const m = new T3.Mesh(rough, new T3.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T3.DoubleSide })); m.renderOrder = i * 2; GROUPS[i].add(m); return m; };
  // 1 地形
  GROUPS[0].add(new T3.Mesh(fine, new T3.MeshLambertMaterial({ map: groundTex() })), skirt(5));
  // 2 河川與集水區
  put(1, sheet((g, W, H, u) => { const p = holo(g, W, H, u, '#4fb8e8'); for (const c of D.cat) p.poly(c[1], 'rgba(95,214,220,.16)', 'rgba(130,230,240,.55)', 2 * u); for (const [r, l] of D.riv) p.line(l, r === 1 ? 'rgba(80,190,245,.95)' : 'rgba(80,190,245,.5)', (r === 1 ? 4 : 1.7) * u); }));
  const rm = mat('#4fb8e8', 1, .45); for (const [r, l] of D.riv) if (r === 1) { const q = drape(l, .12); if (q.length > 3) GROUPS[1].add(tube(q, .18, rm)); }
  // 3 取水和水庫
  put(2, sheet((g, W, H, u) => holo(g, W, H, u, '#5fe0ef')));
  const wm = new T3.MeshPhongMaterial({ color: '#2fa4d8', emissive: '#1673a8', emissiveIntensity: .5, transparent: true, opacity: .92, shininess: 90 }), seen = new Set(), full = 3.4;
  for (const [id, ps] of D.resw) {
    const n = NODE.get(id), c = cen(ps), y = Y(c[0], c[1]), pct = n?.pct;
    for (const s of shapes(ps)) {
      const e = new T3.ExtrudeGeometry(s, { depth: full, bevelEnabled: false }); e.rotateX(-Math.PI / 2);
      const m = new T3.Mesh(e, wm); m.position.y = y + .05; m.scale.y = pct == null ? .12 : Math.max(.05, pct / 100); GROUPS[2].add(m);
      if (pct != null) { const b = new T3.LineSegments(new T3.EdgesGeometry(e, 88), new T3.LineBasicMaterial({ color: '#b9f2fb', transparent: true, opacity: .4 })); b.position.y = y + .05; GROUPS[2].add(b); }
    }
    if (n && !seen.has(id)) { seen.add(id); label(2, n.lon, n.lat, pct == null ? 1.6 : full + 1.4, `${esc(n.name)}${pct != null ? `<small>${Math.round(pct)}%</small>` : ''}`, 'lb-pt', '#5fe0ef', () => ST.solo === 2 || (ST.solo < 0 && INVOLVED.has(id))); }
  }
  const nm = mat('#d8fbff', 1, .5);
  for (const n of NODE.values()) if (n.kind !== 'plant') {
    if (n.kind === 'reservoir') { if (!seen.has(n.id)) { const m = mark('sea', 1, mat('#2fa4d8', 1, .5)); m.position.set(X(n.lon), Y(n.lon, n.lat) + m.userData.h, Z(n.lat)); GROUPS[2].add(m); label(2, n.lon, n.lat, 2.4, esc(n.name), 'lb-pt', '#5fe0ef', () => ST.solo === 2 || (ST.solo < 0 && INVOLVED.has(n.id))); } continue; }
    const m = mark(n.kind, 1, nm); m.position.set(X(n.lon), Y(n.lon, n.lat) + m.userData.h, Z(n.lat)); GROUPS[2].add(m); label(2, n.lon, n.lat, 2.7, esc(n.name), 'lb-sm', '', () => ST.solo === 2 && !INVOLVED.has(n.id));
  }
  const pm = mat('#9fd9e6', 1, .35); for (const [, r, l] of D.paths) if (!r) GROUPS[2].add(dashes(drape(l, .35), .1, pm));
  // 4 淨水場與跨區送水
  put(3, sheet((g, W, H, u) => holo(g, W, H, u, '#ffc46b')));
  for (const id of D.P) { const n = NODE.get(id), h = plantHouse(col(id), false); h.position.set(X(n.lon), Y(n.lon, n.lat) + .05, Z(n.lat)); h.userData.id = id; GROUPS[3].add(h); label(3, n.lon, n.lat, 3.2, esc(short(n)), 'lb-sm', '', () => ST.solo === 3 && id !== ST.plant); }
  const sg = new T3.SphereGeometry(.42, 10, 8), sm = D.P.map(p => mat(col(p), 1, .45)); for (const [, lon, lat, i] of D.subs) { const m = new T3.Mesh(sg, sm[i]); m.position.set(X(lon), Y(lon, lat) + .42, Z(lat)); GROUPS[3].add(m); }
  const vm = mat('#a99cff', 1, .5);
  for (const [a, b] of D.arc) { const p = new T3.Vector3(X(a[0]), Y(a[0], a[1]) + .4, Z(a[1])), q = new T3.Vector3(X(b[0]), Y(b[0], b[1]) + .4, Z(b[1])), m = p.clone().add(q).multiplyScalar(.5); if (p.distanceTo(q) < 2) continue; m.y += p.distanceTo(q) * .32; GROUPS[3].add(tube([p, m, q], .16, vm, 60)); }
  // 5 供水範圍
  const flat = new T3.Mesh(new T3.PlaneGeometry(S, SZ), new T3.MeshBasicMaterial({ map: sheet((g, W, H, u) => holo(g, W, H, u, '#8fe3a5'), .66), transparent: true, depthWrite: false, side: T3.DoubleSide })); flat.rotation.x = -Math.PI / 2; flat.renderOrder = 8; GROUPS[4].add(flat);
  for (const [pi, n, ps, t] of D.sup) { const m = new T3.Mesh(new T3.ExtrudeGeometry(shapes(ps), { depth: 1, bevelEnabled: false }), mat(pi.length ? PAL[pi[0] % PAL.length] : GREY, .9, .2)); m.rotation.x = -Math.PI / 2; m.scale.z = .35; m.userData = { ps: pi.map(i => D.P[i]), n, t, c: cen(ps) }; GROUPS[4].add(m); }
  for (const t of D.towns) label(4, t[1], t[2], .8, esc(t[0]), 'lb-sm', '', () => ST.solo === 4);
  // 四角的立柱：看得出上下是對齊的
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const m = new T3.Mesh(CYL, new T3.MeshBasicMaterial({ color: '#bfeaf2', transparent: true, opacity: .28 })); m.position.set(a * S / 2, 0, b * SZ / 2); scene.add(m); POSTS.push(m); }
  LAYERS.forEach((L, i) => { const o = label(i, BOX[0], BOX[1], 0, `<i>${i + 1}</i>${esc(L.n)}`, 'lb-layer', L.c, () => ST.solo < 0 || ST.solo === i); o.corner = 1; o.y = 1.2; });
}
const POSTS = []; let INVOLVED = new Set(), RDAY = '';

/* ---------- 每一層的說明：依這個縣市有什麼來寫 ---------- */
function words() {
  const kinds = new Set([...NODE.values()].map(n => n.kind)), top = TOP >= 500 ? Math.round(TOP / 100) * 100 : Math.round(TOP / 10) * 10, isl = ['ph', 'km', 'lc'].includes(D.main), hasPct = D.nodes.some(n => n[5] != null), noPct = D.nodes.some(n => n[1] === 'reservoir' && n[5] == null);
  LAYERS[0].say = `這張圖裡最高約 ${top.toLocaleString()} 公尺。雨下在高處，往低處流。`;
  LAYERS[1].say = isl ? '島上沒有大河，雨水流一下就到海邊。水主要靠水庫、水井和海水淡化。' : `藍線是河，粗的是主要河川。${D.cat.length ? '淡色的一片是集水區：下在裡面的雨，會流到取水的地方。' : ''}`;
  const a = []; if (['intake', 'weir'].some(k => kinds.has(k))) a.push('尖塔是從河裡取水的地方'); if (kinds.has('well')) a.push('圓筒是水井'); const b = [['spring', '湧泉'], ['fuliu', '伏流水'], ['sea', '抽海水的地方'], ['desal', '海水淡化廠']].filter(q => kinds.has(q[0])).map(q => q[1]); if (b.length) a.push('圓球是' + b.join('、'));
  LAYERS[2].say = `${a.length ? a.join('，') + '。' : ''}${hasPct ? `藍色水塊是水庫，高度是蓄水率${RDAY ? `（${+RDAY.slice(5, 7)}/${+RDAY.slice(8, 10)} 的資料）` : ''}${noPct ? '；沒有寫百分比的，這裡沒有它的蓄水率' : ''}。` : kinds.has('reservoir') ? '藍色一片是水庫。' : ''}${D.paths.some(p => !p[1]) ? '虛線是送原水的管子，位置多半是推定的。' : ''}`;
  LAYERS[3].say = `每座小房子是一座淨水場，水在這裡變乾淨。${D.subs.length ? '小圓點是併在一起算的小淨水場和深井。' : ''}${D.arc.length ? '紫色弧線是跨區支援的水，是示意。' : ''}`;
  LAYERS[4].say = `同一個顏色，喝同一座淨水場的水。由好幾座一起供水的地方，用排第一的那座上色。${D.sup.some(s => !s[0].length) ? '灰色是官方沒有寫清楚的地方。' : ''}`;
  $('src').textContent = `高低放大約 ${EX} 倍。資料：內政部地形、水利署、自來水公司（處）、環境部、© OpenStreetMap 貢獻者`;
}

/* ---------- 選淨水場：畫出這條水路 ---------- */
function setPlant(pid, scene) {
  ST.plant = pid; if (SEL3) { SEL3.forEach(o => o.g.remove(o.m)); } SEL3 = []; LB.filter(l => l.sel).forEach(l => l.el.remove()); LB = LB.filter(l => !l.sel); FLOW = null; INVOLVED = new Set();
  const n = NODE.get(pid), ch = D.ch[pid], c = col(pid), pi = D.P.indexOf(pid), add = (i, m) => { GROUPS[i].add(m); SEL3.push({ g: GROUPS[i], m }); return m; };
  const steps = ch.seq.map(s => s.map(i => NODE.get(i)).filter(Boolean)).filter(s => s.length), all = [...new Set(steps.flat())], ink = all.filter(x => x.kind !== 'reservoir');
  all.forEach(x => INVOLVED.add(x.id));
  // 集水區亮起來
  const cs = new Set(ch.cat), cm = mat('#a8f0ff', 1, .8); for (const [id, ps] of D.cat) if (cs.has(id)) for (const p of ps) { const l = drape(p[0], .3); if (l.length > 3) add(1, tube([...l, l[0]], .16, cm)); }
  const riv = D.paths.filter(p => p[0] === pi && p[1]).map(p => p[2]), pipes = D.paths.filter(p => p[0] === pi && !p[1]).map(p => p[2]), rm = mat('#7fe0ff', 1, .9), hot = mat('#e6fdff', 1, .9);
  for (const l of riv) { const q = drape(l, .3); if (q.length > 1) add(1, tube(q, .42, rm)); }
  for (const l of pipes) add(2, dashes(drape(l, .55), .24, hot));
  const im = mat('#ffffff', 1, .8); for (const i of ink) { const m = add(2, mark(i.kind, 1.65, im)); m.position.set(X(i.lon), Y(i.lon, i.lat) + m.userData.h, Z(i.lat)); }
  const h = add(3, plantHouse(c, true)); h.position.set(X(n.lon), Y(n.lon, n.lat) + .05, Z(n.lat)); GROUPS[3].children.forEach(k => { if (k.userData.id) k.visible = k.userData.id !== pid; });
  let sx = 0, sz = 0, cnt = 0; const tw = new Set(); for (const k of GROUPS[4].children) if (k.userData.ps) { const on = k.userData.ps.includes(pid); k.scale.z = on ? 1.9 : .3; k.material.opacity = on ? .97 : .4; if (on) { const q = k.userData; sx += X(q.c[0]) * q.n; sz += Z(q.c[1]) * q.n; cnt += q.n; tw.add(q.t); } }
  const tags = [...ink.slice(0, 4).map(i => [2, i, 3.9, i.name]), [3, n, 4.2, n.name]]; for (const [i, q, up, t] of tags) label(i, q.lon, q.lat, up, esc(t), 'lb-pt', LAYERS[i].c, () => ST.solo < 0 || ST.solo === i).sel = 1;
  // 光柱：同一個地點，往上一層投影
  const beams = [], beam = (q, a, b, cc) => beams.push({ x: X(q.lon), z: Z(q.lat), a, b, y0: Y(q.lon, q.lat), y1: b === 4 ? 0 : Y(q.lon, q.lat), col: cc });
  for (const q of all) { beam(q, 0, 1, '#5fbfe8'); beam(q, 1, 2, '#5fe0ef'); } beam(n, 2, 3, '#ffd48a'); beam(n, 3, 4, '#a5f0b7');
  BEAMS.forEach(b => scene.remove(b.m)); BEAMS = beams.map(b => { const m = new T3.Mesh(CYL, new T3.MeshBasicMaterial({ color: b.col, transparent: true, opacity: .42, blending: T3.AdditiveBlending, depthWrite: false })); m.renderOrder = 20; scene.add(m); return { ...b, m }; });
  // 水珠走的路：河 → 取水口 → 上一層 → 水庫或管線 → 淨水場 → 供水範圍
  const path = [], P = (lon, lat, i, up = .6) => path.push({ x: X(lon), z: Z(lat), h: (i === 4 ? 2 : Y(lon, lat)) + up, i }), dk = (q, t) => Math.hypot((q[0] - t.lon) * KX, (q[1] - t.lat) * KY), left = [...riv];
  for (const s of steps) {
    const t = s[0], far = t.kind === 'reservoir' ? 9 : 3; let b = null; for (const l of left) for (const e of [0, 1]) { const d = dk(e ? l[l.length - 1] : l[0], t); if (d < far && (!b || d < b.d)) b = { d, l, e }; }
    if (b) { left.splice(left.indexOf(b.l), 1); thin(b.e ? b.l : [...b.l].reverse(), 1.8).forEach(q => P(q[0], q[1], 1)); }
    if (!path.length || b) P(t.lon, t.lat, 1); P(t.lon, t.lat, 2, t.kind === 'reservoir' && t.pct != null ? 3.4 : 1.4);
  }
  P(n.lon, n.lat, 2); P(n.lon, n.lat, 3, 1.6); P(n.lon, n.lat, 4, .4); if (cnt) path.push({ x: sx / cnt, z: sz / cnt, h: 2.6, i: 4 });
  FLOW = path.length > 2 ? path : null;
  const nm = [], pushN = x => { if (nm[nm.length - 1] !== x) nm.push(x); }; for (const s of steps) pushN(s[0].kind === 'sea' ? '海水' : s.length > 3 ? `${esc(s[0].name)}等 ${s.length} 處` : [...new Set(s.map(x => esc(x.name)))].join('、')); pushN(esc(n.name));
  const area = !cnt ? '' : D.vill ? `供水範圍有 <b>${cnt} 個村里</b>` : D.only ? `供應<b>${esc(D.only)}</b>` : tw.size <= 3 ? `供應<b>${[...tw].map(esc).join('、')}</b>` : `供水範圍有 <b>${tw.size} 個鄉鎮市區</b>`;
  WHOLE = `${nm.length > 1 ? `${nm[0] === '海水' ? '' : '水從'}${nm.map(x => `<b>${x}</b>`).join(' → ')}` : ch.gw ? `水從地下抽上來，在<b>${esc(n.name)}</b>處理` : `水在<b>${esc(n.name)}</b>變乾淨`}${area ? '，' + area : ''}。亮的直線是同一個地點，往上一層投影。`;
  $('plantSel').value = pid; say();
}
let BEAMS = [], WHOLE = '';
const say = () => { $('say').innerHTML = ST.solo < 0 ? WHOLE : esc(LAYERS[ST.solo].say); };
function sync() {
  document.querySelectorAll('#tabs button').forEach((b, i) => b.setAttribute('aria-pressed', String(ST.solo === i)));
  $('foldBtn').setAttribute('aria-pressed', String(ST.want < 2)); $('foldBtn').textContent = ST.want < 2 ? '分開五層' : '疊回一張'; $('spinBtn').setAttribute('aria-pressed', String(ST.spin)); $('spinBtn').textContent = ST.spin ? '停止旋轉' : '自動旋轉';
  GROUPS.forEach((g, i) => { g.visible = ST.solo < 0 || ST.solo === i || i === 0; }); say(); frame();
}
function frame() {   // 依畫面形狀決定鏡頭距離，讓五層展開後完整落在視窗中央
  const open = ST.want > 2, one = ST.solo >= 0, a = innerWidth / innerHeight, m = narrow();
  ST.twant = one ? 8 : open ? ST.want * 4 * .50 : 2; ST.dwant = Math.max(one ? 205 * F : open ? 310 * Math.max(1, F * .98) : 205 * F, (one ? 178 : 214) * F / Math.min(a, 1.15)) * (m ? 1.04 : 1);
}

async function boot() {
  const ix = await get('../tw/l/index.json'); if (!T3) return fail('立體模型的程式沒有載入，請重新整理。'); if (!ix) return fail('資料讀不到，請重新整理。');
  const want = QS.get('rg') || 'hc', town = (QS.get('town') || '').slice(0, -1), me = ix.find(a => a[0] === want) || ix.find(a => a[2] === want && town && a[1].endsWith(town)) || ix.find(a => a[2] === want) || ix.find(a => a[0] === 'hc'), rs = $('rgSel');
  rs.innerHTML = ix.map(a => `<option value="${a[0]}">${esc(a[1])}</option>`).join(''); rs.value = me[0]; rs.onchange = () => { location.replace('?rg=' + rs.value); };
  document.title = `茶水表｜分層看${me[1]}`; $('h1').textContent = `分層看${me[1]}`; $('back').href = '../index.html' + (me[2] === 'hc' ? '' : '#' + me[2]);
  let R; try { R = new T3.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return fail('這個瀏覽器開不了 3D 畫面，請換一個瀏覽器，或回地圖看水路。'); }
  D = await get(`../tw/l/${me[0]}.json`); if (!D?.P?.length) return fail('資料讀不到，請重新整理。');
  setBox(); if (!await loadDem() && !(TOP > 0)) return fail('地形讀不到，請重新整理。');
  const live = await get('../data/reservoirs.json'), RP = new Map((live?.items || []).map(r => ['r-' + r.id, r]));   // 蓄水率用每天更新的，不用檔案裡的舊值
  RDAY = (live?.items || []).map(r => r.observed.slice(0, 10)).sort().pop() || '';
  D.nodes.forEach(n => { if (RP.has(n[0])) n[5] = RP.get(n[0]).pct ?? null; });
  for (const [id, kind, name, lon, lat, pct] of D.nodes) NODE.set(id, { id, kind, name, lon, lat, pct });
  const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(32, 1, 1, 1500);
  scene.add(new T3.HemisphereLight('#dcecf2', '#4a443c', .62)); const sun = new T3.DirectionalLight('#fff0d6', .5); sun.position.set(-60, 120, -50); scene.add(sun);
  words(); build(scene);
  const sel = $('plantSel'); for (const id of D.P) { const o = document.createElement('option'); o.value = id; o.textContent = NODE.get(id).name; sel.append(o); }
  $('tabs').innerHTML = LAYERS.map((L, i) => `<button type="button" style="--c:${L.c}" aria-pressed="false"><i>${i + 1}</i>${esc(L.n)}</button>`).join('');
  document.querySelectorAll('#tabs button').forEach((b, i) => b.onclick = () => { ST.solo = ST.solo === i ? -1 : i; if (ST.want < 2) ST.want = 21; sync(); });
  $('foldBtn').onclick = () => { ST.want = ST.want < 2 ? 21 : .45; ST.solo = -1; sync(); }; $('spinBtn').onclick = () => { ST.spin = !ST.spin; sync(); };
  sel.onchange = () => { ST.solo = -1; setPlant(sel.value, scene); sync(); };
  const q = QS.get('plant'); setPlant(D.P.includes(q) ? q : D.best, scene);
  // 水珠
  const NP = still ? 26 : 70, pg = new T3.BufferGeometry(), pp = new Float32Array(NP * 3); pg.setAttribute('position', new T3.BufferAttribute(pp, 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 64; const dg = dc.getContext('2d'), gr = dg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.35, 'rgba(150,240,255,.95)'); gr.addColorStop(1, 'rgba(80,200,255,0)'); dg.fillStyle = gr; dg.fillRect(0, 0, 64, 64);
  const pts = new T3.Points(pg, new T3.PointsMaterial({ size: 2.7, map: new T3.CanvasTexture(dc), transparent: true, depthWrite: false, depthTest: false, blending: T3.AdditiveBlending })); pts.frustumCulled = false; pts.renderOrder = 30; scene.add(pts);
  // 操作
  const el = $('stage'), P = new Map(), dmin = 60, dmax = 560 * Math.max(1, F); let pin = 0;
  el.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); el.classList.add('drag'); if (ST.spin) { ST.spin = false; sync(); } if (P.size === 2) { const [a, b] = [...P.values()]; pin = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  el.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o) return; if (P.size === 1) { ST.th -= (e.clientX - o[0]) * .006; ST.ph = lim(ST.ph - (e.clientY - o[1]) * .005, .12, 1.5); } P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pin) ST.dwant = ST.d = lim(ST.d * pin / d, dmin, dmax); pin = d; } });
  const up = e => { P.delete(e.pointerId); pin = 0; if (!P.size) el.classList.remove('drag'); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); ST.dwant = lim(ST.dwant * Math.exp(e.deltaY * .0012), dmin, dmax); }, { passive: false });
  const size = () => { const w = el.clientWidth, h = el.clientHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, narrow() ? 2 : 1.75)); R.setSize(w, h, false); cam.aspect = w / h; const pb = narrow() ? document.querySelector('.panel').offsetHeight : 0; cam.setViewOffset(w, h, narrow() ? 0 : -w * .085, narrow() ? pb * .46 : -h * .02, w, h); cam.updateProjectionMatrix(); frame(); };
  addEventListener('resize', size); size(); sync(); ST.d = ST.dwant; ST.ty = ST.twant; if (still) { ST.gap = ST.want; LY.forEach((_, i) => { LY[i] = i * ST.want; }); }
  $('loading').hidden = true;
  const v = new T3.Vector3(); let t0 = performance.now(), run = 0;
  const tick = t => {
    requestAnimationFrame(tick); if (document.hidden) { t0 = t; return; } const dt = Math.min(60, t - t0); t0 = t;
    const k = still ? 1 : 1 - Math.exp(-dt * .0042); ST.gap += (ST.want - ST.gap) * k; for (let i = 1; i < 5; i++) LY[i] += ((ST.solo === i ? 17 : i * ST.want) - LY[i]) * k; ST.d += (ST.dwant - ST.d) * k; ST.ty += (ST.twant - ST.ty) * k; if (ST.spin) ST.th += dt * .00009;
    GROUPS.forEach((g, i) => { g.position.y = layerY(i); }); const H = layerY(4); POSTS.forEach(m => { m.position.y = H / 2; m.scale.set(.09, Math.max(.01, H), .09); m.visible = ST.solo < 0 && H > 4; });
    const all = ST.solo < 0 && ST.gap > 3; BEAMS.forEach(b => { const a = layerY(b.a) + b.y0, c = layerY(b.b) + b.y1; b.m.position.set(b.x, (a + c) / 2, b.z); b.m.scale.set(.3, Math.max(.01, c - a), .3); b.m.visible = all; });
    if (FLOW) { const q = FLOW.map(p => [p.x, layerY(p.i) + p.h, p.z]), L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2])); if (!still) run += dt * .013; const T = L[L.length - 1];
      for (let i = 0; i < NP; i++) { const s = (run + T * i / NP) % T; let j = 1; while (j < L.length - 1 && L[j] < s) j++; const f = (s - L[j - 1]) / Math.max(1e-6, L[j] - L[j - 1]); for (let a = 0; a < 3; a++) pp[i * 3 + a] = q[j - 1][a] + (q[j][a] - q[j - 1][a]) * f; } pg.attributes.position.needsUpdate = true; }
    pts.visible = !!FLOW && ST.solo < 0;
    cam.position.set(Math.sin(ST.th) * Math.sin(ST.ph) * ST.d, ST.ty + Math.cos(ST.ph) * ST.d, Math.cos(ST.th) * Math.sin(ST.ph) * ST.d); cam.lookAt(0, ST.ty, 0); R.render(scene, cam);
    const w = el.clientWidth, h = el.clientHeight;
    let cx = S / 2, cz = SZ / 2, best = -1e9; for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { v.set(a * S / 2, ST.ty, b * SZ / 2).project(cam); if (v.x > best) { best = v.x; cx = a * S / 2; cz = b * SZ / 2; } }
    const used = [];
    for (const o of [...LB].sort((a, b) => (a.sm ? 1 : 0) - (b.sm ? 1 : 0))) { const on = o.when() && (o.corner || ST.gap > 3 || o.layer >= 2); if (!on) { o.el.hidden = true; continue; } v.set(o.corner ? cx : o.x, layerY(o.layer) + o.y, o.corner ? cz : o.z).project(cam); let x = (v.x * .5 + .5) * w, y = (-v.y * .5 + .5) * h; o.el.hidden = v.z > 1 || (o.corner && ST.gap < 3 && o.layer > 0);
      if (o.el.hidden) continue; const ew = o.w ||= o.el.offsetWidth, eh = o.h ||= o.el.offsetHeight, hit = u => Math.abs(u[1] - y) < (u[3] + eh) / 2 + 2 && x < u[0] + u[2] && x + ew > u[0];
      if (o.corner) { x = Math.min(w - ew - 8, x + 12); y -= eh / 2; } else { x = lim(x - ew / 2, 6, w - ew - 6); y -= eh; if (o.sm) { if (used.some(hit)) { o.el.hidden = true; continue; } } else for (let q = 0; q < 2; q++) for (const u of used) if (hit(u)) y = u[1] - eh - 3; } used.push([x, y, ew, eh]); o.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
  };
  requestAnimationFrame(tick); window.__l3 = { ST, sync, D, setPlant: p => setPlant(p, scene) };
}
boot();
})();
