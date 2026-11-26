(function () {
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/;
  var ONLY = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  function look(sc, p) { return p.trim().split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, sc); }
  function interp(s, sc) {
    return s.replace(/\{\{\s*([^}]+?)\s*\}\}/g, function (_, p) {
      var v = look(sc, p);
      return v == null || typeof v === 'object' || typeof v === 'function' ? '' : String(v);
    });
  }
  var H = [];
  function expand(node, sc) {
    Array.prototype.slice.call(node.childNodes).forEach(function (ch) {
      if (ch.nodeType === 3) { if (ch.nodeValue.indexOf('{{') > -1) ch.nodeValue = interp(ch.nodeValue, sc); return; }
      if (ch.nodeType !== 1) return;
      var t = ch.tagName.toLowerCase();
      if (t === 'sc-for') {
        var list = look(sc, ch.getAttribute('list').match(HOLE)[1]) || [];
        var as = ch.getAttribute('as');
        var frag = document.createDocumentFragment();
        list.forEach(function (it, i) {
          var h = document.createElement('div'); h.innerHTML = ch.innerHTML;
          var s2 = Object.assign({}, sc); s2[as] = it; s2.$index = i;
          expand(h, s2);
          while (h.firstChild) frag.appendChild(h.firstChild);
        });
        ch.parentNode.replaceChild(frag, ch); return;
      }
      if (t === 'sc-if') {
        var v = look(sc, ch.getAttribute('value').match(HOLE)[1]);
        if (v) { expand(ch, sc); var f = document.createDocumentFragment(); while (ch.firstChild) f.appendChild(ch.firstChild); ch.parentNode.replaceChild(f, ch); }
        else ch.parentNode.removeChild(ch);
        return;
      }
      Array.prototype.slice.call(ch.attributes).forEach(function (a) {
        var m = a.value.match(ONLY);
        if (/^on[a-z]+$/i.test(a.name)) {
          ch.removeAttribute(a.name);
          var fn = m && look(sc, m[1]);
          if (typeof fn === 'function') ch.setAttribute('data-on-' + a.name.slice(2).toLowerCase(), H.push(fn) - 1);
          return;
        }
        if (a.name === 'ref') {
          ch.removeAttribute('ref');
          var rf = m && look(sc, m[1]);
          if (typeof rf === 'function') ch.setAttribute('data-ref', H.push(rf) - 1);
          return;
        }
        if (a.value.indexOf('{{') > -1) ch.setAttribute(a.name, interp(a.value, sc));
      });
      expand(ch, sc);
    });
  }
  function morph(a, b) {
    var ac = Array.prototype.slice.call(a.childNodes), bc = Array.prototype.slice.call(b.childNodes);
    for (var i = 0; i < bc.length; i++) {
      var x = ac[i], y = bc[i];
      if (!x) { a.appendChild(y); continue; }
      if (x.nodeType !== y.nodeType || (x.nodeType === 1 && x.tagName !== y.tagName)) { a.replaceChild(y, x); continue; }
      if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      Array.prototype.slice.call(x.attributes).forEach(function (at) { if (!y.hasAttribute(at.name)) x.removeAttribute(at.name); });
      Array.prototype.slice.call(y.attributes).forEach(function (at) { if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value); });
      if ((x.tagName === 'INPUT' || x.tagName === 'TEXTAREA') && y.hasAttribute('value') && x.value !== y.getAttribute('value')) x.value = y.getAttribute('value');
      morph(x, y);
    }
    for (var j = ac.length - 1; j >= bc.length; j--) a.removeChild(ac[j]);
  }
  window.DCLogic = function DCLogic(props) { this.props = props || {}; this.state = {}; };
  var comp, root, TPL, queued = false, refsSeen = new WeakSet();
  function render() {
    queued = false; H = [];
    var vals = comp.renderVals();
    var box = document.createElement('div'); box.innerHTML = TPL;
    expand(box, vals);
    morph(root, box);
    Array.prototype.forEach.call(root.querySelectorAll('[data-ref]'), function (el) {
      if (!refsSeen.has(el)) { refsSeen.add(el); var fn = H[+el.getAttribute('data-ref')]; if (fn) fn(el); }
    });
  }
  function schedule() { if (!queued) { queued = true; Promise.resolve().then(render); } }
  DCLogic.prototype.setState = function (u) {
    var v = typeof u === 'function' ? u(this.state) : u;
    this.state = Object.assign({}, this.state, v); schedule();
  };
  DCLogic.prototype.forceUpdate = schedule;
  function call(attr, e) {
    var el = e.target.closest && e.target.closest('[data-on-' + attr + ']');
    if (!el || !root.contains(el)) return;
    var fn = H[+el.getAttribute('data-on-' + attr)];
    if (fn) fn(e);
  }
  window.mountDC = function (Component) {
    root = document.getElementById('app');
    TPL = document.getElementById('tpl').innerHTML;
    comp = new Component({});
    render();
    root.addEventListener('click', function (e) { call('click', e); });
    root.addEventListener('input', function (e) { call('change', e); call('input', e); });
    root.addEventListener('submit', function (e) { call('submit', e); });
    if (comp.componentDidMount) comp.componentDidMount();
    window.addEventListener('pagehide', function () { if (comp.componentWillUnmount) comp.componentWillUnmount(); });
  };
})();
