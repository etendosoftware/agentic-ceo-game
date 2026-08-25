/* ---------------------------------------------------------------
 * RNG determinista (mulberry32 + hash de string).
 * Toda la aleatoriedad del juego pasa por acá: misma seed =>
 * misma partida. Requisito para ranking verificable y para el
 * multijugador autoritativo que viene despues.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  function hashString(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function Rng(seed) {
    this.seed0 = typeof seed === 'string' ? hashString(seed) : (seed >>> 0);
    this.s = this.seed0;
    this.calls = 0;
  }

  Rng.prototype.next = function () {
    this.calls++;
    var t = (this.s += 0x6d2b79f5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* float en [a,b) */
  Rng.prototype.range = function (a, b) { return a + this.next() * (b - a); };
  /* entero en [a,b] */
  Rng.prototype.int = function (a, b) { return a + Math.floor(this.next() * (b - a + 1)); };
  Rng.prototype.chance = function (p) { return this.next() < p; };
  Rng.prototype.pick = function (arr) { return arr[Math.floor(this.next() * arr.length)]; };

  Rng.prototype.shuffle = function (arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(this.next() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  /* ruido gaussiano acotado, util para variar demanda sin outliers absurdos */
  Rng.prototype.gauss = function (mean, sd, clampSd) {
    var u = 1 - this.next(), v = this.next();
    var z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    var lim = clampSd == null ? 2.2 : clampSd;
    if (z > lim) z = lim; if (z < -lim) z = -lim;
    return mean + z * sd;
  };

  Rng.prototype.snapshot = function () { return { s: this.s, calls: this.calls, seed0: this.seed0 }; };
  Rng.prototype.restore = function (snap) { this.s = snap.s; this.calls = snap.calls; this.seed0 = snap.seed0; return this; };

  /* seed legible para compartir/rankear: 4 grupos de 4 chars sin ambiguos */
  var ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  function seedFromNumber(n) {
    var out = '';
    n = n >>> 0;
    for (var i = 0; i < 8; i++) { out += ALPHABET[n % 32]; n = Math.floor(n / 32); }
    return out.slice(0, 4) + '-' + out.slice(4, 8);
  }
  function randomSeed() {
    var n = 0;
    if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
      var b = new Uint32Array(1); globalThis.crypto.getRandomValues(b); n = b[0];
    } else {
      n = (Math.floor(Math.random() * 4294967296)) >>> 0;
    }
    return seedFromNumber(n);
  }
  function normalizeSeed(s) {
    if (!s) return randomSeed();
    var clean = String(s).toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (!clean) return randomSeed();
    return clean.slice(0, 4) + (clean.length > 4 ? '-' + clean.slice(4, 12) : '');
  }

  G.Rng = Rng;
  G.hashString = hashString;
  G.randomSeed = randomSeed;
  G.normalizeSeed = normalizeSeed;
})(globalThis.GOES || (globalThis.GOES = {}));
