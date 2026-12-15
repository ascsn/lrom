/* chalktalk engine 0.1.0 api 1 scene_api 1 sha256:7093c0b3db051726 */
(function (window, document) {
'use strict';
var CT = {}, I = {};
/* ---- 00_head.js ---- */
(function (CT, I, window, document) {
'use strict';
/* =====================================================================================================
   chalktalk engine: a click-through motion-graphics deck. One click plays one animated STEP, then the
   deck HOLDS; back jumps to the previous held state at once. Static, offline, file://-safe: classic
   scripts, no fetch, no modules. Grown from the pybmc BAND Camp deck and the chalktalk bake-off (Track A).

   This file is one module of the engine bundle. `chalktalk new` / `upgrade` concatenate
   src/chalktalk/runtime/js/engine/NN_*.js into _chalktalk/chalktalk.js; each module is wrapped in
   (function (CT, I, window, document) { ... }) and shares nothing but CT (public, window.CT) and I
   (internal). Contracts: ARCHITECTURE.md 4.3 (frozen as api 1 / scene_api 1); guide: `chalktalk guide authoring`.

   00_head: namespaces, version, query, stage size, error capture, events, deck key, small helpers.
   ===================================================================================================== */
window.CT = CT;
CT.version = '0.1.0';
CT.api = 1;
CT.scene_api = 1;
I.NS = 'http://www.w3.org/2000/svg';

// ------------------------------------------------------------------ query string (unknown parameters are ignored)
function dec(s) { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } }
I.parseQuery = function (s) {
  var o = {};
  String(s || '').replace(/^\?/, '').split('&').forEach(function (kv) {
    if (!kv) return;
    var i = kv.indexOf('=');
    o[dec(i < 0 ? kv : kv.slice(0, i))] = i < 0 ? '1' : dec(kv.slice(i + 1));
  });
  return o;
};
I.Q = I.parseQuery(location.search);
I.flag = function (name) { var v = I.Q[name]; return v != null && v !== '0' && v !== 'false' && v !== ''; };

// ------------------------------------------------------------------ small helpers shared by every module
I.clamp = function (x, a, b) { a = a == null ? 0 : a; b = b == null ? 1 : b; return x < a ? a : x > b ? b : x; };
I.r1 = function (v) { return Math.round(v * 10) / 10; };
I.r2 = function (v) { return Math.round(v * 100) / 100; };
I.esc = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
};
I.each = function each(x, fn) { if (Array.isArray(x)) x.forEach(function (y) { each(y, fn); }); else if (x) fn(x); };
I.basename = function (p) { return String(p || '').split(/[\\/]/).pop().split('?')[0].split('#')[0]; };
/** Value at a dot path ('fit.params.g.value', 'measurements.h.3'); undefined when any segment is missing. */
I.getPath = function (obj, path) {
  var cur = obj, parts = String(path).split('.');
  for (var i = 0; i < parts.length; i++) {
    if (cur == null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, parts[i])) return undefined;
    cur = cur[parts[i]];
  }
  return cur;
};
I.isId = function (s) { return typeof s === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(s); };

// ------------------------------------------------------------------ content object and stage size
I.content = window.CHALKTALK_CONTENT && typeof window.CHALKTALK_CONTENT === 'object' ? window.CHALKTALK_CONTENT : null;
(function () {
  var m = (I.content && I.content.meta) || {}, st = m.stage;
  var ok = Array.isArray(st) && st.length === 2 && st[0] > 0 && st[1] > 0;
  I.W = ok ? +st[0] : 1920;
  I.H = ok ? +st[1] : 1080;
})();
CT.W = I.W;
CT.H = I.H;
I.path = I.Q.path === 'short' ? 'short' : 'full';

// ------------------------------------------------------------------ errors: one list, rows with codes (ARCHITECTURE 4.3.5)
I.errs = [];
I.err = function (code, message, extra) {
  var e = { code: code, message: String(message), source: (extra && extra.source) || 'engine' };
  for (var k in (extra || {})) if (k !== 'source') e[k] = extra[k];
  I.errs.push(e);
  if (I.emit) I.emit('error', { code: e.code, message: e.message, source: e.source });
  return e;
};
window.addEventListener('error', function (e) {
  // a file being loaded owns the error (the loader is sequential, ARCHITECTURE 4.1); on file:// the message is only
  // "Script error." for these scripts, so the file name is what makes the row useful
  if (I.loading) { I.loading.errors.push({ message: String(e.message || 'Script error.'), line: e.lineno || null }); return; }
  I.err('script_error', String(e.message || e), { source: 'window', file: I.basename(e.filename) || null, line: e.lineno || null });
});

// ------------------------------------------------------------------ events: document CustomEvents ct:<name> + chalktalk.on
I.listeners = {};
I.emit = function (name, detail) {
  try { document.dispatchEvent(new CustomEvent('ct:' + name, { detail: detail })); } catch (x) { /* very old browsers */ }
  (I.listeners[name] || []).slice().forEach(function (fn) {
    try { fn(detail); } catch (e) { if (window.console) console.error('[chalktalk] listener for ' + name + ':', e); }
  });
};
I.on = function (name, fn) {
  (I.listeners[name] = I.listeners[name] || []).push(fn);
  return function () { var a = I.listeners[name] || [], i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); };
};

// ------------------------------------------------------------------ deck key: meta.id + folder, so copied decks never cross-talk
function fnv1a32(s) {
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return ('0000000' + h.toString(16)).slice(-8);
}
I.deckKey = String(((I.content && I.content.meta) || {}).id || 'deck') + ':' +
  fnv1a32(location.pathname.replace(/[^/]*$/, ''));
I.storeKey = function (name) { return 'chalktalk:' + I.deckKey + ':' + name; };
})(CT, I, window, document);
/* ---- 10_util.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 10_util: step timing (seg, lerp, clamp), easing (d3-ease names), seeded random numbers, the placeholder number
   format, theme tokens, and throwing stubs for the d3 modules chalktalk does not ship. */

CT.clamp = function (x, lo, hi) { return I.clamp(x, lo, hi); };
CT.lerp = function (a, b, t) { return a + (b - a) * t; };

// ------------------------------------------------------------------ easing: d3-ease names, aliases, cubic-bezier()
var d3 = window.d3 || null;
function cubicInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
var FALLBACK = {                       // used only when vendor.js failed to load (a load error is reported)
  linear: function (t) { return t; },
  cubicIn: function (t) { return t * t * t; },
  cubicOut: function (t) { return 1 - Math.pow(1 - t, 3); },
  cubicInOut: cubicInOut
};
var ALIAS = { 'in': 'cubicIn', out: 'cubicOut', inOut: 'cubicInOut', cubic: 'cubicInOut', quad: 'quadInOut',
  sin: 'sinInOut', exp: 'expInOut', circle: 'circleInOut', back: 'backInOut', poly: 'polyInOut' };
var easeCache = {};
/** A cubic-bezier(x1, y1, x2, y2) timing function, as in CSS. */
function bezier(x1, y1, x2, y2) {
  function c(a, b, u) { return 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u; }
  return function (t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    var lo = 0, hi = 1, u = t;
    for (var i = 0; i < 30; i++) { u = (lo + hi) / 2; if (c(x1, x2, u) < t) lo = u; else hi = u; }
    return c(y1, y2, u);
  };
}
/** Easing function by name: d3-ease names without the prefix (linear, quadIn, cubicInOut, sinOut, expIn, circleInOut,
    backOut, ...), the aliases in / out / inOut (cubic), or a CSS cubic-bezier(...) string. Unknown names throw. */
CT.ease = function (name) {
  if (typeof name === 'function') return name;
  name = String(name == null ? 'inOut' : name).trim();
  if (easeCache[name]) return easeCache[name];
  var f = null, m = /^cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)$/.exec(name);
  if (m) f = bezier(+m[1], +m[2], +m[3], +m[4]);
  else {
    var n = ALIAS[name] || name, key = 'ease' + n.charAt(0).toUpperCase() + n.slice(1);
    if (d3 && typeof d3[key] === 'function') f = d3[key];
    else if (FALLBACK[n]) f = FALLBACK[n];
  }
  if (!f) throw new Error('ease_unknown: no easing "' + name + '" (use a d3-ease name such as cubicInOut, quadOut, ' +
    'sinInOut, linear, or in / out / inOut)');
  return (easeCache[name] = f);
};
I.easeDefault = cubicInOut;            // set from the theme token --ct-ease when the theme is applied
/** Eased local progress of the window [a, b] of a step's raw progress t (0 before a, 1 after b). */
CT.seg = function (t, a, b, ease) {
  var u = b > a ? I.clamp((t - a) / (b - a)) : (t >= b ? 1 : 0);
  return (ease == null ? I.easeDefault : CT.ease(ease))(u);
};

/** Deterministic random numbers in [0, 1) for scene code (mulberry32; never Math.random in a step). */
CT.rng = function (seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** The placeholder number format: toFixed, a true minus sign (U+2212), an optional plus, no sign on a zero, and
    optional thousands grouping (group: ',' or '_' for a narrow no-break space; only with 4+ integer digits). */
CT.fmt = function (v, decimals, plus, group) {
  var s = Number(v).toFixed(decimals == null ? 0 : decimals);
  if (!/[1-9]/.test(s)) s = s.replace('-', '');
  else if (s.charAt(0) === '-') s = '−' + s.slice(1);
  else if (plus) s = '+' + s;
  if (group) {
    var sep = group === '_' ? '\u202f' : group, m = /^([−+-]?)(\d+)(.*)$/.exec(s);
    if (m && m[2].length > 3) s = m[1] + m[2].replace(/\B(?=(\d{3})+$)/g, sep) + m[3];
  }
  return s;
};

/** Computed value of a CSS custom property on the root (the active theme), e.g. CT.token('--ct-accent'). */
CT.token = function (name) {
  if (name.slice(0, 2) !== '--') name = '--ct-' + name;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
};
I.tokenNum = function (name, dflt) { var v = parseFloat(CT.token(name)); return isFinite(v) ? v : dflt; };

// ------------------------------------------------------------------ d3: only the pure modules ship (ARCHITECTURE 0.3)
if (!d3) I.err('vendor_missing', '_chalktalk/vendor.js did not load (d3 is missing): run chalktalk upgrade', { source: 'load', file: '_chalktalk/vendor.js' });
else {
  ['select', 'selectAll', 'axisTop', 'axisRight', 'axisBottom', 'axisLeft', 'transition', 'timer', 'interval',
    'timeout', 'zoom', 'drag', 'brush', 'json', 'csv', 'text', 'create', 'forceSimulation'].forEach(function (n) {
    if (typeof d3[n] === 'function') return;
    d3[n] = function () {
      throw new Error('d3_unavailable: d3.' + n + ' is not available in chalktalk decks; use S.add / S.axis / CT.show ' +
        '(the engine draws, and a frame must be a pure function of the step and t)');
    };
  });
}
})(CT, I, window, document);
/* ---- 15_content.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 15_content: the words. Every string lives in content.js and has an address (meta/title, shared/x,
   fit/title, fit/notes, fit/labels/readout_g, fit/steps/band/caption). Scene code names its own labels by bare
   key (relative to the scene whose code runs). Numbers enter words only through placeholders resolved here from
   the data: {{path|decimals}} and {{path|decimals|FLAGS}} (FLAGS: + a plus sign; , or _ thousands grouping:
   11,891 or 11 891); an unresolvable one renders as a visible [?path]. service/honesty.py has the same grammar. */

var PH = /\{\{\s*([A-Za-z0-9_.]+)\s*\|\s*(\d{1,2})\s*(?:\|\s*([+,_]{1,3})\s*)?\}\}/g;
I.problems = [];                       // content problems on screen: {address, data_path?, message}
var seen = {};

function normalize(c) {
  if (!c || typeof c !== 'object') return null;
  c.meta = c.meta && typeof c.meta === 'object' ? c.meta : {};
  c.order = Array.isArray(c.order) ? c.order : [];
  c.scenes = c.scenes && typeof c.scenes === 'object' ? c.scenes : {};
  c.shared = c.shared && typeof c.shared === 'object' ? c.shared : {};
  c.locks = Array.isArray(c.locks) ? c.locks : [];
  return c;
}
I.content = normalize(I.content);
if (!I.content) {
  I.err('content_missing', 'content.js did not define window.CHALKTALK_CONTENT (missing file or a syntax error in it)',
    { source: 'load', file: 'content.js' });
  I.content = normalize({ meta: {}, order: [], scenes: {} });
}

/** The raw string at an address, or undefined. */
I.raw = function (address) {
  var c = I.content, p = String(address).split('/'), cur;
  if (p[0] === 'meta') cur = c.meta;
  else if (p[0] === 'shared') cur = c.shared;
  else cur = c.scenes[p[0]];
  for (var i = 1; i < p.length && cur != null; i++) cur = typeof cur === 'object' ? cur[p[i]] : undefined;
  return typeof cur === 'string' ? cur : undefined;
};
/** Absolute address of a key used in scene code: a key containing '/' is absolute, else <owner>/labels/<key>. */
I.abs = function (key, owner) {
  key = String(key);
  if (key.indexOf('/') >= 0) return key;
  return (owner || '_') + '/labels/' + key;
};
/** Resolve the placeholders of a raw string: {text, probs}. */
I.resolve = function (s, address) {
  var probs = [];
  var text = String(s).replace(PH, function (m, path, nd, flags) {
    var v = I.dataValue(path);
    if (typeof v !== 'number' || !isFinite(v)) {
      probs.push({ address: address || null, data_path: path,
        message: 'placeholder ' + m + ' does not resolve: no number at data path "' + path + '"' });
      return '[?' + path + ']';
    }
    flags = flags || '';
    return CT.fmt(v, +nd, flags.indexOf('+') >= 0, flags.indexOf(',') >= 0 ? ',' : flags.indexOf('_') >= 0 ? '_' : null);
  }).replace(/\{\{([^}]*)\}\}/g, function (m, inner) {
    var path = inner.split('|')[0].trim();
    probs.push({ address: address || null, data_path: path,
      message: 'malformed placeholder ' + m + ' (use {{path|decimals}} or {{path|decimals|FLAGS}}, FLAGS: + , _)' });
    return '[?' + path + ']';
  });
  return { text: text, probs: probs };
};
/** {text, probs} of an address: its resolved string, or a visible [?address] when there is none. */
I.resolveKey = function (address) {
  var s = I.raw(address);
  if (s === undefined) return { text: '[?' + address + ']', probs: [{ address: address, message: 'no content string at address "' + address + '"' }] };
  if (/_tex$/.test(address)) return { text: s, probs: [] };
  return I.resolve(s, address);
};
/** The resolved text of an address; problems are recorded once for the selftest and errors(). */
I.str = function (address) {
  var r = I.resolveKey(address);
  r.probs.forEach(function (p) {
    var k = address + '|' + p.message;
    if (!seen[k]) { seen[k] = 1; I.problems.push(p); }
  });
  return r.text;
};
CT.str = function (address) { return I.str(address); };

/** Show the string at `address` in element e (textContent only, never HTML) and tag it as a slot. */
I.slot = function (e, address) {
  var raw = I.raw(address);
  if (e.getAttribute('data-ct-slot') === address && e.__ctRaw === raw && e.__ctRev === I.contentRev) return e;
  e.setAttribute('data-ct-slot', address);
  e.__ctRaw = raw;
  e.__ctRev = I.contentRev;
  if (/_tex$/.test(address) && raw !== undefined && I.tex) I.tex(e, raw, { display: !!e.__ctDisplay, address: address });
  else e.textContent = I.str(address);
  return e;
};
I.unslot = function (e) {
  if (e.hasAttribute('data-ct-slot')) e.removeAttribute('data-ct-slot');
  e.textContent = '';
  e.__ctRaw = null;
};
I.contentRev = 0;

// ------------------------------------------------------------------ steps, flags and scene order from content
I.cscene = function (id) { return I.content.scenes[id] || {}; };
I.cstep = function (sceneId, stepId) { var s = I.cscene(sceneId).steps; return (s && s[stepId]) || {}; };
/** Every address with a string (sorted): the content keys of ?list=1. */
I.addresses = function () {
  var c = I.content, out = [];
  function walk(prefix, o) {
    Object.keys(o || {}).forEach(function (k) {
      var v = o[k], a = prefix + '/' + k;
      if (typeof v === 'string') out.push(a);
      else if (v && typeof v === 'object' && !Array.isArray(v)) walk(a, v);
    });
  }
  if (typeof c.meta.title === 'string') out.push('meta/title');
  walk('shared', c.shared);
  Object.keys(c.scenes).forEach(function (id) {
    var s = c.scenes[id] || {};
    ['title', 'subtitle', 'notes'].forEach(function (f) { if (typeof s[f] === 'string') out.push(id + '/' + f); });
    Object.keys(s.labels || {}).forEach(function (k) { if (typeof s.labels[k] === 'string') out.push(id + '/labels/' + k); });
    Object.keys(s.steps || {}).forEach(function (k) {
      ['caption', 'notes', 'title', 'subtitle'].forEach(function (f) { if (typeof (s.steps[k] || {})[f] === 'string') out.push(id + '/steps/' + k + '/' + f); });
    });
  });
  return out.sort();
};

// ------------------------------------------------------------------ in-memory edits (the editor's apply; never saves)
function setAt(address, value) {
  var c = I.content, p = String(address).split('/'), cur;
  if (p[0] === 'meta') cur = c.meta;
  else if (p[0] === 'shared') cur = c.shared;
  else cur = c.scenes[p[0]];
  if (!cur || typeof cur !== 'object') return false;
  for (var i = 1; i < p.length - 1; i++) {
    if (cur[p[i]] == null && (p[i] === 'labels' || p[i] === 'steps' || i > 1 || p[0] === 'shared')) cur[p[i]] = {};
    cur = cur[p[i]];
    if (!cur || typeof cur !== 'object') return false;
  }
  var last = p[p.length - 1];
  if (value === null || value === undefined) delete cur[last]; else cur[last] = value;
  return true;
}
/** Apply service-shaped ops in memory and re-render: replace, order, flag, dur. Returns {applied, errors}. */
I.applyOps = function (ops) {
  var applied = [], errors = [];
  (ops || []).forEach(function (op) {
    var a = op && op.address;
    try {
      if (op.op === 'replace' && typeof op.value === 'string' && /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)+$/.test(a)) {
        if (setAt(a, op.value)) applied.push(a); else throw new Error('no such address');
      } else if (op.op === 'order' && Array.isArray(op.value)) {
        I.content.order = op.value.filter(I.isId); applied.push('order');
      } else if (op.op === 'flag' && /\/(cut|optional)$/.test(a || '')) {
        if (setAt(a, op.value ? true : null)) applied.push(a); else throw new Error('no such address');
      } else if (op.op === 'dur' && /\/dur$/.test(a || '')) {
        if (setAt(a, op.value == null ? null : +op.value)) applied.push(a); else throw new Error('no such address');
      } else throw new Error('unknown op');
    } catch (e) {
      errors.push({ check: 'content', level: 'error', code: 'bad_op', address: a || null, message: (op && op.op) + ': ' + e.message });
    }
  });
  if (applied.length) I.contentChanged(applied);
  return { applied: applied, errors: errors };
};
/** Swap the whole content object (live reload) and re-render. */
I.replaceContent = function (obj) {
  var c = normalize(obj && typeof obj === 'object' ? obj : null);
  if (!c) throw new Error('content must be an object');
  I.content = window.CHALKTALK_CONTENT = c;
  I.contentChanged(['*']);
};
I.contentChanged = function (addresses) {
  I.contentRev++;
  seen = {};
  I.problems = [];
  if (I.onContent) I.onContent(addresses);
  I.emit('content', { addresses: addresses });
};
})(CT, I, window, document);
/* ---- 18_data.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 18_data: the numbers. Each data/<name>.js (written by an exporter, never by hand) pushes one block
   {chalktalk_data, name, provenance, values} onto window.CHALKTALK_DATA; their `values` merge at the top level
   (a duplicate top-level key is a load error, except `figures`, whose entries merge one level down).
   Shared scene code registers itself with CT.lib(name, value) from lib/*.js. */

I.values = {};
I.blocks = [];
I.provenance = {};                     // block name -> provenance
I.figureOwner = {};

/** Merge the blocks pushed so far (called by the loader after every data file, and once at boot). */
I.mergeData = function () {
  var arr = window.CHALKTALK_DATA;
  if (!arr) return;
  if (!Array.isArray(arr)) {
    I.err('data_not_registered', 'window.CHALKTALK_DATA must be an array of data blocks (re-run the exporter)', { source: 'load' });
    window.CHALKTALK_DATA = [];
    return;
  }
  for (var i = I.blocks.length; i < arr.length; i++) {
    var b = arr[i];
    I.blocks.push(b);
    if (!b || typeof b !== 'object' || !b.values || typeof b.values !== 'object') {
      I.err('data_not_registered', 'a data block without "values" was pushed (' + ((b && b.name) || '?') + ')', { source: 'load' });
      continue;
    }
    I.provenance[b.name] = b.provenance || null;
    Object.keys(b.values).forEach(function (k) {
      if (k === 'figures' && b.values.figures && typeof b.values.figures === 'object') {
        I.values.figures = I.values.figures || {};
        Object.keys(b.values.figures).forEach(function (f) {
          if (I.values.figures[f] !== undefined) {
            I.err('data_duplicate_key', 'figure "' + f + '" is written by data blocks "' + I.figureOwner[f] + '" and "' + b.name + '"',
              { source: 'load', file: 'data/' + b.name + '.js' });
          }
          I.values.figures[f] = b.values.figures[f];
          I.figureOwner[f] = b.name;
        });
        return;
      }
      if (Object.prototype.hasOwnProperty.call(I.values, k)) {
        I.err('data_duplicate_key', 'top-level data key "' + k + '" is written by two data blocks (the second is "' + b.name +
          '"); rename it in one exporter', { source: 'load', file: 'data/' + b.name + '.js', data_path: k });
        return;
      }
      I.values[k] = b.values[k];
    });
  }
};

/** Value at a data path, or undefined. */
I.dataValue = function (path) { return I.getPath(I.values, path); };
/** Close matches for an unknown data path: the keys of the deepest parent that exists. */
I.dataNear = function (path) {
  var parts = String(path).split('.'), cur = I.values, i;
  for (i = 0; i < parts.length - 1; i++) {
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, parts[i])) cur = cur[parts[i]];
    else break;
  }
  if (!cur || typeof cur !== 'object') return [];
  var prefix = parts.slice(0, i).join('.'), want = parts[i] || '';
  return Object.keys(cur).sort(function (a, b) { return dist(a, want) - dist(b, want); }).slice(0, 4)
    .map(function (k) { return prefix ? prefix + '.' + k : k; });
};
function dist(a, b) {                   // Levenshtein, small strings
  var m = a.length, n = b.length, d = [], i, j;
  for (i = 0; i <= m; i++) d[i] = [i];
  for (j = 0; j <= n; j++) d[0][j] = j;
  for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
/** The value at a data path; throws data_path with close matches when it is missing (a typo is loud). */
CT.data = function (path) {
  var v = I.dataValue(path);
  if (v === undefined) {
    var near = I.dataNear(path);
    throw new Error('data_path: no data at "' + path + '"' + (near.length ? ' (close: ' + near.join(', ') + ')' : '') +
      '; data comes from data/*.js, written by the exporters');
  }
  return v;
};

// ------------------------------------------------------------------ shared scene code (lib/*.js)
I.libs = {};
/** CT.lib(name, value) registers shared code; CT.lib(name) returns it or throws lib_missing. */
CT.lib = function (name, value) {
  if (arguments.length > 1) { I.libs[name] = value; return value; }
  if (!Object.prototype.hasOwnProperty.call(I.libs, name)) {
    throw new Error('lib_missing: no shared code "' + name + '" (registered: ' + (Object.keys(I.libs).join(', ') || 'none') +
      '); list the file in lib/index.js');
  }
  return I.libs[name];
};
})(CT, I, window, document);
/* ---- 20_tex.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 20_tex: equations. Content slots whose key ends in _tex hold TeX source, typeset by KaTeX (vendored, MIT) per
   content meta.math: "katex" (HTML output, KaTeX's fonts in _chalktalk/fonts/), "mathml" (MathML output, the system's
   math fonts, nothing shipped) or "none" (the source shown as text). A parse error becomes a `tex` selftest row and
   the source shows in .ct-tex-error. Parts of an equation marked \htmlData{ct-part=name}{...} can be animated. */

I.math = String(I.content.meta.math || 'katex');
if (['katex', 'mathml', 'none'].indexOf(I.math) < 0) {
  I.err('bad_math', 'content meta.math must be "katex", "mathml" or "none" (got "' + I.math + '")', { source: 'content' });
  I.math = 'katex';
}
if (I.math !== 'none' && !window.katex) {
  I.err('vendor_missing', 'meta.math is "' + I.math + '" but _chalktalk/vendor.js has no KaTeX: run chalktalk upgrade',
    { source: 'load', file: '_chalktalk/vendor.js' });
  I.math = 'none';
}
I.texProblems = [];
I.texUsed = false;
var texSeen = {};
function trust(ctx) {
  if (!ctx || ctx.command !== '\\htmlData') return false;
  return Object.keys(ctx.attributes || {}).every(function (k) { return k === 'data-ct-part' || k === 'ct-part'; });
}
/** Typeset TeX source into element el (replacing its content). opts: display (display mode), address (for errors). */
I.tex = function (el, src, opts) {
  opts = opts || {};
  el.classList.add('ct-tex');
  el.classList.remove('ct-tex-error');
  I.texUsed = true;
  if (I.math === 'none') { el.textContent = src; el.classList.add('ct-tex-plain'); return el; }
  try {
    window.katex.render(String(src), el, {
      displayMode: !!opts.display, throwOnError: true, output: I.math === 'mathml' ? 'mathml' : 'html',
      maxExpand: 1000, maxSize: 20, strict: 'ignore', trust: trust
    });
  } catch (e) {
    el.textContent = src;
    el.classList.add('ct-tex-error');
    var k = (opts.address || '') + '|' + src;
    if (!texSeen[k]) {
      texSeen[k] = 1;
      I.texProblems.push({ address: opts.address || null, message: 'TeX does not parse: ' + ((e && e.message) || e) });
    }
  }
  return el;
};
CT.tex = function (el, src, opts) { return I.tex(el, src, opts); };

/** Boxes of each fraction in el, in source order: [{num, den, bar}] (rect = a function element -> design-px box). */
I.texParts = function (el, rect) {
  var out = [];
  if (I.math === 'mathml') {
    [].forEach.call(el.querySelectorAll('mfrac'), function (f) {
      var n = f.children[0], d = f.children[1];
      if (!n || !d) return;
      var rn = rect(n), rd = rect(d), rf = rect(f), y = (rn.y + rn.h + rd.y) / 2;
      out.push({ num: rn, den: rd, bar: { x: rf.x, y: y, w: rf.w, h: 0 } });
    });
    return out;
  }
  [].forEach.call(el.querySelectorAll('.mfrac'), function (f) {
    var vl = f.querySelector('.vlist'), line = f.querySelector('.frac-line');
    if (!vl || !line) return;
    var bar = rect(line), cy = bar.y + bar.h / 2, num = null, den = null;
    [].forEach.call(vl.children, function (kid) {
      if (kid.querySelector('.frac-line')) return;
      var content = kid.lastElementChild;
      if (!content || content.classList.contains('pstrut')) return;
      var r = rect(content);
      if (r.y + r.h / 2 < cy) num = r; else den = r;
    });
    if (num && den) out.push({ num: num, den: den, bar: bar });
  });
  return out;
};
/** The element marked \htmlData{ct-part=name}{...} in el, or null (always null in mathml mode). */
I.texPart = function (el, name) {
  if (I.math !== 'katex') return null;
  var all = el.querySelectorAll('[data-ct-part]');
  for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-ct-part') === name) return all[i];
  return null;
};

/** Resolves when text and math fonts are ready (KaTeX fonts are loaded on first use; Firefox needs the explicit load). */
I.fontsReady = function () {
  if (!document.fonts || !document.fonts.ready) return Promise.resolve();
  var ps = [document.fonts.ready];
  if (I.math === 'katex' && I.texUsed && document.fonts.load) {
    ps.push(document.fonts.load('20px KaTeX_Main'), document.fonts.load('italic 20px KaTeX_Math'));
  }
  return Promise.all(ps).then(function () { return document.fonts.ready; }, function () { return null; });
};
})(CT, I, window, document);
/* ---- 25_toolkit.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 25_toolkit: DOM helpers (attr, show, drawOn), scales, ticks and paths over the d3 pure modules, and the
   scene-context methods that put words, axes, figures and images on the stage (S.text, S.label, S.axis,
   S.figure, S.image, S.texParts, S.texPart) and say where content goes (S.box). Scene code never sets colours or
   fonts: it sets roles (`role: 'point'` -> class ct-point, data-ct-role="point") and the theme styles them. */

var NS = I.NS, d3 = window.d3 || null;
I.ctx = {};                            // methods mixed into the scene context S (30_scene)

// ------------------------------------------------------------------ attributes and elements
/** Set attributes: SVG/HTML attributes plus role (data-ct-role + class ct-<role>), data (data-ct-data),
    cls / class (added classes), text (textContent), style (an object of CSS properties: {fill: 'var(--ct-accent)'};
    dashed names such as 'stop-opacity' work; a string throws). Numbers are rounded to 0.01. */
I.attr = function (e, a) {
  for (var k in a) {
    var v = a[k];
    if (k === 'role') {
      if (e.__ctRole) e.classList.remove('ct-' + e.__ctRole);
      if (v == null) { e.removeAttribute('data-ct-role'); e.__ctRole = null; }
      else { e.setAttribute('data-ct-role', v); e.classList.add('ct-' + v); e.__ctRole = v; }
    } else if (k === 'data') {
      if (v == null) e.removeAttribute('data-ct-data'); else e.setAttribute('data-ct-data', v);
    } else if (k === 'cls' || k === 'class') {
      String(v || '').split(/\s+/).forEach(function (c) { if (c) e.classList.add(c); });
    } else if (k === 'text') e.textContent = v == null ? '' : v;
    else if (k === 'style') {
      if (v != null && (typeof v !== 'object' || Array.isArray(v)))
        throw new Error('style must be an object of CSS properties, like {fill: \'var(--ct-accent)\', \'stop-opacity\': 0.5}, not ' + (typeof v === 'string' ? 'a string: ' + JSON.stringify(v.slice(0, 60)) : typeof v));
      for (var s in v) { var sv = v[s] == null ? '' : String(v[s]); if (s.indexOf('-') >= 0) e.style.setProperty(s, sv); else e.style[s] = sv; }
    } else if (v == null || v === false) e.removeAttribute(k);
    else e.setAttribute(k, typeof v === 'number' ? I.r2(v) : v);
  }
  return e;
};
CT.attr = function (e, a) { return I.attr(e, a || {}); };
I.svgEl = function (tag, a, parent, before) {
  var e = I.attr(document.createElementNS(NS, tag), a || {});
  if (parent) parent.insertBefore(e, before || null);
  return e;
};
I.htmlEl = function (tag, a, parent) {
  var e = I.attr(document.createElement(tag), a || {});
  if (parent) parent.appendChild(e);
  return e;
};

/** Opacity a in [0, 1] (nested arrays allowed); visibility: hidden at 0, so hidden things never count as shown. */
CT.show = function (els, a) {
  a = I.clamp(a == null ? 1 : a);
  I.each(els, function (e) {
    if (e && e.el && e.el.nodeType === 1 && !e.style) e = e.el;     // a {el} handle (figure, canvas)
    if (!e || !e.style) return;
    e.style.opacity = a >= 1 ? '' : String(Math.round(a * 1000) / 1000);
    e.style.visibility = a <= 0 ? 'hidden' : '';
  });
};

// ------------------------------------------------------------------ drawOn: stroke reveal, each subpath in proportion
var geomCache = {}, geomCount = 0, meas = null;
function measurer() {
  if (!meas || !meas.isConnected) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden';
    meas = document.createElementNS(NS, 'path');
    svg.appendChild(meas);
    document.body.appendChild(svg);
  }
  return meas;
}
var TOK = /([MLHVZmlhvz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g;
/** Subpaths of a path as point lists with cumulative lengths. Straight-segment paths (M L H V Z, absolute) are
    exact; anything with curves or relative commands is sampled along the browser's own path geometry. */
function geom(d) {
  if (geomCache[d]) return geomCache[d];
  var toks = [], m, exact = true;
  TOK.lastIndex = 0;
  while ((m = TOK.exec(d))) toks.push(m[1] || +m[2]);
  for (var i = 0; i < toks.length; i++) if (typeof toks[i] === 'string' && 'MLHVZ'.indexOf(toks[i]) < 0) { exact = false; break; }
  var subs = [];
  if (exact) {
    var cmd = null, x = 0, y = 0, cur = null, j = 0;
    while (j < toks.length) {
      if (typeof toks[j] === 'string') { cmd = toks[j++]; if (cmd === 'Z' && cur) { cur.push(cur[0].slice()); cmd = null; } continue; }
      if (cmd === 'M') { x = toks[j++]; y = toks[j++]; cur = [[x, y]]; subs.push(cur); cmd = 'L'; }
      else if (cmd === 'L') { x = toks[j++]; y = toks[j++]; if (cur) cur.push([x, y]); }
      else if (cmd === 'H') { x = toks[j++]; if (cur) cur.push([x, y]); }
      else if (cmd === 'V') { y = toks[j++]; if (cur) cur.push([x, y]); }
      else j++;
    }
  } else {
    var mp = measurer(), parts = d.match(/[Mm][^Mm]*/g) || [], relAfterFirst = /m/.test(d.slice(1));
    if (relAfterFirst) parts = [d];                       // relative moves: one sampled run (rare)
    parts.forEach(function (sd) {
      mp.setAttribute('d', sd);
      var L = 0;
      try { L = mp.getTotalLength(); } catch (e) { L = 0; }
      var n = Math.max(2, Math.min(600, Math.ceil(L / 3))), pts = [];
      for (var q = 0; q <= n; q++) { var p = mp.getPointAtLength(L * q / n); pts.push([p.x, p.y]); }
      subs.push(pts);
    });
  }
  var out = subs.map(function (pts) {
    var cum = [0];
    for (var q = 1; q < pts.length; q++) cum.push(cum[q - 1] + Math.hypot(pts[q][0] - pts[q - 1][0], pts[q][1] - pts[q - 1][1]));
    return { pts: pts, cum: cum, len: cum[cum.length - 1] };
  });
  if (++geomCount > 2000) { geomCache = {}; geomCount = 0; }
  return (geomCache[d] = out);
}
function partial(d, t) {
  var s = '';
  geom(d).forEach(function (g) {
    if (!g.pts.length) return;
    var target = g.len * t, pts = g.pts, cum = g.cum;
    s += 'M' + I.r1(pts[0][0]) + ',' + I.r1(pts[0][1]);
    for (var q = 1; q < pts.length; q++) {
      if (cum[q] <= target) { s += 'L' + I.r1(pts[q][0]) + ',' + I.r1(pts[q][1]); continue; }
      var seg = cum[q] - cum[q - 1], u = seg > 0 ? (target - cum[q - 1]) / seg : 0;
      s += 'L' + I.r1(pts[q - 1][0] + (pts[q][0] - pts[q - 1][0]) * u) + ',' + I.r1(pts[q - 1][1] + (pts[q][1] - pts[q - 1][1]) * u);
      break;
    }
  });
  return s;
}
/** Stroke reveal of an SVG shape from its start: hidden at t = 0, the untouched shape at t = 1. A <path> with
    several subpaths draws each subpath in proportion (its d is shortened mid-step and restored at 1); other shapes
    use a dash. Scene code may set a new d on the path between calls. */
CT.drawOn = function (el, t) {
  t = I.clamp(t);
  I.each(el, function (e) {
    if (!e || !e.style) return;
    if (e.tagName === 'path') {
      var cur = e.getAttribute('d') || '';
      if (e.__ctPartial == null || cur !== e.__ctPartial) e.__ctFull = cur;
      var full = e.__ctFull;
      if (t > 0 && t < 1 && full) {
        var p = partial(full, t);
        if (cur !== p) e.setAttribute('d', p);
        e.__ctPartial = p;
      } else {
        if (cur !== full) e.setAttribute('d', full);
        e.__ctPartial = null;
      }
    } else {
      if (t > 0 && t < 1) {
        e.setAttribute('pathLength', '1');
        e.style.strokeDasharray = '1 1';
        e.style.strokeDashoffset = String(Math.round((1 - t) * 1e4) / 1e4);
      } else {
        e.removeAttribute('pathLength');
        e.style.strokeDasharray = '';
        e.style.strokeDashoffset = '';
      }
    }
    e.style.visibility = t <= 0 ? 'hidden' : '';
  });
};

// ------------------------------------------------------------------ scales, ticks and paths (d3 pure modules)
function needD3(what) {
  if (!d3) throw new Error('vendor_missing: ' + what + ' needs d3 from _chalktalk/vendor.js (run chalktalk upgrade)');
}
/** A d3 scale. opts.type: linear (default) log sqrt pow band point time; opts.nice, clamp, padding, exponent. */
CT.scale = function (domain, range, o) {
  needD3('CT.scale');
  o = o || {};
  var make = { linear: d3.scaleLinear, log: d3.scaleLog, sqrt: d3.scaleSqrt, pow: d3.scalePow, band: d3.scaleBand,
    point: d3.scalePoint, time: d3.scaleTime }[o.type || 'linear'];
  if (!make) throw new Error('CT.scale: unknown type "' + o.type + '"');
  var s = make().domain(domain).range(range);
  if (o.nice && s.nice) s.nice(typeof o.nice === 'number' ? o.nice : undefined);
  if (o.clamp && s.clamp) s.clamp(true);
  if (o.padding != null && s.padding) s.padding(o.padding);
  if (o.exponent != null && s.exponent) s.exponent(o.exponent);
  return s;
};
CT.ticks = function (lo, hi, count) { needD3('CT.ticks'); return d3.ticks(lo, hi, count == null ? 5 : count); };
var CURVES = { linear: 'curveLinear', monotoneX: 'curveMonotoneX', catmullRom: 'curveCatmullRom', step: 'curveStep',
  basis: 'curveBasis', natural: 'curveNatural', stepAfter: 'curveStepAfter', stepBefore: 'curveStepBefore' };
function curve(name) {
  var c = d3[CURVES[name || 'linear']];
  if (!c) throw new Error('unknown curve "' + name + '" (use ' + Object.keys(CURVES).join(', ') + ')');
  return c;
}
/** SVG path string through points [[x, y], ...], 0.1 px. opts.curve: linear monotoneX catmullRom step basis natural. */
CT.line = function (pts, o) {
  needD3('CT.line');
  o = o || {};
  var l = d3.line().curve(curve(o.curve)).digits(1);
  if (o.defined) l.defined(o.defined);
  return l(pts || []) || '';
};
/** Closed area between a top and a bottom polyline (same number of points), 0.1 px. */
CT.area = function (top, bottom, o) {
  needD3('CT.area');
  o = o || {};
  top = top || []; bottom = bottom || [];
  if (top.length !== bottom.length) {
    return CT.line(top, o) + 'L' + bottom.slice().reverse().map(function (p) { return I.r1(p[0]) + ',' + I.r1(p[1]); }).join('L') + 'Z';
  }
  var idx = top.map(function (p, i) { return i; });
  return d3.area().curve(curve(o.curve)).digits(1)
    .x0(function (i) { return bottom[i][0]; }).y0(function (i) { return bottom[i][1]; })
    .x1(function (i) { return top[i][0]; }).y1(function (i) { return top[i][1]; })(idx) || '';
};

// ------------------------------------------------------------------ words on the stage (slots)
var SIZES = { display: 1, title: 1, body: 1, label: 1, small: 1 };
function ownerKey(S, key) {
  key = String(key);
  if (key.indexOf('/') >= 0 && key.split('/')[0] === S.owner) {
    (I.absKeyWarnings = I.absKeyWarnings || {})[S.owner + '|' + key] = { scene: S.owner, key: key };
  }
  return I.abs(key, S.owner);
}
/** SVG text showing a content slot. opts: anchor (start middle end), baseline (auto middle hanging), size (title body
    label small), cls, role, rotate (degrees), parent, before. */
I.ctx.text = function (key, x, y, o) {
  o = o || {};
  var base = { auto: null, middle: 'central', hanging: 'hanging' }[o.baseline || 'auto'];
  var t = I.svgEl('text', { x: x, y: y, cls: 'ct-text' + (SIZES[o.size] ? ' ct-size-' + o.size : '') + (o.cls ? ' ' + o.cls : ''),
    'text-anchor': o.anchor || 'start', 'dominant-baseline': base,
    transform: o.rotate ? 'rotate(' + I.r2(o.rotate) + ' ' + I.r2(x) + ' ' + I.r2(y) + ')' : null }, o.parent || this.svg, o.before);
  if (o.role) I.attr(t, { role: o.role });
  return I.slot(t, ownerKey(this, key));
};
/** HTML text showing a content slot (wraps at opts.w); keys ending in _tex are typeset. opts: w, anchor (start middle
    end), valign (top middle bottom), size, display (TeX display mode), cls, role, parent. */
I.ctx.label = function (key, x, y, o) {
  o = o || {};
  var tx = { middle: '-50%', end: '-100%' }[o.anchor] || '0', ty = { middle: '-50%', bottom: '-100%' }[o.valign] || '0';
  var d = I.htmlEl('div', { cls: 'ct-label' + (SIZES[o.size] ? ' ct-size-' + o.size : '') + (o.cls ? ' ' + o.cls : ''),
    style: { left: I.r2(x) + 'px', top: I.r2(y) + 'px', width: o.w ? I.r2(o.w) + 'px' : '', whiteSpace: o.w ? 'normal' : '',
      textAlign: o.anchor === 'middle' ? 'center' : o.anchor === 'end' ? 'right' : '',
      transform: tx !== '0' || ty !== '0' ? 'translate(' + tx + ',' + ty + ')' : '' } }, o.parent || this.html);
  if (o.role) I.attr(d, { role: o.role });
  d.__ctDisplay = !!o.display;
  return I.slot(d, ownerKey(this, key));
};
I.ctx.str = function (key) { return I.str(ownerKey(this, key)); };
/** True when the content string of `key` exists and is not blank (optional words: a subheading, a closing line). */
I.ctx.has = function (key) { var v = I.raw(ownerKey(this, key)); return typeof v === 'string' && v.trim() !== ''; };

// ------------------------------------------------------------------ boxes: where content goes (themes and style packs)
/* The slots of the title, section and closing layouts, used when the theme sets no --ct-box-<layout>-<slot>:
   the title recipe's literals (heading bottom at y 470 at x 160, 1500 wide; speaker 68 px below it). */
var SLOT_BOX = {
  'title.heading': [160, 170, 1500, 300, 'bottom'], 'title.speaker': [160, 538, 1500, 60, 'top'],
  'title.venue': [160, 593, 1500, 50, 'top'], 'section.heading': [160, 170, 1500, 300, 'bottom'],
  'section.subheading': null, 'closing.line': [160, 170, 1500, 300, 'bottom']
};
var BOX_VALUE = /^\s*(-?\d+(?:\.\d+)?)(?:px)?\s+(-?\d+(?:\.\d+)?)(?:px)?\s+(\d+(?:\.\d+)?)(?:px)?\s+(\d+(?:\.\d+)?)(?:px)?(?:\s+(top|middle|bottom))?\s*$/;
var boxWarned = {};
/** A box {x, y, w, h, anchor} in design px. Names: 'content' (inside --ct-margin-x, from --ct-content-top to
    --ct-content-bottom above the bottom), 'col i/n' (the content box in n columns with --ct-gutter between), and the
    layout slots 'title.heading', 'title.speaker', 'title.venue', 'section.heading', 'closing.line' (the theme's
    --ct-box-<layout>-<slot>: "x y w h anchor", else the title recipe's literals). 'section.subheading' is null unless
    the theme sets it (the section recipe then stacks the subheading under the heading). Read boxes in build. */
I.box = function (name) {
  name = String(name == null ? 'content' : name).trim();
  var mx = I.tokenNum('--ct-margin-x', 80), top = I.tokenNum('--ct-content-top', 140), bot = I.tokenNum('--ct-content-bottom', 120);
  var content = { x: mx, y: top, w: I.W - 2 * mx, h: I.H - top - bot, anchor: 'top' };
  if (name === 'content') return content;
  var m = /^col\s+(\d+)\s*\/\s*(\d+)$/.exec(name);
  if (m) {
    var i = +m[1], n = +m[2], g = I.tokenNum('--ct-gutter', 64);
    if (n < 1 || i < 1 || i > n) throw new Error('S.box: "' + name + '" needs 1 <= i <= n (col 1/2, col 2/2)');
    var cw = (content.w - (n - 1) * g) / n;
    return { x: content.x + (i - 1) * (cw + g), y: content.y, w: cw, h: content.h, anchor: 'top' };
  }
  if (!Object.prototype.hasOwnProperty.call(SLOT_BOX, name)) throw new Error('S.box: no box "' + name + '" (content, col i/n, ' + Object.keys(SLOT_BOX).join(', ') + ')');
  var prop = '--ct-box-' + name.replace('.', '-'), v = CT.token(prop), d = SLOT_BOX[name];
  if (v) {
    var b = BOX_VALUE.exec(v);
    if (b) return { x: +b[1], y: +b[2], w: +b[3], h: +b[4], anchor: b[5] || 'top' };
    if (!boxWarned[I.theme + prop]) {
      boxWarned[I.theme + prop] = 1;
      I.err('bad_token', 'theme ' + I.theme + ': ' + prop + ' is "' + v + '"; write "x y w h anchor" in px (anchor top, middle or bottom)',
        { source: 'theme', level: 'warning' });
    }
  }
  return d ? { x: d[0], y: d[1], w: d[2], h: d[3], anchor: d[4] } : null;
};
I.ctx.box = function (name) { return I.box(name); };

// ------------------------------------------------------------------ axes: a tagged wrapper over d3 ticks
function decimalsFor(ticks) {
  if (ticks.length < 2) return 0;
  var step = Math.abs(ticks[1] - ticks[0]);
  return step > 0 && d3 ? d3.precisionFixed(step) : 0;
}
/** An axis: line (role axis), ticks (role tick), labels (role tick_label), title (a slot). The axis sits `offset` px
    outside the plot edge `at`. o: scale, orient (bottom left top right), at, data | ticks | count, decimals, title,
    titlePos (end middle for x; top side for y), offset, tickLen, noLine, parent, before. */
I.ctx.axis = function (o) {
  var S = this, spec = o.data ? CT.data(o.data) : {}, sc = o.scale;
  if (!sc || typeof sc.range !== 'function') throw new Error('S.axis needs a scale made by CT.scale');
  var orient = o.orient || 'bottom', horiz = orient === 'bottom' || orient === 'top', sign = orient === 'bottom' || orient === 'right' ? 1 : -1;
  var ticks = o.ticks || spec.ticks || (sc.ticks ? sc.ticks(o.count == null ? 5 : o.count) : sc.domain());
  var nd = o.decimals != null ? o.decimals : spec.tick_decimals != null ? spec.tick_decimals : decimalsFor(ticks);
  var off = o.offset != null ? o.offset : I.tokenNum('--ct-axis-offset', 12), len = o.tickLen != null ? o.tickLen : I.tokenNum('--ct-tick-len', 10);
  var gap = I.tokenNum('--ct-tick-gap', 8), at = o.at + sign * off, r = sc.range(), lo = Math.min(r[0], r[r.length - 1]), hi = Math.max(r[0], r[r.length - 1]);
  var bw = sc.bandwidth ? sc.bandwidth() / 2 : 0;
  var g = S.g({ cls: 'ct-axis-g' }, o.parent, o.before), A = { g: g, ticks: [], at: at };
  if (!o.noLine) {
    A.line = S.add('path', { role: 'axis', data: o.data || null,
      d: horiz ? 'M' + I.r1(lo) + ',' + I.r1(at) + 'L' + I.r1(hi) + ',' + I.r1(at) : 'M' + I.r1(at) + ',' + I.r1(lo) + 'L' + I.r1(at) + ',' + I.r1(hi) }, g);
  }
  var maxW = 0;
  ticks.forEach(function (v, j) {
    var p = sc(v) + bw, path = o.data ? o.data + '.ticks.' + j : null;
    var tk = S.add('line', horiz ? { x1: p, x2: p, y1: at, y2: at + sign * len } : { x1: at, x2: at + sign * len, y1: p, y2: p }, g);
    I.attr(tk, { role: 'tick', data: path });
    var la = horiz ? { x: p, y: at + sign * (len + gap), 'text-anchor': 'middle', 'dominant-baseline': sign > 0 ? 'hanging' : 'auto' }
      : { x: at + sign * (len + gap), y: p, 'text-anchor': sign > 0 ? 'start' : 'end', 'dominant-baseline': 'central' };
    var lb = S.add('text', la, g);
    I.attr(lb, { role: 'tick_label', data: path, text: typeof v === 'number' ? CT.fmt(v, nd) : String(v) });
    if (!horiz) { try { maxW = Math.max(maxW, lb.getBBox().width); } catch (e) { /* not laid out */ } }
    A.ticks.push({ v: v, tick: tk, label: lb });
  });
  if (o.title) {
    var tg = I.tokenNum('--ct-axis-title-gap', 14), fs = I.tokenNum('--ct-size-small', 26), pos = o.titlePos || (horiz ? 'end' : 'top');
    if (horiz) {
      var ty = at + sign * (len + gap + fs * 1.15 + tg);
      A.title = S.text(o.title, pos === 'middle' ? (lo + hi) / 2 : (r[0] < r[r.length - 1] ? hi : lo), ty,
        { anchor: pos === 'middle' ? 'middle' : 'end', baseline: sign > 0 ? 'hanging' : 'auto', cls: 'ct-axis-title', parent: g });
    } else if (pos === 'side') {
      var tx = at + sign * (len + gap + maxW + tg);
      A.title = S.text(o.title, tx, (lo + hi) / 2, { anchor: 'middle', baseline: sign > 0 ? 'hanging' : 'auto', rotate: sign > 0 ? 90 : -90, cls: 'ct-axis-title', parent: g });
    } else {
      A.title = S.text(o.title, at + (sign > 0 ? 0 : -(len + gap)), lo - fs * 0.9 - tg, { anchor: sign > 0 ? 'end' : 'start', cls: 'ct-axis-title', parent: g });
      if (sign < 0) A.title.setAttribute('x', I.r2(at - len - gap - maxW));
    }
  }
  return A;
};

// ------------------------------------------------------------------ figures exported from Python (ex.figure)
var BAD_TAGS = { script: 1, foreignobject: 1, iframe: 1, object: 1, embed: 1, style: 1, audio: 1, video: 1, handler: 1 };
function sanitize(node, ids) {
  for (var c = node.firstElementChild; c;) {
    var next = c.nextElementSibling;
    if (BAD_TAGS[c.tagName.toLowerCase()]) node.removeChild(c);
    else sanitize(c, ids);
    c = next;
  }
  [].slice.call(node.attributes).forEach(function (a) {
    var n = a.name.toLowerCase(), v = a.value;
    if (n.slice(0, 2) === 'on') node.removeAttribute(a.name);
    else if (n === 'href' || n === 'xlink:href') {
      if (!(v.charAt(0) === '#' || /^data:image\/(png|jpeg);/i.test(v))) node.removeAttribute(a.name);
    } else if (/url\(/i.test(v) && /url\(\s*['"]?(?!#)/i.test(v)) node.removeAttribute(a.name);
  });
  if (node.id) ids.push(node.id);
}
/** Inline the figure at data path `path` ({svg, w, h, gids}) at (x, y), w px wide. Returns {el, part(gid), parts}. */
I.ctx.figure = function (path, x, y, w, o) {
  o = o || {};
  var F = CT.data(path);
  if (!F || typeof F.svg !== 'string') throw new Error('S.figure: data at "' + path + '" is not a figure (use ex.figure in the exporter)');
  var doc = new DOMParser().parseFromString(F.svg, 'image/svg+xml'), root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) throw new Error('S.figure: figure "' + path + '" is not valid SVG');
  var ids = [];
  sanitize(root, ids);
  var prefix = this.uid('fig') + '-', map = {};
  ids.forEach(function (id) { map[id] = prefix + id; });
  (function rewrite(n) {
    if (n.id && map[n.id]) n.id = map[n.id];
    [].slice.call(n.attributes).forEach(function (a) {
      var v = a.value;
      if (v.indexOf('#') < 0) return;
      var nv = v.replace(/url\(\s*(['"]?)#([^)'"]+)\1\s*\)/g, function (m, q, id) { return map[id] ? 'url(#' + map[id] + ')' : m; });
      if ((a.name === 'href' || a.name === 'xlink:href') && v.charAt(0) === '#' && map[v.slice(1)]) nv = '#' + map[v.slice(1)];
      if (nv !== v) n.setAttribute(a.name, nv);
    });
    for (var c = n.firstElementChild; c; c = c.nextElementSibling) rewrite(c);
  })(root);
  var fw = +F.w || 100, fh = +F.h || 100, h = o.h != null ? o.h : w * fh / fw;
  var el = document.importNode(root, true);
  if (!el.getAttribute('viewBox')) el.setAttribute('viewBox', '0 0 ' + fw + ' ' + fh);
  I.attr(el, { x: x, y: y, width: w, height: h, role: 'figure', data: path });
  (o.parent || this.svg).appendChild(el);
  var parts = {};
  (F.gids || []).forEach(function (gid) { parts[gid] = el.querySelector('[id="' + prefix + gid + '"]'); });
  return { el: el, parts: parts, part: function (gid) { return parts[gid] || el.querySelector('[id="' + prefix + gid + '"]') || null; } };
};
/** A deck-relative image (assets/...) as an SVG <image>, role image. */
I.ctx.image = function (src, x, y, w, h, o) {
  o = o || {};
  src = String(src);
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) && !/^data:image\/(png|jpeg|gif|webp|svg\+xml)[;,]/i.test(src)) {
    throw new Error('S.image: use a deck-relative path such as assets/photo.jpg (no URLs: decks present offline)');
  }
  var e = I.svgEl('image', { x: x, y: y, width: w, height: h, href: src, preserveAspectRatio: o.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet', role: 'image', cls: o.cls }, o.parent || this.svg);
  return e;
};
I.ctx.texParts = function (el) { var S = this; return I.texParts(el, function (e) { return S.rect(e); }); };
I.ctx.texPart = function (el, name) { return I.texPart(el, name); };
})(CT, I, window, document);
/* ---- 30_scene.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 30_scene: the scene registry, the path model (which steps and scenes a path presents), and the scene context S.

   A scene (scenes/<id>.js):
     CT.scene({
       id: 'fit',                      // = file stem = content key
       from: 'measure',                // optional: start from the held end of that scene (exact hand-over)
       build: function (S) {...},      // create every element in its state before step 1 (revealed things hidden)
       steps: [{id: 'curve', dur: 1, update: function (t, S) {...}}, ...],
       render: function (S, P) {...},  // optional: after every update; P(step) = 1 applied earlier, t current, 0 later
       chrome: true,                   // false hides the engine's title and caption (title cards)
       layout: 'content',              // title section closing content bare (default content; bare when chrome: false):
                                       // data-ct-layout on the stage; all but content hide the title, subtitle,
                                       // captions and footer row
       thumbStep: 'band'               // the held state the overview shows (default: the last)
     });
   update(t, S) is a PURE function of the raw progress t in [0, 1]: absolute values, no +=, no Math.random, no clocks.
   update(0) looks exactly like the previous held state. All state lives on S. */

I.SCENES = {};
I.sceneList = [];
I.regErrors = [];

CT.scene = function (def) {
  var file = I.loading ? I.loading.file : I.basename((document.currentScript && document.currentScript.src) || '');
  if (!def || !I.isId(def.id)) {
    I.regErrors.push({ code: 'bad_scene', file: file, message: 'CT.scene() needs an id of 1-64 letters, digits, _ or - (' + file + ')' });
    return;
  }
  if (def.id.charAt(0) === '_') {   // reserved: "_deck" is the scene of review comments on the whole talk
    I.regErrors.push({ code: 'bad_scene', file: file, scene: def.id, message: 'scene "' + def.id + '": scene ids cannot start with _ (reserved: _deck names the whole talk in review comments)' });
    return;
  }
  var problems = [];
  if (!Array.isArray(def.steps) || !def.steps.length) problems.push('needs at least one step');
  var ids = {};
  (def.steps || []).forEach(function (st, j) {
    if (!st || !I.isId(st.id)) problems.push('step ' + (j + 1) + ' needs an id of letters, digits, _ or -');
    else if (ids[st.id]) problems.push('step id "' + st.id + '" is used twice');
    else ids[st.id] = 1;
    if (st && st.update != null && typeof st.update !== 'function') problems.push('step "' + st.id + '": update must be a function');
  });
  if (def.build != null && typeof def.build !== 'function') problems.push('build must be a function');
  if (def.layout != null && ['title', 'section', 'closing', 'content', 'bare'].indexOf(def.layout) < 0) {
    problems.push('layout must be title, section, closing, content or bare (not ' + JSON.stringify(def.layout) + ')');
    def.layout = null;
  }
  if (problems.length) {
    I.regErrors.push({ code: 'bad_scene', file: file, scene: def.id, message: 'scene "' + def.id + '": ' + problems.join('; ') });
    if (!Array.isArray(def.steps)) def.steps = [];
    def.steps = def.steps.filter(function (st) { return st && I.isId(st.id); });
  }
  if (I.SCENES[def.id]) I.regErrors.push({ code: 'scene_duplicate', file: file, scene: def.id, message: 'scene "' + def.id + '" is registered twice (also in ' + I.SCENES[def.id].file + ')' });
  def.file = file;
  I.SCENES[def.id] = def;
  if (I.sceneList.indexOf(def.id) < 0) I.sceneList.push(def.id);
  if (I.loading) I.loading.registered.push(def.id);
};

// ------------------------------------------------------------------ steps, flags and paths (content decides; code defines)
/** Effective info of step j (0-based) of scene sc: {id, dur, cut, optional, codeDur, durOverride}. */
I.stepInfo = function (sc, j) {
  var st = sc.steps[j], c = I.cstep(sc.id, st.id), codeDur = st.dur == null ? 1 : +st.dur;
  var over = typeof c.dur === 'number' && isFinite(c.dur) && c.dur >= 0;
  return { id: st.id, dur: over ? c.dur : codeDur, codeDur: codeDur, durOverride: over, cut: c.cut === true, optional: c.optional === true };
};
/** Is step j (0-based) applied on a path? Cut steps never are; optional steps are skipped on the short path. */
I.applied = function (sc, j, path) {
  var s = I.stepInfo(sc, j);
  return !s.cut && !((path || I.path) === 'short' && s.optional);
};
I.sceneOptional = function (id) { return I.cscene(id).optional === true; };
/** The scene ids a path presents, in order: in content order, registered, not optional on the short path, and with
    at least one applied step. Scenes in content.scenes but not in order are the unused tray. */
I.presented = function (path) {
  path = path || I.path;
  var seen = {};
  return I.content.order.filter(function (id) {
    if (seen[id] || !I.SCENES[id]) return false;
    seen[id] = 1;
    if (path === 'short' && I.sceneOptional(id)) return false;
    var sc = I.SCENES[id];
    for (var j = 0; j < sc.steps.length; j++) if (I.applied(sc, j, path)) return true;
    return false;
  });
};
/** The held states of a path in order: [{scene, k (1-based), id}]. */
I.heldStates = function (path) {
  var out = [];
  I.presented(path).forEach(function (id) {
    var sc = I.SCENES[id];
    sc.steps.forEach(function (st, j) { if (I.applied(sc, j, path)) out.push({ scene: id, k: j + 1, id: st.id }); });
  });
  return out;
};
I.unused = function () {
  var inOrder = {};
  I.content.order.forEach(function (id) { inOrder[id] = 1; });
  return Object.keys(I.content.scenes).filter(function (id) { return !inOrder[id]; });
};
/** 1-based step number of a URL / API value (step id, number, negative from the end); clamped to [0, n]. */
I.stepParam = function (sc, v, dflt) {
  if (v == null || v === '') return dflt == null ? 1 : dflt;
  if (typeof v === 'number') return I.clamp(Math.round(v), 0, sc.steps.length);
  var ids = sc.steps.map(function (s) { return s.id; }), j = ids.indexOf(String(v));
  if (j >= 0) return j + 1;
  var k = parseInt(v, 10);
  return isNaN(k) ? (dflt == null ? 1 : dflt) : I.clamp(k < 0 ? sc.steps.length + 1 + k : k, 0, sc.steps.length);
};

// ------------------------------------------------------------------ the scene context S (one per built copy)
var uidN = 0;
function Ctx(sc, player) {
  this.scene = sc.id;
  this.owner = sc.id;
  this.player = player;
  this.mode = player.mode;
  this.el = {};
  this.D = I.values;
  this.k = 0;
  this.t = 1;
  this._layers = {};
  this._marks = [];
  this.root = I.htmlEl('div', { cls: 'ct-scene', 'data-ct-scene': sc.id, style: { width: I.W + 'px', height: I.H + 'px' } });
  this.svg = I.svgEl('svg', { cls: 'ct-layer ct-svg', viewBox: '0 0 ' + I.W + ' ' + I.H, width: I.W, height: I.H }, this.root);
  this.defs = I.svgEl('defs', {}, this.svg);
  this.html = I.htmlEl('div', { cls: 'ct-layer ct-html', style: { width: I.W + 'px', height: I.H + 'px' } }, this.root);
}
I.Ctx = Ctx;
var CP = Ctx.prototype;
for (var m in I.ctx) CP[m] = I.ctx[m];
CP.add = function (tag, a, parent, before) { return I.svgEl(tag, a, parent || this.svg, before); };
CP.g = function (a, parent, before) { return I.svgEl('g', a, parent || this.svg, before); };
CP.hel = function (tag, a, parent) { return I.htmlEl(tag, a, parent || this.html); };
CP.data = function (path) { return CT.data(path); };
/** A document-unique id ('ctu<n>-<name>'); the selftest treats the counter as equal across rebuilds. */
CP.uid = function (name) { return 'ctu' + (++uidN).toString(36) + '-' + String(name || 'id').replace(/[^A-Za-z0-9_-]/g, ''); };
/** Box of an element in design px, relative to the stage (layout is ready during build). */
CP.rect = function (e) {
  if (e && e.el && !e.getBoundingClientRect) e = e.el;
  var st = this.player.stage, sr = st.box.getBoundingClientRect(), s = st.scale || 1, r = e.getBoundingClientRect();
  return { x: I.r2((r.left - sr.left) / s), y: I.r2((r.top - sr.top) / s), w: I.r2(r.width / s), h: I.r2(r.height / s) };
};
/** An extra layer: kind 'svg' or 'html'; opts.z (stacking order; the main svg is 10, html 20). */
CP.layer = function (name, kind, o) {
  if (this._layers[name]) return this._layers[name];
  o = o || {};
  var e = kind === 'html' ? I.htmlEl('div', { cls: 'ct-layer ct-html', style: { width: I.W + 'px', height: I.H + 'px' } })
    : I.svgEl('svg', { cls: 'ct-layer ct-svg', viewBox: '0 0 ' + I.W + ' ' + I.H, width: I.W, height: I.H });
  e.setAttribute('data-ct-layer', name);
  e.style.zIndex = String(o.z == null ? 15 : o.z);
  this.root.appendChild(e);
  return (this._layers[name] = e);
};
/** A canvas layer drawn in design px: {el, g (2D context), res, clear()}. opts.z, opts.res (pixel ratio, default 1). */
CP.canvas = function (name, o) {
  if (this._layers[name]) return this._layers[name].__ctCanvas;
  o = o || {};
  var res = o.res || 1, el = I.htmlEl('canvas', { cls: 'ct-layer ct-canvas', width: Math.round(I.W * res), height: Math.round(I.H * res),
    style: { width: I.W + 'px', height: I.H + 'px', zIndex: String(o.z == null ? 5 : o.z) } });
  el.setAttribute('data-ct-layer', name);
  this.root.insertBefore(el, this.root.firstChild);
  var g = el.getContext('2d');
  g.setTransform(res, 0, 0, res, 0, 0);
  var C = { el: el, g: g, res: res, clear: function () { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); g.setTransform(res, 0, 0, res, 0, 0); } };
  el.__ctCanvas = C;
  this._layers[name] = el;
  return C;
};
/** List a canvas-drawn mark in the element map: role, data path, rect [x, y, w, h] in design px. */
CP.mark = function (role, dataPath, rect) { this._marks.push({ role: role, data: dataPath || null, rect: rect }); };
/** Is a step skipped (cut, or optional on the short path) on the current path? `step` is an id or 1-based index of
    the scene whose code runs, or '<scene>/<step id>' for a step of another scene (e.g. one this scene continues). */
CP.skipped = function (step) {
  var sid = this.owner, st = step;
  if (typeof step === 'string' && step.indexOf('/') > 0) { sid = step.split('/')[0]; st = step.split('/')[1]; }
  var sc = I.SCENES[sid];
  if (!sc) throw new Error('S.skipped: no scene "' + sid + '"');
  var ids = sc.steps.map(function (x) { return x.id; }), k = ids.indexOf(String(st)) + 1;
  if (!k && typeof st === 'number') k = st;
  if (k < 1 || k > sc.steps.length) throw new Error('S.skipped: scene "' + sid + '" has no step "' + st + '"');
  return !I.applied(sc, k - 1, this.player.path);
};
})(CT, I, window, document);
/* ---- 35_loader.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 35_loader: the files a deck lists. index.html is static (never edited after `chalktalk new`); three manifests set
   window.CHALKTALK_FILES = {data: [file], themes: [stem], lib: [file]}. The engine adds a <link> per theme, then loads
   data files, lib files and scenes/<id>.js for every scene in content (presented ones first) ONE CLASSIC SCRIPT AT A
   TIME, and checks each file after its load event: a scene file must register the id equal to its stem, a data file
   must push one block whose name equals its stem. Because loading is sequential, an error event between a file's
   insertion and its load belongs to that file (file:// hides the details: "Script error."; `chalktalk qa` adds the
   line from the DevTools protocol). */

I.files = window.CHALKTALK_FILES && typeof window.CHALKTALK_FILES === 'object' ? window.CHALKTALK_FILES : {};
I.loadLog = [];                        // [{file, kind, ok, code?}]
I.loading = null;

function list(kind) { var a = I.files[kind]; return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && x; }) : []; }
I.themeList = function () { return list('themes').filter(I.isId); };

function loadTheme(stem) {
  return new Promise(function (resolve) {
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'themes/' + stem + '.css';
    l.setAttribute('data-ct-theme', stem);
    l.onload = function () { I.loadLog.push({ file: 'themes/' + stem + '.css', kind: 'theme', ok: true }); resolve(); };
    l.onerror = function () {
      I.err('theme_missing', 'theme file themes/' + stem + '.css is listed in themes/index.js but did not load',
        { source: 'load', file: 'themes/' + stem + '.css' });
      I.loadLog.push({ file: 'themes/' + stem + '.css', kind: 'theme', ok: false, code: 'theme_missing' });
      resolve();
    };
    document.head.appendChild(l);
  });
}

function loadScript(rel, kind, stem) {
  return new Promise(function (resolve) {
    var s = document.createElement('script'), before = (window.CHALKTALK_DATA || []).length, done = false;
    I.loading = { file: rel, kind: kind, stem: stem, errors: [], registered: [] };
    function finish(missing) {
      if (done) return;
      done = true;
      var L = I.loading;
      I.loading = null;
      var row = { file: rel, kind: kind, ok: true };
      if (missing) {
        row.ok = false; row.code = 'file_missing';
        I.err('file_missing', rel + ' is listed but could not be loaded (missing file or wrong name)', { source: 'load', file: rel, scene: kind === 'scene' ? stem : undefined });
      } else if (L.errors.length) {
        row.ok = false; row.code = 'script_error';
        I.err('script_error', rel + ': ' + L.errors[0].message + (L.errors[0].line ? ' (line ' + L.errors[0].line + ')' : '') +
          ' (a syntax or load-time error; run chalktalk qa for the line)', { source: 'load', file: rel, line: L.errors[0].line, scene: kind === 'scene' ? stem : undefined });
      }
      if (kind === 'data') {
        I.mergeData();
        var pushed = (window.CHALKTALK_DATA || []).slice(before);
        if (!missing && !(pushed.length === 1 && pushed[0] && pushed[0].name === stem)) {
          row.ok = false; row.code = row.code || 'data_not_registered';
          I.err('data_not_registered', rel + ' must push exactly one data block named "' + stem + '" (pushed: ' +
            (pushed.map(function (b) { return (b && b.name) || '?'; }).join(', ') || 'none') + '); re-run its exporter', { source: 'load', file: rel });
        }
      } else if (kind === 'scene' && !missing) {
        if (L.registered.indexOf(stem) < 0) {
          row.ok = false;
          if (L.registered.length) {
            row.code = 'scene_id_mismatch';
            I.err('scene_id_mismatch', rel + ' registered "' + L.registered.join('", "') + '"; the id must equal the file name "' + stem + '"',
              { source: 'load', file: rel, scene: stem });
          } else if (!L.errors.length) {
            row.code = 'scene_not_registered';
            I.err('scene_not_registered', rel + ' did not call CT.scene({id: "' + stem + '", ...}) (syntax or load-time error; run chalktalk qa for the line)',
              { source: 'load', file: rel, scene: stem });
          }
        }
      }
      I.loadLog.push(row);
      resolve();
    }
    s.onload = function () { finish(false); };
    s.onerror = function () { finish(true); };
    s.src = rel;
    document.body.appendChild(s);
  });
}

/** Load themes, data, lib and scene files in that order. Resolves when everything has loaded or failed. */
I.loadAll = function () {
  I.mergeData();                       // data blocks a deck may still load statically
  return Promise.all(I.themeList().map(loadTheme)).then(function () {
    var queue = [];
    list('data').forEach(function (f) { queue.push(['data/' + f, 'data', f.replace(/\.js$/, '')]); });
    list('lib').forEach(function (f) { queue.push(['lib/' + f, 'lib', f.replace(/\.js$/, '')]); });
    var ids = [], seen = {};
    I.content.order.concat(Object.keys(I.content.scenes)).forEach(function (id) {
      if (!seen[id] && I.isId(id)) { seen[id] = 1; ids.push(id); }
    });
    ids.forEach(function (id) { if (!I.SCENES[id]) queue.push(['scenes/' + id + '.js', 'scene', id]); });
    return queue.reduce(function (p, q) { return p.then(function () { return loadScript(q[0], q[1], q[2]); }); }, Promise.resolve());
  }).then(function () {
    I.regErrors.forEach(function (e) { I.err(e.code, e.message, { source: 'load', file: e.file, scene: e.scene }); });
    I.regErrors = [];
    I.content.order.forEach(function (id) {
      if (!I.content.scenes[id]) I.err('content_missing', 'scene "' + id + '" is in content order but has no entry in content scenes (add one: title, notes, steps)', { source: 'content', scene: id, level: 'warning' });
    });
    Object.keys(I.SCENES).forEach(function (id) {
      var sc = I.SCENES[id];
      if (sc.from && !I.SCENES[sc.from]) I.err('bad_from', 'scene "' + id + '": from: "' + sc.from + '" is not a registered scene', { source: 'load', scene: id, file: sc.file });
    });
  });
};
})(CT, I, window, document);
/* ---- 40_stage.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 40_stage: the letterboxed stage (meta.stage design px, default 1920x1080, scaled by a CSS transform) with the
   engine-drawn chrome: the title band (from content, cut at scene boundaries, crossfaded when a step sets a new title)
   and the caption band (the previous step's caption fades out in t [0, 0.3], this step's fades in in [0.5, 1]). The
   main view also keeps a visually hidden aria-live status line ("Scene 3 of 9, <title>. Step 2 of 4. <caption>").

   Style-pack elements, display: none in 10_stage.css until a theme shows them, so the presets look as before:
     .ct-backdrop  (first child; a theme gives it an image or colour per layout)
     .ct-subtitle  <scene>/subtitle, or the latest applied step's <scene>/steps/<id>/subtitle; crossfaded with the
                   title's timing only when that address changes
     .ct-footer    three fields (data-ct-field left|center|right): <scene>/labels/footer_<field> if present, else
                   shared/footer/<field>; an empty field is hidden
     .ct-number    the scene's position on the current path (the short path renumbers)
     .ct-logo      (empty; a theme draws it)
   and on .ct-stage: data-ct-layout (title section closing content bare), data-ct-footer (the meta.footer items that
   are on: text logo number), data-ct-n and data-ct-total. The title, section, closing and bare layouts hide the
   title, subtitle, captions, footer fields and number; a theme may still show its logo and backdrop on them. */

/** Largest applied step number before k on a path (0 = the built state). */
I.prevApplied = function (sc, k, path) {
  for (var j = k - 1; j >= 1; j--) if (I.applied(sc, j - 1, path)) return j;
  return 0;
};
function nonEmpty(address) { var s = I.raw(address); return typeof s === 'string' && s.trim() !== '' ? address : null; }
I.captionAddr = function (sc, k) { return k >= 1 && sc.steps[k - 1] ? nonEmpty(sc.id + '/steps/' + sc.steps[k - 1].id + '/caption') : null; };
/** Address of the title in effect at step k: the latest step <= k that sets one (applied on the path, or k itself). */
I.titleAddr = function (sc, k, path) {
  for (var j = k; j >= 1; j--) {
    if (j !== k && !I.applied(sc, j - 1, path)) continue;
    var a = nonEmpty(sc.id + '/steps/' + sc.steps[j - 1].id + '/title');
    if (a) return a;
  }
  return sc.id + '/title';
};
/** Address of the subtitle in effect at step k, resolved like the title; null when there is none. */
I.subtitleAddr = function (sc, k, path) {
  for (var j = k; j >= 1; j--) {
    if (j !== k && !I.applied(sc, j - 1, path)) continue;
    var a = nonEmpty(sc.id + '/steps/' + sc.steps[j - 1].id + '/subtitle');
    if (a) return a;
  }
  return nonEmpty(sc.id + '/subtitle');
};
I.LAYOUTS = ['title', 'section', 'closing', 'content', 'bare'];
I.FIELDS = ['left', 'center', 'right'];
/** The layout id of a scene: its `layout`, else content (bare when chrome: false). */
I.layoutOf = function (sc) {
  if (sc && I.LAYOUTS.indexOf(sc.layout) >= 0) return sc.layout;
  return sc && sc.chrome === false ? 'bare' : 'content';
};
/** content meta.footer with its defaults: {text: true, logo: true, number: false}. */
I.footerOpts = function () {
  var f = (I.content.meta || {}).footer, o = { text: true, logo: true, number: false };
  if (f && typeof f === 'object' && !Array.isArray(f)) for (var k in o) if (typeof f[k] === 'boolean') o[k] = f[k];
  return o;
};
/** Address of a footer field: the scene's own label footer_<field> if present (even empty), else shared/footer/<field>;
    null when the text is empty. */
I.footerAddr = function (sc, field) {
  var own = sc.id + '/labels/footer_' + field;
  return nonEmpty(I.raw(own) !== undefined ? own : 'shared/footer/' + field);
};
/** [n, total]: the scene's position on a path (0 when it is not on the path) and the number of scenes on it. */
I.sceneNumber = function (sc, path) { var pres = I.presented(path); return [pres.indexOf(sc.id) + 1, pres.length]; };

function setAttr(e, name, v) {
  if (v == null) { if (e.hasAttribute(name)) e.removeAttribute(name); }
  else if (e.getAttribute(name) !== String(v)) e.setAttribute(name, String(v));
}

function Stage(host, opts) {
  opts = opts || {};
  this.host = host;
  this.scale = 1;
  this.box = I.htmlEl('div', { cls: 'ct-stage', style: { width: I.W + 'px', height: I.H + 'px' } }, host);
  this.backdrop = I.htmlEl('div', { cls: 'ct-backdrop', 'aria-hidden': 'true' }, this.box);
  this.scenes = I.htmlEl('div', { cls: 'ct-scenes', style: { width: I.W + 'px', height: I.H + 'px' } }, this.box);
  this.title = I.htmlEl('div', { cls: 'ct-title' }, this.box);
  this.subtitle = I.htmlEl('div', { cls: 'ct-subtitle' }, this.box);
  this.caps = [I.htmlEl('div', { cls: 'ct-caption' }, this.box), I.htmlEl('div', { cls: 'ct-caption' }, this.box)];
  var box = this.box;
  this.footer = I.FIELDS.map(function (f) { return I.htmlEl('div', { cls: 'ct-footer', 'data-ct-field': f }, box); });
  this.number = I.htmlEl('div', { cls: 'ct-number', 'data-ct-role': 'number' }, this.box);
  this.logo = I.htmlEl('div', { cls: 'ct-logo', 'aria-hidden': 'true' }, this.box);
  CT.show([this.subtitle, this.footer, this.number], 0);
  if (opts.status) this.status = I.htmlEl('div', { cls: 'ct-status', role: 'status', 'aria-live': 'polite' }, host);
  this.fit();
  var self = this;
  if (window.ResizeObserver) { this.ro = new ResizeObserver(function () { self.fit(); }); this.ro.observe(host); }
  else window.addEventListener('resize', function () { self.fit(); });
}
I.Stage = Stage;
Stage.prototype.fit = function () {
  var w = this.host.clientWidth, h = this.host.clientHeight;
  if (!w || !h) return;
  var s = this.scale = Math.min(w / I.W, h / I.H);
  var tf = 'translate(' + I.r2((w - I.W * s) / 2) + 'px,' + I.r2((h - I.H * s) / 2) + 'px) scale(' + s + ')';
  if (this.box.style.transform !== tf) this.box.style.transform = tf;
};
Stage.prototype.destroy = function () {
  if (this.ro) this.ro.disconnect();
  if (this.box.parentNode) this.box.parentNode.removeChild(this.box);
  if (this.status && this.status.parentNode) this.status.parentNode.removeChild(this.status);
};
/** The stage attributes that depend only on the scene and the path (data-ct-layout, data-ct-footer, data-ct-n,
    data-ct-total). The player sets them before it builds a scene, so theme rules scoped to a layout are in effect
    while build measures text: a frame must not depend on the layout of the scene shown before it. */
Stage.prototype.frame = function (sc, path) {
  var layout = I.layoutOf(sc), fo = I.footerOpts(), num = I.sceneNumber(sc, path);
  setAttr(this.box, 'data-ct-layout', layout);
  setAttr(this.box, 'data-ct-footer', ['text', 'logo', 'number'].filter(function (x) { return fo[x]; }).join(' '));
  setAttr(this.box, 'data-ct-n', num[0] ? num[0] : null);
  setAttr(this.box, 'data-ct-total', num[1]);
  return { layout: layout, fo: fo, num: num };
};
/** Draw the title, subtitle, captions, footer fields and number of (scene, step k, raw progress t) on a path. */
Stage.prototype.chrome = function (sc, k, t, path) {
  var f = this.frame(sc, path), layout = f.layout, fo = f.fo, num = f.num, self = this;
  var row = layout === 'content';
  I.FIELDS.forEach(function (f, i) { self.cap(self.footer[i], row && fo.text ? I.footerAddr(sc, f) : null, 1); });
  var n = row && fo.number && num[0] ? String(num[0]) : '';
  if (this.number.textContent !== n) this.number.textContent = n;
  setAttr(this.number, 'data-ct-total', num[1]);
  CT.show(this.number, n ? 1 : 0);
  var on = sc.chrome !== false && row;
  this.box.classList.toggle('ct-nochrome', !on);
  if (!on) {
    [this.title, this.subtitle].concat(this.caps).forEach(function (e) { if (e.hasAttribute('data-ct-slot')) I.unslot(e); CT.show(e, 0); });
    return;
  }
  var cur = I.titleAddr(sc, k, path), prev = k >= 1 ? I.titleAddr(sc, I.prevApplied(sc, k, path), path) : cur;
  if (prev !== cur && t < 1) {
    if (t < 0.5) { I.slot(this.title, prev); CT.show(this.title, 1 - CT.seg(t, 0.2, 0.5)); }
    else { I.slot(this.title, cur); CT.show(this.title, CT.seg(t, 0.5, 0.8)); }
  } else { I.slot(this.title, cur); CT.show(this.title, 1); }
  var scur = I.subtitleAddr(sc, k, path), sprev = k >= 1 ? I.subtitleAddr(sc, I.prevApplied(sc, k, path), path) : scur;
  if (sprev !== scur && t < 1) {
    if (t < 0.5) this.cap(this.subtitle, sprev, 1 - CT.seg(t, 0.2, 0.5));
    else this.cap(this.subtitle, scur, CT.seg(t, 0.5, 0.8));
  } else this.cap(this.subtitle, scur, 1);
  var pk = k >= 1 ? I.prevApplied(sc, k, path) : 0;
  this.cap(this.caps[0], k >= 1 ? I.captionAddr(sc, pk) : null, 1 - CT.seg(t, 0, 0.3));
  this.cap(this.caps[1], I.captionAddr(sc, k), k >= 1 ? CT.seg(t, 0.5, 1) : 0);
};
Stage.prototype.cap = function (e, address, a) {
  if (!address || a <= 0) { if (e.hasAttribute('data-ct-slot')) I.unslot(e); CT.show(e, 0); return; }
  I.slot(e, address);
  CT.show(e, a);
};
/** The aria-live status after a held state (main view only). */
Stage.prototype.announce = function (sc, k, path) {
  if (!this.status) return;
  var pres = I.presented(path), si = pres.indexOf(sc.id), applied = [], cap = I.captionAddr(sc, k);
  sc.steps.forEach(function (st, j) { if (I.applied(sc, j, path)) applied.push(j + 1); });
  var txt = 'Scene ' + (si + 1) + ' of ' + pres.length + ', ' + I.str(I.titleAddr(sc, k, path)) + '. Step ' +
    (applied.indexOf(k) + 1) + ' of ' + applied.length + '.' + (cap ? ' ' + I.str(cap) : '');
  if (this.status.textContent !== txt) this.status.textContent = txt;
};
})(CT, I, window, document);
/* ---- 45_player.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 45_player: one scene copy on one stage. seek(scene, k, t) = rebuild + replay (the built state, then update(1) of
   every applied step before k, then update(t) of step k); play(scene, k) animates step k from the previous held
   state on one shared requestAnimationFrame loop (with a timer backstop for background windows); a click during a
   step finishes it. Durations: content `dur` overrides the code; the theme token --ct-motion-scale and &slow=<x>
   stretch live playback only (freeze frames are addressed by t, so they never change). */

var Loop = { list: [], on: false, gen: 0, to: null };
function loopAdd(p) { if (Loop.list.indexOf(p) < 0) Loop.list.push(p); if (!Loop.on) { Loop.on = true; loopNext(); } }
function loopNext() {
  var g = ++Loop.gen;
  requestAnimationFrame(function () { if (g === Loop.gen) loopFrame(); });
  clearTimeout(Loop.to);
  Loop.to = setTimeout(function () { if (g === Loop.gen) loopFrame(); }, 100);
}
function loopFrame() {
  Loop.gen++;
  var now = performance.now();
  Loop.list = Loop.list.filter(function (p) { return p.tick(now); });
  if (Loop.list.length) loopNext(); else { Loop.on = false; clearTimeout(Loop.to); }
}
I.slow = (function () { var v = parseFloat(I.Q.slow); return isFinite(v) && v > 0 ? v : 1; })();

function Player(stage, mode, path) {
  this.stage = stage;
  this.mode = mode;
  this.path = path || I.path;
  this.S = null;
  this.sc = null;
  this.k = 0;
  this.t = 1;
  this.anim = null;
  this.errors = [];
  this.ondone = null;
}
I.Player = Player;
var PP = Player.prototype;
PP.call = function (owner, fn, args, k, t, phase) {
  var S = this.S, keep = S.owner;
  S.owner = owner.id;
  try { fn.apply(null, args); } catch (e) {
    var rec = { scene: this.sc ? this.sc.id : owner.id, src: owner.id, step: k, t: t, phase: phase,
      message: (e && e.message) || String(e), stack: String((e && e.stack) || '') };
    this.errors.push(rec);
    if (this.mode !== 'test') {
      I.err('exception', owner.id + ' ' + phase + ' (step ' + k + ', t ' + t + '): ' + rec.message, { source: 'scene ' + owner.id, scene: owner.id, step: k });
      if (window.console) console.error('[chalktalk] ' + owner.id + ' ' + phase + ' step ' + k + ' t ' + t + ':', e);
    }
  } finally { S.owner = keep; }
};
/** P(step) for render(S, P): 1 for applied earlier steps, t for step k, 0 for later or skipped ones. */
function progressFn(sc, k, t, path) {
  return function (step) {
    var j = I.stepParam(sc, step, 0);
    if (j < 1 || j > sc.steps.length) return 0;
    if (j === k) return t;
    if (j < k) return I.applied(sc, j - 1, path) ? 1 : 0;
    return 0;
  };
}
PP.render = function (sc, k, t) {
  if (typeof sc.render === 'function') this.call(sc, sc.render, [this.S, progressFn(sc, k, t, this.path)], k, t, 'render');
};
/** A fresh copy of scene sc in its built state: the `from` chain first (each ancestor built and played to its held
    end on this path), then sc.build. */
PP.build = function (sc) {
  this.anim = null;
  if (this.S && this.S.root.parentNode) this.S.root.parentNode.removeChild(this.S.root);
  var chain = [], s = sc, self = this;
  while (s && chain.indexOf(s) < 0) { chain.unshift(s); s = s.from ? I.SCENES[s.from] : null; }
  var S = this.S = new I.Ctx(sc, this);
  this.stage.scenes.appendChild(S.root);
  this.stage.frame(sc, this.path);       // the scene's layout first: layout-scoped theme rules apply while build measures
  this.sc = sc; this.k = 0; this.t = 1;
  chain.forEach(function (c) {
    S.k = 0; S.t = 1;
    if (c.build) self.call(c, c.build, [S], 0, 1, 'build');
    if (c !== sc) {
      var last = 0;
      c.steps.forEach(function (st, j) {
        if (!I.applied(c, j, self.path)) return;
        S.k = j + 1; S.t = 1;
        if (st.update) self.call(c, st.update, [1, S], j + 1, 1, 'update');
        last = j + 1;
      });
      self.render(c, last + 1, 0);
    }
  });
  S.k = 0; S.t = 1;
  this.render(sc, 0, 1);
};
PP.apply = function (k, t, noRender) {
  var st = this.sc.steps[k - 1], S = this.S;
  S.k = k; S.t = t;
  if (st && st.update) this.call(this.sc, st.update, [t, S], k, t, 'update');
  this.k = k; this.t = t;
  if (!noRender) this.render(this.sc, k, t);
  this.stage.chrome(this.sc, k, t, this.path);
};
/** Render (scene, step k, raw progress t) from scratch; k = 0 is the built state. A skipped k is applied on top of
    the earlier held states of the path (a preview for the editor). */
PP.seek = function (sc, k, t) {
  this.build(sc);
  for (var j = 1; j < k; j++) if (I.applied(sc, j - 1, this.path)) this.apply(j, 1, true);
  if (k > 0) this.apply(k, t == null ? 1 : I.clamp(t));
  else this.stage.chrome(sc, 0, 1, this.path);
};
PP.isAt = function (sc, k) { return !!(this.S && this.sc === sc && this.k === k && this.t >= 1 && !this.anim); };
/** Effective live duration of step k in ms. */
PP.durMs = function (sc, k) {
  var d = I.stepInfo(sc, k - 1).dur;
  return Math.max(0, d) * 1000 * I.slow * Math.max(0, I.tokenNum('--ct-motion-scale', 1));
};
/** Animate step k of sc from the previous held state (incremental when already there, else rebuilt first). */
PP.play = function (sc, k) {
  var from = I.prevApplied(sc, k, this.path);
  if (!this.isAt(sc, from) || (from === 0 && this.k !== 0)) this.seek(sc, from, 1);
  this.anim = null;
  var dur = this.mode === 'test' ? 0 : this.durMs(sc, k);
  this.apply(k, 0);
  if (dur <= 0) { if (this.mode !== 'test') { this.apply(k, 1); if (this.ondone) this.ondone(); } else this.anim = { k: k, t0: 0, dur: 1 }; return; }
  this.anim = { k: k, t0: performance.now(), dur: dur };
  loopAdd(this);
};
PP.tick = function (now) {
  var a = this.anim;
  if (!a) return false;
  var t = I.clamp((now - a.t0) / a.dur);
  this.apply(a.k, t);
  if (t >= 1) { this.anim = null; if (this.ondone) this.ondone(); return false; }
  return true;
};
PP.finish = function () {
  if (!this.anim) return false;
  var k = this.anim.k;
  this.anim = null;
  this.apply(k, 1);
  if (this.ondone) this.ondone();
  return true;
};
PP.destroy = function () {
  this.anim = null;
  if (this.S && this.S.root.parentNode) this.S.root.parentNode.removeChild(this.S.root);
  this.S = null;
};
})(CT, I, window, document);
/* ---- 50_controller.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 50_controller: navigation over the held states of a path, and the main (presenting) view: keys, clicker keys,
   click and touch swipe, hash resume (#<scene>/<step id>), digits + Enter (scene n), Z (return to before the last
   jump), black screen, fullscreen, wake lock, cursor hiding. The engine never binds C, E, or any key with Alt, Ctrl or
   Cmd (reserved for the editor) and ignores keys typed into inputs. Add-ons that need stage clicks set
   html[data-ct-noclick] or call preventDefault on the click. */

I.refreshers = [];                     // views re-render on content / theme changes
I.onContent = function () { I.refreshers.forEach(function (f) { try { f(); } catch (e) { if (window.console) console.error(e); } }); };

function Ctl(player, on) { this.p = player; this.path = player.path; this.cur = null; this.on = on || function () {}; this.ret = null; }
I.Ctl = Ctl;
var CT = Ctl.prototype;
CT.list = function () { return I.heldStates(this.path); };
CT.idx = function (L) {
  L = L || this.list();
  var c = this.cur;
  if (!c) return -1;
  for (var i = 0; i < L.length; i++) if (L[i].scene === c.scene && L[i].k === c.k) return i;
  return -1;
};
CT.held = function (i, t) {
  var L = this.list();
  if (!L.length) return;
  i = I.clamp(i, 0, L.length - 1);
  var h = L[i];
  this.cur = { scene: h.scene, k: h.k };
  this.p.seek(I.SCENES[h.scene], h.k, t == null ? 1 : t);
  this.on('held');
};
CT.play = function (i) {
  var L = this.list(), h = L[i];
  this.cur = { scene: h.scene, k: h.k };
  this.p.play(I.SCENES[h.scene], h.k);
  this.on('play');
};
CT.next = function () {
  if (this.p.anim) { this.p.finish(); this.on('finish'); return 'finish'; }
  var L = this.list(), i = this.idx(L);
  if (i < 0) { this.held(0); return 'step'; }
  if (this.p.t < 1) { this.held(i); return 'finish'; }
  if (i + 1 < L.length) { var same = L[i + 1].scene === L[i].scene; this.play(i + 1); return same ? 'step' : 'scene'; }
  return 'end';
};
CT.prev = function () {
  var L = this.list(), i = this.idx(L);
  if (i > 0) { var same = L[i - 1].scene === L[i].scene; this.held(i - 1); return same ? 'step' : 'scene'; }
  if (i < 0 || this.p.anim || this.p.t < 1) this.held(0);
  return 'start';
};
CT.mark = function () { if (this.cur) this.ret = { scene: this.cur.scene, k: this.cur.k }; };
CT.first = function () { this.mark(); this.held(0); };
CT.last = function () { this.mark(); this.held(this.list().length - 1); };
/** Held state of (scene, k) on the path; a state off the path (unused scene, skipped step) is frozen as a preview. */
CT.go = function (scene, k, t, jump) {
  var sc = I.SCENES[scene];
  if (!sc) return false;
  if (jump) this.mark();
  var L = this.list();
  for (var i = 0; i < L.length; i++) if (L[i].scene === scene && L[i].k === k) { this.held(i, t); return true; }
  this.cur = { scene: scene, k: k };
  this.p.seek(sc, k, t == null ? 1 : t);
  this.on('held');
  return true;
};
CT.goScene = function (n) {                 // scene n (1-based) of the path, its first held state
  var pres = I.presented(this.path), id = pres[n - 1];
  if (!id) return false;
  var L = this.list();
  for (var i = 0; i < L.length; i++) if (L[i].scene === id) { this.mark(); this.held(i); return true; }
  return false;
};
CT.back = function () {                     // Z
  if (!this.ret) return false;
  var r = this.ret;
  this.mark();
  return this.go(r.scene, r.k, null, false);
};
CT.state = function () {
  var c = this.cur || { scene: null, k: 0 }, sc = I.SCENES[c.scene], L = this.list(), i = this.idx(L);
  return { scene: c.scene, step: c.k, step_id: sc && c.k >= 1 && sc.steps[c.k - 1] ? sc.steps[c.k - 1].id : null,
    t: this.p.t, held: i >= 0 ? i + 1 : null, playing: !!this.p.anim, path: this.path };
};
/** The held state after (scene, k) on a path, or null. */
I.nextHeld = function (scene, k, path) {
  var L = I.heldStates(path);
  for (var i = 0; i < L.length; i++) if (L[i].scene === scene && L[i].k === k) return L[i + 1] || null;
  return L[0] || null;
};

// ------------------------------------------------------------------ the main view
var Main = I.main = {};
I.viewport = function () { return document.getElementById('ct-viewport') || I.htmlEl('div', { id: 'ct-viewport' }, document.body); };
function parseHash() {
  var m = /^#\/?([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/.exec(decodeURIComponent(location.hash || ''));
  if (!m || !I.SCENES[m[1]]) return null;
  return { scene: m[1], k: I.stepParam(I.SCENES[m[1]], m[2], 1) };
}
I.bootMain = function () {
  var vp = Main.vp = I.viewport(), stage = Main.stage = new I.Stage(vp, { status: true });
  var p = Main.player = new I.Player(stage, 'main'), c = Main.ctrl = new Ctl(p, changed);
  p.ondone = function () { changed('done'); };
  var pres = I.presented();
  if (!pres.length) {
    I.htmlEl('div', { cls: 'ct-err', text: 'No scenes to present: check content.js "order" and the scene files (open ?selftest=1).' }, stage.box);
  } else {
    var h = parseHash();
    if (h) c.go(h.scene, h.k);
    else c.play(0);
  }
  I.refreshers.push(function () {
    if (p.anim) p.finish();
    var s = c.cur;
    if (s && I.SCENES[s.scene]) c.go(s.scene, Math.min(s.k, I.SCENES[s.scene].steps.length));
    else if (I.heldStates().length) c.held(0);
  });
  if (I.bus) I.bus.init(onBus);
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', function () {     // a link, the address bar or a script set #scene/step
    var h = parseHash(), s = c.cur;                        // (history.replaceState below fires no hashchange)
    if (!h || (s && s.scene === h.scene && s.k === h.k)) return;
    if (p.anim) p.finish();
    c.go(h.scene, h.k, null, true);
  });
  vp.addEventListener('click', function (e) {
    if (e.button !== 0 || e.defaultPrevented || document.documentElement.hasAttribute('data-ct-noclick') || Main.overview) return;
    if (performance.now() - (Main.focusAt || -1e9) < 300) return;          // the click that only focused the window
    black(false);
    nav('next');
  });
  window.addEventListener('focus', function () { Main.focusAt = performance.now(); });
  var tx = null;
  vp.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { tx = null; return; }
    tx = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: performance.now() };
  }, { passive: true });
  vp.addEventListener('touchend', function (e) {
    if (!tx || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - tx.x, dy = e.changedTouches[0].clientY - tx.y, dt = performance.now() - tx.at;
    tx = null;
    if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) && dt <= 500) { e.preventDefault(); nav(dx < 0 ? 'next' : 'prev'); }
  });
  document.addEventListener('mousemove', cursorWake);
  document.addEventListener('visibilitychange', function () { if (Main.navigated) wakeLock(); });
  cursorWake();
  var lerr = I.errs.filter(function (e) { return e.source === 'load' || e.code === 'exception'; });
  if (lerr.length && !I.flag('quiet')) toast('Load problems: ' + lerr.slice(0, 4).map(function (e) { return e.message; }).join(' | ') + ' (open ?selftest=1)', 9000);
};
function changed(why) {
  var c = Main.ctrl, s = c.state();
  if (!s.scene) return;
  var sc = I.SCENES[s.scene];
  if (why !== 'play') {
    try { history.replaceState(null, '', '#' + s.scene + '/' + (s.step_id || s.step)); } catch (e) { /* some file:// setups */ }
    if (!s.playing) Main.stage.announce(sc, s.step, c.path);
  }
  if (I.bus) I.bus.send({ type: 'state', scene: s.scene, step: s.step, playing: s.playing, black: !!Main.black });
  I.emit('state', { scene: s.scene, step: s.step, step_id: s.step_id, t: s.t, held: s.held, playing: s.playing });
}
I.mainNav = nav;
function nav(cmd, a, b) {
  var c = Main.ctrl, r;
  if (!c) return null;
  if (!Main.navigated) { Main.navigated = true; wakeLock(); }
  if (cmd === 'next') r = c.next();
  else if (cmd === 'prev') r = c.prev();
  else if (cmd === 'first') { c.first(); r = 'start'; }
  else if (cmd === 'last') { c.last(); r = 'end'; }
  else if (cmd === 'goto') r = c.go(a, b, null, true);
  else if (cmd === 'scene') r = c.goScene(a);
  else if (cmd === 'return') r = c.back();
  else if (cmd === 'black') black(!Main.black);
  return r;
}
function onBus(m) {
  if (m.type === 'hello') changed('hello');
  else if (m.type === 'cmd') {
    if (m.cmd === 'goto' && I.SCENES[m.scene]) nav('goto', m.scene, I.stepParam(I.SCENES[m.scene], m.step, 1));
    else if (m.cmd === 'black') { black(!Main.black); changed('black'); }
    else if (['next', 'prev', 'first', 'last', 'return'].indexOf(m.cmd) >= 0) { if (m.cmd !== 'prev' && m.cmd !== 'return') black(false); nav(m.cmd); }
  }
}
var digits = '';
function onKey(e) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  var tg = e.target;
  if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return;
  var k = e.key;
  if (Main.overview) {
    if (I.overviewKey && I.overviewKey(e)) { e.preventDefault(); return; }
    if (k === 'Escape' || k === 'o' || k === 'O' || k === 'PageDown' || k === 'PageUp' || k === 'b' || k === 'B' || k === '.') { I.overview(false); e.preventDefault(); }
    return;
  }
  if (/^[0-9]$/.test(k)) { digits += k; e.preventDefault(); return; }
  if (k === 'Enter' && digits) { var n = parseInt(digits, 10); digits = ''; black(false); nav('scene', n); e.preventDefault(); return; }
  digits = '';
  if (k === 'ArrowRight' || k === ' ' || k === 'PageDown' || k === 'Enter') { if (e.repeat && Main.player.anim) { e.preventDefault(); return; } black(false); nav('next'); }
  else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace') { black(false); nav('prev'); }
  else if (k === 'Home') nav('first');
  else if (k === 'End') nav('last');
  else if (k === 'z' || k === 'Z') nav('return');
  else if (k === 'p' || k === 'P' || k === 's' || k === 'S') openPresenter();
  else if (k === 'b' || k === 'B' || k === '.') { black(!Main.black); changed('black'); }
  else if (k === 'o' || k === 'O') { if (I.overview) I.overview(true); }
  else if (k === 'f' || k === 'F') fullscreen();
  else if (k === 'Escape' && Main.black) { black(false); changed('black'); }
  else return;
  e.preventDefault();
}
function black(on) {
  if (!!Main.black === on) return;
  if (on) Main.black = I.htmlEl('div', { cls: 'ct-black' }, document.body);
  else { Main.black.parentNode.removeChild(Main.black); Main.black = null; }
}
function fullscreen() {
  var d = document, el = d.documentElement;
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  } catch (e) { /* not allowed */ }
}
function openPresenter() {
  var q = '?presenter=1' + (I.path === 'short' ? '&path=short' : '') + (I.Q.theme ? '&theme=' + encodeURIComponent(I.Q.theme) : '');
  var w = window.open(location.href.split('#')[0].split('?')[0] + q, 'ct-presenter-' + I.deckKey.replace(/[^A-Za-z0-9]/g, ''), 'width=1440,height=900');
  if (w && I.bus) { I.bus.addPeer(w); setTimeout(function () { changed('hello'); }, 700); }
  else if (!w) toast('The browser blocked the presenter window: allow pop-ups for this file, then press P again.', 6000);
}
function wakeLock() {
  try {
    if (!navigator.wakeLock || document.visibilityState !== 'visible' || (Main.wl && !Main.wl.released) || Main.wlPending) return;
    Main.wlPending = true;
    navigator.wakeLock.request('screen').then(function (l) { Main.wl = l; Main.wlPending = false; }, function () { Main.wlPending = false; });
  } catch (e) { Main.wlPending = false; }
}
function cursorWake() {
  document.body.classList.remove('ct-cursor-hidden');
  clearTimeout(Main.curT);
  Main.curT = setTimeout(function () { document.body.classList.add('ct-cursor-hidden'); }, 2000);
}
function toast(msg, ms) {
  var t = Main.toast || (Main.toast = I.htmlEl('div', { cls: 'ct-toast', role: 'alert' }, document.body));
  t.textContent = msg;
  t.classList.add('ct-on');
  clearTimeout(Main.toastT);
  Main.toastT = setTimeout(function () { t.classList.remove('ct-on'); }, ms || 4000);
}
I.toast = toast;
})(CT, I, window, document);
/* ---- 55_bus.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 55_bus: presenter sync between the deck window and its presenter view: postMessage to the windows we opened or
   that opened us, a BroadcastChannel, and storage events as a fallback; every message carries the deck key
   (meta.id + a hash of the folder, so a copied deck never drives the original's presenter view) and is
   de-duplicated. Messages are internal to one engine version. Embed mode never uses the bus. */

var bus = I.bus = {
  id: Math.random().toString(36).slice(2), n: 0, seen: {}, peers: [], bc: null, on: null, ready: false,
  init: function (on) {
    if (I.flag('embed')) return;
    this.on = on;
    if (this.ready) return;
    this.ready = true;
    var self = this;
    try { this.bc = new BroadcastChannel('chalktalk:' + I.deckKey); this.bc.onmessage = function (e) { self.recv(e.data); }; } catch (x) { this.bc = null; }
    window.addEventListener('message', function (e) {
      var m = e.data;
      if (!m || m.ct !== 1 || m.key !== I.deckKey) return;
      if (e.source && e.source !== window) self.addPeer(e.source);
      self.recv(m);
    });
    window.addEventListener('storage', function (e) {
      if (e.key !== I.storeKey('bus') || !e.newValue) return;
      try { self.recv(JSON.parse(e.newValue)); } catch (x) { /* ignore */ }
    });
  },
  addPeer: function (w) { if (w && this.peers.indexOf(w) < 0) this.peers.push(w); },
  send: function (m) {
    if (!this.ready) return;
    m.ct = 1; m.key = I.deckKey; m.src = this.id; m.mid = this.id + ':' + (++this.n);
    this.peers = this.peers.filter(function (w) { try { return !w.closed; } catch (x) { return false; } });
    this.peers.forEach(function (w) { try { w.postMessage(m, '*'); } catch (x) { /* closed */ } });
    try { if (window.opener && this.peers.indexOf(window.opener) < 0) window.opener.postMessage(m, '*'); } catch (x) { /* none */ }
    try { if (this.bc) this.bc.postMessage(m); } catch (x) { /* closed */ }
    try { localStorage.setItem(I.storeKey('bus'), JSON.stringify(m)); } catch (x) { /* storage off */ }
  },
  recv: function (m) {
    if (!m || m.ct !== 1 || m.key !== I.deckKey || m.src === this.id || this.seen[m.mid]) return;
    this.seen[m.mid] = 1;
    if (this.on) this.on(m);
  }
};
})(CT, I, window, document);
/* ---- 60_presenter.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 60_presenter: the presenter view (?presenter=1, opened with P or S): the current frame (mirroring the deck,
   including the running step), the next held state, the notes of the step and the scene, a scene strip to jump
   anywhere (and return), the talk timer (starts at the first click past the first held state; click to pause; kept
   across reloads), the time on this step, a clock, and the link status. ?presenter=1&scene=<id>&step=<k> is frozen
   (fixed timers) for screenshots. Outside Chrome and Firefox the status bar says "untested browser" (never the
   stage, which may be on the projector). */

function browserTested() {
  var ua = navigator.userAgent || '';
  return /Firefox\/|Chrome\/|Chromium\//.test(ua);
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function mmss(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return (s >= 3600 ? Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) : pad(Math.floor(s / 60))) + ':' + pad(s % 60); }

I.bootPresenter = function () {
  document.body.classList.add('ct-pv');
  document.title = I.str('meta/title') + ' (presenter)';
  var frozen = !!I.Q.scene, PV = I.pv = { linked: false, black: false, stepAt: Date.now() };
  var root = I.htmlEl('div', { cls: 'ct-pv-grid' }, document.body);
  var bar = I.htmlEl('div', { cls: 'ct-pv-bar' }, root);
  var posEl = I.htmlEl('span', { cls: 'ct-pv-pos' }, bar);
  var stepEl = I.htmlEl('span', { cls: 'ct-pv-steptime', title: 'time on this step' }, bar);
  var timer = I.htmlEl('span', { cls: 'ct-pv-timer', title: 'talk time: click to pause or resume' }, bar);
  var clock = I.htmlEl('span', { cls: 'ct-pv-clock' }, bar);
  var status = I.htmlEl('span', { cls: 'ct-pv-status' }, bar);
  var cur = I.htmlEl('div', { cls: 'ct-pv-cur' }, root);
  var side = I.htmlEl('div', { cls: 'ct-pv-side' }, root);
  I.htmlEl('div', { cls: 'ct-pv-h', text: 'Next' }, side);
  var nextBox = I.htmlEl('div', { cls: 'ct-pv-next' }, side);
  var endNote = I.htmlEl('div', { cls: 'ct-pv-end', text: 'End of the talk' }, nextBox);
  var notes = I.htmlEl('div', { cls: 'ct-pv-notes' }, side);
  var stepNotes = I.htmlEl('div', { cls: 'ct-pv-stepnotes' }, notes), sceneNotes = I.htmlEl('div', { cls: 'ct-pv-scenenotes' }, notes);
  var strip = I.htmlEl('div', { cls: 'ct-pv-strip' }, root);
  var P1 = new I.Player(new I.Stage(cur), 'mirror'), P2 = new I.Player(new I.Stage(nextBox), 'preview');
  var C = new I.Ctl(P1, function () { refresh(); });
  I.main.stage = P1.stage; I.main.player = P1; I.main.ctrl = C;

  function buttons() {
    strip.textContent = '';
    I.presented(C.path).forEach(function (id, i) {
      var b = I.htmlEl('button', { cls: 'ct-pv-scene-btn', text: String(i + 1), title: I.str(id + '/title') }, strip);
      b.setAttribute('data-ct-scene', id);
      b.addEventListener('click', function (e) { e.stopPropagation(); command('scene', i + 1); b.blur(); });
    });
    var r = I.htmlEl('button', { cls: 'ct-pv-ret', text: '↩ return', title: 'Z: back to where you were before the last jump' }, strip);
    r.addEventListener('click', function (e) { e.stopPropagation(); command('return'); r.blur(); });
    var bl = I.htmlEl('button', { cls: 'ct-pv-black-btn', text: 'black', title: 'B: black screen' }, strip);
    bl.addEventListener('click', function (e) { e.stopPropagation(); command('black'); bl.blur(); });
    var rs = I.htmlEl('button', { cls: 'ct-pv-reset', text: 'reset timer' }, strip);
    rs.addEventListener('click', function (e) { e.stopPropagation(); resetTimer(); rs.blur(); });
  }
  // the talk timer is kept in localStorage: a reload of this window does not reset it
  function loadTimer() { try { return JSON.parse(localStorage.getItem(I.storeKey('timer'))) || { t0: null, paused: 0, pauseAt: null }; } catch (e) { return { t0: null, paused: 0, pauseAt: null }; } }
  function saveTimer() { try { localStorage.setItem(I.storeKey('timer'), JSON.stringify(PV.tm)); } catch (e) { /* storage off */ } }
  function resetTimer() { PV.tm = { t0: null, paused: 0, pauseAt: null }; saveTimer(); tick(); }
  PV.tm = frozen ? { t0: null, paused: 0, pauseAt: null } : loadTimer();
  timer.addEventListener('click', function () {
    var T = PV.tm;
    if (T.t0 == null || frozen) return;
    if (T.pauseAt) { T.paused += Date.now() - T.pauseAt; T.pauseAt = null; } else T.pauseAt = Date.now();
    saveTimer(); tick();
  });
  function tick() {
    var T = PV.tm, now = Date.now(), d = new Date();
    timer.textContent = T.t0 == null ? '00:00' : mmss((T.pauseAt || now) - T.t0 - T.paused);
    timer.classList.toggle('ct-paused', !!T.pauseAt);
    stepEl.textContent = frozen ? '00:00' : mmss(now - PV.stepAt);
    clock.textContent = frozen ? '' : pad(d.getHours()) + ':' + pad(d.getMinutes());
    var st = frozen ? 'frozen' : PV.black ? 'BLACK SCREEN' : PV.linked ? 'linked to the deck' : 'standalone (press P in the deck)';
    status.textContent = st + (browserTested() ? '' : ' · untested browser');
    status.className = 'ct-pv-status' + (PV.black ? ' ct-warn' : PV.linked ? ' ct-ok' : '');
  }
  function refresh() {
    var s = C.state(), sc = I.SCENES[s.scene];
    if (!sc) return;
    var key = s.scene + '/' + s.step;
    if (PV.key !== key) { PV.key = key; PV.stepAt = Date.now(); }
    var L = C.list(), pres = I.presented(C.path), held = s.held || 0;
    if (!frozen && PV.tm.t0 == null && held > 1) { PV.tm.t0 = Date.now(); saveTimer(); }
    posEl.textContent = (pres.indexOf(s.scene) + 1) + ' / ' + pres.length + '  ' + I.str(I.titleAddr(sc, s.step, C.path)) +
      '  ·  click ' + held + ' / ' + L.length;
    var nx = I.nextHeld(s.scene, s.step, C.path);
    if (s.held === L.length) nx = null;
    if (nx) { CT.show(endNote, 0); P2.stage.box.style.display = ''; P2.seek(I.SCENES[nx.scene], nx.k, 1); }
    else { CT.show(endNote, 1); P2.stage.box.style.display = 'none'; }
    var st = sc.steps[s.step - 1];
    if (st && I.raw(sc.id + '/steps/' + st.id + '/notes') !== undefined) I.slot(stepNotes, sc.id + '/steps/' + st.id + '/notes'); else I.unslot(stepNotes);
    if (I.raw(sc.id + '/notes') !== undefined) I.slot(sceneNotes, sc.id + '/notes'); else I.unslot(sceneNotes);
    [].forEach.call(strip.querySelectorAll('.ct-pv-scene-btn'), function (b) { b.classList.toggle('ct-on', b.getAttribute('data-ct-scene') === s.scene); });
    tick();
  }
  function command(cmd, a) {
    if (PV.linked && !frozen) {
      if (cmd === 'scene') { var id = I.presented(C.path)[a - 1]; if (id) I.bus.send({ type: 'cmd', cmd: 'goto', scene: id, step: firstHeld(id) }); }
      else I.bus.send({ type: 'cmd', cmd: cmd });
      return;
    }
    if (cmd === 'next') C.next(); else if (cmd === 'prev') C.prev(); else if (cmd === 'first') C.first();
    else if (cmd === 'last') C.last(); else if (cmd === 'scene') C.goScene(a); else if (cmd === 'return') C.back();
    else if (cmd === 'black') { PV.black = !PV.black; tick(); }
  }
  function firstHeld(id) { var L = C.list(); for (var i = 0; i < L.length; i++) if (L[i].scene === id) return L[i].k; return 1; }
  I.refreshers.push(function () { buttons(); var s = C.cur; if (s && I.SCENES[s.scene]) C.go(s.scene, s.k); else C.held(0); });
  buttons();
  var sc0 = I.SCENES[I.Q.scene];
  if (sc0) C.go(I.Q.scene, I.stepParam(sc0, I.Q.step, 1));
  else C.held(0);
  if (!frozen) {
    I.bus.init(function (m) {
      if (m.type !== 'state' || !I.SCENES[m.scene]) return;
      PV.linked = true;
      PV.black = !!m.black;
      var sc = I.SCENES[m.scene];
      if (m.playing) {
        if (!(P1.anim && P1.sc === sc && P1.anim.k === m.step)) { C.cur = { scene: m.scene, k: m.step }; P1.play(sc, m.step); }
      } else if (P1.anim && P1.sc === sc && P1.anim.k === m.step) P1.finish();
      else if (!P1.isAt(sc, m.step)) { C.cur = { scene: m.scene, k: m.step }; P1.seek(sc, m.step, 1); }
      C.cur = { scene: m.scene, k: m.step };
      refresh();
    });
    P1.ondone = function () { refresh(); };
    I.bus.send({ type: 'hello' });
    setInterval(tick, 500);
  }
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    if (/^[0-9]$/.test(k)) { PV.digits = (PV.digits || '') + k; e.preventDefault(); return; }
    if (k === 'Enter' && PV.digits) { var n = parseInt(PV.digits, 10); PV.digits = ''; command('scene', n); e.preventDefault(); return; }
    PV.digits = '';
    var map = { ArrowRight: 'next', ArrowDown: 'next', PageDown: 'next', ' ': 'next', Enter: 'next', ArrowLeft: 'prev', ArrowUp: 'prev',
      PageUp: 'prev', Backspace: 'prev', Home: 'first', End: 'last', b: 'black', B: 'black', '.': 'black', z: 'return', Z: 'return' };
    var c = map[k];
    if (!c) return;
    e.preventDefault();
    if (c === 'next' && e.repeat) return;
    command(c);
  });
  refresh();
};
})(CT, I, window, document);
/* ---- 65_overview.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 65_overview: O shows a grid of every held state of the path (thumbnails are rendered as they scroll into view);
   arrows move the selection, Enter or a click jumps there (Z returns). ?print=1[&path=short] lays out every held
   state as one page each, for the browser's print or `chalktalk export --pdf`. */

I.overview = function (on) {
  var M = I.main;
  if (!on) {
    if (M.overview) { if (M.overview.io) M.overview.io.disconnect(); M.overview.box.parentNode.removeChild(M.overview.box); }
    M.overview = null;
    return;
  }
  if (M.overview || !M.ctrl) return;
  var c = M.ctrl, L = c.list(), here = c.idx(L), box = I.htmlEl('div', { cls: 'ct-overview', role: 'dialog', 'aria-label': 'Overview' }, document.body);
  var cells = [], O = M.overview = { box: box, cells: cells, sel: Math.max(0, here), io: null };
  function render(i) {
    var cell = cells[i];
    if (cell.__done) return;
    cell.__done = true;
    var h = L[i];
    new I.Player(new I.Stage(cell.__host), 'thumb', c.path).seek(I.SCENES[h.scene], h.k, 1);
  }
  L.forEach(function (h, i) {
    var cell = I.htmlEl('div', { cls: 'ct-ov-cell' + (i === here ? ' ct-ov-here' : ''), tabindex: '-1' }, box);
    cell.__host = I.htmlEl('div', { cls: 'ct-ov-stage' }, cell);
    var pres = I.presented(c.path);
    I.htmlEl('div', { cls: 'ct-ov-cap', text: (pres.indexOf(h.scene) + 1) + '.' + h.k + '  ' + h.scene + ' / ' + h.id }, cell);
    cell.addEventListener('click', function (e) { e.stopPropagation(); go(i); });
    cells.push(cell);
  });
  function go(i) { var h = L[i]; I.overview(false); c.go(h.scene, h.k, null, true); }
  function select(i) {
    if (!cells.length) return;
    O.sel = I.clamp(i, 0, cells.length - 1);
    cells.forEach(function (x, j) { x.classList.toggle('ct-ov-sel', j === O.sel); });
    render(O.sel);
    cells[O.sel].scrollIntoView({ block: 'nearest' });
  }
  var cols = function () { var w = box.clientWidth, cw = cells[0] ? cells[0].getBoundingClientRect().width : 1; return Math.max(1, Math.round(w / (cw + 16))); };
  I.overviewKey = function (e) {
    var k = e.key;
    if (k === 'ArrowRight') select(O.sel + 1);
    else if (k === 'ArrowLeft') select(O.sel - 1);
    else if (k === 'ArrowDown') select(O.sel + cols());
    else if (k === 'ArrowUp') select(O.sel - cols());
    else if (k === 'Enter' || k === ' ') go(O.sel);
    else return false;
    return true;
  };
  if (window.IntersectionObserver) {
    O.io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) render(cells.indexOf(en.target)); });
    }, { root: box, rootMargin: '200px' });
    cells.forEach(function (x) { O.io.observe(x); });
  } else cells.forEach(function (x, i) { render(i); });
  select(O.sel);
};

I.bootPrint = function () {
  document.body.classList.add('ct-print');
  document.documentElement.style.setProperty('--ct-page-ratio', String(I.H / I.W));
  var style = document.createElement('style');
  style.textContent = '@page { size: ' + I.W + 'px ' + I.H + 'px; margin: 0; } @media print { .ct-page { width: ' + I.W + 'px; height: ' + I.H + 'px; } }';
  document.head.appendChild(style);
  I.heldStates().forEach(function (h) {
    var page = I.htmlEl('div', { cls: 'ct-page' }, document.body);
    page.setAttribute('data-ct-scene', h.scene);
    new I.Player(new I.Stage(page), 'print').seek(I.SCENES[h.scene], h.k, 1);
  });
};
})(CT, I, window, document);
/* Deck integration API */
(function (CT, I, window, document) {
'use strict';
/* Expose structured deck metadata and embedded playback controls. */

I.writeJSON = function (id, obj) {
  var old = document.getElementById(id);
  if (old) old.parentNode.removeChild(old);
  var s = document.createElement('script');
  s.type = 'application/json';
  s.id = id;
  s.textContent = JSON.stringify(obj).replace(/</g, '\\u003c');
  document.body.appendChild(s);
};

/** The ?list=1 object: deck structure on the current path. */
I.deckList = function () {
  var path = I.path, pres = I.presented(path);
  return {
    version: 1, engine: { version: CT.version, api: CT.api, scene_api: CT.scene_api },
    title: I.str('meta/title'), id: I.content.meta.id || null, theme: I.theme, themes: I.themeList(), path: path, math: I.math,
    stage: [I.W, I.H], order: pres, held_states: I.heldStates(path).length, unused: I.unused(),
    scenes: pres.map(function (id) {
      var sc = I.SCENES[id];
      return { id: id, title_key: id + '/title', subtitle_key: id + '/subtitle', notes_key: id + '/notes', from: sc.from || null,
        optional: I.sceneOptional(id), file: 'scenes/' + id + '.js', chrome: sc.chrome !== false, layout: I.layoutOf(sc),
        steps: sc.steps.map(function (st, j) {
          var s = I.stepInfo(sc, j);
          return { k: j + 1, id: st.id, dur: s.dur, optional: s.optional, cut: s.cut, applied: I.applied(sc, j, path),
            caption_key: id + '/steps/' + st.id + '/caption', notes_key: id + '/steps/' + st.id + '/notes' };
        }) };
    }),
    content_keys: I.addresses()
  };
};

/** Effective opacity of an element (0 when it or an ancestor is hidden). */
I.effOp = function (e) {
  var a = 1;
  for (; e && e.nodeType === 1; e = e.parentElement || e.parentNode) {
    if (e.nodeType !== 1) break;
    var cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
    a *= parseFloat(cs.opacity || '1');
    if (e.classList && e.classList.contains('ct-stage')) break;
  }
  return a;
};
/* Text lines of an element in design px: [{left, baseline, text}]. HTML text: a zero-size inline-block probe is put
   in front of the first character of each line box (the two wrapped in a nowrap span, so the probe cannot stay at the
   end of the line before or add a break); the probe's top is the line's baseline as the browser drew it (no
   font-metric formula). The probes are removed and the text nodes merged again at once. SVG text: the start of the
   first character (alphabetic baseline), else its glyph box plus the ascent of the font measured the same way. */
var PROBE_CSS = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0;vertical-align:baseline';
function probeTop(parent, before) {
  var p = document.createElement('span');
  p.style.cssText = PROBE_CSS;
  parent.insertBefore(p, before);
  var y = p.getBoundingClientRect().top;
  parent.removeChild(p);
  return y;
}
var ascents = {};
function ascentOf(cs) {
  var key = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join('|');
  if (ascents[key] != null) return ascents[key];
  var d = I.htmlEl('div', { style: { position: 'absolute', left: '-9999px', top: '0', whiteSpace: 'nowrap', lineHeight: 'normal',
    fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle } }, document.body);
  var t = document.createTextNode('Hxg');
  d.appendChild(t);
  var r = document.createRange();
  r.selectNodeContents(t);
  var a = probeTop(d, null) - r.getBoundingClientRect().top;
  document.body.removeChild(d);
  return (ascents[key] = a);
}
I.textLines = function (e, sr, s) {
  var X = function (v) { return I.r1((v - sr.left) / s); }, Y = function (v) { return I.r1((v - sr.top) / s); };
  if (e.namespaceURI === I.NS) {
    if (e.tagName !== 'text' || !e.getNumberOfChars || !e.getNumberOfChars()) return [];
    try {
      var m = e.getScreenCTM(), svg = e.ownerSVGElement, p0 = e.getStartPositionOfChar(0), pt = svg.createSVGPoint();
      pt.x = p0.x; pt.y = p0.y;
      var a = pt.matrixTransform(m), cs = getComputedStyle(e), db = cs.dominantBaseline, y = a.y;
      if (db && db !== 'auto' && db !== 'alphabetic') {
        var ex = e.getExtentOfChar(0), q = svg.createSVGPoint();
        q.x = ex.x; q.y = ex.y;
        y = q.matrixTransform(m).y + ascentOf(cs) * Math.hypot(m.a, m.b);
      }
      return [{ left: X(a.x), baseline: Y(y), text: (e.textContent || '').replace(/\s+/g, ' ').trim() }];
    } catch (x) { return []; }
  }
  var lines = [], cur = null, nodes = [], tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, null), n, count = 0;
  while ((n = tw.nextNode())) nodes.push(n);
  nodes.forEach(function (node) {
    var v = node.nodeValue;
    for (var i = 0; i < v.length && count < 4000; i++, count++) {
      var r = document.createRange();
      r.setStart(node, i); r.setEnd(node, i + 1);
      var q = r.getClientRects()[0];
      if (!q) continue;
      if (!cur || (Math.abs(q.top - cur.top) > 1.5 && q.left < cur.right - 0.5)) { cur = { top: q.top, right: q.right, chars: '', node: null }; lines.push(cur); }
      cur.chars += v[i];
      if (/\S/.test(v[i])) {
        if (!cur.node) { cur.node = node; cur.off = i; cur.left = q.left; }
        cur.right = q.right;
      }
    }
  });
  lines = lines.filter(function (l) { return l.node; });
  for (var j = lines.length - 1; j >= 0; j--) {            // last line first: earlier offsets stay valid
    var L = lines[j], node = L.node, head = L.off > 0 ? node.splitText(L.off) : node;
    var n1 = (head.nodeValue.charCodeAt(0) & 0xFC00) === 0xD800 ? 2 : 1;
    var tail = head.nodeValue.length > n1 ? head.splitText(n1) : null, parent = head.parentNode;
    var wrap = document.createElement('span'), probe = document.createElement('span');
    wrap.style.whiteSpace = 'nowrap';
    probe.style.cssText = PROBE_CSS;
    parent.insertBefore(wrap, head);
    wrap.appendChild(probe);
    wrap.appendChild(head);
    L.baseline = probe.getBoundingClientRect().top;
    parent.insertBefore(head, wrap);
    parent.removeChild(wrap);
    if (tail) { head.nodeValue += tail.nodeValue; parent.removeChild(tail); }
    if (head !== node) { node.nodeValue += head.nodeValue; parent.removeChild(head); }
  }
  return lines.map(function (l) { return { left: X(l.left), baseline: Y(l.baseline), text: l.chars.replace(/\s+/g, ' ').trim() }; });
};
/** Element map of the frame on a stage: every visible slot or data-bound mark, in design px; text elements carry their
    lines (left edge and baseline of each line). */
I.inspect = function (stage, player, meta, rect) {
  var sr = stage.box.getBoundingClientRect(), s = stage.scale || 1, out = [];
  function keep(b) { return !rect || (b[0] < rect[0] + rect[2] && b[0] + b[2] > rect[0] && b[1] < rect[1] + rect[3] && b[1] + b[3] > rect[1]); }
  [].forEach.call(stage.box.querySelectorAll('[data-ct-slot],[data-ct-role]'), function (e) {
    var op = I.effOp(e), r = e.getBoundingClientRect();
    if (op < 0.01 || (r.width <= 0 && r.height <= 0)) return;
    var key = e.getAttribute('data-ct-slot'), role = e.getAttribute('data-ct-role');
    if (!key && role && e.parentElement && e.parentElement.closest && e.parentElement.closest('[data-ct-slot]')) return;
    var kind = key && /_tex$/.test(key) ? 'tex' : (key || role === 'tick_label' || role === 'number') ? 'text' : 'mark';
    var b = [I.r1((r.left - sr.left) / s), I.r1((r.top - sr.top) / s), I.r1(r.width / s), I.r1(r.height / s)];
    if (!keep(b)) return;
    var el = { kind: kind, key: key || null, data: e.getAttribute('data-ct-data'), role: role || null,
      text: kind === 'mark' ? null : (e.textContent || '').replace(/\s+/g, ' ').trim(), bbox: b, opacity: I.r2(op) };
    if (kind === 'text') el.lines = I.textLines(e, sr, s);
    out.push(el);
  });
  ((player && player.S && player.S._marks) || []).forEach(function (m) {
    var b = (m.rect || [0, 0, 0, 0]).map(I.r1);
    if (keep(b)) out.push({ kind: 'mark', key: null, data: m.data, role: m.role, text: null, bbox: b, opacity: 1, canvas: true });
  });
  return { version: 1, stage: [I.W, I.H], scene: meta.scene, step: meta.step, step_id: meta.step_id || null, t: meta.t, theme: I.theme, path: I.path, elements: out };
};

I.allErrors = function () {
  var out = I.errs.slice();
  I.problems.forEach(function (p) { out.push({ code: 'content', message: p.address + ': ' + p.message, source: 'content', address: p.address, data_path: p.data_path }); });
  I.texProblems.forEach(function (p) { out.push({ code: 'tex', message: (p.address || '') + ': ' + p.message, source: 'tex', address: p.address }); });
  return out;
};

// ------------------------------------------------------------------ freeze, embed, list
I.bootFreeze = function () {
  var M = I.main, embed = I.flag('embed');
  var stage = M.stage = new I.Stage(I.viewport()), p = M.player = new I.Player(stage, embed ? 'embed' : 'freeze'), sc = I.SCENES[I.Q.scene];
  if (!sc) {
    I.err('unknown_scene', 'no scene "' + I.Q.scene + '" (scenes: ' + Object.keys(I.SCENES).join(', ') + ')', { source: 'url' });
    I.htmlEl('div', { cls: 'ct-err', text: 'No scene "' + I.Q.scene + '"' }, stage.box);
    M.frozen = { scene: I.Q.scene, step: 0, step_id: null, t: 1 };
    return;
  }
  var k = I.stepParam(sc, I.Q.step, 1), t = I.Q.t == null || I.Q.t === '' ? 1 : I.clamp(parseFloat(I.Q.t) || 0);
  M.frozen = { scene: sc.id, step: k, step_id: k >= 1 ? sc.steps[k - 1].id : null, t: t };
  p.seek(sc, k, t);
  I.refreshers.push(function () { var f = M.frozen; if (I.SCENES[f.scene]) p.seek(I.SCENES[f.scene], f.step, f.t); });
  if (embed) bootEmbed(p);
};
function bootEmbed(p) {
  var M = I.main, c = M.ctrl = new I.Ctl(p, function () {
    var s = c.state();
    M.frozen = { scene: s.scene, step: s.step, step_id: s.step_id, t: s.t };
  });
  c.cur = { scene: M.frozen.scene, k: M.frozen.step };
  p.ondone = function () { M.frozen.t = 1; };
  var queue = [], ready = false;
  function run(m) {
    var sc = I.SCENES[m.scene];
    if (m.cmd === 'goto' && sc) { var k = I.stepParam(sc, m.step, 1); c.cur = { scene: sc.id, k: k }; p.seek(sc, k, m.t == null ? 1 : I.clamp(+m.t)); M.frozen = { scene: sc.id, step: k, step_id: k ? sc.steps[k - 1].id : null, t: m.t == null ? 1 : +m.t }; }
    else if (m.cmd === 'play' && sc) { var j = I.stepParam(sc, m.step, 1); c.cur = { scene: sc.id, k: j }; p.play(sc, j); M.frozen = { scene: sc.id, step: j, step_id: sc.steps[j - 1].id, t: 0 }; }
    else if (m.cmd === 'next') c.next();
    else if (m.cmd === 'prev') c.prev();
  }
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || e.data.ct !== 1 || typeof e.data.cmd !== 'string') return;
    if (ready) run(e.data); else queue.push(e.data);
  });
  I.on('ready', function () { ready = true; queue.splice(0).forEach(run); });
}
I.bootList = function () {
  var L = I.deckList();
  I.writeJSON('ct-list-json', L);
  I.htmlEl('pre', { cls: 'ct-list', text: JSON.stringify(L, null, 2) }, document.body);
};

// ------------------------------------------------------------------ window.chalktalk
var api = window.chalktalk = {
  version: CT.version, api: CT.api, scene_api: CT.scene_api, mode: null,
  ready: new Promise(function (res) { I.resolveReady = res; }),
  steps: function () {
    var out = [];
    I.presented().forEach(function (id) {
      var sc = I.SCENES[id];
      sc.steps.forEach(function (st, j) {
        var s = I.stepInfo(sc, j);
        out.push({ scene: id, step: j + 1, id: st.id, dur: s.dur, optional: s.optional, cut: s.cut, applied: I.applied(sc, j) });
      });
    });
    return out;
  },
  held: function () { return I.heldStates().map(function (h) { return { scene: h.scene, step: h.k, id: h.id }; }); },
  state: function () {
    var M = I.main;
    if (api.mode === 'main' || api.mode === 'presenter') return M.ctrl ? M.ctrl.state() : null;
    var f = M.frozen || { scene: null, step: 0, step_id: null, t: 1 };
    return { scene: f.scene, step: f.step, step_id: f.step_id, t: f.t, held: null, playing: !!(M.player && M.player.anim), path: I.path };
  },
  next: function () { return api.mode === 'main' ? I.mainNav('next') : null; },
  prev: function () { return api.mode === 'main' ? I.mainNav('prev') : null; },
  first: function () { if (api.mode === 'main') I.mainNav('first'); },
  last: function () { if (api.mode === 'main') I.mainNav('last'); },
  goto: function (scene, step, t) {
    if (api.mode !== 'main' || !I.SCENES[scene]) return false;
    var k = I.stepParam(I.SCENES[scene], step, 1);
    if (t == null) return I.mainNav('goto', scene, k);
    return I.main.ctrl.go(scene, k, I.clamp(+t), true);
  },
  list: function () { return I.deckList(); },
  inspect: function (rect) {
    var M = I.main;
    if (!M.stage) return null;
    var s = api.state() || {};
    return I.inspect(M.stage, M.player, { scene: s.scene, step: s.step, step_id: s.step_id, t: s.t }, rect);
  },
  errors: function () { return I.allErrors(); },
  selftest: function (o) { return new Promise(function (res) { res(I.runSelftest(o || {}, true)); }); },
  checkFrame: function () { var M = I.main; return M.player && M.player.S ? I.checkFrame(M.player) : []; },
  fonts: function () { return I.fontCheck(); },
  stageRect: function () {
    var M = I.main;
    if (!M.stage) return null;
    var r = M.stage.box.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, scale: M.stage.scale };
  },
  stagePoint: function (x, y) {
    var r = api.stageRect();
    return r ? [I.r1((x - r.left) / r.scale), I.r1((y - r.top) / r.scale)] : null;
  },
  content: {
    get: function (address) { return I.raw(address); },
    all: function () { return JSON.parse(JSON.stringify(I.content)); },
    resolve: function (raw, owner) { return I.resolve(String(raw), owner || null).text; },
    apply: function (ops) { return I.applyOps(ops); },
    replace: function (obj) { I.replaceContent(obj); }
  },
  theme: {
    list: function () { return I.themeList(); },
    current: function () { return I.theme; },
    set: function (name) { return I.setTheme(name); }
  },
  on: function (event, fn) { return I.on(String(event).replace(/^ct:/, ''), fn); }
};
})(CT, I, window, document);
/* ---- 80_selftest.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 80_selftest: ?selftest=1[&scene=<id>][&path=short][&fonts=1] builds every applied step of every scene at t = 0, 0.5
   and 1 from scratch, plays each step frame by frame, walks the deck forward and backward, and reports rows
   {scene, step, check, level, message, step_id?, hint?, code?, address?, data_path?, file?, line?, t?, rect?}.
   document.title is "SELFTEST PASS" or "SELFTEST FAIL <n>"; the report is in #ct-selftest-json. The checks are the
   step contract (ARCHITECTURE.md 4.3.5): what makes freeze URLs, back, the overview and the presenter view exact.
   The report's `fonts` says whether the first family of --ct-font and --ct-font-mono is available (a canvas width
   test against generic fallbacks); with fonts=1 a missing family is also a `font` warning row. */

var HINTS = {
  load: 'register the scene with CT.scene({id, steps}) in scenes/<id>.js (id = file name), list data files in data/index.js and lib files in lib/index.js; never add <script> tags to index.html',
  exception: 'fix the error in the build, update or render function named in the message; update(t, S) must work for every t in [0, 1]',
  nan: 'an attribute or text is NaN/undefined: check the data path (CT.data throws on a typo) and the arithmetic',
  determinism: 'make the frame a pure function of (step, t): no Math.random (use CT.rng(seed)), no Date or performance.now, no state kept between calls',
  continuity: 'create every element in the scene\'s build and animate it from its previous value; step k at t = 0 must equal the previous held state',
  handover: 'a scene with from: \'<scene>\' must not change anything visible in its build: create new elements hidden (CT.show(el, 0)) and reveal them in a step',
  live_replay: 'assign absolute values computed from t in update (never +=, never read back what a previous frame wrote); playing a step frame by frame must end where update(1) lands',
  back: 'keep all state on S (S.el.*), not in module variables; rebuilding a held state from scratch must give the same frame',
  copies: 'keep all state on S (S.el.*), not in module or lib variables: the presenter view and the overview build several copies of a scene at once',
  walk: 'check the content order and each scene\'s steps; navigation must visit every held state once, in order',
  content: 'fix the content address (see ?list=1 content_keys) or the placeholder data path ({{path|decimals}} into data/*.js)',
  content_missing: 'add the step to content.js (scenes.<scene>.steps.<step>: caption, notes) or run chalktalk fmt',
  content_orphan: 'remove the content entry, or add the step to the scene code',
  absolute_own_key: 'use a relative key for the scene\'s own labels (S.label(\'readout\')), so the scene can be renamed or copied',
  changes: 'each click should change something in the content area: reveal or move a mark or label in this step',
  css_transition: 'remove CSS transition/animation from stage elements: motion must come from update(t), or live frames differ from freeze frames',
  text_size: 'use the theme text sizes (S.text/S.label size: title body label small); nothing on stage below the floor token --ct-text-floor (footer fields and the slide number: --ct-footer-floor)',
  font: 'install the font, or name an installed family first in --ct-font / --ct-font-mono (chalktalk theme set); until then the text uses the fallback named here, so line breaks and widths differ',
  text_fit: 'shorten the string or give the label a width (S.label(key, x, y, {w})) so it stays clear of other text',
  off_stage: 'move the text inside the stage, or give the label a width so it wraps',
  tex: 'fix the TeX source in the _tex slot (KaTeX syntax); \\htmlData{ct-part=name}{...} marks animatable parts',
  untraced_number: 'numbers on stage come from data: show them through a content placeholder, or set data: \'<data path>\' on the element (S.add(..., {data})), or mark tick labels with role tick_label'
};
/* load rows carry the code of what failed; these codes get their own hint instead of the registration hint */
var LOAD_HINTS = {
  theme_missing: 'add the theme with chalktalk theme new NAME --from PRESET, or set meta.theme (or ?theme=) to a theme listed in themes/index.js (chalktalk theme list)',
  vendor_missing: 'run chalktalk upgrade: it re-copies _chalktalk/ with d3 and KaTeX for this deck\'s math mode',
  data_duplicate_key: 'two data files write the same top-level key or figure: rename one in its exporter and re-run it',
  data_not_registered: 'a data file must push one block named like the file: re-run its exporter (chalktalk data build); never edit data/*.js',
  bad_math: 'meta.math must be katex, mathml or none',
  bad_token: 'fix the theme token named in the message (chalktalk theme check NAME)',
  bad_from: 'from: must name a registered scene id',
  file_missing: 'create the file (chalktalk scene add ID for a scene) or take it out of its manifest'
};
var NUMRE = /-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi, UIDRE = /\bctu[0-9a-z]+-/g;
function zeroSize(e) {
  if (!/^(line|path|circle|ellipse|rect|polyline|polygon)$/.test(e.tagName)) return false;
  try { var b = e.getBBox(); return b.width === 0 && b.height === 0; } catch (x) { return false; }
}
function normStyle(v) {
  return v.split(';').map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^opacity:\s*1$/.test(x) && !/^visibility:\s*visible$/.test(x); }).sort().join(';');
}
function ser(e, out) {
  if (e.nodeType === 3) { var v = e.nodeValue.replace(/\s+/g, ' ').trim(); if (v) out.push(v); return; }
  if (e.nodeType !== 1) return;
  var s = e.style;
  if (s && (s.visibility === 'hidden' || s.display === 'none' || s.opacity === '0')) return;
  if (zeroSize(e)) return;
  var a = [];
  for (var i = 0; i < e.attributes.length; i++) { var at = e.attributes[i]; if (at.name === 'id' || at.name === 'data-ct-scene') continue; a.push(at.name + '=' + (at.name === 'style' ? normStyle(at.value) : at.value).replace(UIDRE, 'ctu~-')); }
  a.sort();
  var at0 = out.length;
  out.push('<' + e.tagName + ' ' + a.join(' ') + '>');
  if (e.tagName === 'CANVAS') { try { out.push('#canvas:' + e.toDataURL().length + ':' + hashStr(e.toDataURL())); } catch (x) { /* tainted */ } }
  for (var c = e.firstChild; c; c = c.nextSibling) ser(c, out);
  if (e.tagName === 'g' && out.length === at0 + 1) out.pop();
  else out.push('</>');
}
function hashStr(s) { var h = 0; for (var i = 0; i < s.length; i += 7) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
/** What is visible: the scene layers and the engine chrome (title, subtitle, captions, footer fields, number); numbers
    kept apart for a tolerant compare. */
function snap(p) {
  var parts = [], nums = [], ch = [], st = p.stage;
  if (p.S) ser(p.S.root, parts);
  var tpl = parts.join('').replace(NUMRE, function (m) { nums.push(parseFloat(m)); return '#'; });
  [st.title, st.subtitle].concat(st.caps, st.footer, [st.number]).forEach(function (e) {
    var a = e.style.visibility === 'hidden' ? 0 : parseFloat(e.style.opacity || '1');
    if (a > 0.004 && e.textContent) ch.push((e.getAttribute('data-ct-slot') || 'number') + '=' + e.textContent + '@' + a.toFixed(2));
  });
  return { tpl: tpl, nums: nums, ch: ch.sort().join(' | ') };
}
function diff(a, b, tol, contentOnly) {
  if (!a || !b) return 'missing frame';
  if (!contentOnly && a.ch !== b.ch) return 'title/caption differ: [' + a.ch + '] vs [' + b.ch + ']';
  if (a.tpl !== b.tpl) {
    var i = 0;
    while (i < a.tpl.length && a.tpl[i] === b.tpl[i]) i++;
    return 'DOM differs near …' + a.tpl.slice(Math.max(0, i - 80), i + 40) + '… vs …' + b.tpl.slice(Math.max(0, i - 80), i + 40) + '…';
  }
  for (var j = 0; j < a.nums.length; j++) {
    if (Math.abs(a.nums[j] - b.nums[j]) > tol) {
      var pos = 0, cnt = -1;
      while (cnt < j && pos < a.tpl.length) { if (a.tpl[pos] === '#') cnt++; pos++; }
      return 'value ' + a.nums[j] + ' vs ' + b.nums[j] + ' near …' + a.tpl.slice(Math.max(0, pos - 90), pos + 10) + '…';
    }
  }
  return null;
}
function badValues(root) {
  var out = [];
  [].forEach.call(root.querySelectorAll('*'), function (e) {
    if (out.length > 4) return;
    for (var j = 0; j < e.attributes.length; j++) {
      var at = e.attributes[j];
      if (/(^|[^A-Za-z])(NaN|undefined|Infinity)([^A-Za-z]|$)/.test(at.value)) { out.push('<' + e.tagName + ' ' + at.name + '="' + at.value.slice(0, 60) + '">'); return; }
    }
    for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /(^|\W)(NaN|undefined|Infinity)(\W|$)/.test(n.nodeValue)) { out.push('text "' + n.nodeValue.slice(0, 40) + '"'); return; }
  });
  return out;
}
function textItems(stage) {
  var items = [], sr = stage.box.getBoundingClientRect(), s = stage.scale || 1;
  [].forEach.call(stage.box.querySelectorAll('[data-ct-slot],[data-ct-role=tick_label],[data-ct-role=number]'), function (e) {
    if (!e.textContent.trim() || I.effOp(e) < 0.05) return;
    var r = e.getBoundingClientRect(), fs = parseFloat(getComputedStyle(e).fontSize);
    if (r.width <= 0 || r.height <= 0) return;
    items.push({ e: e, key: e.getAttribute('data-ct-slot'), px: fs, x0: (r.left - sr.left) / s, y0: (r.top - sr.top) / s,
      x1: (r.right - sr.left) / s, y1: (r.bottom - sr.top) / s });
  });
  return items;
}
/** Readability rows of the frame a player shows: text_size, off_stage, text_fit, untraced_number (warnings). Footer
    fields and the slide number are held to --ct-footer-floor, all other text to --ct-text-floor. */
I.checkFrame = function (p, sc, k) {
  var rows = [], items = textItems(p.stage), floor = I.tokenNum('--ct-text-floor', 24), small = [];
  var ffloor = I.tokenNum('--ct-footer-floor', floor);
  sc = sc || p.sc; k = k == null ? p.k : k;
  function row(check, message, extra) {
    var r = { scene: sc ? sc.id : null, step: k, check: check, level: 'warning', message: message,
      step_id: sc && k >= 1 && sc.steps[k - 1] ? sc.steps[k - 1].id : null, hint: HINTS[check] };
    for (var x in (extra || {})) r[x] = extra[x];
    rows.push(r);
  }
  items.forEach(function (it) {
    if (it.e.closest && it.e.closest('.ct-tex')) return;               // KaTeX sizes sub/superscripts on purpose
    var f = it.e.closest && it.e.closest('.ct-footer, .ct-number') ? ffloor : floor;
    if (it.px < f - 0.5) small.push('"' + it.e.textContent.slice(0, 30) + '" is ' + it.px.toFixed(1) + ' px (< ' + f + ')');
  });
  if (small.length) row('text_size', small.slice(0, 3).join('; '));
  var out = [], over = [];
  items.forEach(function (it) {
    if (it.x0 < -2 || it.y0 < -2 || it.x1 > I.W + 2 || it.y1 > I.H + 2) out.push(it);
  });
  for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) {
    var A = items[i], B = items[j];
    if (A.e.contains(B.e) || B.e.contains(A.e)) continue;
    var ix = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), iy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
    if (ix > 2 && iy > 2 && ix * iy > 0.1 * Math.min((A.x1 - A.x0) * (A.y1 - A.y0), (B.x1 - B.x0) * (B.y1 - B.y0))) over.push([A, B]);
  }
  out.slice(0, 3).forEach(function (it) {
    row('off_stage', '"' + it.e.textContent.slice(0, 40) + '" leaves the stage', { address: it.key || undefined, rect: [I.r1(it.x0), I.r1(it.y0), I.r1(it.x1 - it.x0), I.r1(it.y1 - it.y0)], t: 1 });
  });
  over.slice(0, 3).forEach(function (o) {
    var it = o[0];
    row('text_fit', '"' + it.e.textContent.slice(0, 30) + '" overlaps "' + o[1].e.textContent.slice(0, 30) + '"',
      { address: it.key || o[1].key || undefined, rect: [I.r1(it.x0), I.r1(it.y0), I.r1(it.x1 - it.x0), I.r1(it.y1 - it.y0)], t: 1 });
  });
  // numbers drawn by scene code without saying where they come from
  if (p.S) {
    var bad = [];
    (function walk(e) {
      if (e.nodeType !== 1 || bad.length > 3) return;
      if (e.style && (e.style.visibility === 'hidden' || e.style.display === 'none' || e.style.opacity === '0')) return;
      if (e.hasAttribute('data-ct-slot') || e.hasAttribute('data-ct-data') || e.getAttribute('data-ct-role') === 'tick_label') return;
      for (var n = e.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && /\d/.test(n.nodeValue) && /(\d\.\d|\d{2,}|\d\s*[%‰σ])/.test(n.nodeValue) && I.effOp(e) > 0.05) { bad.push(n.nodeValue.trim().slice(0, 30)); break; }
        else if (n.nodeType === 1) walk(n);
      }
    })(p.S.root);
    if (bad.length) row('untraced_number', 'numbers on stage without a data source: "' + bad.join('", "') + '"');
  }
  return rows;
};
function cssMotion(root) {
  var bad = [], n = 0;
  [].forEach.call(root.querySelectorAll('*'), function (e) {
    if (bad.length > 2 || ++n > 4000) return;
    var cs = getComputedStyle(e), d = (cs.transitionDuration || '0s').split(',').some(function (x) { return parseFloat(x) > 0; });
    if (d || (cs.animationName && cs.animationName !== 'none')) bad.push('<' + e.tagName.toLowerCase() + (e.getAttribute('class') ? ' class="' + e.getAttribute('class') + '"' : '') + '> ' + (d ? 'transition ' + cs.transitionProperty + ' ' + cs.transitionDuration : 'animation ' + cs.animationName));
  });
  return bad;
}
function firstLine(s) { var l = String(s || '').split('\n').filter(function (x) { return /\.js/.test(x); })[0] || ''; return l.replace(/^\s*at\s*/, '').replace(/^.*\/(scenes|lib)\//, '$1/'); }

function testScene(sc, stage, row, held, path) {
  var n = sc.steps.length, p = new I.Player(stage, 'test', path), first = {}, per = {}, k, TA = Date.now(), A = [];
  for (k = 1; k <= n; k++) if (I.applied(sc, k - 1, path)) A.push(k);
  row(sc, 0, 'load', 'ok', 'registered (' + sc.file + ')');
  per[0] = { exc: [], nan: [] };
  A.forEach(function (kk) { per[kk] = { exc: [], nan: [] }; });
  var frames = [[0, 1]];
  A.forEach(function (kk) { frames.push([kk, 0], [kk, 0.5], [kk, 1]); });
  var reported = {}, nContent = 0;
  function contentCheck(kk, all) {
    [].forEach.call(stage.box.querySelectorAll('[data-ct-slot]'), function (e) {
      var key = e.getAttribute('data-ct-slot');
      if (reported[key] || (!all && I.effOp(e) < 0.01)) return;
      I.resolveKey(key).probs.forEach(function (pr) {
        reported[key] = 1; nContent++;
        row(sc, kk, 'content', 'error', pr.message, pr.data_path ? { address: key, data_path: pr.data_path } : { address: key });
      });
    });
  }
  frames.forEach(function (f) {
    var e0 = p.errors.length;
    p.seek(sc, f[0], f[1]);
    first[f[0] + '@' + f[1]] = snap(p);
    p.errors.slice(e0).forEach(function (e) {
      per[f[0]].exc.push('t=' + f[1] + ' ' + (e.src !== sc.id ? '(in ' + e.src + ', replayed) ' : '') + e.phase + ' step ' + e.step + ': ' + e.message + ' ' + firstLine(e.stack));
    });
    badValues(stage.box).forEach(function (b) { per[f[0]].nan.push('t=' + f[1] + ': ' + b); });
    if (f[1] === 1) {
      contentCheck(f[0], false);
      if (f[0] > 0) I.checkFrame(p, sc, f[0]).forEach(function (r) { row(sc, f[0], r.check, r.level, r.message, r); });
    }
  });
  p.seek(sc, 0, 1); contentCheck(0, true);
  held[sc.id] = {};
  [0].concat(A).forEach(function (kk) {
    held[sc.id][kk] = first[kk + '@1'];
    row(sc, kk, 'exception', per[kk].exc.length ? 'error' : 'ok', per[kk].exc.slice(0, 3).join(' | '));
    row(sc, kk, 'nan', per[kk].nan.length ? 'error' : 'ok', per[kk].nan.slice(0, 3).join(' | '));
  });
  if (!nContent) row(sc, 0, 'content', 'ok', 'every shown slot resolves');
  // the hand-over from the scene this one continues
  var pres = I.presented(path), si = pres.indexOf(sc.id), prev = si > 0 ? I.SCENES[pres[si - 1]] : null;
  if (sc.from && prev && prev.id === sc.from) {
    var pk = 0;
    prev.steps.forEach(function (st, j) { if (I.applied(prev, j, path)) pk = j + 1; });
    p.seek(prev, pk, 1);
    var dh = diff(snap(p), first['0@1'], 0.02, true);
    row(sc, 0, 'continuity', dh ? 'error' : 'ok', dh ? 'hand-over: the built state differs from the held end of ' + prev.id + ': ' + dh : 'hand-over from ' + prev.id + ' is exact', dh ? { hint: HINTS.handover } : null);
  } else if (sc.from && si >= 0) {
    row(sc, 0, 'continuity', 'warning', 'from: "' + sc.from + '" but the previous scene on this path is ' + (prev ? '"' + prev.id + '"' : 'none') + ': the hand-over is a visible cut',
      { hint: 'keep linked scenes together in content order (chalktalk moves them as a block), or remove from:' });
  } else row(sc, 0, 'continuity', 'ok', 'no hand-over (cut from the previous scene)');
  A.forEach(function (kk) {
    var pk2 = I.prevApplied(sc, kk, path);
    var dc = diff(first[kk + '@0'], first[pk2 + '@1'], 0.02);
    row(sc, kk, 'continuity', dc ? 'error' : 'ok', dc ? 'step ' + kk + ' at t = 0 differs from held ' + pk2 + ': ' + dc : '');
    var same = !diff(first[kk + '@1'], first[pk2 + '@1'], 0.02, true), closing = same && pk2 === 0 && I.layoutOf(sc) === 'closing';
    row(sc, kk, 'changes', same && !closing ? 'warning' : 'ok', same && !closing ? 'this click changes nothing in the content area (held ' + kk + ' = held ' + pk2 + ')' :
      closing ? 'a closing layout with nothing to reveal (the theme draws it)' : '');
  });
  // live playback, frame by frame from the built state
  p.seek(sc, 0, 1);
  A.forEach(function (kk) {
    var e1 = p.errors.length;
    p.play(sc, kk);
    [0.1, 0.3, 0.5, 0.7, 0.9].forEach(function (t) { p.apply(kk, t); });
    p.finish();
    var dl = diff(snap(p), first[kk + '@1'], 0.02), le = p.errors.slice(e1).map(function (e) { return e.message; });
    row(sc, kk, 'live_replay', dl || le.length ? 'error' : 'ok', dl ? 'playing step ' + kk + ' frame by frame ends in a different state than the replay: ' + dl : le.join(' | '));
  });
  // back: every held state rebuilt after being further on
  [0].concat(A).reverse().forEach(function (kk) {
    p.seek(sc, kk, 1);
    var db = diff(snap(p), first[kk + '@1'], 0.02);
    row(sc, kk, 'back', db ? 'error' : 'ok', db ? 'going back to ' + (kk ? 'held ' + kk : 'the built state') + ' gives a different frame: ' + db : '');
  });
  // copies: a second copy built to the end must not change the first (presenter view, overview)
  var last = A.length ? A[A.length - 1] : 0;
  p.seek(sc, 0, 1);
  var p2 = new I.Player(stage, 'test', path);
  p2.seek(sc, last, 1);
  A.forEach(function (kk) { p.apply(kk, 1, kk !== last); });
  var dcp = diff(snap(p), first[last + '@1'], 0.02, true);
  row(sc, last, 'copies', dcp ? 'error' : 'ok', dcp ? 'a second copy of the scene changed this one: ' + dcp : '');
  p2.destroy();
  // CSS motion on the stage (live frames would differ from freeze frames)
  p.seek(sc, last, 1);
  var cm = cssMotion(stage.box);
  row(sc, last, 'css_transition', cm.length ? 'error' : 'ok', cm.slice(0, 3).join(' | '));
  // determinism: every frame again, later (clocks move), compared exactly
  while (Date.now() - TA < 60) { /* let a clock-driven bug show */ }
  var dd = {};
  frames.forEach(function (f) {
    p.seek(sc, f[0], f[1]);
    var d = diff(snap(p), first[f[0] + '@' + f[1]], 0);
    if (d && !dd[f[0]]) dd[f[0]] = 't=' + f[1] + ': ' + d;
  });
  [0].concat(A).forEach(function (kk) { row(sc, kk, 'determinism', dd[kk] ? 'error' : 'ok', dd[kk] ? 'the same frame renders differently on a second build: ' + dd[kk] : ''); });
  // words in code and content
  var cs = I.content.scenes[sc.id];
  if (!cs) row(sc, 0, 'content_missing', 'warning', 'content.js has no scenes.' + sc.id + ' (title, notes, steps)');
  else {
    var ids = sc.steps.map(function (s) { return s.id; });
    ids.forEach(function (id, j) { if (!(cs.steps || {})[id]) row(sc, j + 1, 'content_missing', 'warning', 'step "' + id + '" has no entry in content.js scenes.' + sc.id + '.steps'); });
    Object.keys(cs.steps || {}).forEach(function (id) { if (ids.indexOf(id) < 0) row(sc, null, 'content_orphan', 'warning', 'content step "' + id + '" has no step in the scene code'); });
  }
  p.destroy();
}
function walk(stage, row, held, fwd, back, path) {
  var p = new I.Player(stage, 'test', path), c = new I.Ctl(p), exp = I.heldStates(path).map(function (h) { return h.scene + '/' + h.k; }), i;
  function here() { return c.cur ? c.cur.scene + '/' + c.cur.k : '?'; }
  if (!exp.length) { row(null, null, 'walk', 'error', 'the path has no held states (check content order and the scene files)'); return; }
  var extra = [];
  c.held(0); fwd.push(here());
  for (i = 0; i < 2000; i++) {
    var r = c.next();
    if (r === 'end') break;
    if (p.anim && c.next() !== 'finish') extra.push('a click during ' + here() + ' did not finish the step');
    fwd.push(here());
  }
  back.push(here());
  var bdiff = [];
  for (i = 0; i < 2000; i++) {
    if (c.prev() === 'start') break;
    back.push(here());
    var cur = c.cur, ref = held[cur.scene] && held[cur.scene][cur.k], d = ref && diff(snap(p), ref, 0.02);
    if (d) bdiff.push([cur, d]);
  }
  var rb = back.slice().reverse();
  exp.forEach(function (s, j) {
    var sc = I.SCENES[s.split('/')[0]], k = +s.split('/')[1], ok = fwd[j] === s && rb[j] === s;
    row(sc, k, 'walk', ok ? 'ok' : 'error', ok ? '' : 'forward walk ' + JSON.stringify(fwd) + ', backward ' + JSON.stringify(back));
  });
  if (fwd.length !== exp.length) row(null, null, 'walk', 'error', 'forward walk visited ' + fwd.length + ' held states, expected ' + exp.length);
  extra.forEach(function (m) { row(null, null, 'walk', 'error', m); });
  bdiff.slice(0, 3).forEach(function (b) { row(I.SCENES[b[0].scene], b[0].k, 'back', 'error', 'back from the next state lands on a different frame: ' + b[1]); });
  p.destroy();
}

// ------------------------------------------------------------------ font check (canvas widths, not document.fonts.check)
var GENERIC = { serif: 1, 'sans-serif': 1, monospace: 1, cursive: 1, fantasy: 1, 'system-ui': 1, 'ui-serif': 1, 'ui-sans-serif': 1,
  'ui-monospace': 1, 'ui-rounded': 1, math: 1, emoji: 1, fangsong: 1, '-apple-system': 1, blinkmacsystemfont: 1 };
var FONT_PROBE = 'mmmmmmmmmmlli1WQ@#&%0123456789 The quick brown fox';
function families(stack) {
  return String(stack || '').split(',').map(function (f) { return f.trim().replace(/^["']|["']$/g, ''); }).filter(Boolean);
}
/** [{token, family, available, uses}] for the first family of --ct-font and --ct-font-mono. A family is missing when the
    width of a fixed string in "<family>", monospace equals monospace and in "<family>", serif equals serif (Firefox's
    document.fonts.check says true for families that do not exist). Generic families and declared @font-face families
    count as available. */
I.fontCheck = function () {
  var cv = document.createElement('canvas').getContext('2d'), declared = {};
  try { document.fonts.forEach(function (f) { declared[String(f.family).replace(/^["']|["']$/g, '').toLowerCase()] = 1; }); } catch (e) { /* no FontFaceSet */ }
  function w(stack) { cv.font = '40px ' + stack; return cv.measureText(FONT_PROBE).width; }
  function has(f) {
    var low = f.toLowerCase();
    if (GENERIC[low] || declared[low]) return true;
    var q = '"' + f.replace(/"/g, '') + '"';
    return !(w(q + ', monospace') === w('monospace') && w(q + ', serif') === w('serif'));
  }
  var out = [];
  ['--ct-font', '--ct-font-mono'].forEach(function (tok) {
    var fams = families(CT.token(tok));
    if (!fams.length) return;
    var ok = has(fams[0]), uses = ok ? fams[0] : fams.slice(1).filter(has)[0] || 'the browser default';
    out.push({ token: tok, family: fams[0], available: ok, uses: uses });
  });
  return out;
};

/** Run the selftest off screen. o: {scene, path, fonts}. Returns the report; writes the page unless quiet. */
I.runSelftest = function (o, quiet) {
  o = o || {};
  var T0 = performance.now(), only = o.scene || null, path = o.path === 'short' || o.path === 'full' ? o.path : I.path;
  var rows = [], nE = 0, nW = 0;
  function row(sc, k, check, level, message, extra) {
    var r = { scene: sc ? sc.id : null, step: k, check: check, level: level, message: message || 'ok' };
    if (level !== 'ok') {
      r.step_id = sc && sc.steps && k > 0 && sc.steps[k - 1] ? sc.steps[k - 1].id : null;
      r.hint = (extra && extra.hint) || HINTS[check] || null;
      if (level === 'error') nE++; else nW++;
    }
    for (var x in (extra || {})) {
      if (x === 'hint' || x === 'scene' || x === 'step' || x === 'check' || x === 'level' || x === 'message' || x === 'step_id' || extra[x] === undefined) continue;
      r[x] = extra[x];
    }
    rows.push(r);
  }
  var host = I.htmlEl('div', { cls: 'ct-offscreen', style: { width: I.W + 'px', height: I.H + 'px' } }, document.body), stage = new I.Stage(host);
  var held = {}, ids = [];
  I.presented(path).concat(Object.keys(I.SCENES)).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
  if (only) ids = ids.filter(function (id) { return id === only; });
  if (only && !I.SCENES[only]) row({ id: only, steps: [] }, 0, 'load', 'error', 'no scene "' + only + '" is registered', { code: 'unknown_scene' });
  I.errs.forEach(function (e) {
    if (only && e.scene && e.scene !== only) return;
    var lvl = e.level === 'warning' || e.code === 'content_missing' ? 'warning' : 'error';
    var check = e.code === 'content_missing' ? 'content_missing' : e.code === 'exception' ? 'exception' : 'load';
    row(e.scene ? { id: e.scene, steps: (I.SCENES[e.scene] || { steps: [] }).steps } : null, e.step == null ? 0 : e.step, check, lvl, e.message,
      { code: e.code, file: e.file || undefined, line: e.line || undefined, hint: LOAD_HINTS[e.code] });
  });
  var prevTex = I.texProblems.length;
  ids.forEach(function (id) { testScene(I.SCENES[id], stage, row, held, path); });
  var fwd = [], back = [];
  if (!only) walk(stage, row, held, fwd, back, path);
  var texSeen = {};
  I.texProblems.forEach(function (tp) {
    if (texSeen[tp.address + tp.message]) return;
    texSeen[tp.address + tp.message] = 1;
    var sid = tp.address ? tp.address.split('/')[0] : null;
    if (only && sid !== only) return;
    row(I.SCENES[sid] || null, null, 'tex', 'error', tp.message, { address: tp.address });
  });
  if (prevTex === 0 && !I.texProblems.length && I.texUsed) row(null, null, 'tex', 'ok', 'every _tex slot parses (' + I.math + ')');
  var fonts = I.fontCheck();
  if (o.fonts) {
    fonts.forEach(function (f) {
      if (f.available) row(null, null, 'font', 'ok', 'font ' + f.family + ' (' + f.token + ') is available');
      else row(null, null, 'font', 'warning', 'font ' + f.family + ' is not available; text uses ' + f.uses, { token: f.token });
    });
  }
  Object.keys(I.absKeyWarnings || {}).forEach(function (k) {
    var w = I.absKeyWarnings[k];
    if (only && w.scene !== only) return;
    row(I.SCENES[w.scene], null, 'absolute_own_key', 'warning', 'scene code uses the absolute address "' + w.key + '" for its own label', { address: w.key });
  });
  stage.destroy();
  host.parentNode.removeChild(host);
  var rep = { version: 2, pass: nE === 0, errors: nE, warnings: nW, held_states: I.heldStates(path).length,
    duration_ms: Math.round(performance.now() - T0), scene: only, path: path, theme: I.theme, math: I.math, fonts: fonts,
    engine: { version: CT.version, api: CT.api, scene_api: CT.scene_api }, forward: fwd, backward: back, results: rows };
  if (!quiet) writeReport(rep);
  return rep;
};
function writeReport(rep) {
  document.title = rep.pass ? 'SELFTEST PASS' : 'SELFTEST FAIL ' + rep.errors;
  var bad = rep.results.filter(function (r) { return r.level !== 'ok'; }), E = I.esc;
  var h = '<h1 class="' + (rep.pass ? 'ct-pass' : 'ct-fail') + '">' + E(document.title) + '</h1><p>' + rep.errors + ' errors, ' + rep.warnings + ' warnings, ' +
    rep.results.length + ' checks, ' + rep.held_states + ' held states (' + E(rep.path) + ' path), ' + rep.duration_ms + ' ms' + (rep.scene ? ', scene ' + E(rep.scene) : '') +
    '. Order: ' + E(I.presented(rep.path).join(' → ')) + '</p><table><tr><th>scene</th><th>step</th><th>check</th><th>level</th><th>message / hint</th></tr>';
  bad.concat(rep.results.filter(function (r) { return r.level === 'ok'; })).forEach(function (r) {
    h += '<tr class="ct-' + r.level + '"><td>' + E(r.scene) + '</td><td>' + E(r.step == null ? '' : r.step) + (r.step_id ? ' ' + E(r.step_id) : '') + '</td><td>' + E(r.check) +
      '</td><td>' + E(r.level) + '</td><td>' + E(r.message) + (r.file ? ' <code>' + E(r.file) + (r.line ? ':' + E(r.line) : '') + '</code>' : '') + (r.hint ? '<br><i>' + E(r.hint) + '</i>' : '') + '</td></tr>';
  });
  I.htmlEl('div', { cls: 'ct-st' }, document.body).innerHTML = h + '</table>';
  I.writeJSON('ct-selftest-json', rep);
}
})(CT, I, window, document);
/* ---- 90_boot.js ---- */
(function (CT, I, window, document) {
'use strict';
/* 90_boot: theme selection and switching, mode dispatch and readiness. Boot: load themes, data, lib and scene files
   (35_loader); apply the theme (?theme= overrides content meta.theme); boot the mode; wait for document.fonts.ready
   (and KaTeX's fonts); re-render the frame with real font metrics; then set html[data-ready="1"], fire ct:ready and
   resolve window.chalktalk.ready. Modes: main, freeze, embed, presenter, selftest, list, print. */

function readTokens() {
  var e = CT.token('--ct-ease');
  try { I.easeDefault = CT.ease(e || 'inOut'); }
  catch (x) { I.err('bad_token', 'theme token --ct-ease: ' + x.message, { source: 'theme' }); I.easeDefault = CT.ease('inOut'); }
}
I.applyTheme = function () {
  var themes = I.themeList(), want = I.Q.theme || I.content.meta.theme || themes[0] || 'paper';
  if (themes.length && themes.indexOf(want) < 0) {
    I.err('theme_missing', 'theme "' + want + '" is not listed in themes/index.js (themes: ' + themes.join(', ') + ')', { source: 'load' });
    want = themes[0];
  }
  I.theme = want;
  document.documentElement.setAttribute('data-theme', want);
  readTokens();
};
/** Switch the active theme at runtime and re-render every view. */
I.setTheme = function (name) {
  return new Promise(function (resolve, reject) {
    if (I.themeList().indexOf(name) < 0) { reject(new Error('theme_missing: no theme "' + name + '" in themes/index.js')); return; }
    I.theme = name;
    document.documentElement.setAttribute('data-theme', name);
    readTokens();
    requestAnimationFrame(function () {
      I.onContentBase();
      I.emit('theme', { name: name });
      resolve();
    });
  });
};
I.onContentBase = I.onContent;
I.onContent = function (addresses) {
  var want = I.Q.theme || I.content.meta.theme;
  if (want && want !== I.theme && I.themeList().indexOf(want) >= 0) {
    I.theme = want;
    document.documentElement.setAttribute('data-theme', want);
    readTokens();
    I.emit('theme', { name: want });
  }
  I.onContentBase(addresses);
};

/** Typeset every _tex slot once off screen, so KaTeX's fonts are requested before the first measured render. */
function warmTex() {
  if (I.math !== 'katex') return;
  var box = null;
  I.addresses().forEach(function (a) {
    if (!/_tex$/.test(a)) return;
    box = box || I.htmlEl('div', { cls: 'ct-offscreen ct-warm', 'aria-hidden': 'true' }, document.body);
    I.tex(I.htmlEl('div', { cls: 'ct-label' }, box), I.raw(a), {});
  });
  if (box) setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 0);
  I.texProblems = [];                  // reported again, with addresses, when the slots render
}
function rerender(mode) {
  var M = I.main;
  if ((mode === 'main' || mode === 'presenter') && M.player && !M.player.anim && M.ctrl && M.ctrl.cur) {
    var c = M.ctrl.cur;
    M.player.seek(I.SCENES[c.scene], c.k, M.player.t);
  } else if ((mode === 'freeze' || mode === 'embed') && M.frozen && I.SCENES[M.frozen.scene]) {
    M.player.seek(I.SCENES[M.frozen.scene], M.frozen.step, M.frozen.t);
  }
}
function ready(mode) {
  document.documentElement.setAttribute('data-ready', '1');
  if (mode === 'freeze' && I.flag('inspect')) {
    var M = I.main;
    I.writeJSON('ct-inspect-json', I.inspect(M.stage, M.player, M.frozen || {}));
  }
  I.emit('ready', { mode: mode });
  if (I.resolveReady) I.resolveReady();
}
function boot() {
  var mode = I.flag('selftest') ? 'selftest' : I.flag('list') ? 'list' : I.flag('presenter') ? 'presenter' : I.flag('print') ? 'print'
    : I.Q.scene ? (I.flag('embed') ? 'embed' : 'freeze') : 'main';
  window.chalktalk.mode = mode;
  document.documentElement.setAttribute('data-ct-mode', mode);
  if (mode === 'selftest') document.title = 'SELFTEST running';
  if (mode === 'embed') document.documentElement.classList.add('ct-embed');
  I.loadAll().then(function () {
    I.applyTheme();
    if (mode !== 'selftest' && mode !== 'presenter') document.title = I.str('meta/title') || 'chalktalk';
    if (mode === 'selftest' || mode === 'print') { warmTex(); return I.fontsReady(); }
    dispatch(mode);
    return I.fontsReady().then(function () { rerender(mode); return I.fontsReady(); });
  }).then(function () {
    if (mode === 'selftest' || mode === 'print') dispatch(mode);
    ready(mode);
  }).catch(function (e) {
    I.err('exception', 'boot: ' + ((e && e.message) || e), { source: 'engine' });
    I.htmlEl('pre', { cls: 'ct-err', text: 'chalktalk failed to start: ' + ((e && e.message) || e) + '\nOpen index.html?selftest=1 for details.' }, document.body);
    if (mode === 'selftest') {
      document.title = 'SELFTEST FAIL 1';
      I.writeJSON('ct-selftest-json', { version: 2, pass: false, errors: 1, warnings: 0, held_states: 0, duration_ms: 0, scene: I.Q.scene || null,
        path: I.path, forward: [], backward: [], results: [{ scene: null, step: null, check: 'exception', level: 'error', message: 'boot: ' + ((e && e.message) || e), step_id: null, hint: null }] });
    }
    ready(mode);
  });
}
function dispatch(mode) {
  try {
    if (mode === 'selftest') I.runSelftest({ scene: I.Q.scene || null, path: I.path, fonts: I.flag('fonts') });
    else if (mode === 'list') I.bootList();
    else if (mode === 'presenter') I.bootPresenter();
    else if (mode === 'print') I.bootPrint();
    else if (mode === 'freeze' || mode === 'embed') I.bootFreeze();
    else I.bootMain();
  } catch (e) {
    I.err('exception', 'boot (' + mode + '): ' + e.message, { source: 'engine' });
    if (window.console) console.error('[chalktalk] boot:', e);
    I.htmlEl('pre', { cls: 'ct-err', text: 'chalktalk failed to start: ' + e.message + '\nOpen index.html?selftest=1 for details.' }, document.body);
    if (mode === 'selftest') {
      document.title = 'SELFTEST FAIL 1';
      I.writeJSON('ct-selftest-json', { version: 2, pass: false, errors: 1, warnings: 0, held_states: 0, duration_ms: 0, scene: I.Q.scene || null, path: I.path,
        forward: [], backward: [], results: [{ scene: null, step: null, check: 'exception', level: 'error', message: e.message, step_id: null, hint: null }] });
    }
  }
}
// boot at DOMContentLoaded (scripts listed in index.html have run; the engine is the last of them)
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})(CT, I, window, document);
})(window, document);
