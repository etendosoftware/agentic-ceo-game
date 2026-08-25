/* ---------------------------------------------------------------
 * Vínculo con Etendo Go: la cuenta real del jugador.
 *
 * El juego sigue siendo un archivo HTML sin backend, así que este
 * módulo está escrito para funcionar en tres modos, del más pobre
 * al más completo, y degradarse solo:
 *
 *   'demo'    sin nada configurado. El jugador declara sus hitos a
 *             mano y suman puntos marcados como NO VERIFICADOS.
 *             Sirve para mostrar el circuito completo hoy mismo.
 *
 *   'bridge'  hay un `bridgeUrl`. El jugador se registra en Etendo
 *             Go llevando su código (`GOE-XXXX-XXXX`), el bridge
 *             recibe los webhooks del ERP y el juego consulta el
 *             progreso. Los hitos quedan VERIFICADOS.
 *
 *   'oauth'   además hay un `clientId` de Etendo Go. El jugador
 *             autoriza el juego con OAuth2 + PKCE contra
 *             /authorize, el bridge canjea el código y a partir de
 *             ahí lee la actividad real de esa cuenta. Es el modo
 *             de producción: sin pegar códigos a mano.
 *
 * Nada de esto puede romper la partida. Toda la red va con
 * try/catch y timeout, y si algo falla el juego sigue como si el
 * módulo no existiera.
 *
 * Configuración: definir `window.GOES_ETENDO_CONFIG` antes de que
 * cargue el juego, o llamar a `G.Link.configure({...})`.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var KEY = 'goes.etendo.link.v1';
  var PKCE_KEY = 'goes.etendo.pkce.v1';

  var CFG = {
    appUrl: G.ETENDO_APP || 'https://go.staging.etendo.cloud/',
    /* backend del puente: si no hay, el juego corre en modo demo */
    bridgeUrl: null,
    /* client_id registrado en Etendo Go (OAuth2 Clients) */
    clientId: null,
    /* a dónde vuelve el navegador después de autorizar */
    redirectUri: null,
    scope: 'profile activity:read',
    utm: 'utm_source=agentic-ceo&utm_medium=game&utm_campaign=agentic-ceo',
    /* cada cuánto se pregunta por actividad nueva, en ms */
    pollMs: 45000
  };

  var listeners = [];
  var pollTimer = null;

  /* ---------------- configuración ---------------- */

  function configure(o) {
    for (var k in (o || {})) if (o[k] != null) CFG[k] = o[k];
    return CFG;
  }

  function config() { return CFG; }

  function mode() {
    if (CFG.bridgeUrl && CFG.clientId) return 'oauth';
    if (CFG.bridgeUrl) return 'bridge';
    return 'demo';
  }

  /* Toda URL que sale del juego lleva el código del jugador y el
     utm: es lo que permite atribuir la cuenta nueva a la partida,
     incluso en modo demo donde el juego no ve nada. */
  function url(path, extra) {
    var base = CFG.appUrl.replace(/\/+$/, '/');
    var qs = CFG.utm + '&ref=' + encodeURIComponent(playerCode());
    if (extra) qs += '&' + extra;
    var p = path || '';
    if (p.indexOf('?') >= 0) return base + p + '&' + qs;
    return base + p + '?' + qs;
  }

  function signupUrl() { return url(''); }
  function missionUrl(m) { return url(m && m.path ? m.path : ''); }

  /* ---------------- estado persistido ---------------- */

  function blank() {
    return {
      playerId: null,
      status: 'none',        /* none | pending | linked */
      mode: mode(),
      account: null,         /* {email, org, name} cuando el bridge lo confirma */
      missions: {},          /* id -> {at, verified} */
      lastSync: null,
      lastError: null
    };
  }

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      var v = raw ? JSON.parse(raw) : null;
      if (!v || typeof v !== 'object') v = blank();
      if (!v.missions) v.missions = {};
      if (!v.playerId) v.playerId = newPlayerId();
      return v;
    } catch (e) {
      var b = blank();
      b.playerId = newPlayerId();
      return b;
    }
  }

  function write(v) {
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* sin storage: vive en memoria */ }
    memo = v;
    emit();
    return v;
  }

  var memo = null;
  function state() {
    if (!memo) memo = read();
    return memo;
  }

  function newPlayerId() {
    var a = 'abcdefghijkmnpqrstuvwxyz23456789';
    var out = '';
    for (var i = 0; i < 20; i++) out += a.charAt(Math.floor(Math.random() * a.length));
    return out;
  }

  /* El código que el jugador ve y lleva a Etendo Go. Deriva del
     playerId, así que es estable y no hay que guardarlo aparte. */
  function playerCode() {
    var h = G.hashString(state().playerId).toString(36).toUpperCase();
    while (h.length < 8) h = '0' + h;
    h = h.slice(-8);
    return 'GOE-' + h.slice(0, 4) + '-' + h.slice(4, 8);
  }

  /* ---------------- suscripción ---------------- */

  function on(fn) { listeners.push(fn); return fn; }
  function off(fn) {
    var i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  }
  function emit() {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](memo); } catch (e) { /* un listener roto no tumba el juego */ }
    }
  }

  /* ---------------- hitos ---------------- */

  function isLinked() { return state().status === 'linked'; }

  function done(missionId) { return !!state().missions[missionId]; }

  function verified(missionId) {
    var m = state().missions[missionId];
    return !!(m && m.verified);
  }

  /* Marca un hito. `verified` solo lo pone el bridge: lo que el
     jugador declara a mano suma para la experiencia y para los
     perks, pero no entra al ranking verificado. Mentirle al juego
     tiene que ser posible y no tiene que servir de nada. */
  function award(missionId, isVerified, at) {
    var m = G.Missions.byId(missionId);
    if (!m) return null;
    var v = state();
    var prev = v.missions[missionId];
    if (prev && (prev.verified || !isVerified)) return prev;
    v.missions[missionId] = { at: at || new Date().toISOString(), verified: !!isVerified };
    if (v.status === 'none') v.status = isVerified ? 'linked' : 'pending';
    if (isVerified) v.status = 'linked';
    write(v);
    return v.missions[missionId];
  }

  function revoke(missionId) {
    var v = state();
    if (!v.missions[missionId]) return;
    /* un hito verificado por el bridge no se borra desde el cliente */
    if (v.missions[missionId].verified) return;
    delete v.missions[missionId];
    write(v);
  }

  function reset() {
    var v = blank();
    v.playerId = state().playerId;
    write(v);
  }

  function doneList() {
    var v = state(), out = [];
    for (var i = 0; i < G.REAL_MISSIONS.length; i++) {
      var m = G.REAL_MISSIONS[i];
      if (v.missions[m.id]) out.push(m.id);
    }
    return out;
  }

  /* ---------------- red ---------------- */

  function fetchJson(u, opts) {
    return new Promise(function (resolve, reject) {
      if (typeof fetch !== 'function') { reject(new Error('sin fetch')); return; }
      var done = false;
      var to = setTimeout(function () {
        if (!done) { done = true; reject(new Error('timeout')); }
      }, 12000);
      fetch(u, opts || {})
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (j) { if (!done) { done = true; clearTimeout(to); resolve(j); } })
        .catch(function (e) { if (!done) { done = true; clearTimeout(to); reject(e); } });
    });
  }

  /* Consulta el progreso real del jugador en el bridge.
     Respuesta esperada (ver docs/ETENDO-BRIDGE.md):
       { linked: true, account: {email, org}, missions: [{id, at}] } */
  function sync() {
    var v = state();
    if (!CFG.bridgeUrl) return Promise.resolve({ ok: false, reason: 'modo-demo' });
    var u = CFG.bridgeUrl.replace(/\/+$/, '') + '/players/' + encodeURIComponent(v.playerId) + '/progress';
    return fetchJson(u)
      .then(function (j) {
        var st = state();
        var gained = [];
        var list = (j && j.missions) || [];
        for (var i = 0; i < list.length; i++) {
          var id = list[i].id;
          if (!G.Missions.byId(id)) continue;
          var before = st.missions[id];
          st.missions[id] = { at: list[i].at || new Date().toISOString(), verified: true };
          if (!before || !before.verified) gained.push(id);
        }
        if (j && j.account) st.account = j.account;
        if (j && j.linked) st.status = 'linked';
        st.lastSync = new Date().toISOString();
        st.lastError = null;
        st.mode = mode();
        write(st);
        return { ok: true, gained: gained, account: st.account };
      })
      .catch(function (e) {
        var st = state();
        st.lastError = String(e && e.message || e);
        st.lastSync = new Date().toISOString();
        write(st);
        return { ok: false, reason: st.lastError };
      });
  }

  function startPolling() {
    stopPolling();
    if (!CFG.bridgeUrl) return;
    pollTimer = setInterval(function () {
      /* no gastar red con la pestaña en segundo plano */
      if (typeof document !== 'undefined' && document.hidden) return;
      sync();
    }, CFG.pollMs);
  }

  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  /* ---------------- OAuth2 + PKCE contra Etendo Go ---------------- */

  function b64url(buf) {
    var bytes = new Uint8Array(buf), str = '';
    for (var i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function randomVerifier() {
    var a = new Uint8Array(48);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
    return b64url(a.buffer);
  }

  function challenge(verifier) {
    if (typeof crypto === 'undefined' || !crypto.subtle) return Promise.resolve(null);
    var enc = new TextEncoder().encode(verifier);
    return crypto.subtle.digest('SHA-256', enc).then(b64url).catch(function () { return null; });
  }

  /* Abre el consentimiento de Etendo Go. El código vuelve a esta
     misma página y lo canjea el bridge: el secreto del cliente
     nunca toca el navegador. */
  function startOAuth() {
    if (mode() !== 'oauth') return Promise.resolve({ ok: false, reason: 'sin-oauth' });
    var verifier = randomVerifier();
    var st = randomVerifier().slice(0, 24);
    return challenge(verifier).then(function (ch) {
      try {
        sessionStorage.setItem(PKCE_KEY, JSON.stringify({ v: verifier, s: st }));
      } catch (e) { /* sin sessionStorage el canje falla y se cae a bridge */ }
      var redirect = CFG.redirectUri ||
        (typeof location !== 'undefined' ? location.href.split('?')[0].split('#')[0] : '');
      var u = CFG.appUrl.replace(/\/+$/, '/') + 'authorize' +
        '?response_type=code' +
        '&client_id=' + encodeURIComponent(CFG.clientId) +
        '&redirect_uri=' + encodeURIComponent(redirect) +
        '&scope=' + encodeURIComponent(CFG.scope) +
        '&state=' + encodeURIComponent(st) +
        '&player=' + encodeURIComponent(state().playerId) +
        (ch ? '&code_challenge=' + ch + '&code_challenge_method=S256' : '');
      var v = state();
      v.status = v.status === 'linked' ? 'linked' : 'pending';
      write(v);
      if (typeof location !== 'undefined') location.href = u;
      return { ok: true };
    });
  }

  /* Se llama una vez al arrancar: si volvimos de /authorize con un
     código, se lo pasamos al bridge para que lo canjee. */
  function completeOAuth() {
    if (typeof location === 'undefined' || !location.search) return Promise.resolve({ ok: false });
    var q = {};
    location.search.replace(/^\?/, '').split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
    });
    if (!q.code) return Promise.resolve({ ok: false });

    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(PKCE_KEY) || 'null'); } catch (e) { saved = null; }
    cleanUrl();
    if (!saved || (q.state && saved.s && q.state !== saved.s)) {
      return Promise.resolve({ ok: false, reason: 'state-invalido' });
    }
    if (!CFG.bridgeUrl) return Promise.resolve({ ok: false, reason: 'sin-bridge' });

    var u = CFG.bridgeUrl.replace(/\/+$/, '') + '/oauth/exchange';
    return fetchJson(u, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: q.code,
        code_verifier: saved.v,
        player_id: state().playerId,
        redirect_uri: CFG.redirectUri ||
          (typeof location !== 'undefined' ? location.href.split('?')[0].split('#')[0] : '')
      })
    }).then(function () {
      try { sessionStorage.removeItem(PKCE_KEY); } catch (e) { /* ignorar */ }
      var v = state();
      v.status = 'linked';
      write(v);
      return sync().then(function () { return { ok: true }; });
    }).catch(function (e) {
      var v = state();
      v.lastError = String(e && e.message || e);
      write(v);
      return { ok: false, reason: v.lastError };
    });
  }

  function cleanUrl() {
    try {
      if (history && history.replaceState) {
        history.replaceState({}, '', location.pathname + location.hash);
      }
    } catch (e) { /* ignorar */ }
  }

  /* ---------------- modo demo: el jugador declara ---------------- */

  /* Sin bridge no hay forma honesta de saber qué hizo el jugador en
     su ERP. Entonces se lo preguntamos, se le cree, y se marca la
     diferencia en toda la interfaz: "declarado, sin verificar". */
  function declare(missionId) { return award(missionId, false); }

  /* Canje de un código que Etendo Go le muestra al jugador después
     de completar un hito. Sin bridge no se puede validar la firma,
     así que se acepta el formato y se marca como no verificado. */
  function claim(code) {
    var raw = String(code || '').trim().toUpperCase();
    var m = raw.match(/^GOE-([A-Z0-9]+)-([A-Z0-9]{4,})$/);
    if (!m) return Promise.resolve({ ok: false, reason: 'El código no tiene el formato GOE-XXXX-XXXX.' });
    if (!CFG.bridgeUrl) {
      var id = missionFromCode(raw);
      if (!id) return Promise.resolve({ ok: false, reason: 'No reconozco ese código.' });
      award(id, false);
      return Promise.resolve({ ok: true, verified: false, mission: id });
    }
    var u = CFG.bridgeUrl.replace(/\/+$/, '') + '/claims';
    return fetchJson(u, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: raw, player_id: state().playerId })
    }).then(function (j) {
      if (j && j.mission) { award(j.mission, true, j.at); return { ok: true, verified: true, mission: j.mission }; }
      return { ok: false, reason: 'El bridge no reconoció el código.' };
    }).catch(function (e) {
      return { ok: false, reason: String(e && e.message || e) };
    });
  }

  /* En modo demo, el segundo bloque del código dice qué hito es.
     Es un mapeo público a propósito: sin bridge nada de esto es
     una prueba, es una comodidad. */
  function missionFromCode(raw) {
    var tail = raw.split('-')[2] || '';
    for (var i = 0; i < G.REAL_MISSIONS.length; i++) {
      var m = G.REAL_MISSIONS[i];
      var sig = G.hashString('mission:' + m.id).toString(36).toUpperCase().slice(-4);
      while (sig.length < 4) sig = '0' + sig;
      if (sig === tail) return m.id;
    }
    return null;
  }

  /* El código que se le muestra al jugador para cada hito en modo
     demo, para que el circuito completo se pueda ver funcionando. */
  function demoCodeFor(missionId) {
    var sig = G.hashString('mission:' + missionId).toString(36).toUpperCase().slice(-4);
    while (sig.length < 4) sig = '0' + sig;
    return 'GOE-' + playerCode().slice(4, 8) + '-' + sig;
  }

  function init() {
    state();
    var m = mode();
    var v = state();
    if (v.mode !== m) { v.mode = m; write(v); }
    completeOAuth();
    if (CFG.bridgeUrl) { sync(); startPolling(); }
  }

  G.Link = {
    configure: configure,
    config: config,
    mode: mode,
    init: init,
    state: state,
    playerCode: playerCode,
    signupUrl: signupUrl,
    missionUrl: missionUrl,
    url: url,
    isLinked: isLinked,
    done: done,
    verified: verified,
    doneList: doneList,
    award: award,
    declare: declare,
    revoke: revoke,
    claim: claim,
    demoCodeFor: demoCodeFor,
    sync: sync,
    startOAuth: startOAuth,
    completeOAuth: completeOAuth,
    startPolling: startPolling,
    stopPolling: stopPolling,
    reset: reset,
    on: on,
    off: off
  };

  /* Config declarativa: permite publicar el mismo HTML apuntando a
     distintos backends sin recompilar nada. */
  if (typeof window !== 'undefined' && window.GOES_ETENDO_CONFIG) {
    configure(window.GOES_ETENDO_CONFIG);
  }
})(globalThis.GOES || (globalThis.GOES = {}));
