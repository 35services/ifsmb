/*
 * Ornament maker (/ornament-macher/): turns any SVG into a printable multicolour ornament.
 * Filled shapes of the chosen fill colours are merged into the body; every separate outline is an island.
 * Connectors (own part, second colour, half height) join loose islands; a hanging loop ("hook") is its own part.
 * Export: 3MF with one part per colour region – body → filament 1, connectors → filament 2, hook → 1/2/3.
 * Project files (.ornament.json, optionally inside the 3MF) store all settings, but never the SVG itself.
 *
 * Port of editor.html from the repo falkorichter/2d (keep geometry, 3MF format and project format in sync with it
 * and with ornament/make_ornament.py there). Differences: libraries are local copies (assets/js/third-party/), the
 * editor lives inside the page layout (#ornament-editor, data-oe="…" hooks, oe- classes), and it contains no visible
 * text – all labels and messages come from the page (markup and data-msg-* attributes, German), and the status lines
 * are built from text nodes only (file names are user input).
 * Needs: polygonClipping, earcut, JSZip (loaded before this file).
 */
(function () {
  'use strict';
  const root = document.getElementById('ornament-editor');
  if (!root || !window.polygonClipping || !window.earcut || !window.JSZip) return;

  const pc = window.polygonClipping;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (name) => root.querySelector('[data-oe="' + name + '"]');
  const stage = $('stage');

  // messages from the page: data-msg-foo-bar="… {name} …" → msg('fooBar', { name })
  const msg = (key, vars = {}) => (root.dataset['msg' + key[0].toUpperCase() + key.slice(1)] || key)
    .replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : ''));
  const num = (v, digits = 1) => Number(v).toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

  // ---------- state ----------
  let S = null;            // { name, text, hash, src, bb, islands:[{rings, area, bbox}], segs, dropped, warn, note, regions, regionColors }  mm, y down
  let conns = [];          // [{a:[x,y], b:[x,y], ia, ib, w, l, ds, de}]  ds/de: dovetail at a/b
  const COLORS = { cb: '#1d3b2f', cc: '#a52345', ch: '#c9a227' };
  // global settings (kept when another file is loaded)
  const params = { w: 1.4, l: 1.5, ds: 0, de: 0, t: 3, h: 1.5, hod: 8, hid: 4.4, fit: 60, hf: '1', hlow: false, embed: false, embedSvg: false, ...COLORS };
  const SETTINGS_KEY = 'ifsmb-ornament-editor:settings';   // browser-wide settings: { fit }
  try { const st = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); if (st.fit >= 0) params.fit = +st.fit; } catch (e) { /* storage unavailable */ }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ fit: params.fit })); } catch (e) { /* storage unavailable */ }
  }
  // per-file settings: k = scale (mm per SVG mm), colors = fill colours that form the body, speck = min island mm², hk = hook on
  const FILE_KEYS = ['k', 'colors', 'speck', 'hk', 'keep'];   // keep = one part + filament per original colour
  const MAX_KEEP = 9;      // most colours kept as separate filaments
  const keepOn = () => !!params.keep && params.colors.length >= 2 && params.colors.length <= MAX_KEEP;
  let hookPos = null;      // null = above the centre of mass; {x, y|null}: y null = on the top edge at x
  let sel = -1, adding = false, view = null, exact = [], hookG = null;
  let autoConns = true;    // connectors are untouched suggestions: redo them when the body changes
  const HOOK_IN = 1.5;     // how far the hook's stem reaches into the body (mm)

  // ---------- geometry helpers ----------
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
  const len = (v) => Math.hypot(v[0], v[1]);
  function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; }
  function inRing(p, r) {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    return c;
  }
  function bboxOf(pts) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of pts) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    return b;
  }
  function closestOnSeg(p, a, b) {
    const d = sub(b, a), l2 = d[0] * d[0] + d[1] * d[1];
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2)) : 0;
    return [a[0] + t * d[0], a[1] + t * d[1]];
  }
  function mpArea(mp) { return mp.reduce((s, poly) => s + poly.reduce((t, r, i) => t + (i ? -1 : 1) * Math.abs(ringArea(r)), 0), 0); }

  // ---------- busy indicator: show a step, then let the browser paint it before the heavy work ----------
  async function busy(text) {
    $('busy-text').textContent = text; root.classList.add('oe-busy-on');
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  }
  const idle = () => root.classList.remove('oe-busy-on');

  // ---------- SVG import ----------
  // The SVG is hosted (hidden, in a shadow root so its CSS can't leak into the page) to get computed fills,
  // transforms and lengths. Every filled or stroked shape (path, rect, circle, ellipse, polygon, polyline) becomes rings
  // in mm (a stroke is its own item in the stroke colour); clip paths are intersected in build().
  const UNIT = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96 };
  const SKIP = 'defs,clipPath,mask,symbol,marker,pattern';
  let host = null;
  function toHex(c) {
    const m = /rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(c);
    return m ? '#' + [m[1], m[2], m[3]].map(v => Math.round(+v).toString(16).padStart(2, '0')).join('') : 'gradient';
  }
  const isWhite = (hex) => /^#[0-9a-f]{6}$/.test(hex) && [1, 3, 5].every(i => parseInt(hex.slice(i, i + 2), 16) >= 240);
  function hashText(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

  function importSvg(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const svgRoot = doc.documentElement;
    if (svgRoot.nodeName !== 'svg' || doc.querySelector('parsererror')) throw new Error(msg('notSvg'));
    svgRoot.querySelectorAll('script,foreignObject,image,iframe,a').forEach(n => n.replaceWith(...(n.nodeName === 'a' ? n.childNodes : [])));
    for (const n of svgRoot.querySelectorAll('*')) for (const a of [...n.attributes]) if (/^on/i.test(a.name)) n.removeAttribute(a.name);
    const lenAttr = (s) => { const m = /^\s*([\d.]+(?:e[-+]?\d+)?)\s*(mm|cm|in|pt|pc|px)?\s*$/i.exec(s || ''); return m ? { v: +m[1], u: (m[2] || 'px').toLowerCase() } : null; };
    const W = lenAttr(svgRoot.getAttribute('width')), H = lenAttr(svgRoot.getAttribute('height'));
    let vb = (svgRoot.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || vb.some(isNaN) || vb[2] <= 0 || vb[3] <= 0) vb = [0, 0, W ? W.v : 100, H ? H.v : 100];
    const unit = W ? W.v * UNIT[W.u] / vb[2] : UNIT.px;   // mm per user unit (no width: 96 dpi)

    if (host) host.remove();
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none';
    document.body.appendChild(host);
    const svg = document.importNode(svgRoot, true);
    svg.setAttribute('width', vb[2]); svg.setAttribute('height', vb[3]); svg.setAttribute('preserveAspectRatio', 'none');
    host.attachShadow({ mode: 'open' }).appendChild(svg);

    const toRoot = svg.getScreenCTM().inverse(), els = [], colors = new Map();
    for (const e of svg.querySelectorAll('path,rect,circle,ellipse,polygon,polyline')) {
      if (e.closest(SKIP) || e.id === 'connectors') continue;      // `connectors`: the path written by make_ornament.py
      const cs = getComputedStyle(e), ctm = e.getScreenCTM();
      if (!ctm || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const sw = parseFloat(cs.strokeWidth) || 0;
      const fill = cs.fill !== 'none' && +cs.fillOpacity !== 0, stroke = cs.stroke !== 'none' && +cs.strokeOpacity !== 0 && sw > 0;
      if (!fill && !stroke) continue;
      const m = toRoot.multiply(ctm);
      let b; try { b = e.getBBox(); } catch { continue; }
      const box = (o) => bboxOf([[b.x - o, b.y - o], [b.x + b.width + o, b.y - o], [b.x - o, b.y + b.height + o], [b.x + b.width + o, b.y + b.height + o]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]));
      const clips = clipsOf(e, svg, toRoot), add = (it) => { els.push(it); colors.set(it.color, (colors.get(it.color) || 0) + 1); };
      if (fill) add({ e, m, color: toHex(cs.fill), bb: box(0), clips });
      if (stroke) add({ e, m, color: toHex(cs.stroke), bb: box(sw / 2), clips,
        stroke: { hw: sw / 2, join: cs.strokeLinejoin, cap: cs.strokeLinecap, miter: +cs.strokeMiterlimit || 4 } });
    }
    if (!els.length) throw new Error(msg('noShapes') + (svg.querySelector('text') ? ' ' + msg('noShapesText') : ''));
    const notes = [];
    const nText = svg.querySelectorAll('text').length, nUse = svg.querySelectorAll('use').length;
    if (nText) notes.push(msg('textIgnored', { n: nText }));
    if (nUse) notes.push(msg('useIgnored', { n: nUse }));
    const nMask = svg.querySelectorAll('[mask]').length;
    if (nMask) notes.push(msg('maskIgnored', { n: nMask }));
    return { svg, unit, els, colors, notes, generated: !!svg.querySelector('#connectors') };
  }

  // clip paths on the element and its ancestors -> [[{ e: clip child, m: its matrix to root user units }, …], …];
  // the shape is intersected with every one of them (each one is the union of its children)
  function clipsOf(e, svg, toRoot) {
    const out = [], doc = svg.getRootNode();
    for (let n = e; n && n.nodeType === 1; n = n === svg ? null : n.parentNode) {
      const id = /url\(\s*["']?#([^"')]+)/.exec(getComputedStyle(n).clipPath || '');
      const cp = id && doc.getElementById(id[1]);
      if (!cp || cp.tagName !== 'clipPath') continue;
      let ref = DOMMatrix.fromMatrix(toRoot).multiply(DOMMatrix.fromMatrix(n.getScreenCTM()));   // SVGMatrix only multiplies SVGMatrix
      if (cp.getAttribute('clipPathUnits') === 'objectBoundingBox') { const b = n.getBBox(); ref = ref.multiply(new DOMMatrix([b.width, 0, 0, b.height, b.x, b.y])); }
      const own = (el) => { const t = el.transform && el.transform.baseVal.consolidate(); return t ? DOMMatrix.fromMatrix(t.matrix) : new DOMMatrix(); };
      ref = ref.multiply(own(cp));
      out.push([...cp.querySelectorAll('path,rect,circle,ellipse,polygon,polyline')]
        .filter(c => getComputedStyle(c).display !== 'none').map(c => ({ e: c, m: ref.multiply(own(c)) })));
    }
    return out;
  }

// natural width (mm at k = 1) of the shapes in the chosen colours
  function naturalBox(colors) {
    const set = new Set(colors), bs = S.src.els.filter(it => set.has(it.color)).map(it => it.bb);
    if (!bs.length) return null;
    const u = S.src.unit, b = bboxOf(bs.flatMap(q => [[q[0], q[1]], [q[2], q[3]]]));
    return b.map(v => v * u);
  }

  // sample a geometry element into a ring (element user units) – only for circles, ellipses, rounded rects, arcs
  function sampleEl(e, step) {
    const L = e.getTotalLength(), n = Math.min(20000, Math.max(8, Math.ceil(L / step))), pts = [];
    for (let i = 0; i < n; i++) { const q = e.getPointAtLength(L * i / n); pts.push([q.x, q.y]); }
    return pts;
  }
  function ellipsePts(cx, cy, rx, ry, step) {
    const n = Math.min(4000, Math.max(32, Math.ceil(2 * Math.PI * Math.max(rx, ry) / step)));
    return Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(2 * Math.PI * i / n), cy + ry * Math.sin(2 * Math.PI * i / n)]);
  }
  // outline of the element as rings in element user units; ring.closed = false for open subpaths and polylines
  function rawRings(e, step, tol) {
    const tag = e.tagName.toLowerCase(), closed = (r, c = true) => (r.closed = c, r), v = (a) => a.baseVal.value;
    if (tag === 'polygon' || tag === 'polyline') return [closed([...e.points].map(p => [p.x, p.y]), tag === 'polygon')];
    if (tag === 'circle') return [closed(ellipsePts(v(e.cx), v(e.cy), v(e.r), v(e.r), step))];
    if (tag === 'ellipse') return [closed(ellipsePts(v(e.cx), v(e.cy), v(e.rx), v(e.ry), step))];
    if (tag === 'rect' && !v(e.rx) && !v(e.ry)) {
      const x = v(e.x), y = v(e.y), w = v(e.width), h = v(e.height);
      return [closed([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])];
    }
    if (tag !== 'path') return [closed(sampleEl(e, step))];
    return flattenPath(e.getAttribute('d') || '', tol, step);
  }
  // stroke outline (element user units): a quad per segment, joins and caps, united -> rings
  function strokeRings(e, rings, { hw, join, cap, miter }, step) {
    const tag = e.tagName.toLowerCase(), v = (a) => a.baseVal.value;
    if (tag === 'circle') {                        // exact annulus, no thousands of quads
      const r = v(e.r);
      return [ellipsePts(v(e.cx), v(e.cy), r + hw, r + hw, step), ...(r > hw ? [ellipsePts(v(e.cx), v(e.cy), r - hw, r - hw, step).reverse()] : [])];
    }
    const polys = [], arc = (c, a0, da, n) => Array.from({ length: n + 1 }, (_, k) => [c[0] + hw * Math.cos(a0 + da * k / n), c[1] + hw * Math.sin(a0 + da * k / n)]);
    for (const r0 of rings) {
      const P = r0.filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
      const isClosed = r0.closed !== false;
      if (isClosed && P.length > 1 && P[0][0] === P.at(-1)[0] && P[0][1] === P.at(-1)[1]) P.pop();
      if (P.length === 1) { if (cap === 'round' || cap === 'square') polys.push([arc(P[0], 0, 2 * Math.PI, 24).slice(0, -1)]); continue; }
      const loop = isClosed && P.length > 2, nSeg = loop ? P.length : P.length - 1, D = [];
      for (let i = 0; i < nSeg; i++) {
        const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1] * hw, d[0] * hw];
        D.push(d);
        polys.push([[[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]]]);
      }
      for (let i = loop ? 0 : 1; i < (loop ? P.length : P.length - 1); i++) {   // joins at the inner vertices
        const d1 = D[(i - 1 + nSeg) % nSeg], d2 = D[i], c = P[i], cr = d1[0] * d2[1] - d1[1] * d2[0], dot = d1[0] * d2[0] + d1[1] * d2[1];
        if (Math.abs(cr) < 1e-9 && dot > 0) continue;            // straight on
        const s = cr > 0 ? -1 : 1, n1 = [-d1[1] * s, d1[0] * s], n2 = [-d2[1] * s, d2[0] * s];  // unit normals on the outer side
        const a1 = Math.atan2(n1[1], n1[0]); let da = Math.atan2(n2[1], n2[0]) - a1;
        while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        let pts;
        if (join === 'round') pts = arc(c, a1, da, Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 16))));
        else {
          pts = [[c[0] + n1[0] * hw, c[1] + n1[1] * hw]];
          const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];           // miter tip = c + hw (n1 + n2) / k
          if (join !== 'bevel' && k > 1e-9 && Math.sqrt(2 / k) <= miter) pts.push([c[0] + hw * (n1[0] + n2[0]) / k, c[1] + hw * (n1[1] + n2[1]) / k]);
          pts.push([c[0] + n2[0] * hw, c[1] + n2[1] * hw]);
        }
        const ring = [c, ...pts];
        if (Math.abs(ringArea(ring)) > 1e-12 * hw * hw) polys.push([ring]);
      }
      if (!loop && cap !== 'butt') for (const [p, d] of [[P[0], D[0].map(x => -x)], [P.at(-1), D.at(-1)]]) {
        const a0 = Math.atan2(d[1], d[0]) - Math.PI / 2;
        if (cap === 'round') polys.push([[...arc(p, a0, Math.PI, 16)]]);
        else { const n = [-d[1] * hw, d[0] * hw], q = [p[0] + d[0] * hw, p[1] + d[1] * hw]; polys.push([[[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]]); }
      }
    }
    if (!polys.length) return [];
    return pc.union(...polys).flatMap(poly => poly.map(r => r.slice(0, -1)));
  }
  function elementRings(it, f) {                   // f: mm per root user unit
    const { e, m } = it;
    const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1, step = 0.2 / f / scale;   // 0.2 mm in the final size
    const T = ([x, y]) => [Math.round((m.a * x + m.c * y + m.e) * f * 1e4) / 1e4, Math.round((m.b * x + m.d * y + m.f) * f * 1e4) / 1e4];
    let rings = rawRings(e, step, 0.01 / f / scale);
    if (it.stroke) rings = strokeRings(e, rings, it.stroke, step);
    return rings.map(r => {
      const pts = r.map(T).filter((q, i, a) => i === 0 || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]);
      if (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
      return pts;
    }).filter(pts => pts.length >= 3 && Math.abs(ringArea(pts)) > 1e-6);
  }

  // Path data -> one point ring per subpath (element user units). Lines keep their vertices exactly; Béziers are
  // flattened with Wang's formula to within `tol`; arcs (rare) are sampled through a one-segment temp path.
  // (Sampling whole paths with getPointAtLength is quadratic: every call walks the path from the start.)
  function flattenPath(d, tol, step) {
    const rings = []; let i = 0, cmd = '', pts = null, cx = 0, cy = 0, sx = 0, sy = 0, qx = null, qy = null, kx = null, ky = null;
    const ws = () => { while (i < d.length && /[\s,]/.test(d[i])) i++; };
    const nr = () => {
      ws(); const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(d.slice(i, i + 40));
      if (!m) throw new Error(msg('badPath'));
      i += m[0].length; return +m[0];
    };
    const flag = () => { ws(); const c = d[i++]; if (c !== '0' && c !== '1') throw new Error(msg('badPath')); return +c; };
    const close = (z = false) => { if (pts && pts.length) { pts.closed = z; rings.push(pts); } pts = null; };
    const lineTo = (x, y) => { if (!pts) pts = [[cx, cy]]; pts.push([x, y]); cx = x; cy = y; };
    const cubic = (x1, y1, x2, y2, x, y) => {
      const dd = Math.max(Math.hypot(cx - 2 * x1 + x2, cy - 2 * y1 + y2), Math.hypot(x1 - 2 * x2 + x, y1 - 2 * y2 + y));
      const n = Math.min(500, Math.max(1, Math.ceil(Math.sqrt(0.75 * dd / tol)))), x0 = cx, y0 = cy;
      if (!pts) pts = [[cx, cy]];
      for (let k = 1; k <= n; k++) {
        const t = k / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
        pts.push([a * x0 + b * x1 + c * x2 + e * x, a * y0 + b * y1 + c * y2 + e * y]);
      }
      cx = x; cy = y; kx = x2; ky = y2;
    };
    const quad = (x1, y1, x, y) => {
      const dd = Math.hypot(cx - 2 * x1 + x, cy - 2 * y1 + y), n = Math.min(500, Math.max(1, Math.ceil(Math.sqrt(0.25 * dd / tol)))), x0 = cx, y0 = cy;
      if (!pts) pts = [[cx, cy]];
      for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; pts.push([u * u * x0 + 2 * u * t * x1 + t * t * x, u * u * y0 + 2 * u * t * y1 + t * t * y]); }
      cx = x; cy = y; qx = x1; qy = y1;
    };
    const arc = (rx, ry, rot, large, sweep, x, y) => {
      const p = document.createElementNS(NS, 'path'); p.setAttribute('d', `M${cx},${cy}A${rx},${ry},${rot},${large},${sweep},${x},${y}`);
      S.src.svg.appendChild(p); const q = sampleEl(p, step); p.remove();
      if (!pts) pts = [[cx, cy]];
      pts.push(...q.slice(1), [x, y]); cx = x; cy = y;
    };
    for (;;) {
      ws(); if (i >= d.length) break;
      if (/[a-z]/i.test(d[i])) cmd = d[i++]; else if (!cmd) throw new Error(msg('badPath'));
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? cx : 0, oy = rel ? cy : 0;
      const prevK = [kx, ky], prevQ = [qx, qy]; kx = ky = qx = qy = null;
      if (C === 'Z') { close(true); cx = sx; cy = sy; continue; }
      if (C === 'M') { close(); cx = sx = nr() + ox; cy = sy = nr() + oy; cmd = rel ? 'l' : 'L'; continue; }  // later pairs: lineto
      if (C === 'L') lineTo(nr() + ox, nr() + oy);
      else if (C === 'H') lineTo(nr() + ox, cy);
      else if (C === 'V') lineTo(cx, nr() + oy);
      else if (C === 'C') cubic(nr() + ox, nr() + oy, nr() + ox, nr() + oy, nr() + ox, nr() + oy);
      else if (C === 'S') { const x1 = prevK[0] == null ? cx : 2 * cx - prevK[0], y1 = prevK[1] == null ? cy : 2 * cy - prevK[1]; cubic(x1, y1, nr() + ox, nr() + oy, nr() + ox, nr() + oy); }
      else if (C === 'Q') quad(nr() + ox, nr() + oy, nr() + ox, nr() + oy);
      else if (C === 'T') { const x1 = prevQ[0] == null ? cx : 2 * cx - prevQ[0], y1 = prevQ[1] == null ? cy : 2 * cy - prevQ[1]; quad(x1, y1, nr() + ox, nr() + oy); }
      else if (C === 'A') { const rx = nr(), ry = nr(), rot = nr(), la = flag(), sw = flag(); arc(rx, ry, rot, la, sw, nr() + ox, nr() + oy); }
      else throw new Error(msg('badPath'));
    }                                              // numbers without a letter repeat `cmd` (handled by the loop)
    close();
    return rings;
  }

  // even-odd nesting: depth 0, 2, … = outer rings, odd = holes of the smallest container -> [[outer, ...holes], …]
  function nest(rings) {
    const A = rings.map(r => Math.abs(ringArea(r)));
    const depth = rings.map((r, i) => rings.filter((o, j) => j !== i && A[j] > A[i] && inRing(r[0], o)).length);
    const polys = [];
    rings.forEach((r, i) => { if (depth[i] % 2 === 0) polys.push({ rings: [r], i }); });
    rings.forEach((r, i) => {
      if (depth[i] % 2 === 0) return;
      let best = null;
      for (const p of polys) if (depth[p.i] === depth[i] - 1 && inRing(r[0], p.rings[0]) && (!best || A[p.i] < A[best.i])) best = p;
      if (best) best.rings.push(r);
    });
    return polys.map(p => p.rings);
  }

  // intersect a shape (multipolygon, mm) with its clip paths
  function clipped(mp, it, f) {
    for (const clip of it.clips || []) {
      if (!mp.length) break;
      const parts = clip.map(c => nest(elementRings(c, f))).filter(p => p.length);
      mp = parts.length ? pc.intersection(mp, ...(parts.length > 1 ? [pc.union(...parts)] : parts)).map(poly => poly.map(r => r.slice(0, -1))) : [];
    }
    return mp;
  }

// build the body: union of the chosen colours' shapes, at the current scale
  function build() {
    const f = S.src.unit * params.k, set = new Set(params.colors);
    const shapes = S.src.els.filter(it => set.has(it.color)).map(it => ({ color: it.color, mp: clipped(nest(elementRings(it, f)), it, f) })).filter(s => s.mp.length);
    const perEl = shapes.map(s => s.mp);
    let polys = [];
    S.warn = '';
    if (perEl.length) {
      try {
        polys = pc.union(...perEl).map(poly => poly.map(r => r.slice(0, -1)));   // pc closes rings: drop the repeat
      } catch (e) {                                 // fallback: nest everything (overlapping shapes stay separate islands)
        polys = nest(perEl.flat(2));
        S.warn = msg('unionFailed');
      }
    }
    const islands = [];
    let dropped = 0;
    for (const rings of polys) {
      const area = Math.abs(ringArea(rings[0])) - rings.slice(1).reduce((s, r) => s + Math.abs(ringArea(r)), 0);
      if (area < params.speck) { dropped++; continue; }
      islands.push({ rings, area, bbox: bboxOf(rings[0]) });
    }
    const segs = [];                               // [ax, ay, bx, by, island]
    islands.forEach((is, k) => is.rings.forEach(r => r.forEach((p, i) => { const q = r[(i + 1) % r.length]; segs.push([p[0], p[1], q[0], q[1], k]); })));
    Object.assign(S, { islands, segs, dropped, bb: islands.length ? bboxOf(islands.flatMap(is => is.rings[0])) : [0, 0, 10, 10] });
    S.regions = S.regionColors = null;
    if (keepOn() && islands.length) {
      try { colourRegions(shapes); } catch (e) { S.regions = S.regionColors = null; S.warn = (S.warn ? S.warn + ' ' : '') + msg('coloursFailed'); }
    }
  }
  // Original colours: what each colour shows in the SVG (painter's order: a later shape covers the earlier ones), as an
  // exact partition of the body. Each piece is assigned to the island it lies in -> S.regions = [{ color, island, rings }],
  // S.regionColors = the colours that are still visible, in the order of the colour list (= filament 1, 2, …).
  function colourRegions(shapes) {
    const open = (mp) => mp.map(poly => poly.map(r => r.slice(0, -1)));   // pc closes rings: drop the repeat
    const per = new Map(), order = [...S.src.colors.keys()].filter(c => params.colors.includes(c));
    let covered = null;
    for (let i = shapes.length - 1; i >= 0; i--) {   // top to bottom
      const { color, mp } = shapes[i];
      const vis = covered ? open(pc.difference(mp, covered)) : mp;
      if (vis.length) per.set(color, [...(per.get(color) || []), vis]);
      covered = covered ? open(pc.union(covered, mp)) : mp;
    }
    const regions = [];
    for (const color of order) {
      const list = per.get(color);
      if (!list) continue;
      for (const rings of list.length > 1 ? open(pc.union(...list)) : list[0]) {
        const area = Math.abs(ringArea(rings[0])) - rings.slice(1).reduce((a, r) => a + Math.abs(ringArea(r)), 0);
        if (area < 1e-3) continue;                 // slivers from the boolean operations
        const k = islandAt(interiorPoint(rings));
        if (k >= 0) regions.push({ color, island: k, rings });   // pieces of dropped specks have no island
      }
    }
    S.regions = regions;
    S.regionColors = order.filter(c => regions.some(r => r.color === c));
  }
  function interiorPoint(rings) {                  // centroid of the largest triangle: strictly inside the polygon
    const flat = [], holes = [];
    rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const p of r) flat.push(p[0], p[1]); });
    const t = earcut(flat, holes, 2), P = (i) => [flat[2 * i], flat[2 * i + 1]];
    let best = null, bestA = -1;
    for (let i = 0; i < t.length; i += 3) {
      const a = P(t[i]), b = P(t[i + 1]), c = P(t[i + 2]), A = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]));
      if (A > bestA) { bestA = A; best = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; }
    }
    return best || rings[0][0];
  }

  // nearest point on any island edge (optionally only one island)
  function snap(p, only = -1) {
    let best = null, bd = Infinity;
    for (const s of S.segs) {
      if (only >= 0 && s[4] !== only) continue;
      const q = closestOnSeg(p, [s[0], s[1]], [s[2], s[3]]), d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (d < bd) { bd = d; best = { p: q, island: s[4], d: Math.sqrt(d) }; }
    }
    return best;
  }

  // nearest point on any island edge (optionally only one island)
  function snap(p, only = -1) {
    let best = null, bd = Infinity;
    for (const s of S.segs) {
      if (only >= 0 && s[4] !== only) continue;
      const q = closestOnSeg(p, [s[0], s[1]], [s[2], s[3]]), d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (d < bd) { bd = d; best = { p: q, island: s[4], d: Math.sqrt(d) }; }
    }
    return best;
  }
  function islandAt(p) {                           // island containing p (inside outer ring, not in a hole)
    return S.islands.findIndex(is => inRing(p, is.rings[0]) && !is.rings.slice(1).some(h => inRing(p, h)));
  }

  // ---------- suggestion: minimum spanning tree over the islands (like make_ornament.py) ----------
  function closestPair(A, B) {
    let best = { d: Infinity };
    const test = (P, Q, swap) => {
      for (const r of P.rings) for (const p of r) for (const q2 of Q.rings) for (let i = 0; i < q2.length; i++) {
        const c = closestOnSeg(p, q2[i], q2[(i + 1) % q2.length]), d = Math.hypot(c[0] - p[0], c[1] - p[1]);
        if (d < best.d) best = swap ? { d, a: c, b: p } : { d, a: p, b: c };
      }
    };
    test(A, B, false); test(B, A, true);
    return best;                                   // a on A, b on B
  }
  function suggest() {
    autoConns = true;
    const n = S.islands.length; conns = []; sel = -1;
    if (n < 2) return refresh();
    const rootIsland = S.islands.reduce((m, is, i) => is.area > S.islands[m].area ? i : m, 0);
    const pairs = new Map(), key = (i, j) => i < j ? i + ',' + j : j + ',' + i;
    const pair = (i, j) => { const k = key(i, j); if (!pairs.has(k)) { const r = closestPair(S.islands[Math.min(i, j)], S.islands[Math.max(i, j)]); pairs.set(k, r); } const r = pairs.get(k); return i < j ? r : { d: r.d, a: r.b, b: r.a }; };
    const tree = new Set([rootIsland]);
    while (tree.size < n) {
      let best = null;
      for (let i = 0; i < n; i++) if (!tree.has(i)) for (const j of tree) {
        // cheap bbox lower bound first
        const A = S.islands[i].bbox, B = S.islands[j].bbox;
        const lb = Math.hypot(Math.max(0, A[0] - B[2], B[0] - A[2]), Math.max(0, A[1] - B[3], B[1] - A[3]));
        if (best && lb >= best.d) continue;
        const r = pair(i, j);
        if (!best || r.d < best.d) best = { d: r.d, i, j, a: r.a, b: r.b };
      }
      tree.add(best.i);
      conns.push({ a: best.a, b: best.b, ia: best.i, ib: best.j, w: params.w, l: params.l, ds: params.ds, de: params.de });
    }
    refresh();
  }

  // ---------- connector geometry ----------
  // A connector is one straight bar of width w from tip to tip. Each end reaches l mm into the body: the first half
  // as a rectangle, then (with a dovetail) widening to w + dovetail at the tip. The bar is not clipped to the outline
  // (clipping left notches and slivers that print badly); an end that would stick out of its island is shortened
  // instead, with its dovetail scaled along (fitEnd).
  function connFrame(c) {
    const d = sub(c.b, c.a), L = len(d) || 1e-9, u = [d[0] / L, d[1] / L], v = [-u[1], u[0]];
    return (p, s, h) => [p[0] + u[0] * s + v[0] * h, p[1] + u[1] * s + v[1] * h];   // s along a→b, h across
  }
  // outline for end lengths la/lb (into the body behind a / beyond b) and dovetails da/db
  function connShape(c, la = c.l, lb = c.l, da = c.ds || 0, db = c.de || 0) {
    const at = connFrame(c), h = c.w / 2;
    la = Math.max(la, 0.05); lb = Math.max(lb, 0.05);
    return [at(c.a, -la, h + da / 2), at(c.a, -la / 2, h), at(c.b, lb / 2, h), at(c.b, lb, h + db / 2),
            at(c.b, lb, -h - db / 2), at(c.b, lb / 2, -h), at(c.a, -la / 2, -h), at(c.a, -la, -h - da / 2)];
  }
  // the part of one end deeper than `from` (the first bit next to the gap may overhang a corner of the outline)
  function endPiece(c, end, l, dt, from) {
    const at = connFrame(c), h = c.w / 2, p = end === 'a' ? c.a : c.b, k = end === 'a' ? -1 : 1;
    return [at(p, k * from, h), at(p, k * l / 2, h), at(p, k * l, h + dt / 2),
            at(p, k * l, -h - dt / 2), at(p, k * l / 2, -h), at(p, k * from, -h)];
  }
  function nearRings(pts) {
    const b = bboxOf(pts);
    return S.islands.filter(is => is.bbox[0] <= b[2] && is.bbox[2] >= b[0] && is.bbox[1] <= b[3] && is.bbox[3] >= b[1]).map(is => is.rings);
  }
  // longest end (and widest dovetail) that stays inside its island
  function fitEnd(c, end) {
    const l = c.l, dt = (end === 'a' ? c.ds : c.de) || 0, i = end === 'a' ? c.ia : c.ib;
    const rings = i >= 0 && S.islands[i] ? [S.islands[i].rings] : null;
    const fits = (l, dt) => {
      const piece = endPiece(c, end, l, dt, Math.min(c.w / 2, l / 2)), area = Math.abs(ringArea(piece));
      const rs = rings || nearRings(piece);
      const outside = area - (rs.length ? mpArea(pc.intersection([piece], rs)) : 0);
      return outside <= 0.02 + 0.03 * area;
    };
    for (const dtk of dt > 0 ? [1, 0] : [0])
      for (const k of [1, 0.75, 0.5, 0.3])
        if (fits(l * k, dt * k * dtk)) return { l: l * k, dt: dt * k * dtk };
    return { l: 0.3 * l, dt: 0 };
  }
  function connGeometry(c) {
    const fa = fitEnd(c, 'a'), fb = fitEnd(c, 'b');
    const shape = connShape(c, fa.l, fb.l, fa.dt, fb.dt), near = nearRings(shape);
    return { poly: pc.union([shape]), inside: near.length ? pc.intersection([shape], near) : [], fit: { a: fa, b: fb } };
  }

  // ---------- hook (hanging loop, its own part) ----------
  function centroid() {                            // centre of mass of the body (islands with holes)
    let A = 0, X = 0, Y = 0;
    for (const is of S.islands) is.rings.forEach((r, k) => {
      let a = 0, cx = 0, cy = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const c = r[j][0] * r[i][1] - r[i][0] * r[j][1];
        a += c; cx += (r[j][0] + r[i][0]) * c; cy += (r[j][1] + r[i][1]) * c;
      }
      const s = (k ? -1 : 1) * Math.sign(a);        // outer ring adds, holes subtract, whatever their orientation
      A += s * a / 2; X += s * cx / 6; Y += s * cy / 6;
    });
    return A ? [X / A, Y / A] : [(S.bb[0] + S.bb[2]) / 2, S.bb[1]];
  }
  function topAt(x) {                              // highest body edge (smallest y) on the vertical line through x
    let top = Infinity;
    for (const s of S.segs) if ((s[0] <= x) !== (s[2] <= x)) top = Math.min(top, s[1] + (x - s[0]) * (s[3] - s[1]) / (s[2] - s[0]));
    return top < Infinity ? top : S.bb[1];
  }
  function circlePoly(c, r, n = 72) { return Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(2 * Math.PI * i / n), c[1] + r * Math.sin(2 * Math.PI * i / n)]); }
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  function islandsIn(b) { return S.islands.map((is, i) => i).filter(i => { const ib = S.islands[i].bbox; return ib[0] <= b[2] && ib[2] >= b[0] && ib[1] <= b[3] && ib[3] >= b[1]; }); }
  function hookGeometry() {
    if (!params.hk || !S.islands.length) return null;
    const ro = params.hod / 2, ri = Math.min(params.hid / 2, ro - 0.6), sw = 0.6 * ro;
    const x = hookPos ? hookPos.x : centroid()[0], top = topAt(x);
    let y = top - ro + 1.0;                        // ring dips 1 mm into the top edge …
    if (hookPos && hookPos.y != null) y = hookPos.y;
    else {                                         // … unless the hole would run into the artwork (pointed tops): lift it
      for (let k = 0; k < 40; k++) {
        const h = circlePoly([x, y], ri + 0.4, 36), rs = islandsIn(bboxOf(h)).map(i => S.islands[i].rings);
        if (!rs.length || mpArea(pc.intersection([h], rs)) < 0.01) break;
        y -= 0.25;
      }
    }
    const outer = circlePoly([x, y], ro), hole = circlePoly([x, y], ri);
    // ring + stem down to the top edge + the stem's end inside the body (clipped to the body, like connectors)
    let shape = [[outer]];
    if (top > y) shape = pc.union(shape, [box(x - sw / 2, y, x + sw / 2, top + 0.01)]);
    const stemIn = box(x - sw / 2, Math.max(y, top - 0.01), x + sw / 2, top + HOOK_IN);
    const near = islandsIn(bboxOf([...outer, ...stemIn]));
    const nearRings = near.map(i => S.islands[i].rings);
    if (nearRings.length) { const ins = pc.intersection([stemIn], nearRings); if (ins.length) shape = pc.union(shape, ins); }
    shape = pc.difference(shape, [hole]).filter(poly => pc.intersection(poly, [outer]).length);
    shape = shape.map(poly => poly.map(r => r.slice(0, -1)));
    // checks: which islands does it hold on to, and does the hole run into the artwork?
    const attached = near.filter(i => mpArea(pc.intersection(shape, S.islands[i].rings)) > 0.05);
    const holeHit = nearRings.length ? mpArea(pc.intersection([hole], nearRings)) : 0;
    return { poly: shape, x, y, ro, ri, attached, holeHit };
  }
  const bodyFil = () => S && S.regionColors ? S.regionColors.length : 1;   // filaments 1…n: body colours, then connectors, own hook colour
  const hookFil = () => params.hf === '1' ? 1 : params.hf === '2' ? bodyFil() + 1 : bodyFil() + 2;
  const shownColor = (c) => /^#[0-9a-f]{6}$/i.test(c) ? c : '#888888';   // gradients: grey
  const hookColor = () => params.hf === '2' ? params.cc : params.hf === '3' ? params.ch : S && S.regionColors ? shownColor(S.regionColors[0]) : params.cb;
  // body parts: one per island, or one per island and colour when the original colours are kept
  function bodyParts() {
    let parts;
    if (S.regions) {
      const groups = new Map();
      for (const r of S.regions) { const key = r.island + ' ' + r.color; if (!groups.has(key)) groups.set(key, { island: r.island, color: r.color, polys: [] }); groups.get(key).polys.push(r.rings); }
      parts = [...groups.values()].sort((a, b) => a.island - b.island || S.regionColors.indexOf(a.color) - S.regionColors.indexOf(b.color))
        .map(g => ({ name: `body ${g.island + 1} ${g.color}`, polys: g.polys, ext: S.regionColors.indexOf(g.color) + 1, color: shownColor(g.color) }));
    } else parts = S.islands.map((is, k) => ({ name: `body ${k + 1}`, polys: [is.rings], ext: 1, color: params.cb }));
    if (parts.length === 1) parts[0].name = 'body';
    return parts.map(p => ({ ...p, z: params.t }));
  }

  // ---------- rendering ----------
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const ringsD = (rings) => rings.map(r => 'M' + r.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join('L') + 'Z').join('');
  let gConn, gHandles, ghost;

  function buildScene() {
    stage.textContent = '';
    const defs = el('defs', {}, stage);
    el('path', { id: 'oe-body-shape', d: S.islands.map(is => ringsD(is.rings)).join(''), 'clip-rule': 'evenodd' }, defs);
    const gBody = el('g', {}, stage);
    if (S.regions) for (const r of S.regions) el('path', { d: ringsD(r.rings), class: 'oe-body', style: 'fill:' + shownColor(r.color) }, gBody);
    else el('use', { href: '#oe-body-shape', class: 'oe-body' }, gBody);
    gConn = el('g', {}, stage);
    gHandles = el('g', {}, stage);
    ghost = el('line', { class: 'oe-ghost', visibility: 'hidden' }, stage);
  }

  function fitView() {
    let b = S.bb;
    if (hookG) b = bboxOf([[b[0], b[1]], [b[2], b[3]], [hookG.x - hookG.ro, hookG.y - hookG.ro], [hookG.x + hookG.ro, hookG.y + hookG.ro]]);
    const [x, y, w, h] = [b[0], b[1], b[2] - b[0], b[3] - b[1]], r = stage.clientWidth / stage.clientHeight, pad = 0.08;
    let W = w * (1 + 2 * pad), H = h * (1 + 2 * pad);
    if (W / H < r) W = H * r; else H = W / r;
    view = [x + w / 2 - W / 2, y + h / 2 - H / 2, W, H];
    applyView();
  }
  function applyView() { stage.setAttribute('viewBox', view.join(' ')); drawConnectors(); }

  function components() {                         // union-find over islands via connectors
    const n = S.islands.length, par = [...Array(n).keys()], f = (i) => par[i] === i ? i : (par[i] = f(par[i]));
    if (!n) return [];
    for (const c of conns) if (c.ia >= 0 && c.ib >= 0 && c.ia < n && c.ib < n) par[f(c.ia)] = f(c.ib);
    const r = f(S.islands.reduce((m, is, i) => is.area > S.islands[m].area ? i : m, 0));
    return S.islands.map((_, i) => f(i) === r);
  }
  function hookOk() { const ok = components(); return hookG.attached.some(i => ok[i]); }

  function drawConnectors(dragging = -1) {
    if (!S) return;
    gConn.textContent = ''; gHandles.textContent = '';
    const px = view[2] / stage.clientWidth;        // mm per screen pixel
    const ok = components();                       // loose islands
    S.islands.forEach((is, i) => { if (!ok[i]) el('path', { d: ringsD(is.rings), class: 'oe-loose', 'stroke-width': 3 * px }, gConn); });
    conns.forEach((c, i) => {
      const g = el('g', { 'data-i': i }, gConn);
      const cls = 'oe-conn' + (i === sel ? ' oe-selected' : '');
      if (i === dragging || !exact[i]) {          // fast preview: the requested shape, before fitting the ends
        el('path', { d: ringsD([connShape(c)]), class: cls, 'stroke-width': 2 * px, 'data-i': i }, g);
      } else {
        el('path', { d: exact[i].poly.map(ringsD).join(''), 'fill-rule': 'evenodd', class: cls, 'stroke-width': 2 * px, 'data-i': i }, g);
        if (exact[i].inside.length) el('path', { d: exact[i].inside.map(ringsD).join(''), class: 'oe-inside', 'stroke-width': px, 'stroke-dasharray': `${3 * px} ${2 * px}` }, g);
      }
      if (i === sel || adding === false) {
        for (const end of ['a', 'b'])
          el('circle', { cx: c[end][0], cy: c[end][1], r: (i === sel ? 5 : 3) * px, class: 'oe-handle' + (end === 'a' ? ' oe-start' : ''), 'stroke-width': (i === sel ? 1.5 : 1) * px, 'data-i': i, 'data-end': end }, gHandles);
      }
    });
    if (hookG) {
      const bad = !hookOk() || hookG.holeHit > 0.01;
      el('path', { d: hookG.poly.map(ringsD).join(''), class: 'oe-hook' + (bad ? ' oe-hook-bad' : ''), 'stroke-width': 2 * px, 'data-hook': 1 }, gConn);
      el('circle', { cx: hookG.x, cy: hookG.y, r: 4 * px, class: 'oe-handle oe-hook-handle', 'stroke-width': 1.5 * px, 'data-hook': 1 }, gHandles);
    }
  }

  function recompute(only = null) {
    if (only === null) exact = conns.map(connGeometry);
    else if (only >= 0) exact[only] = connGeometry(conns[only]);
    hookG = hookGeometry();
  }

  function refresh(only = null) {
    recompute(only);
    drawConnectors();
    updatePanel();
    save();
  }

  function setStatus(lines, target = 'status') {  // lines: [[text, className?], …] – text nodes only
    const out = $(target); out.replaceChildren();
    lines.filter(Boolean).forEach(([text, cls], i) => {
      if (i) out.append(document.createElement('br'));
      if (cls) { const b = document.createElement('strong'); b.className = cls; b.textContent = text; out.append(b); }
      else out.append(text);
    });
  }
  const mmText = (v) => num(v) + ' mm';
  const offOr = (v, text) => (v ? text : msg('off'));
  const partNames = { body: 'partBody', connectors: 'partConnectors', hook: 'partHook' };

  function updatePanel() {
    if (S) {
      const ok = components(), loose = ok.filter(x => !x).length;
      const overlap = exact.reduce((s, e) => s + (e ? mpArea(e.inside) : 0), 0);
      const w = S.bb[2] - S.bb[0], hgt = S.bb[3] - S.bb[1];
      setStatus([
        S.note ? [S.note, 'oe-bad'] : null,
        S.warn ? [S.warn, 'oe-bad'] : null,
        [msg('status', { name: S.name, w: num(w), h: num(hgt), islands: S.islands.length, conns: conns.length, overlap: num(overlap) }) +
         (S.dropped ? ' ' + msg('specksDropped', { n: S.dropped }) : '')],
        !S.islands.length ? [msg('noColour'), 'oe-bad']
          : loose ? [msg(loose > 1 ? 'looseMany' : 'looseOne', { n: loose }), 'oe-bad'] : [msg('allConnected'), 'oe-ok'],
        hookG && !hookOk() ? [msg('hookLoose'), 'oe-bad']
          : hookG && hookG.holeHit > 0.01 ? [msg('hookHole', { area: num(hookG.holeHit) }), 'oe-bad'] : null,
      ]);
      $('size').value = +w.toFixed(1);
      $('fit').value = params.fit; $('fit-now').disabled = !(params.fit > 0) || !S.islands.length;
      const nb = S.islands.length ? bodyParts().length : 0, nf = bodyFil();
      const parts = [[msg('partBodyParts', { part: msg('partBody'), n: nb }), nf > 1 ? '1–' + nf : 1],
        ...(conns.length ? [[msg('partConnectors'), nf + 1]] : []), ...(hookG ? [[msg('partHook'), hookFil()]] : [])];
      setStatus([[parts.map(([part, f]) => msg('partFilament', { part, f })).join(', ') + '.']], 'export-status');
    }
    $('speck').value = params.speck; $('specko').value = offOr(params.speck, '< ' + num(params.speck) + ' mm²');
    $('embed').checked = !!params.embed; $('embed-svg').checked = !!params.embedSvg; $('embed-svg').disabled = !params.embed;
    $('hlow').checked = !!params.hlow; $('hlow').disabled = !params.hk;
    $('hk').checked = !!params.hk;
    $('hod').value = params.hod; $('hodo').value = mmText(params.hod);
    $('hid').value = params.hid; $('hido').value = mmText(params.hid);
    $('hf').value = params.hf; $('ch').value = params.ch; $('ch').hidden = params.hf !== '3';
    const nf = bodyFil(), nCol = params.colors ? params.colors.length : 0;
    [1, nf + 1, nf + 2].forEach((n, i) => { const o = $('hf').options[i]; o.textContent = o.textContent.replace(/^\d+/, n); });
    $('keep').checked = !!params.keep; $('keep').disabled = !S || nCol < 2 || nCol > MAX_KEEP; $('cb').disabled = !!(S && S.regionColors);
    $('hook-auto').disabled = !params.hk || !hookPos;
    $('del').disabled = sel < 0;
    $('sel-title').textContent = sel >= 0 ? msg('selected', { n: sel + 1 }) : msg('newConnectors');
    const src = sel >= 0 ? conns[sel] : params;
    $('w').value = src.w; $('wo').value = mmText(src.w);
    $('l').value = src.l; $('lo').value = mmText(src.l);
    for (const k of ['ds', 'de']) { const v = +(src[k] || 0); $(k).value = v; $(k + 'o').value = offOr(v, '+' + mmText(v)); }
    $('cb').value = params.cb; $('cc').value = params.cc; applyColors();
    $('t').value = params.t; $('to').value = mmText(params.t);
    $('h').value = params.h; $('ho').value = mmText(params.h);
  }

  // ---------- interaction ----------
  function toModel(ev) {
    const pt = stage.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const p = pt.matrixTransform(stage.getScreenCTM().inverse());
    return [p.x, p.y];
  }
  function endpoint(p, ev) {                       // snapped endpoint + its island
    if (ev.altKey) { const k = islandAt(p); const s = snap(p); return { p, island: k >= 0 ? k : (s && s.d < 1 ? s.island : -1) }; }
    const s = snap(p); return { p: s.p, island: s.island };
  }
  let drag = null;
  stage.addEventListener('pointerdown', (ev) => {
    if (!S || !S.islands.length) return;
    stage.setPointerCapture(ev.pointerId);
    const t = ev.target, p = toModel(ev);
    if (t.dataset && t.dataset.hook && !adding && hookG) { drag = { kind: 'hook', off: sub([hookG.x, hookG.y], p) }; return; }
    if (t.classList.contains('oe-handle')) { sel = +t.dataset.i; drag = { kind: 'end', i: sel, end: t.dataset.end }; updatePanel(); return; }
    if (adding) { const s = endpoint(p, ev); drag = { kind: 'add', a: s }; ghost.setAttribute('visibility', 'visible'); return; }
    if (t.dataset && t.dataset.i !== undefined) { sel = +t.dataset.i; drawConnectors(); updatePanel(); return; }
    drag = { kind: 'pan', start: [ev.clientX, ev.clientY], view: [...view], moved: false };
    stage.classList.add('oe-panning');
  });
  stage.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const p = toModel(ev);
    if (drag.kind === 'end') {
      const s = endpoint(p, ev); const c = conns[drag.i];
      c[drag.end] = s.p; c[drag.end === 'a' ? 'ia' : 'ib'] = s.island;
      requestAnimationFrame(() => drawConnectors(drag ? drag.i : -1));
    } else if (drag.kind === 'hook') {
      hookPos = { x: p[0] + drag.off[0], y: ev.altKey ? p[1] + drag.off[1] : null };
      hookG = hookGeometry(); requestAnimationFrame(() => drawConnectors());
    } else if (drag.kind === 'add') {
      const s = endpoint(p, ev); drag.b = s;
      const px = view[2] / stage.clientWidth;
      for (const [k, v] of Object.entries({ x1: drag.a.p[0], y1: drag.a.p[1], x2: s.p[0], y2: s.p[1], 'stroke-width': Math.max(params.w, 3 * px) })) ghost.setAttribute(k, v);
    } else if (drag.kind === 'pan') {
      const k = view[2] / stage.clientWidth;
      view = [drag.view[0] - (ev.clientX - drag.start[0]) * k, drag.view[1] - (ev.clientY - drag.start[1]) * k, view[2], view[3]];
      drag.moved = drag.moved || Math.hypot(ev.clientX - drag.start[0], ev.clientY - drag.start[1]) > 3;
      applyView();
    }
  });
  stage.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null; stage.classList.remove('oe-panning');
    if (d.kind === 'end') { autoConns = false; refresh(d.i); }
    else if (d.kind === 'hook') refresh(-1);
    else if (d.kind === 'add') {
      ghost.setAttribute('visibility', 'hidden');
      if (d.b && len(sub(d.b.p, d.a.p)) > 0.05) {
        autoConns = false;
        conns.push({ a: d.a.p, b: d.b.p, ia: d.a.island, ib: d.b.island, w: params.w, l: params.l, ds: params.ds, de: params.de });
        sel = conns.length - 1; setAdding(false); refresh(sel);
      }
    } else if (d.kind === 'pan' && !d.moved) { sel = -1; drawConnectors(); updatePanel(); }
  });
  stage.addEventListener('wheel', (ev) => {
    if (!S) return;
    ev.preventDefault();
    const p = toModel(ev), f = Math.exp(ev.deltaY * 0.0015);
    view = [p[0] - (p[0] - view[0]) * f, p[1] - (p[1] - view[1]) * f, view[2] * f, view[3] * f];
    applyView();
  }, { passive: false });
  let lastWidth = 0;
  window.addEventListener('resize', () => { if (S && stage.clientWidth !== lastWidth) { lastWidth = stage.clientWidth; fitView(); } });
  window.addEventListener('keydown', (ev) => {
    if (!S || ev.target.closest('input, textarea, select, [contenteditable]')) return;
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel >= 0) { ev.preventDefault(); removeSelected(); }
    if (ev.key === 'Escape' && (sel >= 0 || adding)) { sel = -1; setAdding(false); drawConnectors(); updatePanel(); }
  });

  function setAdding(on) { adding = on; $('add').classList.toggle('oe-on', on); $('add').setAttribute('aria-pressed', on); stage.classList.toggle('oe-adding', on); }
  function removeSelected() { autoConns = false; conns.splice(sel, 1); exact.splice(sel, 1); sel = -1; refresh(); }
  const suggestBtn = $('suggest');
  suggestBtn.onclick = async () => {
    if (!S || (conns.length && !confirmReplace())) return;
    await busy(msg('busySuggesting')); try { suggest(); } finally { idle(); }
  };
  function confirmReplace() { return suggestBtn.dataset.armed === '1' || (armSuggest(), false); }
  function armSuggest() {                          // second click within 3 s replaces existing connectors
    suggestBtn.dataset.armed = '1'; suggestBtn.textContent = msg('replaceAll');
    setTimeout(() => { suggestBtn.dataset.armed = ''; suggestBtn.textContent = msg('suggest'); }, 3000);
  }
  $('add').onclick = () => S && setAdding(!adding);
  $('del').onclick = removeSelected;
  for (const k of ['w', 'l', 'ds', 'de']) $(k).oninput = (ev) => {
    const v = +ev.target.value;
    if (sel >= 0) { autoConns = false; conns[sel][k] = v; refresh(sel); } else { params[k] = v; updatePanel(); save(); }
  };
  $('apply-all').onclick = () => {
    if (!S) return;
    const src = sel >= 0 ? conns[sel] : params, ks = ['w', 'l', 'ds', 'de'];
    for (const c of conns) for (const k of ks) c[k] = src[k] || 0;
    for (const k of ks) params[k] = src[k] || 0;
    refresh();
  };
  for (const k of ['cb', 'cc', 'ch']) $(k).oninput = (ev) => { params[k] = ev.target.value; applyColors(); save(); };
  function applyColors() {                         // preview in the print colours
    root.style.setProperty('--oe-body', params.cb);   // with kept colours the body paths carry their own fill
    root.style.setProperty('--oe-conn', params.cc);
    root.style.setProperty('--oe-hook', hookColor());
  }
  $('t').oninput = (ev) => { params.t = +ev.target.value; if (params.h > params.t) params.h = params.t; updatePanel(); save(); };
  $('h').oninput = (ev) => { params.h = Math.min(+ev.target.value, params.t); updatePanel(); save(); };

  // hook
  $('hk').onchange = (ev) => { params.hk = ev.target.checked; if (S) refresh(-1); };
  $('hlow').onchange = (ev) => { params.hlow = ev.target.checked; updatePanel(); save(); };
  for (const k of ['hod', 'hid']) $(k).oninput = (ev) => { params[k] = +ev.target.value; if (S) refresh(-1); else updatePanel(); };
  $('hf').onchange = (ev) => { params.hf = ev.target.value; if (S) refresh(-1); else updatePanel(); };
  $('hook-auto').onclick = () => { hookPos = null; if (S) refresh(-1); };

  // artwork: scale, specks, colours
  function rescale(f) {                            // scale the artwork, connectors and hook position by f
    if (!(f > 0) || !isFinite(f) || f === 1) return updatePanel();
    params.k *= f;
    for (const c of conns) { c.a = [c.a[0] * f, c.a[1] * f]; c.b = [c.b[0] * f, c.b[1] * f]; }
    if (hookPos) hookPos = { x: hookPos.x * f, y: hookPos.y == null ? null : hookPos.y * f };
    rebuild(true);
  }
  $('size').onchange = (ev) => { if (S) rescale(+ev.target.value / (S.bb[2] - S.bb[0])); };
  function fitNow() {                              // longest side -> params.fit
    if (!S || !S.islands.length || !(params.fit > 0)) return;
    rescale(params.fit / Math.max(S.bb[2] - S.bb[0], S.bb[3] - S.bb[1]));
  }
  $('fit').value = params.fit;
  $('fit').onchange = (ev) => {
    params.fit = Math.max(0, +ev.target.value || 0);
    saveSettings();
    fitNow();
  };
  $('fit-now').onclick = fitNow;
  $('speck').oninput = (ev) => { params.speck = +ev.target.value; $('specko').value = offOr(params.speck, '< ' + num(params.speck) + ' mm²'); };
  $('speck').onchange = () => S && rebuild();
  function renderColors() {
    const out = $('colors'); out.replaceChildren();
    for (const [c, n] of S.src.colors) {
      const l = document.createElement('label'); l.title = msg('colourShapes', { n });
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = params.colors.includes(c);
      cb.onchange = () => { params.colors = [...S.src.colors.keys()].filter(k => k === c ? cb.checked : params.colors.includes(k)); rebuild(); };
      const sw = document.createElement('span'); sw.className = 'oe-swatch'; sw.style.background = c === 'gradient' ? 'linear-gradient(45deg,#888,#eee)' : c;
      l.append(cb, sw, c === 'gradient' ? msg('gradient') : c);
      out.appendChild(l);
    }
    setStatus([[msg('importHint')], S.src.notes.length ? [S.src.notes.join(', ') + '.'] : null], 'import-note');
  }
  function reassign() {                            // which island each connector end sits on (after the body changed)
    for (const c of conns) for (const [end, key] of [['a', 'ia'], ['b', 'ib']]) {
      let k = islandAt(c[end]);
      if (k < 0) { const s = snap(c[end]); k = s && s.d < 1 ? s.island : -1; }
      c[key] = k;
    }
  }
  // rebuild the body after a change of scale, colours or specks; connectors keep their positions
  async function rebuild(fit = false) {
    try {
      await busy(msg('busyMerging')); build(); buildScene();
      if (autoConns) { sel = -1; if (fit) { hookG = hookGeometry(); fitView(); } await busy(msg('busySuggesting')); return suggest(); }
      await busy(msg('busyUpdating'));
      reassign();
      if (fit) { hookG = hookGeometry(); fitView(); }
      refresh();
    } catch (e) { setStatus([[msg('error', { error: e.message }), 'oe-bad']]); } finally { idle(); }
  }

  // ---------- persistence (per file, this browser only) ----------
  const storeKey = () => 'ifsmb-ornament-editor:' + S.name + ':' + S.hash;
  function state() {
    return { conns, params, file: Object.fromEntries(FILE_KEYS.map(k => [k, params[k]])), hookPos, autoConns };
  }
  // params.fit is a browser setting: a project file (fromProject) that carries it sets it, the per-file
  // autosave and projects without it leave it as it is
  function applyState(d, fromProject = false) {
    if (!d || !Array.isArray(d.conns)) return false;
    const fit = params.fit, pf = d.params && d.params.fit;
    conns = d.conns; Object.assign(params, d.params || {}, d.file || {}); hookPos = d.hookPos || null; autoConns = !!d.autoConns;
    params.fit = fit;
    if (fromProject && typeof pf === 'number' && pf >= 0) { params.fit = pf; saveSettings(); }
    return true;
  }
  function save() { if (!S) return; try { localStorage.setItem(storeKey(), JSON.stringify(state())); } catch (e) { /* storage unavailable */ } }
  function restore() {
    try { return applyState(JSON.parse(localStorage.getItem(storeKey()) || 'null')); } catch (e) { return false; }
  }

  // ---------- project file: the editor state + a reference to the SVG (name, fingerprint), never the SVG itself ----------
  // Same format as editor.html in falkorichter/2d – projects open in both.
  const PROJECT_FORMAT = 'ornament-editor-project', PROJECT_PATH = 'Metadata/ornament_editor_project.json';
  const LOGO_PATH = 'Metadata/ornament_editor_logo.svg';   // the SVG itself, only in a 3MF and only with params.embedSvg
  let pending = null;      // a project waiting for its SVG: { state, logo:{name, hash}, from }
  function project(withSvg = false) {               // withSvg: the 3MF also holds the SVG at LOGO_PATH (logo.file)
    return { format: PROJECT_FORMAT, version: 2, saved: new Date().toISOString(),
             logo: { name: S.name, hash: S.hash, bytes: S.text.length, ...(withSvg ? { file: LOGO_PATH } : {}) }, state: state() };
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  $('save-project').onclick = () => {
    if (!S) return;
    const blob = new Blob([JSON.stringify(project(), null, 1)], { type: 'application/json' });
    const fname = S.name.replace(/\.svg$/i, '') + '.ornament.json';
    root.dispatchEvent(new CustomEvent('ornament-project', { detail: { blob, name: fname } }));   // hook for tests
    download(blob, fname);
    setStatus([[msg('projectSaved', { name: fname, logo: S.name })]], 'export-status');
  };
  $('embed').onchange = (ev) => { params.embed = ev.target.checked; save(); updatePanel(); };
  $('embed-svg').onchange = (ev) => { params.embedSvg = ev.target.checked; save(); };
  $('keep').onchange = (ev) => { params.keep = ev.target.checked; if (S) rebuild(); };
  // open picked or dropped files: SVGs, project files (.ornament.json) and 3MFs with an embedded project, in any mix
  async function readProject(f) {
    let text, logo = null;
    if (/\.3mf$/i.test(f.name)) {
      const zip = await JSZip.loadAsync(f), entry = zip.file(PROJECT_PATH);
      if (!entry) throw new Error(msg('projectNo3mf'));
      text = await entry.async('string');
      logo = zip.file(LOGO_PATH);
    } else text = await f.text();
    let proj;
    try { proj = JSON.parse(text); } catch (e) { throw new Error(msg('projectBadJson')); }
    if (!proj || proj.format !== PROJECT_FORMAT || !proj.state) throw new Error(msg('projectNotProject'));
    if (logo && proj.logo && proj.logo.file === LOGO_PATH) {   // SVG embedded in the 3MF: opens without the separate file
      const svg = await logo.async('string');
      if (hashText(svg) === proj.logo.hash) proj.logo.text = svg;
    }
    if (typeof proj.svg === 'string')                // version 1 carried the SVG itself
      proj.logo = { name: proj.name, hash: hashText(proj.svg), text: proj.svg };
    return proj;
  }
  async function openFiles(files) {
    files = [...files]; if (!files.length) return;
    const isProj = (f) => /\.(json|3mf)$/i.test(f.name), pf = files.find(isProj), sf = files.find(f => !isProj(f));
    let proj = null;
    if (pf) {
      try { proj = await readProject(pf); } catch (e) { setStatus([[msg('projectOpenFailed', { name: pf.name, error: e.message }), 'oe-bad']]); return; }
      proj.from = pf.name;
    }
    if (sf) return load(await sf.text(), sf.name, proj || pending);
    if (proj.logo && proj.logo.text) return load(proj.logo.text, proj.logo.name, proj);   // SVG in the 3MF, or a v1 project
    if (S && S.hash === proj.logo.hash) return load(S.text, S.name, proj);                 // its logo is already open
    pending = proj;
    setStatus([[msg('projectLoaded', { name: proj.from, logo: proj.logo.name }), 'oe-bad']]);
  }

  // ---------- 3MF export ----------
  function prism(verts, tris, rings, z0, z1) {
    // rings: outer + holes in model coordinates (y up); outer CCW, holes CW
    // ringArea() > 0 means counter-clockwise in y-up coordinates
    rings = rings.map((r, i) => { const ccw = ringArea(r) > 0; return (i === 0) === ccw ? r : [...r].reverse(); });
    const flat = [], holes = [];
    rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const p of r) flat.push(p[0], p[1]); });
    const tri = earcut(flat, holes, 2);
    let signed = 0;                                 // orient all triangles together (degenerate ones included)
    for (let k = 0; k < tri.length; k += 3) {
      const [a, b, c] = [tri[k], tri[k + 1], tri[k + 2]];
      signed += (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]);
    }
    const o = verts.length, n = flat.length / 2;
    for (let i = 0; i < n; i++) verts.push([flat[2 * i], flat[2 * i + 1], z0]);
    for (let i = 0; i < n; i++) verts.push([flat[2 * i], flat[2 * i + 1], z1]);
    for (let k = 0; k < tri.length; k += 3) {
      let [a, b, c] = [tri[k], tri[k + 1], tri[k + 2]];
      if (signed < 0) [b, c] = [c, b];               // counter-clockwise seen from +z
      tris.push([o + a, o + c, o + b], [o + n + a, o + n + b, o + n + c]);
    }
    let start = 0;
    for (const r of rings) {
      for (let k = 0; k < r.length; k++) {
        const i = start + k, j = start + (k + 1) % r.length;
        tris.push([o + i, o + j, o + n + j], [o + i, o + n + j, o + n + i]);
      }
      start += r.length;
    }
  }
  function nonManifold(tris) {
    const e = new Map(), key = (u, v) => u + ',' + v;
    for (const [a, b, c] of tris) for (const [u, v] of [[a, b], [b, c], [c, a]]) e.set(key(u, v), (e.get(key(u, v)) || 0) + 1);
    let bad = 0; for (const [k, n] of e) { const [u, v] = k.split(','); if (n !== 1 || e.get(key(v, u)) !== 1) bad++; }
    return bad;
  }
  function meshXml(id, name, polys, z0, z1, pindex, toModelXY) {
    const verts = [], tris = [];
    for (const rings of polys) {
      const rs = rings.map(r => { let q = r.map(toModelXY); if (q.length > 1 && q[0][0] === q.at(-1)[0] && q[0][1] === q.at(-1)[1]) q = q.slice(0, -1); return q; }).filter(r => r.length >= 3);
      if (rs.length) prism(verts, tris, rs, z0, z1);
    }
    const f = (x) => x.toFixed(4);
    const xml = `  <object id="${id}" name="${name}" type="model" pid="1" pindex="${pindex}"><mesh><vertices>` +
      verts.map(v => `<vertex x="${f(v[0])}" y="${f(v[1])}" z="${f(v[2])}"/>`).join('') + '</vertices><triangles>' +
      tris.map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('') + '</triangles></mesh></object>';
    return { xml, bad: nonManifold(tris), n: tris.length };
  }
  async function thumbnail(parts, bb) {
    const [x, y, w, h] = [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]], size = 512, s = size / Math.max(w, h) * 0.9;
    const svg = `<svg xmlns="${NS}" width="${size}" height="${size}" viewBox="${x + w / 2 - size / s / 2} ${y + h / 2 - size / s / 2} ${size / s} ${size / s}">` +
      '<rect x="-1e4" y="-1e4" width="2e4" height="2e4" fill="#fff"/>' +
      parts.map(p => `<path fill="${p.color}" fill-rule="evenodd" d="${p.polys.map(ringsD).join('')}"/>`).join('') + '</svg>';
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const cv = document.createElement('canvas'); cv.width = cv.height = size; cv.getContext('2d').drawImage(img, 0, 0);
    return new Promise(res => cv.toBlob(res, 'image/png'));
  }
  const xmlEscape = (s) => s.replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[ch]));
  async function export3mf() {
    recompute();
    if (!S.islands.length) throw new Error(msg('noColour'));
    // one part per island (and per original colour if kept): filaments 1…n, connectors n + 1, hook its own choice
    const parts = bodyParts(), nf = bodyFil();
    if (exact.length) parts.push({ name: 'connectors', polys: pc.union(...exact.map(e => e.poly)), z: params.h, ext: nf + 1, color: params.cc });
    if (hookG && hookG.poly.length) parts.push({ name: 'hook', polys: hookG.poly, z: params.hlow ? params.h : params.t, ext: hookFil(), color: hookColor() });
    const bb = bboxOf(parts.flatMap(p => p.polys.flatMap(poly => poly[0])));
    const toM = ([x, y]) => [x - bb[0], bb[3] - y];  // origin bottom-left, y up
    // base materials = one per filament slot (as in make_ornament.py), each part points at its slot
    const slots = [...(S.regionColors ? S.regionColors.map(c => ['body ' + c, shownColor(c)]) : [['body', params.cb]]),
      ['connectors', params.cc], ['hook', params.ch]].slice(0, Math.max(...parts.map(p => p.ext)));
    const meshes = parts.map((p, i) => meshXml(i + 1, p.name, p.polys, 0, p.z, p.ext - 1, toM));
    const base = S.name.replace(/\.svg$/i, ''), name = /ornament/i.test(base) ? base : base + '_ornament';
    const xname = xmlEscape(name), asm = parts.length + 1, I = '1 0 0 0 1 0 0 0 1 0 0 0';
    const model = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
      ` <metadata name="Title">${xname}</metadata>`, ' <resources>',
      '  <basematerials id="1">' + slots.map(([n, c]) => `<base name="${n}" displaycolor="${c}"/>`).join('') + '</basematerials>',
      ...meshes.map(m => m.xml),
      `  <object id="${asm}" name="${xname}" type="model"><components>` + parts.map((p, i) => `<component objectid="${i + 1}" transform="${I}"/>`).join('') + '</components></object>',
      ' </resources>', ` <build><item objectid="${asm}" transform="1 0 0 0 1 0 0 0 1 100 100 0"/></build>`, '</model>'].join('\n');
    const settings = '<?xml version="1.0" encoding="UTF-8"?>\n<config>\n' +
      `  <object id="${asm}">\n    <metadata key="name" value="${xname}"/>\n    <metadata key="extruder" value="1"/>\n` +
      parts.map((p, i) => `    <part id="${i + 1}" subtype="normal_part"><metadata key="name" value="${p.name}"/><metadata key="extruder" value="${p.ext}"/></part>\n`).join('') +
      '  </object>\n</config>\n';
    // no Metadata/project_settings.config: a partial one crashes Snapmaker Orca 2.4.1 (see CLAUDE.md of falkorichter/2d)
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="json" ContentType="application/json"/><Default Extension="svg" ContentType="image/svg+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/><Relationship Target="/Metadata/thumbnail.png" Id="rel1" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/></Relationships>');
    zip.file('3D/3dmodel.model', model);
    zip.file('Metadata/model_settings.config', settings);
    if (params.embed) {                            // editor project for reopening, the SVG only if asked for
      zip.file(PROJECT_PATH, JSON.stringify(project(!!params.embedSvg)));
      if (params.embedSvg) zip.file(LOGO_PATH, S.text);
    }
    try { zip.file('Metadata/thumbnail.png', await thumbnail(parts, bb)); } catch (e) { /* thumbnail is optional */ }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    root.dispatchEvent(new CustomEvent('ornament-export', { detail: { blob, name: name + '.3mf' } }));   // hook for tests
    download(blob, name + '.3mf');
    const bad = meshes.reduce((s, m) => s + m.bad, 0);
    setStatus([
      [msg('saved', { name: name + '.3mf', parts: [
        msg('partSaved', { part: msg('partBodyParts', { part: msg('partBody'), n: parts.filter(p => p.name.startsWith('body')).length }), z: num(params.t), f: nf > 1 ? '1–' + nf : 1 }),
        ...parts.filter(p => !p.name.startsWith('body')).map(p => msg('partSaved', { part: msg(partNames[p.name]), z: num(p.z), f: p.ext }))].join(', ') })],
      bad ? [msg('meshWarning', { n: bad }), 'oe-bad'] : [msg('watertight'), 'oe-ok'],
    ], 'export-status');
  }
  $('export').onclick = async () => {
    if (!S) return;
    await busy(msg('busyExport'));
    try { await export3mf(); } catch (e) { setStatus([[msg('exportFailed', { error: e.message }), 'oe-bad']], 'export-status'); } finally { idle(); }
  };

  // ---------- loading ----------
  async function load(text, name, proj = null) {
    await busy(msg('busyReading', { name }));
    try { await loadSteps(text, name, proj); } catch (e) { setStatus([[msg('loadFailed', { name, error: e.message }), 'oe-bad']]); } finally { idle(); }
  }
  async function loadSteps(text, name, proj) {
    const src = importSvg(text);
    S = { name, src, text, hash: hashText(text), warn: '', note: '' };
    // per-file defaults: every colour except white; longest side = params.fit mm (0: the size in the SVG);
    // no hook for files from make_ornament.py (they already have their loop)
    const colors = [...src.colors.keys()].filter(c => !isWhite(c));
    params.colors = colors.length ? colors : [...src.colors.keys()];
    const nb = naturalBox(params.colors), ns = nb ? Math.max(nb[2] - nb[0], nb[3] - nb[1]) : 0;
    params.k = params.fit > 0 && ns > 0 ? params.fit / ns : 1;
    params.speck = 0.3; params.hk = !src.generated; params.keep = false; hookPos = null; conns = [];
    let restored;
    if (proj) {
      restored = applyState(proj.state, true); pending = null;
      if (proj.logo && proj.logo.hash !== S.hash) S.note = msg('projectWrongLogo', { name, logo: proj.logo.name });
    } else restored = restore();
    params.colors = (params.colors || []).filter(c => src.colors.has(c));   // colours of another SVG don't apply
    if (!params.colors.length) params.colors = colors.length ? colors : [...src.colors.keys()];
    await busy(msg('busyMerging')); build();
    renderColors();
    sel = -1; setAdding(false); buildScene(); lastWidth = stage.clientWidth; hookG = hookGeometry(); fitView();
    await busy(msg(restored ? 'busyRestoring' : 'busySuggesting'));
    if (S.note) reassign();
    if (restored && !(S.note && autoConns)) refresh(); else suggest();   // untouched suggestions: redo them for another logo
  }
  $('file').onchange = (ev) => { openFiles(ev.target.files); ev.target.value = ''; };
  $('pick').onclick = () => $('file').click();
  root.addEventListener('dragover', (ev) => { ev.preventDefault(); root.classList.add('oe-dragging'); });
  root.addEventListener('dragleave', (ev) => { if (!root.contains(ev.relatedTarget)) root.classList.remove('oe-dragging'); });
  root.addEventListener('drop', (ev) => {
    ev.preventDefault(); root.classList.remove('oe-dragging');
    openFiles(ev.dataTransfer.files);
  });
  $('demo').onclick = loadDemo;
  async function loadDemo() {
    const url = root.dataset.demo, name = url.split('/').pop();
    try {
      await busy(msg('busyReading', { name }));
      const r = await fetch(url); if (!r.ok) throw new Error(r.status);
      await load(await r.text(), name);
    } catch (e) {
      idle(); setStatus([[msg('pick')]]);
    }
  }
  updatePanel();
  loadDemo();
})();
