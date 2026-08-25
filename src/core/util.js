/* Utilidades puras compartidas por motor y UI. */
(function (G) {
  'use strict';

  var U = {};

  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.clamp01 = function (v) { return U.clamp(v, 0, 1); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.round1 = function (v) { return Math.round(v * 10) / 10; };
  U.round2 = function (v) { return Math.round(v * 100) / 100; };

  /* campana suave centrada en c, ancho w: 1 en el centro, ~0 lejos */
  U.bell = function (x, c, w) {
    var d = (x - c) / w;
    return Math.exp(-d * d);
  };

  /* saturacion con retornos decrecientes: 0 -> 0, inf -> max */
  U.saturate = function (x, max, k) {
    if (x <= 0) return 0;
    return max * (1 - Math.exp(-x / k));
  };

  U.sum = function (arr, fn) {
    var t = 0;
    for (var i = 0; i < arr.length; i++) t += fn ? fn(arr[i], i) : arr[i];
    return t;
  };

  U.by = function (arr, key) {
    var m = {};
    for (var i = 0; i < arr.length; i++) m[arr[i][key]] = arr[i];
    return m;
  };

  U.groupCount = function (arr, fn) {
    var m = {};
    for (var i = 0; i < arr.length; i++) {
      var k = fn(arr[i]);
      m[k] = (m[k] || 0) + 1;
    }
    return m;
  };

  U.deepClone = function (o) { return JSON.parse(JSON.stringify(o)); };

  /* formato de GOes: 1.240  /  12,4k  /  1,25M */
  U.fmtGo = function (v) {
    var neg = v < 0;
    var a = Math.abs(v);
    var s;
    if (a >= 1000000) s = (Math.round(a / 10000) / 100).toString().replace('.', ',') + 'M';
    else if (a >= 10000) s = (Math.round(a / 100) / 10).toString().replace('.', ',') + 'k';
    else s = Math.round(a).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '-' : '') + s;
  };

  U.fmtSigned = function (v, dec) {
    var n = dec ? U.round1(v) : Math.round(v);
    return (n > 0 ? '+' : '') + String(n).replace('.', ',');
  };

  U.fmtPct = function (v) { return Math.round(v * 100) + '%'; };

  /* barra de progreso en texto para logs y modo headless */
  U.bar = function (v, max, width) {
    var n = Math.round(U.clamp01(v / max) * width);
    var s = '';
    for (var i = 0; i < width; i++) s += i < n ? '#' : '.';
    return s;
  };

  U.pad = function (s, n, ch) {
    s = String(s); ch = ch || ' ';
    while (s.length < n) s = ch + s;
    return s;
  };

  /* mezcla de trabajo normalizada a 1 */
  U.normalizeMix = function (mix) {
    var keys = Object.keys(mix), t = 0, out = {};
    for (var i = 0; i < keys.length; i++) t += mix[keys[i]];
    if (t <= 0) t = 1;
    for (var j = 0; j < keys.length; j++) out[keys[j]] = mix[keys[j]] / t;
    return out;
  };

  G.U = U;
})(globalThis.GOES || (globalThis.GOES = {}));
