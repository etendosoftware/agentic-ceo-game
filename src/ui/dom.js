/* Helpers mínimos de DOM. Sin framework: el juego es una sola página
   y la UI se vuelve a pintar completa cuando cambia el estado. */
(function (G) {
  'use strict';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function add(parent) {
    for (var i = 1; i < arguments.length; i++) {
      if (arguments[i]) parent.appendChild(arguments[i]);
    }
    return parent;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  function $(sel) { return document.querySelector(sel); }

  function on(node, ev, fn) { node.addEventListener(ev, fn); return node; }

  function btn(label, cls, fn, disabled, title) {
    var b = el('button', 'btn ' + (cls || ''), label);
    if (disabled) { b.disabled = true; b.classList.add('is-off'); }
    if (title) b.title = title;
    if (fn) on(b, 'click', fn);
    return b;
  }

  /* barra de medición: el lenguaje visual de todos los indicadores */
  function meter(value, max, tone, width) {
    var wrap = el('span', 'meter' + (tone ? ' meter--' + tone : ''));
    var fill = el('span', 'meter__fill');
    fill.style.width = Math.round(Math.max(0, Math.min(1, value / max)) * 100) + '%';
    wrap.appendChild(fill);
    if (width) wrap.style.width = width;
    return wrap;
  }

  function row(cls) { return el('div', 'row ' + (cls || '')); }

  function card(cls) { return el('div', 'card ' + (cls || '')); }

  function kv(k, v, tone) {
    var r = el('div', 'kv');
    r.appendChild(el('span', 'kv__k', k));
    r.appendChild(el('span', 'kv__v' + (tone ? ' t-' + tone : ''), v));
    return r;
  }

  function tag(text, tone) { return el('span', 'tag' + (tone ? ' tag--' + tone : ''), text); }

  G.D = { el: el, add: add, clear: clear, $: $, on: on, btn: btn, meter: meter,
          row: row, card: card, kv: kv, tag: tag };
})(globalThis.GOES || (globalThis.GOES = {}));
