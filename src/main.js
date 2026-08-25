/* ---------------------------------------------------------------
 * Arranque, bucle de render y cableado de la interfaz.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var D = G.D, U = G.U;

  var App = {
    s: null,
    view: 'office',
    tab: 'equipo',
    canvas: null,
    ctx: null,
    lastT: 0,
    busy: false,
    eventDay: 0,      /* día del mes en que salta la decisión pendiente */
    eventShown: false, /* ya se abrió el modal de este mes */
    warnedFocus: false /* aviso de foco por vencer, uno por mes */
  };

  /* ---------- escala entera del canvas ---------- */

  function fitCanvas() {
    if (!App.canvas) return;
    var stage = document.getElementById('stage');
    var availW = stage.clientWidth - 4;
    var availH = Math.min(window.innerHeight * 0.58, 648);
    var scale = Math.max(1, Math.floor(Math.min(availW / G.Office.VW, availH / G.Office.VH)));
    App.canvas.style.width = (G.Office.VW * scale) + 'px';
    App.canvas.style.height = (G.Office.VH * scale) + 'px';
    App.scale = scale;
  }

  /* ---------- bucle ---------- */

  function loop(t) {
    var dt = App.lastT ? Math.min(60, t - App.lastT) : 16;
    App.lastT = t;
    var s = App.s;

    if (s && !s.ended && !App.busy) {
      var tk = G.Clock.tick(dt);

      /* La decisión del mes no espera al cierre: entra el día que le
         toca, congela el reloj y te obliga a resolverla en caliente.
         Ese día está fijado por la seed, así que la partida sigue
         siendo reproducible. */
      if (!App.eventShown && s.pendingEvent && G.Clock.day() >= App.eventDay) {
        App.eventShown = true;
        openEvent();
      } else if (tk.monthEnd) {
        closeMonth();
      } else if (!App.warnedFocus && s.focus > 0 && G.Clock.daysLeft() <= 4) {
        /* el foco no se acumula: avisar antes de que se pierda es
           parte del contrato con el jugador, no una ayuda opcional */
        App.warnedFocus = true;
        G.Modals.toast('Quedan ' + G.Clock.daysLeft() + ' días y te sobran ' +
                       s.focus + ' decisión(es). El foco no se acumula.', 'warn');
      }
      G.Hud.updateClock(s, App.eventDay);
    }

    if (s && App.view === 'office' && App.ctx) {
      /* con el reloj congelado la oficina también se congela: la
         pausa tiene que verse, no solo leerse en un cartel */
      G.Office.render(App.ctx, s, G.Clock.running() || App.busy ? dt : 0);
    }
    requestAnimationFrame(loop);
  }

  function setPauseChrome() {
    var stage = document.getElementById('stage');
    if (!stage) return;
    stage.classList.toggle('is-paused', !!App.s && !App.s.ended && !G.Clock.running());
  }

  /* ---------- acciones ---------- */

  function act(id, arg) {
    return function () {
      if (!App.s || App.busy) return;
      var res = G.Actions.perform(App.s, id, arg);
      if (!res.ok) {
        G.Modals.toast(res.error, 'bad');
        return;
      }
      G.Office.flash(120, '#3fd0c9');
      redraw();
      /* El mejor momento para contar que Etendo existe de verdad es
         el segundo en que el jugador acaba de comprar un módulo y ya
         entendió para qué sirve. Una vez por módulo, nunca más. */
      if (id === 'installModule' && G.Promo && arg) G.Promo.moduleNudge(arg.moduleId);
    };
  }

  /* La decisión pendiente, servida a mitad de mes. */
  function openEvent(then) {
    var s = App.s;
    if (!s || !s.pendingEvent) { if (then) then(); return; }
    G.Office.flash(200, '#ffb03a');
    G.Modals.eventModal(s, function (idx) {
      if (idx >= 0) G.Sim.resolveEvent(s, idx);
      else { s.pendingEvent = null; s.phase = 'play'; }
      redraw();
      if (s.phase === 'end') { finish(); return; }
      if (then) then();
    });
  }

  /* Cierre del mes. Si el jugador saltó al cierre con la decisión
     todavía sin tomar, se la cobramos antes: el mes no cierra con
     una decisión del CEO pendiente arriba del escritorio. */
  function closeMonth() {
    var s = App.s;
    if (!s || App.busy || s.ended) return;
    if (s.pendingEvent) {
      App.eventShown = true;
      G.Clock.skipToEnd();
      openEvent(function () { closeMonth(); });
      return;
    }

    App.busy = true;
    G.Clock.hold('turn');
    G.Sim.endTurn(s);
    G.Office.onTurnAdvance(s);
    redraw();

    G.Modals.reportModal(s, function () {
      if (s.phase === 'end') { finish(); return; }
      beginMonth();
    });
  }

  /* Arranca el mes siguiente: reloj a cero y la agenda del mes fijada. */
  function beginMonth() {
    var s = App.s;
    App.busy = false;
    App.eventShown = false;
    App.warnedFocus = false;
    App.eventDay = G.Clock.eventDay(s.seed, s.turn);
    G.Clock.startMonth();
    G.Clock.release('turn');
    redraw();
  }

  /* El botón / Enter: adelantar lo que queda del mes. */
  function skipToClose() {
    if (!App.s || App.busy || App.s.ended) return;
    G.Clock.skipToEnd();
    closeMonth();
  }

  function setSpeed(v) {
    G.Clock.setSpeed(v);
    setPauseChrome();
    G.Hud.updateClock(App.s, App.eventDay);
  }

  function togglePause() {
    G.Clock.toggle();
    setPauseChrome();
    G.Hud.updateClock(App.s, App.eventDay);
  }

  function finish() {
    var s = App.s;
    var rank = G.Ranking.submit(s, s.ceoName);
    App.busy = true;
    G.Clock.hold('end');
    setPauseChrome();
    redraw();
    G.Modals.endModal(s, {
      rank: rank,
      onRestart: function () { showTitle(); },
      onReplay: function (seed) {
        start({ sectorId: s.sectorId, seed: seed, ceoName: s.ceoName, companyName: s.companyName });
      }
    });
  }

  /* ---------- pintado ---------- */

  function redraw() {
    var s = App.s;
    if (!s) return;
    G.Hud.renderTopbar(document.getElementById('topbar'), s);
    G.Hud.renderKpis(document.getElementById('kpis'), s);
    G.Hud.renderTicker(document.getElementById('ticker'), s);
    G.Hud.renderClock(document.getElementById('clockbar'), s, setSpeed, skipToClose);
    G.Hud.renderFooter(document.getElementById('footer'), s, skipToClose);
    setPauseChrome();
    G.Panels.renderTabs(document.getElementById('tabs'), App.tab, function (id) {
      App.tab = id;
      redraw();
    });
    G.Panels.renderPanel(document.getElementById('panelBody'), s, App.tab, act);
    renderViewTabs();
    if (App.view === 'warroom') {
      G.WarRoom.render(document.getElementById('warroom'), s);
    }
  }

  function renderViewTabs() {
    var root = document.getElementById('viewTabs');
    D.clear(root);
    root.appendChild(D.btn('Oficina', 'btn--sm btn--tab' + (App.view === 'office' ? ' is-active' : ''),
                           function () { setView('office'); }));
    root.appendChild(D.btn('War room', 'btn--sm btn--tab' + (App.view === 'warroom' ? ' is-active' : ''),
                           function () { setView('warroom'); }));
    root.appendChild(D.btn('?', 'btn--sm', function () { G.Modals.helpModal(); }));
    if (G.Promo) root.appendChild(G.Promo.hudChip());
  }

  function setView(v) {
    App.view = v;
    var canvas = document.getElementById('office');
    var wr = document.getElementById('warroom');
    if (v === 'office') {
      canvas.classList.remove('is-off');
      wr.classList.remove('is-on');
      fitCanvas();
    } else {
      canvas.classList.add('is-off');
      wr.classList.add('is-on');
    }
    redraw();
  }

  /* ---------- tooltip sobre la oficina ---------- */

  function wireTooltip() {
    var canvas = App.canvas;
    var tip = document.getElementById('tooltip');
    D.on(canvas, 'mousemove', function (e) {
      if (!App.s) return;
      var r = canvas.getBoundingClientRect();
      var x = (e.clientX - r.left) / (r.width / G.Office.VW);
      var y = (e.clientY - r.top) / (r.height / G.Office.VH);
      var hit = G.Office.hitTest(x, y);
      if (!hit) { tip.style.display = 'none'; return; }
      tip.innerHTML = '';
      if (hit.kind === 'person') {
        var p = hit.ref;
        var role = G.ROLES_BY_ID[p.role];
        tip.appendChild(D.el('div', null, p.name));
        tip.appendChild(D.el('div', 't-cyan', role.name));
        tip.appendChild(D.kv('Ánimo', Math.round(p.moral) + '/100'));
        tip.appendChild(D.kv('Carga', Math.round(p.util * 100) + '%'));
        tip.appendChild(D.kv('Experiencia', String(Math.round(p.xp))));
        if (p.lastAlloc) {
          var parts = [];
          for (var i = 0; i < G.WORK.length; i++) {
            var c = G.WORK[i];
            if (p.lastAlloc[c] > 0.05) {
              parts.push(G.WORK_META[c].abbr + ' ' + Math.round(p.lastAlloc[c] * 100) + '%');
            }
          }
          tip.appendChild(D.el('div', 'mist', parts.join(' · ') || 'sin asignación'));
        }
      } else {
        var a = hit.ref;
        var def = G.AGENTS_BY_ID[a.def];
        tip.appendChild(D.el('div', null, G.agentName(def, App.s.sectorId)));
        tip.appendChild(D.el('div', 't-magenta', 'Agente de IA'));
        tip.appendChild(D.kv('Confiabilidad', Math.round(a.reliability * 100) + '%'));
        tip.appendChild(D.kv('Techo', Math.round(G.State.agentCeiling(App.s) * 100) + '%'));
        tip.appendChild(D.kv('Uso', Math.round(a.util * 100) + '%'));
        tip.appendChild(D.kv('Incidentes', String(a.incidents)));
        tip.appendChild(D.el('div', 'mist', def.desc));
      }
      tip.style.display = 'block';
      var stageRect = document.getElementById('stage').getBoundingClientRect();
      tip.style.left = Math.min(e.clientX - stageRect.left + 12, stageRect.width - 290) + 'px';
      tip.style.top = Math.max(4, e.clientY - stageRect.top - 20) + 'px';
    });
    D.on(canvas, 'mouseleave', function () { tip.style.display = 'none'; });
  }

  /* ---------- teclado ---------- */

  function wireKeys() {
    D.on(document, 'keydown', function (e) {
      if (!App.s) return;
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      var tabs = G.Panels.TABS;
      /* Tab solo alterna la vista cuando el foco está en el fondo:
         si el jugador está navegando con teclado, Tab tiene que
         seguir sirviendo para moverse entre controles. */
      if (e.key === 'v' || e.key === 'V' ||
          (e.key === 'Tab' && (e.target === document.body || e.target === App.canvas))) {
        e.preventDefault();
        setView(App.view === 'office' ? 'warroom' : 'office');
      } else if (e.key === ' ') {
        e.preventDefault();
        if (!document.querySelector('.overlay')) togglePause();
      } else if (e.key === 'Enter') {
        if (!document.querySelector('.overlay')) { e.preventDefault(); skipToClose(); }
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setSpeed(G.Clock.speed + 1);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setSpeed(G.Clock.speed - 1);
      } else if (e.key >= '1' && e.key <= String(tabs.length)) {
        App.tab = tabs[parseInt(e.key, 10) - 1].id;
        redraw();
      } else if (e.key === 'h' || e.key === 'H') {
        G.Modals.helpModal();
      } else if (e.key === 'l' || e.key === 'L') {
        G.Modals.leaderboardModal(App.s.sectorId);
      } else if (e.key === 'e' || e.key === 'E') {
        if (G.Promo) G.Promo.linkModal();
      }
    });
  }

  /* ---------- pantallas ---------- */

  function showTitle() {
    App.s = null;
    G.Clock.reset();
    document.getElementById('game').classList.add('hidden');
    var t = document.getElementById('title');
    t.classList.remove('hidden');
    G.Screens.render(t, start);
  }

  function start(opts) {
    App.s = G.State.createGame(opts);
    App.busy = false;
    App.tab = 'equipo';
    App.eventShown = false;
    App.warnedFocus = false;
    App.eventDay = G.Clock.eventDay(App.s.seed, App.s.turn);
    G.Clock.reset();
    G.Effects.push(App.s, 'Primer día como CEO de ' + App.s.companyName + '. ' +
      G.sectorById(App.s.sectorId).lesson, 'event');
    document.getElementById('title').classList.add('hidden');
    document.getElementById('game').classList.remove('hidden');
    setView(App.view);
    fitCanvas();
    G.Office.onTurnAdvance(App.s);
    redraw();
  }

  function init() {
    App.canvas = document.getElementById('office');
    App.ctx = App.canvas.getContext('2d', { alpha: false });
    App.ctx.imageSmoothingEnabled = false;
    wireTooltip();
    wireKeys();
    D.on(window, 'resize', fitCanvas);
    /* El vínculo con Etendo Go arranca solo: si hay un backend
       configurado, canjea el código de OAuth que vuelve en la URL y
       se pone a escuchar actividad real. Sin backend no hace nada y
       el juego funciona igual. */
    if (G.Link) {
      G.Link.init();
      G.Link.on(function () { if (App.s) redraw(); });
    }
    showTitle();
    requestAnimationFrame(loop);
  }

  G.App = {
    init: init,
    act: act,
    redraw: redraw,
    closeMonth: closeMonth,
    skipToClose: skipToClose,
    setSpeed: setSpeed,
    togglePause: togglePause,
    get state() { return App.s; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(globalThis.GOES || (globalThis.GOES = {}));
