/* Barra superior, indicadores, registro y pie de acción. */
(function (G) {
  'use strict';

  var D = G.D, U = G.U, S = G.State;

  function slab(k, v, cls) {
    var n = D.el('div', 'slab ' + (cls || ''));
    n.appendChild(D.el('div', 'slab__k', k));
    var val = D.el('div', 'slab__v');
    if (typeof v === 'string') val.textContent = v; else val.appendChild(v);
    n.appendChild(val);
    return n;
  }

  function renderTopbar(root, s) {
    D.clear(root);
    var sector = G.sectorById(s.sectorId);
    var act = S.actOf(s.turn);
    var last = s.last;

    root.appendChild(slab(sector.short + ' · ' + act.name.split(' - ')[0],
                          s.companyName, 'slab--wide'));

    root.appendChild(slab('Mes', s.turn + ' / ' + G.CONFIG.TURNS));

    var goWrap = D.el('span');
    goWrap.textContent = U.fmtGo(s.goes) + ' GOes';
    var goSlab = slab('Caja', goWrap, 'slab--go' + (s.goes < 0 ? ' slab--neg' : ''));
    if (last) {
      var d = D.el('div', 'slab__k ' + (last.profit >= 0 ? 't-good' : 't-bad'));
      d.textContent = U.fmtSigned(last.profit) + ' el mes pasado';
      goSlab.appendChild(d);
    }
    root.appendChild(goSlab);

    var pips = D.el('div', 'pips');
    for (var i = 0; i < s.focusMax; i++) {
      pips.appendChild(D.el('span', 'pip' + (i < s.focus ? ' is-on' : '')));
    }
    root.appendChild(slab('Foco del CEO', pips));

    root.appendChild(slab('Equipo',
      s.people.length + ' personas · ' + s.agents.length + ' agentes'));

    var backTone = s.backlogTotal > 30 ? 'slab--neg' : '';
    root.appendChild(slab('Atrasado', Math.round(s.backlogTotal) + ' ' + sector.unitPlural, backTone));
  }

  function kpi(k, value, max, tone, delta, hint) {
    var n = D.el('div', 'kpi');
    n.title = hint || '';
    n.appendChild(D.el('div', 'kpi__k', k));
    var v = D.el('div', 'kpi__v', String(Math.round(value)));
    if (delta != null && Math.abs(delta) >= 0.1) {
      var dd = D.el('span', 'kpi__d ' + (delta > 0 ? 't-good' : 't-bad'));
      dd.textContent = ' ' + U.fmtSigned(delta, true);
      v.appendChild(dd);
    }
    n.appendChild(v);
    n.appendChild(D.meter(value, max, tone));
    return n;
  }

  function renderKpis(root, s) {
    D.clear(root);
    var last = s.last;
    var ceil = S.agentCeiling(s);

    root.appendChild(kpi('Reputación', s.reputacion, 100,
      s.reputacion > 60 ? 'good' : (s.reputacion < 30 ? 'bad' : 'warn'),
      last ? last.repDelta : null,
      'Lo que el mercado cree que podés entregar. Se gana cumpliendo con calidad.'));

    root.appendChild(kpi('Cultura', s.cultura, 100,
      s.cultura > 65 ? 'good' : (s.cultura < 35 ? 'bad' : 'warn'),
      last ? last.cultDelta : null,
      'Clima y sentido. Cae con sobrecarga y con gente atrapada en rutina.'));

    root.appendChild(kpi('Calidad del dato', s.dataQuality, 100,
      s.dataQuality > 60 ? 'good' : (s.dataQuality < 30 ? 'bad' : 'warn'), null,
      'Multiplica la eficacia de todos los agentes. Sin dato limpio, la IA se equivoca más rápido.'));

    root.appendChild(kpi('Valor estratégico', s.valorEstrategico, 100, 'mag',
      last ? last.veDelta : null,
      'Se acumula solo cuando tu gente hace trabajo de estrategia. Abre contratos premium y productos propios.'));

    root.appendChild(kpi('Deuda operativa', s.deuda, 100,
      s.deuda > 40 ? 'bad' : (s.deuda > 20 ? 'warn' : 'slate'), null,
      'Parches, planillas e integraciones caseras. Se come capacidad y plata todos los meses.'));

    var ceilNode = kpi('Techo de la IA', ceil * 100, 120,
      ceil >= 0.85 ? 'good' : (ceil >= 0.6 ? 'warn' : 'bad'), null,
      'Cuánto de su capacidad puede usar un agente. Sin ERP agéntico sugiere; con el Agentic Bus ejecuta.');
    root.appendChild(ceilNode);
  }

  function renderTicker(root, s) {
    D.clear(root);
    var lines = s.log.slice(-40).reverse();
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      var n = D.el('div', 'line');
      n.appendChild(D.el('span', 'turn', 'M' + U.pad(l.turn, 2, '0')));
      n.appendChild(D.el('span', l.tone, l.text));
      root.appendChild(n);
    }
    if (!lines.length) root.appendChild(D.el('div', 'line dim', 'Todavía no pasó nada. Empezá a mover el tablero.'));
  }

  function renderFooter(root, s, onEndTurn) {
    D.clear(root);
    var hint = D.el('div', 'small mist grow');
    var left = G.Clock ? G.Clock.daysLeft() : 30;
    if (s.focus > 0) {
      hint.textContent = 'Te quedan ' + s.focus + ' de ' + s.focusMax +
        ' acciones y ' + left + ' días de mes. El foco no se acumula: lo que no usás, se pierde.';
    } else {
      hint.textContent = 'Sin foco. Dejá correr el mes o saltá al cierre para ver cómo salió la operación.';
    }
    if (s.focusMax < G.CONFIG.FOCUS_MAX) {
      hint.textContent += ' Un Team Lead o un Estratega en el equipo te devuelven una decisión por mes.';
    }
    root.appendChild(hint);
    root.appendChild(D.el('div', 'small slate', 'Seed ' + s.seed));
    root.appendChild(D.btn('SALTAR AL CIERRE >>', 'btn--go btn--big', onEndTurn));
  }

  /* ---------------- reloj ----------------
     Se pinta entero cuando cambia el estado y después se refresca
     solo por dentro (ancho de la barra y número de día), 60 veces
     por segundo. Volver a construir el DOM en cada frame sería
     tirar basura al recolector para nada. */

  var clockRefs = null;

  function renderClock(root, s, onSpeed, onSkip) {
    D.clear(root);
    clockRefs = null;
    if (!G.Clock) return;

    var ctl = D.el('div', 'clock__ctl');
    var btns = [];
    for (var i = 0; i < G.Clock.SPEEDS.length; i++) {
      (function (sp) {
        var b = D.btn(sp.label, 'btn--sm btn--speed', function () { onSpeed(sp.id); }, false,
                      sp.name + (sp.id === 0 ? ' (espacio)' : ''));
        btns.push(b);
        ctl.appendChild(b);
      })(G.Clock.SPEEDS[i]);
    }
    root.appendChild(ctl);

    var wrap = D.el('div', 'clock__bar');
    var fill = D.el('span', 'clock__fill');
    wrap.appendChild(fill);

    /* marcas de semana: el mes se lee de un vistazo */
    for (var w = 1; w < 4; w++) {
      var tick = D.el('span', 'clock__week');
      tick.style.left = (w * 25) + '%';
      wrap.appendChild(tick);
    }

    /* si hay algo pendiente este mes, se avisa: no es spoiler,
       es la agenda. Saber que viene algo es parte de la tensión. */
    var alarm = D.el('span', 'clock__alarm', '!');
    alarm.style.display = 'none';
    wrap.appendChild(alarm);

    var label = D.el('span', 'clock__label');
    wrap.appendChild(label);
    root.appendChild(wrap);

    var state = D.el('div', 'clock__state');
    root.appendChild(state);

    root.appendChild(D.btn('SALTAR >>', 'btn--sm btn--go', onSkip, false,
                           'Salta al cierre del mes (Enter)'));

    clockRefs = { fill: fill, label: label, state: state, alarm: alarm, btns: btns, s: s };
    updateClock(s);
  }

  function updateClock(s, eventDay) {
    if (!clockRefs || !G.Clock) return;
    var C = G.Clock;
    clockRefs.fill.style.width = Math.round(C.progress() * 100) + '%';
    clockRefs.label.textContent = 'DÍA ' + U.pad(C.day(), 2, '0') + ' / 30';

    var paused = !C.running();
    clockRefs.fill.classList.toggle('is-paused', paused);
    clockRefs.state.textContent = C.held() ? 'EN ESPERA'
                                : (C.speed === 0 ? 'EN PAUSA' : C.SPEEDS[C.speed].name);
    clockRefs.state.className = 'clock__state' + (paused ? ' t-amber' : ' t-cyan');

    for (var i = 0; i < clockRefs.btns.length; i++) {
      clockRefs.btns[i].classList.toggle('is-active', i === C.speed);
    }

    var st = s || clockRefs.s;
    if (st && st.pendingEvent && eventDay) {
      clockRefs.alarm.style.display = '';
      clockRefs.alarm.style.left = Math.min(97, (eventDay / C.DAYS_PER_MONTH) * 100) + '%';
      clockRefs.alarm.classList.toggle('is-near', C.day() >= eventDay - 3);
    } else {
      clockRefs.alarm.style.display = 'none';
    }
  }

  G.Hud = {
    renderTopbar: renderTopbar,
    renderKpis: renderKpis,
    renderTicker: renderTicker,
    renderFooter: renderFooter,
    renderClock: renderClock,
    updateClock: updateClock
  };
})(globalThis.GOES || (globalThis.GOES = {}));
