/* Мови сайту: українська — основна, /en /cs /pl — переклади.
   Словник (window.I18N) підвантажує сервер для /en /cs /pl; тут — адреси, перемикач і переклад тексту сторінки. */
(function () {
  var LS = ['uk', 'en', 'cs', 'pl', 'fr'];
  var m = location.pathname.match(/^\/(en|cs|pl|fr)(?=\/|$)/);
  var L = m ? m[1] : 'uk', LP = m ? '/' + L : '';
  window.LANG = L; window.LP = LP;
  window.PATH = function () { return location.pathname.replace(/^\/(en|cs|pl|fr)(?=\/|$)/, '') || '/'; };
  var stored = null; try { stored = localStorage.getItem('lang'); } catch (e) {}
  function detect() {
    var ls = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < ls.length; i++) {
      var c = String(ls[i]).toLowerCase().slice(0, 2);
      if (c === 'uk' || c === 'ru' || c === 'be') return 'uk';
      if (c === 'cs' || c === 'sk') return 'cs';
      if (c === 'pl') return 'pl';
      if (c === 'fr') return 'fr';
      if (c === 'en' || c === 'de' || c === 'es' || c === 'it' || c === 'pt' || c === 'nl') return 'en';
    }
    return 'uk';
  }
  var bot = /bot|crawl|spider|slurp|google|bing|yandex|duckduck|baidu|facebookexternalhit|telegram|whatsapp|discord|lighthouse|headless/i.test(navigator.userAgent);
  window.langUrl = function (l) { return (l === 'uk' ? '' : '/' + l) + (PATH() === '/' && l !== 'uk' ? '' : PATH()) + location.search + location.hash; };
  // перший візит без префікса: мова браузера; далі — збережений вибір
  if (!m && !bot && !/^\/(api|site|dl|zp|t)\//.test(location.pathname)) {
    var want = stored && LS.indexOf(stored) >= 0 ? stored : detect();
    if (want !== 'uk') { location.replace(langUrl(want)); return; }
  }
  window.setLang = function (l) { try { localStorage.setItem('lang', l); } catch (e) {} location.href = langUrl(l); };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.lsl a[data-l]'); if (!a) return;
    e.preventDefault(); e.stopPropagation(); setLang(a.getAttribute('data-l'));
  }, true);
  document.addEventListener('DOMContentLoaded', function () {
    var c = document.getElementById('lcur'); if (c) c.textContent = L === 'uk' ? 'UA' : L.toUpperCase();
    [].forEach.call(document.querySelectorAll('.lsl a[data-l]'), function (a) {
      var l = a.getAttribute('data-l'); a.href = (l === 'uk' ? '' : '/' + l) + (PATH() === '/' ? (l === 'uk' ? '/' : '') : PATH());
      if (l === L) a.setAttribute('aria-current', 'true');
    });
    document.addEventListener('click', function (e) { var d = document.querySelector('.lsw[open]'); if (d && !d.contains(e.target)) d.removeAttribute('open'); });
  });
  // адреси в історії браузера завжди з мовним префіксом
  if (LP) ['pushState', 'replaceState'].forEach(function (k) {
    var f = history[k];
    history[k] = function (s, t, u) {
      if (typeof u === 'string' && u.charAt(0) === '/' && !/^\/(en|cs|pl|fr)(\/|$)/.test(u)) u = LP + (u === '/' ? '' : u);
      return f.call(history, s, t, u);
    };
  });
  if (L === 'uk') return;

  var D = window.I18N || {}, CYR = /[А-Яа-яЇїІіЄєҐґ]/, TPL = [];
  var esc = function (s) { return s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&'); };
  Object.keys(D).forEach(function (k) {
    if (k.indexOf('{') < 0) return;
    var parts = k.split(/\{(\d+)\}/), re = '^', ord = [];
    for (var i = 0; i < parts.length; i++) { if (i % 2) { re += '([\\s\\S]*?)'; ord.push(+parts[i]); } else re += esc(parts[i]); }
    TPL.push({ re: new RegExp(re + '$'), ord: ord, v: D[k], n: k.replace(/\{\d+\}/g, '').length });
  });
  TPL.sort(function (a, b) { return b.n - a.n; });
  var MISS = window.I18N_MISS = {};
  function tr1(k, deep) {
    if (D.hasOwnProperty(k)) return D[k];
    for (var i = 0; i < TPL.length; i++) {
      var t = TPL[i], mm = t.re.exec(k);
      if (mm) return t.v.replace(/\{(\d+)\}/g, function (_, n) { var j = t.ord.indexOf(+n), g = j >= 0 ? mm[j + 1] : ''; var gk = g.replace(/\s+/g, ' ').trim(); var gv = CYR.test(gk) ? tr1(gk, 1) : null; return gv != null ? g.replace(gk, gv) : g; });
    }
    if (deep > 3) return null;
    // «IX · Польща · ТТ» — кожна частина окремо
    if (k.indexOf(' · ') > 0) {
      var ps = k.split(' · '), ok = true;
      for (var q = 0; q < ps.length; q++) { if (!CYR.test(ps[q])) continue; var pv = tr1(ps[q], (deep || 0) + 1); if (pv == null) { ok = false; break; } ps[q] = pv; }
      if (ok) return ps.join(' · ');
    }
    // числа, значки й розділові знаки на початку чи в кінці: «0–299 Дуже погано», «Пост у Facebook ↗»
    var a = k.match(/^[^A-Za-zА-Яа-яЇїІіЄєҐґ«"“(]+/), b = k.match(/[^A-Za-zА-Яа-яЇїІіЄєҐґ»"”).]+$/);
    if (a || b) {
      var core = k.slice(a ? a[0].length : 0, b ? k.length - b[0].length : k.length).trim();
      if (core && core !== k) { var cv = tr1(core, (deep || 0) + 1); if (cv != null) return (a ? a[0] : '') + cv + (b ? b[0] : ''); }
    }
    // латиниця чи числа поруч з українським словом: «V ТТ», «фоловерів Twitch», «Показати всі танки (193)»
    var a2 = k.match(/^[^А-Яа-яЇїІіЄєҐґ«]+/), b2 = k.match(/[^А-Яа-яЇїІіЄєҐґ»]+$/);
    if ((a2 || b2) && !(a && b && a2 && b2 && a[0] === a2[0] && b[0] === b2[0])) {
      var core2 = k.slice(a2 ? a2[0].length : 0, b2 ? k.length - b2[0].length : k.length);
      if (core2 && core2 !== k && /^\S/.test(core2)) { var cv2 = tr1(core2.trim(), (deep || 0) + 1); if (cv2 != null) return (a2 ? a2[0] : '') + cv2 + (b2 ? b2[0] : ''); }
    }
    return null;
  }
  function tr(s) {
    if (!s || !CYR.test(s)) return null;
    var k = s.replace(/\s+/g, ' ').trim(), v = tr1(k);
    if (v == null) { MISS[k] = 1; return null; }
    var a = s.match(/^\s*/)[0], b = s.match(/\s*$/)[0];
    return a + v + b;
  }
  // назви з довідника Wargaming (карти, нагороди) — догружаються мовою сторінки
  window.i18nAdd = function (o) { var n = 0; for (var k in o) if (o.hasOwnProperty(k) && !D.hasOwnProperty(k)) { D[k] = o[k]; n++; } if (n) doEl(document.body || document.documentElement); };
  window.t = function (s) { var v = tr(String(s)); return v == null ? s : v; };
  var OUT = new WeakMap(), AT = ['title', 'placeholder', 'aria-label', 'alt', 'data-tip', 'label'];
  function skip(el) { for (; el && el.nodeType === 1; el = el.parentNode) { var n = el.nodeName; if (n === 'SCRIPT' || n === 'STYLE' || n === 'TEXTAREA' || el.getAttribute('translate') === 'no') return true; } return false; }
  function doText(n) {
    if (OUT.get(n) === n.data) return;
    if (skip(n.parentNode)) return;
    var v = tr(n.data); if (v != null && v !== n.data) { n.data = v; } OUT.set(n, n.data);
  }
  function doAttr(el, a) {
    var s = el.getAttribute(a); if (!s || !CYR.test(s)) return;
    if (skip(el)) return; var v = tr(s); if (v != null && v !== s) el.setAttribute(a, v);
  }
  function doEl(el) {
    if (el.nodeType === 3) return doText(el);
    if (el.nodeType !== 1) return;
    for (var i = 0; i < AT.length; i++) if (el.hasAttribute(AT[i])) doAttr(el, AT[i]);
    if ((el.nodeName === 'INPUT') && /^(button|submit)$/i.test(el.type) && CYR.test(el.value)) { var v = tr(el.value); if (v) el.value = v; }
    var w = document.createTreeWalker(el, 5, null), n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else for (var j = 0; j < AT.length; j++) if (n.hasAttribute(AT[j])) doAttr(n, AT[j]); }
  }
  var mo = new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) {
      var r = ms[i];
      if (r.type === 'characterData') doText(r.target);
      else if (r.type === 'attributes') doAttr(r.target, r.attributeName);
      else for (var j = 0; j < r.addedNodes.length; j++) doEl(r.addedNodes[j]);
    }
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: AT });
  doEl(document.documentElement);
  document.addEventListener('DOMContentLoaded', function () { doEl(document.documentElement); });
  var al = window.alert, cf = window.confirm;
  window.alert = function (s) { return al.call(window, t(s)); };
  window.confirm = function (s) { return cf.call(window, t(s)); };
})();
