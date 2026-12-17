/*
 * Network view of all connections (/network/).
 * No libraries: a small force-directed layout drawn on a canvas.
 * Node data comes from /network/graph.json (network/graph.json, rendered by Jekyll); edges are derived here
 * with the same rules as _includes/verbindungen.html. Todos are deliberately not part of the network.
 */
(function () {
  'use strict';
  function netzStart(raw) {

  var TYPES = {
    projekt:     { label: 'Projekte', one: 'Projekt',     color: '#ffcc00', icon: '🔧' },
    herausforderung: { label: 'Herausforderungen', one: 'Herausforderung', color: '#ff9f1c', icon: '🧗' },
    termin:      { label: 'Termine', one: 'Termin',      color: '#2f5bea', icon: '📅' },
    beitrag:     { label: 'Beiträge', one: 'Beitrag',     color: '#2bb673', icon: '📰' },
    person:      { label: 'Personen', one: 'Person',     color: '#ff5a36', icon: '👤' },
    partner:     { label: 'Partner', one: 'Partner',      color: '#9b6bd1', icon: '🤝' },
    ausstattung: { label: 'Ausstattung', one: 'Ausstattung',  color: '#6b6b78', icon: '🛠️' },
    presse:      { label: 'Presse', one: 'Presse',       color: '#13a3b5', icon: '🗞️' },
    ort:         { label: 'Orte', one: 'Ort',             color: '#ffffff', icon: '📍' },
    name:        { label: 'Weitere Besitzer*innen', one: 'Besitzer*in', color: '#e5e1d8', icon: '🏷️' }
  };
  var INK = '#16161d', LINE = 'rgba(22,22,29,.18)', BG = '#faf8f3', FOREIGN = '#2b6cb0';   // FOREIGN: outline of nodes from a connected instance
  // special relations of equipment: owner and location
  var KIND = {
    besitz:   { color: '#ff5a36', dash: [],     label: 'gehört' },
    standort: { color: '#2f5bea', dash: [6, 4], label: 'steht bei' },
    teil:     { color: INK,       dash: [],     label: 'Teilprojekt' },
    link:     { color: INK,       dash: [],     label: '' }
  };

  var canvas = document.getElementById('netz-canvas');
  var ctx = canvas.getContext('2d');
  var panel = document.getElementById('netz-panel');

  // ---------- build graph ----------
  var nodes = raw.map(function (d) { d.url = d.url || d.id; return d; });
  var byId = {}, projectByTag = {};
  nodes.forEach(function (n) {
    byId[norm(n.id)] = n;
    (n.aliases || []).forEach(function (a) { byId[norm(a)] = n; });   // same uuid on a connected instance
    if (n.type === 'projekt' && n.event_tag) projectByTag[n.event_tag] = n;
  });

  // Node ids are absolute URLs (graph.json). norm() turns any address – absolute, /path/ or path – into that form
  // (trailing slash for pages), so ids, references and the #/path/ in the address bar all match.
  // "35services.ifsmb.de/path/" (host without scheme, as in the address bar) → https://…; localhost → http://
  function withScheme(u) {
    if (/^(localhost|127\.0\.0\.1)(:\d+)?\//.test(u)) return 'http://' + u;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?\//i.test(u)) return 'https://' + u;
    return u;
  }
  function norm(u) {
    if (!u) return u;
    u = withScheme(String(u).trim());
    if (/^[a-z]+:/.test(u) && !/^https?:/.test(u)) return u;   // partner:, ort:, name:
    var x;
    try { x = new URL(/^https?:/.test(u) || u.charAt(0) === '/' ? u : '/' + u, location.origin); } catch (e) { return u; }
    var path = x.pathname;
    if (path.slice(-1) !== '/' && path.split('/').pop().indexOf('.') === -1) path += '/';
    return x.origin + path;
  }
  // short form for the address bar (a permalink): /path/ for pages of this site, host/path/ for pages of a connected
  // instance (e.g. #35services.ifsmb.de/equipment/snapmaker-u1/), other ids as they are
  function hashOf(id) {
    if (id.indexOf(location.origin + '/') === 0) return id.slice(location.origin.length);
    return /^https?:\/\//.test(id) ? id.replace(/^https?:\/\//, '') : id;
  }
  function list(v) { return v == null ? [] : (Array.isArray(v) ? v : [v]); }

  // free-text owners and locations become their own nodes (shared when the text is the same)
  var extra = {};
  function textNode(type, text) {
    var id = type + ':' + text;
    if (!extra[id]) { extra[id] = { id: id, type: type, title: text, url: null }; nodes.push(extra[id]); byId[id] = extra[id]; }
    return extra[id];
  }
  raw.filter(function (n) { return n.type === 'ausstattung'; }).forEach(function (n) {
    list(n.owner_name).forEach(function (s) { n._owners = (n._owners || []).concat(textNode('name', s)); });
    if (n.location && !list(n.location_partner).length) n._location = textNode('ort', n.location);
  });

  var edges = [], seen = {};
  var RANK = { besitz: 3, standort: 2, teil: 1, link: 0 };
  function link(a, b, kind) {
    if (!a || !b || a === b) return;
    kind = kind || 'link';
    var k = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
    if (seen[k]) { if (RANK[kind] > RANK[seen[k].kind]) seen[k].kind = kind; return; }
    var e = { source: a, target: b, kind: kind || 'link' };
    if (kind === 'teil') { e.source = b; e.target = a; } // parent -> child
    seen[k] = e; edges.push(e);
  }
  // reference fields hold node ids (graph.json: /team/falko-richter/, partner:<name> …)
  function ref(u) { return byId[norm(u)]; }
  nodes.forEach(function (n) {
    list(n.linked).forEach(function (u) { link(n, byId[norm(u)]); });
    list(n.team).forEach(function (u) { link(n, ref(u)); });
    list(n.author).forEach(function (u) { link(n, ref(u)); });
    list(n.partners).forEach(function (u) { link(n, ref(u)); });
    if (n.type === 'ausstattung') {
      list(n.owner_partner).forEach(function (u) { link(n, ref(u), 'besitz'); });
      list(n.owner_team).forEach(function (u) { link(n, ref(u), 'besitz'); });
      (n._owners || []).forEach(function (o) { link(n, o, 'besitz'); });
      list(n.location_partner).forEach(function (u) { link(n, ref(u), 'standort'); });
      if (n._location) link(n, n._location, 'standort');
    }
    if (n.type === 'projekt') {
      list(n.part_of).forEach(function (u) { link(n, ref(u), 'teil'); });
      list(n.related).forEach(function (u) { link(n, ref(u)); });
    } else {
      list(n.projects).forEach(function (u) { link(n, ref(u)); });
      list(n.tags).forEach(function (t) { link(n, projectByTag[t]); });
    }
  });
  nodes.forEach(function (n) { n.links = []; n.kinds = {}; });
  edges.forEach(function (e) {
    e.source.links.push(e.target); e.target.links.push(e.source);
    e.source.kinds[e.target.id] = e.kind; e.target.kinds[e.source.id] = e.kind;
  });
  // challenges are small steps inside projects: little nodes
  var KLEIN = { herausforderung: 1 };
  // dot size from the connections in the graph as shown (filters, timeline period): the area grows with their number,
  // so a hub with hundreds of connections stands out from one with thirty
  function sizeNodes() {
    var deg = {};
    visibleEdges.forEach(function (e) { deg[e.source.id] = (deg[e.source.id] || 0) + 1; deg[e.target.id] = (deg[e.target.id] || 0) + 1; });
    nodes.forEach(function (n) {
      var d = deg[n.id] || 0;
      n.r = KLEIN[n.type] ? 3 + Math.min(3, Math.sqrt(d)) : Math.min(40, 4 + Math.sqrt(d) * 1.9);
    });
  }

  // ---------- filters ----------
  var shownTypes = {}; Object.keys(TYPES).forEach(function (t) { shownTypes[t] = true; });
  var showPersonal = true, showLonely = false, query = '';
  var filterBox = document.getElementById('netz-filter');
  Object.keys(TYPES).forEach(function (t) {
    var count = nodes.filter(function (n) { return n.type === t; }).length;
    if (!count) return;
    var l = document.createElement('label');
    l.className = 'netz-chip';
    l.innerHTML = '<input type="checkbox" checked> <span class="netz-dot" style="background:' + TYPES[t].color + '"></span> ' +
      TYPES[t].label + ' <span class="link-meta">' + count + '</span>';
    l.querySelector('input').addEventListener('change', function (ev) { shownTypes[t] = ev.target.checked; refilter(); });
    filterBox.appendChild(l);
  });
  var lonely = document.createElement('label');
  lonely.className = 'netz-chip';
  lonely.innerHTML = '<input type="checkbox"> Ohne Verbindung';
  lonely.querySelector('input').addEventListener('change', function (ev) { showLonely = ev.target.checked; refilter(); });
  filterBox.appendChild(lonely);
  document.getElementById('netz-persoenlich').addEventListener('change', function (ev) { showPersonal = ev.target.checked; refilter(); });
  var searchField = document.getElementById('netz-suche');
  searchField.addEventListener('input', function (ev) { query = ev.target.value.trim().toLowerCase(); draw(); });
  // a selection (node or timeline period) ends the search: otherwise its hits stay bright and labelled although
  // they are not connected – and the field is often scrolled out of view
  function clearSearch() { searchField.value = ''; query = ''; }
  document.getElementById('netz-suche').addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter') return;
    var hit = visible.filter(matches)[0];
    if (hit) select(hit, true, true);   // keepSearch: this selection comes from the search
  });
  document.getElementById('netz-reset').addEventListener('click', function () { select(null); fit(); });

  var visible = [], visibleEdges = [];
  function isVisible(n) {
    if (!shownTypes[n.type]) return false;
    if (!showPersonal && n.personal) return false;
    return true;
  }
  function refilter() {
    visible = nodes.filter(isVisible);
    visibleEdges = edges.filter(function (e) { return isVisible(e.source) && isVisible(e.target); });
    if (!showLonely) {
      var deg = {};
      visibleEdges.forEach(function (e) { deg[e.source.id] = 1; deg[e.target.id] = 1; });
      visible = visible.filter(function (n) { return deg[n.id] || n === selected; });
    }
    if (period) applyPeriod();
    sizeNodes();
    canvas.setAttribute('data-nodes', visible.length);   // for tests: how many nodes the graph shows
    if (selected && visible.indexOf(selected) === -1) select(null);
    reheat(0.5);
    renderTimeline();
  }
  // A selected period (timeline) shows only its entries and what they are connected to, with only the edges that
  // touch an entry of the period – a graph of its own, laid out anew (relayout), not the whole graph with dimmed nodes
  function applyPeriod() {
    var inPeriod = {}, keep = {};
    period.nodes.forEach(function (n) { if (isVisible(n)) inPeriod[n.id] = keep[n.id] = 1; });
    visibleEdges = visibleEdges.filter(function (e) {
      if (!inPeriod[e.source.id] && !inPeriod[e.target.id]) return false;
      keep[e.source.id] = keep[e.target.id] = 1;
      return true;
    });
    visible = nodes.filter(function (n) { return keep[n.id]; });
  }
  function matches(n) { return query && n.title.toLowerCase().indexOf(query) !== -1; }

  // ---------- layout ----------
  var W = 0, H = 0, dpr = window.devicePixelRatio || 1;
  var view = { x: 0, y: 0, k: 1 };
  nodes.forEach(function (n, i) {
    var a = i * 2.39996, r = 30 * Math.sqrt(i + 1);
    n.x = Math.cos(a) * r; n.y = Math.sin(a) * r; n.vx = 0; n.vy = 0;
  });
  var alpha = 1, running = false;
  function reheat(a) { alpha = Math.max(alpha, a); if (!running) { running = true; requestAnimationFrame(tick); } }

  function step() {
    var vs = visible, n = vs.length, i, j, a, b, dx, dy, d2, d, f;
    for (i = 0; i < n; i++) {               // repulsion
      a = vs[i];
      for (j = i + 1; j < n; j++) {
        b = vs[j]; dx = b.x - a.x; dy = b.y - a.y; d2 = dx * dx + dy * dy + 0.01;
        if (d2 > 640000) continue;
        f = 2600 * alpha / d2; d = Math.sqrt(d2);
        dx = dx / d * f; dy = dy / d * f;
        a.vx -= dx; a.vy -= dy; b.vx += dx; b.vy += dy;
      }
    }
    visibleEdges.forEach(function (e) {     // springs
      a = e.source; b = e.target; dx = b.x - a.x; dy = b.y - a.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
      var len = e.kind === 'teil' ? 80 : 130;
      // weighted by degree (as in d3-force): a hub with hundreds of edges moves little per edge, otherwise the
      // summed spring forces overshoot every step and the layout explodes
      f = (d - len) * 0.06 * alpha;
      var wa = b.links.length / (a.links.length + b.links.length);
      dx = dx / d * f; dy = dy / d * f;
      a.vx += dx * wa; a.vy += dy * wa; b.vx -= dx * (1 - wa); b.vy -= dy * (1 - wa);
    });
    vs.forEach(function (p) {               // gravity + integrate
      p.vx -= p.x * 0.002 * alpha; p.vy -= p.y * 0.002 * alpha;
      if (p === dragNode) { p.vx = p.vy = 0; return; }
      p.vx *= 0.6; p.vy *= 0.6; p.x += p.vx; p.y += p.vy;
    });
    alpha *= 0.985;
  }
  function tick() {
    if (!(anim && anim.morph)) { step(); step(); }
    if (anim) animate();
    draw();
    if (alpha > 0.02 || dragNode || anim) requestAnimationFrame(tick); else running = false;
  }

  // ---------- drawing ----------
  var selected = null, hover = null, anim = null, period = null;
  function resize() {
    var r = canvas.getBoundingClientRect();
    W = r.width; H = r.height; dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    draw();
  }
  function toScreen(p) { return { x: (p.x - view.x) * view.k + W / 2, y: (p.y - view.y) * view.k + H / 2 }; }
  function toWorld(sx, sy) { return { x: (sx - W / 2) / view.k + view.x, y: (sy - H / 2) / view.k + view.y }; }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * (W / 2 - view.x * view.k), dpr * (H / 2 - view.y * view.k));
    // a period is a filter (applyPeriod), not a highlight: its graph is drawn like the whole one
    var focus = selected ? [selected].concat(selected.links) : null;
    var lw = 1 / view.k;
    visibleEdges.forEach(function (e) {
      var on = selected && (e.source === selected || e.target === selected), K = KIND[e.kind];
      var special = e.kind === 'besitz' || e.kind === 'standort';
      ctx.globalAlpha = focus && !on ? 0.12 : (special ? 0.75 : 1);
      ctx.strokeStyle = special ? K.color : (on ? INK : LINE);
      ctx.lineWidth = (on ? 2.2 : 1) * lw * (e.kind === 'teil' ? 2 : 1) * (special ? 1.4 : 1);
      ctx.setLineDash(K.dash.map(function (v) { return v * lw; }));
      ctx.beginPath(); ctx.moveTo(e.source.x, e.source.y); ctx.lineTo(e.target.x, e.target.y); ctx.stroke();
    });
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    visible.forEach(function (n) {
      var dim = focus && focus.indexOf(n) === -1;
      var hit = matches(n);
      ctx.globalAlpha = dim && !hit ? 0.15 : 1;
      ctx.beginPath();
      if (n.type === 'ort' || n.type === 'name') ctx.rect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);   // text nodes: squares
      else ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = TYPES[n.type].color; ctx.fill();
      ctx.lineWidth = (n === selected || hit ? 3 : 1.5) * lw;
      ctx.strokeStyle = n === selected || hit ? INK : (n.instance ? FOREIGN : 'rgba(22,22,29,.55)');
      if (n.personal) ctx.setLineDash([3 * lw, 2 * lw]);
      ctx.stroke(); ctx.setLineDash([]);
    });
    ctx.globalAlpha = 1;
    // labels in screen space so they stay readable
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textBaseline = 'middle';
    visible.forEach(function (n) {
      var show = n === hover || n === selected || matches(n) ||
        (focus && focus.indexOf(n) !== -1) ||
        (!focus && (view.k > 1.6 || (view.k > 0.7 && (n.type === 'projekt' || n.type === 'partner') && n.links.length > 2)));
      if (!show) return;
      var s = toScreen(n), t = n.title.length > 42 ? n.title.slice(0, 40) + '…' : n.title;
      var x = s.x + n.r * view.k + 4, w = ctx.measureText(t).width;
      ctx.fillStyle = 'rgba(250,248,243,.85)'; ctx.fillRect(x - 2, s.y - 8, w + 4, 16);
      ctx.fillStyle = INK; ctx.fillText(t, x, s.y);
    });
  }

  // ---------- selection & panel ----------
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // grouped button list of nodes, used for a node's connections and for a timeline month
  function groupedList(items, roleOf) {
    var html = '', groups = {};
    items.forEach(function (m) { (groups[m.type] = groups[m.type] || []).push(m); });
    Object.keys(TYPES).forEach(function (type) {
      if (!groups[type]) return;
      html += '<h3>' + TYPES[type].label + '</h3><ul class="link-list link-list-connections">';
      groups[type].sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title); })
        .forEach(function (m) {
          var role = roleOf && roleOf(m), roleTxt = role === 'besitz' || role === 'standort' ? ' <span class="link-meta">' + KIND[role].label + '</span>' : '';
          html += '<li><a href="' + esc(m.url || '#') + '" data-node="' + esc(m.id) + '"><span aria-hidden="true">' + TYPES[type].icon + '</span> ' + esc(m.title) +
            (m.personal ? ' <span class="link-private">persönlich</span>' : '') + roleTxt +
            (m.instance ? ' <span class="link-meta">🌐 ' + esc(m.instance) + '</span>' : '') + '</a></li>';
        });
      html += '</ul>';
    });
    return html;
  }
  function select(n, center, keepSearch) {
    if (n && !keepSearch) clearSearch();
    selected = n;
    if (period && (!n || visible.indexOf(n) === -1)) leavePeriod();
    renderTimeline();
    if (!n) {
      panel.innerHTML = '<p class="muted">Klicke auf einen Punkt, um seine Verbindungen zu sehen. Mit dem Mausrad zoomen, den Hintergrund ziehen zum Verschieben.</p>';
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      draw(); return;
    }
    if (visible.indexOf(n) === -1) { visible.push(n); }
    var t = TYPES[n.type];
    var html = '<p class="meta"><span class="netz-dot" style="background:' + t.color + '"></span> ' + t.one +
      (n.date ? ' · ' + n.date.split('-').reverse().join('.') : '') + (n.personal ? ' · <span class="link-private">persönlich</span>' : '') +
      (n.instances ? ' · 🌐 ' + esc(n.instances.join(' + ')) : (n.instance ? ' · 🌐 ' + esc(n.instance) : '')) + '</p>' +
      '<h2>' + esc(n.title) + '</h2>' +
      (n.url ? '<p><a class="btn" href="' + esc(n.url) + '"' + (n.extern ? ' target="_blank" rel="noopener"' : '') + '>Seite öffnen →</a></p>' : '');
    html += groupedList(n.links, function (m) { return n.kinds[m.id]; });
    if (!n.links.length) html += '<p class="muted">Noch keine Verbindungen.</p>';
    panel.innerHTML = html;
    history.replaceState(null, '', '#' + hashOf(n.id));
    if (center) flyTo(n);
    draw();
  }
  function leavePeriod() {
    period = null;
    refilter();
    if (fullLayout) { relayout(fullLayout); fullLayout = null; }
  }
  panel.addEventListener('click', function (ev) {
    var a = ev.target.closest('a[data-node]');
    if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;   // modifier keys: open the page
    ev.preventDefault();
    select(byId[norm(a.getAttribute('data-node'))] || null, true);
  });

  function flyTo(n) {
    anim = { from: { x: view.x, y: view.y, k: view.k }, to: { x: n.x, y: n.y, k: Math.max(view.k, 1.2) }, t: 0 };
    reheat(0.05);
  }
  function animate() {
    anim.t = Math.min(1, anim.t + 0.06);
    var e = 1 - Math.pow(1 - anim.t, 3);
    view.x = anim.from.x + (anim.to.x - anim.from.x) * e;
    view.y = anim.from.y + (anim.to.y - anim.from.y) * e;
    view.k = anim.from.k + (anim.to.k - anim.from.k) * e;
    if (anim.morph) anim.morph.forEach(function (m) { m.n.x = m.x0 + (m.x1 - m.x0) * e; m.n.y = m.y0 + (m.y1 - m.y0) * e; m.n.vx = m.n.vy = 0; });
    if (anim.t >= 1) anim = null;
  }
  function fit() {
    var v = fitView();
    if (!v) return;
    view.x = v.x; view.y = v.y; view.k = v.k;
    draw();
  }
  // positions of the whole graph while a period shows its own; restored when the period is left
  var fullLayout = null;
  function saveLayout() {
    if (fullLayout) return;
    fullLayout = {};
    nodes.forEach(function (n) { fullLayout[n.id] = [n.x, n.y]; });
  }
  // lay out the visible nodes anew (synchronously, or back to saved positions), then let them glide there and zoom to fit
  function relayout(target) {
    var start = visible.map(function (n) { return { n: n, x0: n.x, y0: n.y }; });
    if (target) visible.forEach(function (n) { var p = target[n.id]; if (p) { n.x = p[0]; n.y = p[1]; } });
    else {
      alpha = 1;
      for (var i = 0; i < 300; i++) step();
    }
    start.forEach(function (m) { m.x1 = m.n.x; m.y1 = m.n.y; m.n.x = m.x0; m.n.y = m.y0; m.n.vx = m.n.vy = 0; });
    var to = fitView(start.map(function (m) { return { x: m.x1, y: m.y1 }; }));
    alpha = 0.02;
    anim = { from: { x: view.x, y: view.y, k: view.k }, to: to || { x: view.x, y: view.y, k: view.k }, t: 0, morph: start };
    reheat(0.02);
  }
  function fitView(pts) {
    pts = pts || visible;
    if (!pts.length) return null;
    // ignore the outermost 5 % so a lone far-away pair does not shrink everything
    var xs = pts.map(function (n) { return n.x; }).sort(function (a, b) { return a - b; });
    var ys = pts.map(function (n) { return n.y; }).sort(function (a, b) { return a - b; });
    var lo = Math.floor(xs.length * 0.05), hi = Math.max(lo, Math.ceil(xs.length * 0.95) - 1);
    var x0 = xs[lo], x1 = xs[hi], y0 = ys[lo], y1 = ys[hi];
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(2, 0.9 * Math.min(W / (x1 - x0 + 60), H / (y1 - y0 + 60))) };
  }

  // ---------- pointer input ----------
  function nodeAt(sx, sy) {
    var p = toWorld(sx, sy), best = null, bd = Infinity;
    visible.forEach(function (n) {
      var dx = n.x - p.x, dy = n.y - p.y, d = dx * dx + dy * dy, r = n.r + 4 / view.k;
      if (d < r * r && d < bd) { bd = d; best = n; }
    });
    return best;
  }
  var dragNode = null, panning = null, moved = false, pointers = {}, pinch = null;
  function pos(ev) { var r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (ev) {
    canvas.setPointerCapture(ev.pointerId);
    var p = pos(ev); pointers[ev.pointerId] = p; moved = false; anim = null;
    var ids = Object.keys(pointers);
    if (ids.length === 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: view.k }; dragNode = null; panning = null; return;
    }
    dragNode = nodeAt(p.x, p.y);
    if (dragNode) reheat(0.3); else panning = { x: p.x, y: p.y, vx: view.x, vy: view.y };
  });
  canvas.addEventListener('pointermove', function (ev) {
    var p = pos(ev);
    if (pointers[ev.pointerId]) pointers[ev.pointerId] = p;
    if (pinch) {
      var ids = Object.keys(pointers); if (ids.length < 2) return;
      var a = pointers[ids[0]], b = pointers[ids[1]];
      view.k = Math.max(0.15, Math.min(5, pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); moved = true; draw(); return;
    }
    if (dragNode) { var w = toWorld(p.x, p.y); dragNode.x = w.x; dragNode.y = w.y; moved = true; reheat(0.3); return; }
    if (panning) {
      if (Math.abs(p.x - panning.x) + Math.abs(p.y - panning.y) > 3) moved = true;
      view.x = panning.vx - (p.x - panning.x) / view.k; view.y = panning.vy - (p.y - panning.y) / view.k; draw(); return;
    }
    var h = nodeAt(p.x, p.y);
    if (h !== hover) { hover = h; canvas.style.cursor = h ? 'pointer' : 'grab'; draw(); }
  });
  function up(ev) {
    var p = pos(ev);
    delete pointers[ev.pointerId];
    if (pinch) { if (Object.keys(pointers).length < 2) pinch = null; return; }
    if (!moved) {
      var n = nodeAt(p.x, p.y);
      if (n === selected) n = null;
      if (!n && period) { if (selected) showPeriod(); }   // inside a period: back to it, the filter stays
      else select(n);
    }
    dragNode = null; panning = null;
  }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('dblclick', function (ev) {
    var p = pos(ev), n = nodeAt(p.x, p.y);
    if (n && n.url) window.location.href = n.url;
  });
  canvas.addEventListener('wheel', function (ev) {
    ev.preventDefault(); anim = null;
    var p = pos(ev), before = toWorld(p.x, p.y);
    view.k = Math.max(0.15, Math.min(5, view.k * Math.exp(-ev.deltaY * 0.0015)));
    var after = toWorld(p.x, p.y);
    view.x += before.x - after.x; view.y += before.y - after.y;
    draw();
  }, { passive: false });
  window.addEventListener('resize', resize);

  // ---------- timeline (stacked bars per month, below the graph) ----------
  // stack order bottom -> top; chosen so similar hues (green/teal) never touch
  var TL_TYPES = ['projekt', 'beitrag', 'termin', 'presse'];
  var TL_LABEL = { projekt: 'Projektstarts', beitrag: 'Beiträge', termin: 'Termine', presse: 'Presse' };
  var MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var SVGNS = 'http://www.w3.org/2000/svg';
  var tlSvg = document.getElementById('netz-zeit-svg');
  var tlBox = document.getElementById('netz-zeit');
  var tlScroll = document.getElementById('netz-zeit-scroll');
  var tlAxis = document.getElementById('netz-zeit-achse');
  var tlTip = document.getElementById('netz-zeit-tip');
  var tlTable = document.getElementById('netz-zeit-tabelle');
  var tlLegend = document.getElementById('netz-zeit-legende');
  var dated = nodes.filter(function (n) { return TL_TYPES.indexOf(n.type) !== -1 && /^\d{4}-\d{2}/.test(n.date || ''); });
  // Zoom: months ("2026-11") or ISO weeks ("2026-W48"); the choice is remembered in this browser. Both key forms sort
  // as strings, so ranges are simple comparisons.
  var tlUnit = 'month';
  try { if (localStorage.getItem('ifsmb-netz-zeit') === 'week') tlUnit = 'week'; } catch (e) { /* storage blocked */ }
  function pad(v) { return ('0' + v).slice(-2); }
  function isoWeek(day) {           // "2026-11-26" (or "2026-11") → "2026-W48"
    var d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) || 1));
    var wd = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - wd);
    var y = d.getUTCFullYear(), w = Math.ceil(((d - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
    return y + '-W' + pad(w);
  }
  function weekMonday(key) {        // "2026-W48" → Date (UTC) of its Monday
    var y = +key.slice(0, 4), w = +key.slice(6), jan4 = new Date(Date.UTC(y, 0, 4)), wd = jan4.getUTCDay() || 7;
    return new Date(Date.UTC(y, 0, 4 - wd + 1 + (w - 1) * 7));
  }
  function ymd(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function isWeekKey(k) { return /W/.test(k); }
  function monthKey(n) { return tlUnit === 'week' ? isoWeek(n.date) : n.date.slice(0, 7); }
  // first and last day of a key → ["2026-11-01", "2026-11-30"]
  function keyDays(key) {
    if (isWeekKey(key)) { var m = weekMonday(key), e = new Date(m.getTime() + 6 * 864e5); return [ymd(m), ymd(e)]; }
    var last = new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7), 0));
    return [key + '-01', ymd(last)];
  }
  function nextKey(key) {
    if (isWeekKey(key)) return isoWeek(ymd(new Date(weekMonday(key).getTime() + 7 * 864e5)));
    var y = +key.slice(0, 4), m = +key.slice(5, 7) + 1;
    if (m > 12) { m = 1; y++; }
    return y + '-' + pad(m);
  }
  function monthName(key) {
    if (isWeekKey(key)) { var d = keyDays(key); return 'KW ' + +key.slice(6) + ' (' + d[0].slice(8) + '.' + d[0].slice(5, 7) + '.–' + d[1].slice(8) + '.' + d[1].slice(5, 7) + '.' + key.slice(0, 4) + ')'; }
    return MONTHS[+key.slice(5, 7) - 1] + ' ' + key.slice(0, 4);
  }
  function rangeName(from, to) { return from === to ? monthName(from) : monthName(from) + ' – ' + monthName(to); }
  var today = new Date();
  var todayDay = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
  var todayKey;
  function setTodayKey() { todayKey = tlUnit === 'week' ? isoWeek(todayDay) : todayDay.slice(0, 7); }
  setTodayKey();

  // columns are computed once from all dated items so the frame stays put while filtering;
  // runs of 4+ empty months collapse into a narrow break
  function computeCols() {
    if (!dated.length) return [];
    var keys = dated.map(monthKey).sort(), used = {};
    keys.forEach(function (k) { used[k] = 1; });
    var first = keys[0], last = keys[keys.length - 1] < todayKey ? todayKey : keys[keys.length - 1];
    var all = [];
    for (var k = first; ; k = nextKey(k)) {
      all.push(k);
      if (k >= last || all.length > 5000) break;
    }
    var cols = [], run = [];
    function flush() {
      if (run.length >= 4 && run.indexOf(todayKey) === -1) cols.push({ gap: true, from: run[0], to: run[run.length - 1] });
      else run.forEach(function (k) { cols.push({ key: k }); });
      run = [];
    }
    all.forEach(function (k) { if (used[k] || k === todayKey) { flush(); cols.push({ key: k }); } else run.push(k); });
    flush();
    return cols;
  }
  var tlCols = computeCols();
  function setUnit(unit) {
    if (unit === tlUnit) return;
    tlUnit = unit;
    try { localStorage.setItem('ifsmb-netz-zeit', unit); } catch (e) { /* storage blocked */ }
    setTodayKey();
    tlCols = computeCols();
    if (period) select(null);
    updateZoomButtons();
    renderTimeline();
    scrollTimeline();
  }
  function updateZoomButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-zeit-unit]'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-zeit-unit') === tlUnit));
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-zeit-unit]'), function (b) {
    b.addEventListener('click', function () { setUnit(b.getAttribute('data-zeit-unit')); });
  });
  updateZoomButtons();

  if (tlLegend) {
    TL_TYPES.forEach(function (t) {
      if (!dated.some(function (n) { return n.type === t; })) return;
      var s = document.createElement('span');
      s.className = 'netz-zeit-key';
      s.innerHTML = '<span class="netz-zeit-swatch" style="background:' + TYPES[t].color + '"></span>';
      s.appendChild(document.createTextNode(TL_LABEL[t]));
      tlLegend.appendChild(s);
    });
    var f = document.createElement('span');
    f.className = 'netz-zeit-key';
    f.innerHTML = '<span class="netz-zeit-swatch netz-zeit-swatch-future"></span>';
    f.appendChild(document.createTextNode('geplant (nach heute)'));
    tlLegend.appendChild(f);
  }

  function el(name, attrs, parent) {
    var e = document.createElementNS(SVGNS, name);
    Object.keys(attrs).forEach(function (a) { e.setAttribute(a, attrs[a]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  // bar segment with optional 4px rounded top, square at the bottom
  function segPath(x, y, w, h, round) {
    var r = round ? Math.min(4, h, w / 2) : 0;
    return 'M' + x + ',' + (y + h) + 'V' + (y + r) + (r ? 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y : '') +
      'H' + (x + w - r) + (r ? 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) : '') + 'V' + (y + h) + 'Z';
  }
  function niceStep(max) {
    var steps = [1, 2, 5, 10, 20, 50, 100];
    for (var i = 0; i < steps.length; i++) if (max / steps[i] <= 4) return steps[i];
    return 200;
  }

  function renderTimeline() {
    if (!tlSvg) return;
    if (!tlCols.length) { tlBox.hidden = true; return; }
    var focusIds = null;
    if (selected) { focusIds = {}; [selected].concat(selected.links).forEach(function (m) { focusIds[m.id] = 1; }); }
    else if (period) { focusIds = {}; period.nodes.forEach(function (m) { focusIds[m.id] = 1; }); }

    // counts per month and type: [focused, other]
    var bins = {};
    dated.forEach(function (n) {
      if (!isVisible(n)) return;
      var b = bins[monthKey(n)] = bins[monthKey(n)] || { total: 0 };
      b.total++;
      var c = b[n.type] = b[n.type] || [0, 0];
      c[focusIds && !focusIds[n.id] ? 1 : 0]++;
    });
    var maxV = 1;
    Object.keys(bins).forEach(function (k) { maxV = Math.max(maxV, bins[k].total); });
    var step = niceStep(maxV), top = Math.ceil(maxV / step) * step;

    var PAD_L = 6, PAD_T = 18, PLOT_H = 150, AXIS_H = 36, COL = 24, BAR = 16, GAP_COL = 20, AXIS_W = 28;
    var width = PAD_L + tlCols.reduce(function (s, c) { return s + (c.gap ? GAP_COL : COL); }, 0) + 30;
    var height = PAD_T + PLOT_H + AXIS_H, base = PAD_T + PLOT_H, unit = PLOT_H / top;
    [tlSvg, tlAxis].forEach(function (s) { while (s.firstChild) s.removeChild(s.firstChild); });
    tlSvg.setAttribute('width', width); tlSvg.setAttribute('height', height);
    tlSvg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    // y axis lives in its own svg outside the scroll area so the ticks never scroll away
    tlAxis.setAttribute('width', AXIS_W); tlAxis.setAttribute('height', height);
    tlAxis.setAttribute('viewBox', '0 0 ' + AXIS_W + ' ' + height);

    for (var v = 0; v <= top; v += step) {      // recessive grid + y ticks
      var gy = base - v * unit;
      el('line', { x1: 0, x2: width - 4, y1: gy, y2: gy, class: v ? 'tl-grid' : 'tl-base' }, tlSvg);
      el('text', { x: AXIS_W - 6, y: gy, class: 'tl-ytick' }, tlAxis).textContent = v;
    }
    var behind = el('g', {}, tlSvg);             // today marker sits behind the bars

    var x = PAD_L, lastYear = null;
    tlCols.forEach(function (c) {
      if (c.gap) {                               // collapsed empty stretch
        var gx = x + GAP_COL / 2;
        el('path', { d: 'M' + (gx - 5) + ',' + (base + 4) + 'l3,-8 m4,8 l3,-8', class: 'tl-break' }, tlSvg);
        var g = el('g', {}, tlSvg);
        el('title', {}, g).textContent = 'Keine Einträge von ' + monthName(c.from) + ' bis ' + monthName(c.to);
        el('rect', { x: x, y: PAD_T, width: GAP_COL, height: PLOT_H + 18, class: 'tl-hit-gap' }, g);
        x += GAP_COL; return;
      }
      var k = c.key, b = bins[k], bx = x + (COL - BAR) / 2, y = base, future = k > todayKey;
      var segs = [];
      if (b) TL_TYPES.forEach(function (t) {
        if (!b[t]) return;
        if (b[t][0]) segs.push({ t: t, n: b[t][0], dim: false });
        if (b[t][1]) segs.push({ t: t, n: b[t][1], dim: true });
      });
      segs.forEach(function (s, i) {
        var h = s.n * unit, gapPx = i ? 2 : 0;      // 2px surface gap between segments
        el('path', {
          d: segPath(bx, y - h, BAR, Math.max(1, h - gapPx), i === segs.length - 1),
          fill: TYPES[s.t].color,
          class: 'tl-seg' + (s.dim ? ' tl-dim' : '') + (future ? ' tl-future' : '')
        }, tlSvg);
        y -= h;
      });
      // x axis: month initial, year under January and under the first column
      var yr = k.slice(0, 4), mo = +k.slice(5, 7);
      el('text', { x: x + COL / 2, y: base + 14, class: 'tl-xtick' + (k === todayKey ? ' tl-now' : '') }, tlSvg).textContent = isWeekKey(k) ? +k.slice(6) : MONTHS[mo - 1].charAt(0);
      if (yr !== lastYear) {
        if (lastYear) el('line', { x1: x, x2: x, y1: base, y2: base + 34, class: 'tl-grid' }, tlSvg);
        el('text', { x: x + 3, y: base + 31, class: 'tl-year' }, tlSvg).textContent = yr;
        lastYear = yr;
      }
      if (k === todayKey) {
        var tx = x + (COL - BAR) / 2 + BAR * (isWeekKey(k) ? ((today.getDay() || 7) - 0.5) / 7 : today.getDate() / 31);
        el('line', { x1: tx, x2: tx, y1: PAD_T - 4, y2: base, class: 'tl-today' }, behind);
        el('text', { x: tx + 3, y: PAD_T - 6, class: 'tl-today-label' }, tlSvg).textContent = 'heute';
      }
      // hit target: the whole column, keyboard reachable
      var label = monthName(k) + ': ' + (b ? TL_TYPES.filter(function (t) { return b[t]; }).map(function (t) {
        return (b[t][0] + b[t][1]) + ' ' + TL_LABEL[t];
      }).join(', ') : 'nichts');
      var hit = el('rect', {
        x: x, y: PAD_T, width: COL, height: PLOT_H + 18, class: 'tl-hit' + (period && k >= period.key && k <= period.to ? ' tl-active' : ''),
        role: 'button', 'aria-label': label + (b ? ' – im Netzwerk markieren' : '')
      }, tlSvg);
      if (b) hit.setAttribute('tabindex', '0'); else hit.setAttribute('aria-disabled', 'true');
      hit._bin = b; hit._key = k;
      x += COL;
    });

    if (drag) markDrag(drag.from, drag.to); // a range being dragged survives a re-render
    // table view: same numbers, reachable without hovering
    if (tlTable) {
      var keys = Object.keys(bins).sort().reverse();
      var html = '<table class="netz-zeit-table"><thead><tr><th scope="col">' + (tlUnit === 'week' ? 'Woche' : 'Monat') + '</th>' +
        TL_TYPES.map(function (t) { return '<th scope="col">' + TL_LABEL[t] + '</th>'; }).join('') + '<th scope="col">Summe</th></tr></thead><tbody>';
      keys.forEach(function (k) {
        var b = bins[k];
        html += '<tr><th scope="row"><a href="#zeit:' + k + '" data-month="' + k + '">' + monthName(k) + '</a>' + (k > todayKey ? ' <span class="link-meta">geplant</span>' : '') + '</th>' +
          TL_TYPES.map(function (t) { return '<td>' + (b[t] ? b[t][0] + b[t][1] : '') + '</td>'; }).join('') + '<td>' + b.total + '</td></tr>';
      });
      tlTable.innerHTML = html + '</tbody></table>';
    }
  }

  function showTip(hit) {
    var b = hit._bin;
    if (!b) { tlTip.hidden = true; return; }
    tlTip.textContent = '';
    var h = document.createElement('p'); h.className = 'netz-zeit-tip-title';
    h.textContent = monthName(hit._key) + (hit._key > todayKey ? ' (geplant)' : '');
    tlTip.appendChild(h);
    TL_TYPES.slice().reverse().forEach(function (t) {    // same order as the stack, top first
      if (!b[t]) return;
      var row = document.createElement('p'); row.className = 'netz-zeit-tip-row';
      var key = document.createElement('span'); key.className = 'netz-zeit-tip-key'; key.style.borderTopColor = TYPES[t].color;
      var val = document.createElement('strong'); val.textContent = b[t][0] + b[t][1];
      row.appendChild(key); row.appendChild(val); row.appendChild(document.createTextNode(' ' + TL_LABEL[t]));
      tlTip.appendChild(row);
    });
    tlTip.hidden = false;
    var r = hit.getBoundingClientRect(), box = tlBox.getBoundingClientRect();
    var left = r.right - box.left + 6;
    if (left + tlTip.offsetWidth > box.width) left = r.left - box.left - tlTip.offsetWidth - 6;
    tlTip.style.left = Math.max(0, left) + 'px';
    tlTip.style.top = (r.top - box.top) + 'px';
  }
  // a month/week, or a range of them (dragged across the bars, or #zeit:2026-09..2026-11)
  function selectPeriod(key, to) {
    to = to && to >= key ? to : key;
    if (isWeekKey(key) !== (tlUnit === 'week')) setUnit(isWeekKey(key) ? 'week' : 'month');
    if (period && period.key === key && period.to === to) { select(null); return; }
    var items = dated.filter(function (n) { var k = monthKey(n); return k >= key && k <= to && isVisible(n); });
    if (!items.length) return;
    clearSearch();
    selected = null;
    saveLayout();
    period = { key: key, to: to, nodes: items };
    refilter();
    showPeriod();
    relayout();
  }
  // panel and address of the selected period; also when a node inside it is deselected (the filter stays)
  function showPeriod() {
    var key = period.key, to = period.to, items = period.nodes;
    selected = null;
    panel.innerHTML = '<p class="meta">Zeitleiste' + (key > todayKey ? ' · geplant' : '') + '</p><h2>' + esc(rangeName(key, to)) + '</h2>' +
      '<p class="netz-diashow" data-netz-diashow-box hidden></p>' +
      '<p class="muted">' + items.length + (items.length === 1 ? ' Eintrag' : ' Einträge') + ' – das Netzwerk zeigt nur sie und was mit ihnen verbunden ist. „Alles zeigen“ holt das ganze Netzwerk zurück.</p>' + groupedList(items);
    history.replaceState(null, '', '#zeit:' + key + (to !== key ? '..' + to : ''));
    diashowButton(key, to);
    renderTimeline();
    draw();
  }
  // ---------- slideshow of a period: photos of the posts in it (/network/fotos.json, assets/js/diashow.js) ----------
  var fotos = null;
  function loadFotos() {
    if (!fotos) {
      var url = (document.getElementById('netz').getAttribute('data-graph') || '/network/graph.json').replace(/graph\.json$/, 'fotos.json');
      fotos = fetch(url).then(function (r) { return r.ok ? r.json() : { photos: [] }; }).then(function (d) { return d.photos || []; }, function () { return []; });
    }
    return fotos;
  }
  function photosIn(list, from, to) {
    var a = keyDays(from)[0], b = keyDays(to)[1];
    return list.filter(function (p) { return p.day >= a && p.day <= b; });
  }
  function diashowButton(from, to) {
    loadFotos().then(function (list) {
      var box = panel.querySelector('[data-netz-diashow-box]');
      if (!box || !period || period.key !== from || period.to !== to) return;
      var pics = photosIn(list, from, to);
      if (!pics.length) return;
      box.innerHTML = '<button type="button" class="btn btn-small" data-netz-diashow>▶ Diashow: ' + pics.length + (pics.length === 1 ? ' Foto' : ' Fotos') + '</button>';
      box.hidden = false;
    });
  }
  panel.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-netz-diashow]');
    if (!b || !period) return;
    var from = period.key, to = period.to;
    Promise.all([loadFotos(), window.ladeSkripte(['diashow.js'])]).then(function (r) {
      var pics = photosIn(r[0], from, to);
      if (pics.length && window.Diashow) window.Diashow.open(pics, 0, { hash: false });
    });
  });

  // ---------- drag across the bars: select a range (mouse/pen; on touch the timeline scrolls) ----------
  var drag = null;
  function hitAt(ev) { var t = document.elementFromPoint(ev.clientX, ev.clientY); return t && t._key ? t : null; }
  function markDrag(a, b) {
    var lo = a < b ? a : b, hi = a < b ? b : a;
    Array.prototype.forEach.call(tlSvg.querySelectorAll('.tl-hit'), function (h) { h.classList.toggle('tl-drag', !!h._key && h._key >= lo && h._key <= hi); });
  }
  if (tlSvg) {
    tlSvg.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'touch' || ev.button !== 0 || !ev.target._key) return;
      drag = { from: ev.target._key, to: ev.target._key, moved: false };
      ev.preventDefault();
    });
    window.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      var h = hitAt(ev);
      if (h && h._key !== drag.to) { drag.to = h._key; drag.moved = drag.moved || h._key !== drag.from; markDrag(drag.from, drag.to); }
    });
    window.addEventListener('pointerup', function () {
      if (!drag) return;
      var d = drag; drag = null;
      Array.prototype.forEach.call(tlSvg.querySelectorAll('.tl-drag'), function (h) { h.classList.remove('tl-drag'); });
      if (!d.moved) return; // a plain click: handled by the click listener
      tlSvg._suppressClick = true;
      var lo = d.from < d.to ? d.from : d.to, hi = d.from < d.to ? d.to : d.from;
      selectPeriod(lo, hi);
    });
  }

  function scrollTimeline() {
    var mark = tlSvg && tlSvg.querySelector('.tl-today');
    if (mark) tlScroll.scrollLeft = Math.max(0, +mark.getAttribute('x1') + 100 - tlScroll.clientWidth);   // keep today and a few planned months in view
  }
  if (tlSvg) {
    tlSvg.addEventListener('pointerover', function (ev) { if (ev.target._key) showTip(ev.target); });
    tlSvg.addEventListener('pointerleave', function () { tlTip.hidden = true; });
    tlSvg.addEventListener('focusin', function (ev) { if (ev.target._key) showTip(ev.target); });
    tlSvg.addEventListener('focusout', function () { tlTip.hidden = true; });
    tlSvg.addEventListener('click', function (ev) {
      if (tlSvg._suppressClick) { tlSvg._suppressClick = false; return; }
      if (ev.target._bin) selectPeriod(ev.target._key);
    });
    tlSvg.addEventListener('keydown', function (ev) {
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target._bin) { ev.preventDefault(); selectPeriod(ev.target._key); }
    });
    tlScroll.addEventListener('scroll', function () { tlTip.hidden = true; });
  }
  if (tlTable) tlTable.addEventListener('click', function (ev) {
    var a = ev.target.closest('a[data-month]');
    if (!a) return;
    ev.preventDefault();
    selectPeriod(a.getAttribute('data-month'));
    document.getElementById('netz').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ---------- start ----------
  resize();
  refilter();
  for (var i = 0; i < 300; i++) step();      // settle before the first frame
  alpha = 0.1;
  fit();
  var hash = decodeURIComponent(location.hash.slice(1));
  var start = hash && byId[norm(hash)];
  if (start) { select(start); view.x = start.x; view.y = start.y; view.k = 1.3; draw(); }
  else { var zm = hash.match(/^zeit:(\d{4}-(?:\d{2}|W\d{2}))(?:\.\.(\d{4}-(?:\d{2}|W\d{2})))?$/); if (zm) selectPeriod(zm[1], zm[2]); }
  scrollTimeline();
  // a changed #… (pasted permalink, back button) selects that node; history.replaceState above fires no hashchange
  window.addEventListener('hashchange', function () {
    var h = decodeURIComponent(location.hash.slice(1));
    if (!h) return;
    var n = byId[norm(h)];
    if (n) { select(n, true); return; }
    var zh = h.match(/^zeit:(\d{4}-(?:\d{2}|W\d{2}))(?:\.\.(\d{4}-(?:\d{2}|W\d{2})))?$/);
    if (zh) { if (!period || period.key !== zh[1] || period.to !== (zh[2] || zh[1])) selectPeriod(zh[1], zh[2]); return; }
    // node of an instance that is not loaded yet: reload – with ?verbund=1 the loader includes that instance
    var id = norm(h);
    if (/^https?:\/\//.test(id) && id.indexOf(location.origin + '/') !== 0 && window.IfsmbVerbund === true) location.reload();
  });
  }

  // ---------- loader: /network/graph.json + connected instances (federation) ----------
  // Connected instances (_config.yml federation, data-federation) are only contacted with ?verbund=1 – the visitor
  // opted in by clicking "🌐 Verbundene Instanzen einbeziehen" (privacy: no external requests without a click).
  var netzEl = document.getElementById('netz');
  var graphUrl = netzEl.getAttribute('data-graph');
  var peers = [];
  try { peers = JSON.parse(netzEl.getAttribute('data-federation') || '[]'); } catch (e) { peers = []; }
  // instances added at runtime by the visitor: ?instanz=https://… (repeatable), only http(s)
  var params = new URLSearchParams(location.search);
  function instanceUrl(u) {
    try { var x = new URL(String(u).trim()); } catch (e) { return null; }
    if (x.protocol !== 'https:' && !(x.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(x.hostname))) return null;
    return (x.origin + x.pathname).replace(/\/$/, '');
  }
  params.getAll('instanz').map(instanceUrl).forEach(function (u) { if (u && peers.indexOf(u) === -1) peers.push(u); });
  // permalink to a node of another instance (#35services.ifsmb.de/… or #https://…): with ?verbund=1 that instance
  // is loaded too, even if it is not configured – the visitor opted in with ?verbund=1
  var hashHost = decodeURIComponent(location.hash.slice(1)).match(/^(?:https?:\/\/)?((?:localhost|127\.0\.0\.1|[a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::\d+)?)\//i);
  // federation switch: ?verbund=1, or switched on earlier in this tab (window.IfsmbVerbund, _layouts/default.html)
  var verbundOn = params.get('verbund') === '1' || (window.IfsmbVerbund === true && params.get('verbund') !== '0');
  if (hashHost && verbundOn && hashHost[1] !== location.host) {
    var fromHash = instanceUrl((/^(localhost|127\.0\.0\.1)/.test(hashHost[1]) ? 'http://' : 'https://') + hashHost[1]);
    if (fromHash && peers.indexOf(fromHash) === -1) peers.push(fromHash);
  }
  var federate = peers.length > 0 && verbundOn;
  // only http(s) addresses from other instances become links (a foreign graph could contain javascript: URLs)
  function safeHttp(u) { return typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null; }
  function tr(key, params, fallback) { return window.I18n ? window.I18n.t(key, params) : fallback; }
  function getJSON(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); }); }
  var unreachable = [];
  function hostOf(u) { try { return new URL(u).host; } catch (e) { return String(u); } }
  function asList(v) { return v == null ? [] : (Array.isArray(v) ? v : [v]); }
  // all graphs of one instance, found through its /meta_graph.json
  function instanceGraphs(base) {
    return getJSON(base.replace(/\/$/, '') + '/meta_graph.json').then(function (meta) {
      return Promise.all((meta.graphs || []).map(function (g) {
        return getJSON(g.url).then(function (graph) { return { site: meta.site || base, nodes: graph.nodes || [] }; });
      }));
    }).catch(function (err) { unreachable.push(hostOf(base)); if (window.console) console.warn('network: ' + base + ' not loaded', err); return []; });
  }
  // Same uuid and type = the same thing in the real world: one node with several addresses (aliases); its links
  // from all instances are combined. Same id = same node. Everything else is added with its instance.
  var REFS = ['team', 'author', 'owner_team', 'projects', 'part_of', 'related', 'partners', 'owner_partner', 'location_partner', 'linked', 'tags'];
  function mergeGraphs(own, others) {
    var nodes = own.nodes.slice(), byId = {}, byUuid = {}, home = hostOf(own.site);
    nodes.forEach(function (n) { byId[n.id] = n; if (n.uuid) byUuid[n.type + '|' + n.uuid] = n; });
    others.forEach(function (g) {
      var host = hostOf(g.site);
      g.nodes.forEach(function (n) {
        var same = byId[n.id] || (n.uuid && byUuid[n.type + '|' + n.uuid]);
        if (same) {
          if (same.id !== n.id && (same.aliases || []).indexOf(n.id) === -1) same.aliases = (same.aliases || []).concat(n.id);
          var inst = same.instances || [same.instance || home];
          if (inst.indexOf(host) === -1) inst = inst.concat(host);
          same.instances = inst;
          REFS.forEach(function (f) { if (n[f] != null) same[f] = asList(same[f]).concat(asList(n[f])); });
          return;
        }
        n.instance = host;
        n.url = safeHttp(n.url) || safeHttp(n.id);
        nodes.push(n); byId[n.id] = n; if (n.uuid) byUuid[n.type + '|' + n.uuid] = n;
      });
    });
    return nodes;
  }
  // the button switches between "include connected instances" and "only this site"
  var btn = document.getElementById('netz-verbund'), info = document.getElementById('netz-verbund-info');
  if (btn && peers.length) btn.hidden = false;
  if (btn && federate) {
    btn.href = location.pathname + '?verbund=0' + location.hash;   // ?verbund=0 also ends the switch for this tab
    btn.setAttribute('data-i18n', 'pages.network.federation_off');
    btn.textContent = tr('pages.network.federation_off', null, '🌐 Nur diese Seite');
  }
  // "➕ Instanz hinzufügen": the address goes into the page address (?verbund=1&instanz=…) – explicit, shareable
  var form = document.getElementById('netz-instanz-form');
  if (form) form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var field = form.querySelector('input'), u = instanceUrl(field.value);
    if (!u) { field.setCustomValidity(tr('pages.network.federation_invalid', null, 'Bitte eine Adresse mit https:// eingeben.')); field.reportValidity(); return; }
    var next = new URLSearchParams(location.search);
    next.set('verbund', '1');
    if (next.getAll('instanz').indexOf(u) === -1 && (netzEl.getAttribute('data-federation') || '').indexOf(u) === -1) next.append('instanz', u);
    location.href = location.pathname + '?' + next.toString() + location.hash;
  });
  if (form) form.querySelector('input').addEventListener('input', function (e) { e.target.setCustomValidity(''); });
  getJSON(graphUrl)
    .then(function (graph) {
      if (!federate) return graph.nodes;
      return Promise.all(peers.map(instanceGraphs)).then(function (lists) {
        var others = [].concat.apply([], lists);
        if (info) {
          var sites = others.map(function (g) { return hostOf(g.site); }).filter(function (h, i, a) { return a.indexOf(h) === i; });
          info.textContent = (sites.length ? tr('pages.network.federation_active', { sites: sites.join(', ') }, 'Mit Daten von ' + sites.join(', ') + '.')
            : tr('pages.network.federation_failed', null, 'Die verbundenen Instanzen ließen sich nicht laden.')) +
            (unreachable.length && sites.length ? ' ' + tr('pages.network.federation_unreachable', { sites: unreachable.join(', ') }, 'Nicht erreichbar: ' + unreachable.join(', ') + '.') : '');
          info.hidden = false;
        }
        return mergeGraphs({ site: graph.site, nodes: graph.nodes }, others);
      });
    })
    .then(function (nodes) { netzStart(nodes); })
    .catch(function (err) {
      var panel = document.getElementById('netz-panel');
      if (panel) panel.innerHTML = '<p class="muted">' + tr('pages.network.load_error', null, 'Das Netzwerk ließ sich nicht laden. Bitte die Seite neu laden.') + '</p>';
      if (window.console) console.error('network: ' + graphUrl, err);
    });
})();
