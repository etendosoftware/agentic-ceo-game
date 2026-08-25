/* Modales: decisión del mes, cierre de mes, final de partida, ranking y ayuda. */
(function (G) {
  'use strict';

  var D = G.D, U = G.U, S = G.State, WM = G.WORK_META;

  function overlay(cls) {
    var o = D.el('div', 'overlay');
    var m = D.el('div', 'modal ' + (cls || ''));
    o.appendChild(m);
    return { root: o, box: m };
  }

  /* Con el reloj corriendo, abrir un modal tiene que congelar el mes:
     nadie quiere leer una decisión mientras se le van los días. El
     hold es por cantidad de overlays abiertos, así que anidar dos
     modales y cerrar uno no reanuda el tiempo antes de tiempo. */
  function syncClockHold() {
    if (!G.Clock) return;
    var open = document.querySelectorAll('#overlays .overlay').length;
    if (open > 0) G.Clock.hold('modal'); else G.Clock.release('modal');
  }

  function mount(node) {
    document.getElementById('overlays').appendChild(node);
    syncClockHold();
    return node;
  }

  function close(node) {
    if (node && node.parentNode) node.parentNode.removeChild(node);
    syncClockHold();
  }

  /* ---------------- decisión del mes ---------------- */

  function eventModal(s, onChoose) {
    var ev = G.Sim.eventById(s.pendingEvent);
    if (!ev) { onChoose(-1); return null; }
    var o = overlay();
    o.box.appendChild(D.el('div', 'modal__speaker', ev.speaker + ' · mes ' + s.turn));
    o.box.appendChild(D.el('h2', null, ev.title));
    o.box.appendChild(D.el('div', 'modal__text', ev.text));

    for (var i = 0; i < ev.choices.length; i++) {
      var ch = ev.choices[i];
      var b = D.el('button', 'choice');
      b.appendChild(D.el('div', 'choice__label', ch.label));
      b.appendChild(D.el('div', 'choice__hint', ch.hint));
      D.on(b, 'click', (function (idx, node) {
        return function () { close(node); onChoose(idx); };
      })(i, o.root));
      o.box.appendChild(b);
    }
    return mount(o.root);
  }

  /* ---------------- cierre de mes ---------------- */

  function workSplitBar(h) {
    var track = D.el('div', 'bar-track');
    track.style.height = '16px';
    var total = Math.max(0.01, h.doneByHuman + h.doneByAgent);
    var a = D.el('span', 'bar-seg bar-seg--h');
    a.style.width = (h.doneByHuman / total * 100) + '%';
    a.title = 'Personas: ' + h.doneByHuman + ' unidades';
    var b = D.el('span', 'bar-seg bar-seg--a');
    b.style.width = (h.doneByAgent / total * 100) + '%';
    b.title = 'Agentes: ' + h.doneByAgent + ' unidades';
    track.appendChild(a);
    track.appendChild(b);
    return track;
  }

  function classTable(h) {
    var t = D.el('table', 'tbl');
    var head = D.el('tr');
    ['Naturaleza', 'Personas', 'Agentes', 'Total'].forEach(function (x) { head.appendChild(D.el('th', null, x)); });
    t.appendChild(head);
    for (var i = 0; i < G.WORK.length; i++) {
      var c = G.WORK[i];
      var tr = D.el('tr');
      var nameCell = D.el('td');
      var sw = D.el('span', 'swatch');
      sw.style.background = WM[c].color;
      sw.style.marginRight = '4px';
      nameCell.appendChild(sw);
      nameCell.appendChild(document.createTextNode(WM[c].name));
      tr.appendChild(nameCell);
      tr.appendChild(D.el('td', null, String(h.humanByClass[c])));
      tr.appendChild(D.el('td', null, String(h.agentByClass[c])));
      tr.appendChild(D.el('td', 't-white', String(h.byClass[c])));
      t.appendChild(tr);
    }
    return t;
  }

  /* Una lectura por mes: el juego te dice qué está pasando y por qué.
     Es el canal principal por el que se transmite el modelo mental. */
  function monthInsight(s, h) {
    if (h.incidents > 0) {
      return { tone: 'bad', text: 'Hubo ' + h.incidents + ' incidente(s) de IA. Un agente sin supervisión ' +
        'no es más barato: es más caro, solo que la factura llega en reputación.' };
    }
    if (h.dropped > 6) {
      return { tone: 'bad', text: 'Se cayeron ' + Math.round(h.dropped) + ' unidades de trabajo. ' +
        'Eso es plata que ya no vas a facturar y clientes que empiezan a mirar a otro lado.' };
    }
    if (h.utilization > 0.98 && s.cultura < 55) {
      return { tone: 'warn', text: 'Tu equipo trabajó al ' + Math.round(h.utilization * 100) +
        '% con la cultura en ' + Math.round(s.cultura) + '. Así se pierde gente, y la gente se va con lo que sabe.' };
    }
    if (h.humanRoutineShare > 0.45) {
      return { tone: 'warn', text: 'El ' + Math.round(h.humanRoutineShare * 100) +
        '% del tiempo de tu gente se fue en rutina. Ese tiempo no genera experiencia ni estrategia: es el primer candidato a automatizar.' };
    }
    if (h.ceiling < 0.6 && s.agents.length >= 2) {
      return { tone: 'warn', text: 'Tus agentes trabajaron al ' + Math.round(h.ceiling * 100) +
        '% de su capacidad. Sin un ERP sobre el que ejecutar, la IA queda en modo sugerencia.' };
    }
    if (h.byClass.estrategia < 1 && s.turn > 6) {
      return { tone: 'warn', text: 'Este mes no se hizo trabajo de estrategia. La empresa avanza, ' +
        'pero nadie está decidiendo hacia dónde.' };
    }
    if (h.agentShareCraft > 0.7) {
      return { tone: 'warn', text: 'Los agentes hicieron el ' + Math.round(h.agentShareCraft * 100) +
        '% de la ejecución y la relación con clientes. La calidad ya lo está sintiendo: ahí hace falta criterio humano.' };
    }
    if (h.profit > 0 && h.quality > 0.82 && h.humanRoutineShare < 0.3) {
      return { tone: 'good', text: 'Mes redondo: rentable, con calidad alta y con tu gente lejos de la rutina. ' +
        'Ese es el patrón que sostiene una empresa agéntica.' };
    }
    if (h.veDelta > 1.5) {
      return { tone: 'good', text: 'El valor estratégico subió ' + h.veDelta + '. Estás convirtiendo ' +
        'capacidad liberada en propuesta de valor, que es donde está el negocio grande.' };
    }
    return { tone: 'info', text: 'Mes sin sobresaltos. Buen momento para invertir en lo que todavía no tenés.' };
  }

  function reportModal(s, onClose) {
    var h = s.last;
    if (!h) { onClose(); return null; }
    var o = overlay('modal--wide');
    o.box.appendChild(D.el('div', 'modal__speaker', 'Cierre del mes ' + h.turn));
    var head = D.el('div', 'row');
    head.appendChild(D.el('h2', null, U.fmtSigned(h.profit) + ' GOes'));
    head.appendChild(D.el('div', 'small mist', 'facturado ' + U.fmtGo(h.revenue) +
      ' · costos ' + U.fmtGo(h.costs)));
    o.box.appendChild(head);

    var ins = monthInsight(s, h);
    o.box.appendChild(D.el('div', 'verdict ' + ins.tone, ins.text));

    var grid = D.el('div', 'wr-grid');

    var p1 = D.el('div', 'panel panel--flat');
    p1.appendChild(D.el('div', 'panel__title', 'Quién hizo el trabajo'));
    p1.appendChild(workSplitBar(h));
    var lg = D.el('div', 'legend');
    lg.style.marginTop = '4px';
    [['Personas ' + h.doneByHuman, 'var(--cyan)'], ['Agentes ' + h.doneByAgent, 'var(--magenta)']]
      .forEach(function (l) {
        var it = D.el('span', 'legend__i');
        var sw = D.el('span', 'swatch'); sw.style.background = l[1];
        it.appendChild(sw); it.appendChild(D.el('span', 'slate', l[0]));
        lg.appendChild(it);
      });
    p1.appendChild(lg);
    var ctw = D.el('div', 'tbl-wrap'); ctw.appendChild(classTable(h)); p1.appendChild(ctw);
    grid.appendChild(p1);

    var p2 = D.el('div', 'panel panel--flat');
    p2.appendChild(D.el('div', 'panel__title', 'Operación'));
    p2.appendChild(D.kv('Demanda del mes', String(h.demand)));
    p2.appendChild(D.kv('Entregado', String(h.done), 'good'));
    p2.appendChild(D.kv('Ritmo vs demanda', Math.round(h.flowLevel * 100) + '%',
                        h.flowLevel > 0.9 ? 'good' : 'warn'));
    p2.appendChild(D.kv('Calidad', Math.round(h.quality * 100) + '%',
                        h.quality > 0.8 ? 'good' : (h.quality < 0.65 ? 'bad' : 'warn')));
    p2.appendChild(D.kv('Atrasado', String(h.backlog), h.backlog > 25 ? 'bad' : null));
    p2.appendChild(D.kv('Perdido', String(h.dropped), h.dropped > 4 ? 'bad' : null));
    p2.appendChild(D.kv('Carga del equipo', Math.round(h.utilization * 100) + '%',
                        h.utilization > 0.95 ? 'bad' : null));
    p2.appendChild(D.kv('Rutina en manos humanas', Math.round(h.humanRoutineShare * 100) + '%',
                        h.humanRoutineShare > 0.4 ? 'bad' : 'good'));
    grid.appendChild(p2);

    var p3 = D.el('div', 'panel panel--flat');
    p3.appendChild(D.el('div', 'panel__title', 'Indicadores'));
    p3.appendChild(D.kv('Reputación', h.reputacion + ' (' + U.fmtSigned(h.repDelta, true) + ')',
                        h.repDelta >= 0 ? 'good' : 'bad'));
    p3.appendChild(D.kv('Cultura', h.cultura + ' (' + U.fmtSigned(h.cultDelta, true) + ')',
                        h.cultDelta >= 0 ? 'good' : 'bad'));
    p3.appendChild(D.kv('Valor estratégico', h.valorEstrategico + ' (' + U.fmtSigned(h.veDelta, true) + ')',
                        h.veDelta >= 0 ? 'good' : 'bad'));
    p3.appendChild(D.kv('Calidad del dato', String(h.dataQuality)));
    p3.appendChild(D.kv('Deuda operativa', String(h.deuda), h.deuda > 30 ? 'bad' : null));
    p3.appendChild(D.kv('Techo de la IA', Math.round(h.ceiling * 100) + '%'));
    if (h.quits) p3.appendChild(D.kv('Renuncias', String(h.quits), 'bad'));
    if (h.incidents) p3.appendChild(D.kv('Incidentes de IA', String(h.incidents), 'bad'));
    grid.appendChild(p3);

    o.box.appendChild(grid);

    var foot = D.el('div', 'row');
    foot.appendChild(D.el('div', 'small slate grow',
      'Mes ' + h.turn + ' de ' + G.CONFIG.TURNS + ' · ' + S.actOf(s.turn).hint));
    var b = D.btn('SEGUIR >>', 'btn--go btn--big', function () { close(o.root); onClose(); });
    foot.appendChild(b);
    o.box.appendChild(foot);
    var node = mount(o.root);
    b.focus();
    return node;
  }

  /* ---------------- final de partida ---------------- */

  var REASONS = {
    completo: 'Dos años completos. Ahora sí: ¿qué empresa construiste?',
    quiebra: 'La caja no dio. La empresa cerró.',
    reputacion: 'La reputación se derrumbó. Ya nadie te confía trabajo.',
    cultura: 'La cultura colapsó. Se fue la gente y con ella todo lo que sabía.',
    'sin-equipo': 'Te quedaste sin nadie. Una empresa sin personas no es una empresa.'
  };

  function endModal(s, opts) {
    var sc = s.ended.score;
    var o = overlay('modal--wide');
    o.box.appendChild(D.el('div', 'modal__speaker', REASONS[s.ended.reason] || 'Fin de la partida'));

    var head = D.el('div', 'row');
    head.appendChild(D.el('div', 'score-big', String(sc.total)));
    var badge = D.el('div', 'tier-badge', sc.tier.code);
    head.appendChild(badge);
    var t = D.el('div', 'col');
    t.appendChild(D.el('h3', null, sc.tier.name));
    t.appendChild(D.el('div', 'small mist', sc.tier.desc));
    head.appendChild(t);
    o.box.appendChild(head);

    var grid = D.el('div', 'wr-grid');

    var p1 = D.el('div', 'panel panel--flat');
    p1.appendChild(D.el('div', 'panel__title', 'Cómo se compone el Índice Agéntico'));
    for (var i = 0; i < sc.parts.length; i++) {
      var part = sc.parts[i];
      var r = D.el('div', 'bar-row');
      r.appendChild(D.el('span', 'mist', part.label));
      var tr = D.el('div', 'bar-track');
      var f = D.el('span', 'bar-seg bar-seg--h');
      f.style.width = part.value + '%';
      tr.appendChild(f);
      r.appendChild(tr);
      r.appendChild(D.el('span', 't-white', part.value + ' x' + part.weight));
      p1.appendChild(r);
    }
    p1.appendChild(D.el('div', 'panel__title', 'Multiplicadores'));
    p1.appendChild(D.kv('Hibridez del equipo', Math.round(sc.hibridez * 100) + '%',
                        sc.hibridez > 0.6 ? 'good' : 'warn'));
    p1.appendChild(D.kv('Elevación de las personas', Math.round(sc.elevacion * 100) + '%',
                        sc.elevacion > 0.45 ? 'good' : 'warn'));
    p1.appendChild(D.kv('Multiplicador final', 'x' + sc.mult, 'cyan'));
    if (sc.penal) p1.appendChild(D.kv('Penalizaciones', '-' + sc.penal, 'bad'));
    grid.appendChild(p1);

    var p2 = D.el('div', 'panel panel--flat');
    p2.appendChild(D.el('div', 'panel__title', 'La empresa que dejaste'));
    p2.appendChild(D.kv('Personas', String(sc.stats.headcount)));
    p2.appendChild(D.kv('En roles estratégicos', String(sc.stats.rolesEstrategicos)));
    p2.appendChild(D.kv('Agentes', String(sc.stats.agentes)));
    p2.appendChild(D.kv('Módulos de Etendo', sc.stats.modulos + ' / ' + G.MODULES.length));
    p2.appendChild(D.kv('Líneas propias', String(sc.stats.productos)));
    p2.appendChild(D.kv('Trabajo hecho por personas', String(sc.stats.trabajoHumano)));
    p2.appendChild(D.kv('Trabajo hecho por agentes', String(sc.stats.trabajoAgentes)));
    p2.appendChild(D.kv('Rutina humana promedio', Math.round(sc.stats.rutinaHumanaProm * 100) + '%',
                        sc.stats.rutinaHumanaProm < 0.3 ? 'good' : 'warn'));
    p2.appendChild(D.kv('Productividad por integrante', String(sc.stats.throughput)));
    p2.appendChild(D.kv('Incidentes de IA', String(sc.stats.incidentes), sc.stats.incidentes ? 'bad' : 'good'));
    p2.appendChild(D.kv('Renuncias', String(sc.stats.renuncias), sc.stats.renuncias ? 'bad' : 'good'));
    p2.appendChild(D.kv('Decisiones tomadas', String(sc.stats.acciones)));
    grid.appendChild(p2);

    var p3 = D.el('div', 'panel panel--flat');
    p3.appendChild(D.el('div', 'panel__title', 'Lo que dicen los números'));
    for (var v = 0; v < sc.verdicts.length; v++) {
      p3.appendChild(D.el('div', 'verdict ' + sc.verdicts[v].tone, sc.verdicts[v].text));
    }
    grid.appendChild(p3);

    o.box.appendChild(grid);

    /* El puntaje real —Índice x multiplicador de Etendo— va acá,
       inmediatamente después de los veredictos: es el momento en que
       el jugador ya entendió el juego y le importa el número. */
    if (G.Promo) o.box.appendChild(G.Promo.endBlock(s, sc));

    if (opts && opts.rank) {
      var rk = D.el('div', 'small t-cyan');
      var e = opts.rank.entry;
      rk.textContent = 'Puesto ' + opts.rank.position + ' de ' + opts.rank.total +
        ' en tu ranking local · ' + e.final + ' puntos finales · huella ' + e.fp;
      o.box.appendChild(rk);
    }

    var foot = D.el('div', 'row');
    foot.appendChild(D.el('div', 'small slate grow', 'Seed ' + s.seed + ' · ' +
      G.sectorById(s.sectorId).name + '. Compartí la seed para que otro juegue la misma partida.'));
    foot.appendChild(D.btn('Ver ranking', 'btn--sm', function () { leaderboardModal(s.sectorId); }));
    foot.appendChild(D.btn('Misma seed', 'btn--sm', function () { close(o.root); opts.onReplay(s.seed); }));
    foot.appendChild(D.btn('JUGAR DE NUEVO', 'btn--go btn--big', function () { close(o.root); opts.onRestart(); }));
    o.box.appendChild(foot);
    return mount(o.root);
  }

  /* ---------------- ranking ---------------- */

  function leaderboardModal(sectorId) {
    var o = overlay();
    o.box.appendChild(D.el('div', 'modal__speaker', 'Ranking local'));
    o.box.appendChild(D.el('h2', null, 'Índice Agéntico'));

    var rows = G.Ranking.top(15, null);
    if (!rows.length) {
      o.box.appendChild(D.el('div', 'small mist', 'Todavía no hay partidas terminadas.'));
    } else {
      var t = D.el('table', 'tbl');
      var head = D.el('tr');
      ['#', 'CEO', 'Empresa', 'Rubro', 'Final', 'Índice', 'Etendo', 'Rango', 'Seed'].forEach(function (h) {
        head.appendChild(D.el('th', null, h));
      });
      t.appendChild(head);
      for (var i = 0; i < rows.length; i++) {
        var e = rows[i];
        var tr = D.el('tr');
        if (sectorId && e.sector === sectorId) tr.style.background = 'var(--ink3)';
        tr.appendChild(D.el('td', null, String(i + 1)));
        tr.appendChild(D.el('td', 't-white', e.name));
        tr.appendChild(D.el('td', null, e.company));
        tr.appendChild(D.el('td', 'slate', G.sectorById(e.sector).short));
        tr.appendChild(D.el('td', 't-cyan', String(G.Ranking.finalOf(e))));
        tr.appendChild(D.el('td', 'slate', String(e.score)));
        tr.appendChild(realCell(e));
        tr.appendChild(D.el('td', 't-magenta', e.tier));
        tr.appendChild(D.el('td', 'slate', e.seed));
        t.appendChild(tr);
      }
      var lw = D.el('div', 'tbl-wrap'); lw.appendChild(t); o.box.appendChild(lw);
    }

    var note = D.el('div', 'small slate');
    note.textContent = 'El puntaje final es el Índice Agéntico de la partida multiplicado por lo que ' +
      'hiciste en tu Etendo real. La partida se guarda con su seed y el registro completo de decisiones, ' +
      'así que un servidor puede re-simularla y validar el Índice; la actividad real la valida el ' +
      'propio Etendo. Nadie le cree al cliente por ninguno de los dos lados.';
    o.box.appendChild(note);

    var foot = D.el('div', 'row');
    if (G.Promo) {
      var b = G.Rewards.bonus(false);
      foot.appendChild(D.el('div', 'small ' + (b.doneCount ? 't-cyan' : 't-amber'),
        b.doneCount ? ('Tu multiplicador Etendo: x' + b.mult)
                    : 'Sin cuenta real vinculada competís con el multiplicador en x1.'));
      foot.appendChild(D.btn(b.doneCount ? 'Misiones Etendo' : 'SUBIR MI MULTIPLICADOR', 'btn--go',
        function () { G.Promo.linkModal(); }));
    }
    foot.appendChild(D.el('div', 'grow'));
    foot.appendChild(D.btn('Cerrar', 'btn--go', function () { close(o.root); }));
    o.box.appendChild(foot);
    return mount(o.root);
  }

  /* Estado del vínculo con Etendo Go de cada entrada del ranking.
     Se distingue verificado de declarado: si no, el ranking premia
     al que miente y deja de significar nada. */
  function realCell(e) {
    var r = e.real;
    if (!r || !r.missions || !r.missions.length) return D.el('td', 'slate', '—');
    var ver = (r.missionsVerified || []).length;
    var td = D.el('td', ver ? 't-green' : 't-warn');
    td.textContent = 'x' + r.mult + (ver ? ' \u2713' : ' ~') + ' ' + r.missions.length + '/' +
                     G.REAL_MISSIONS.length;
    td.title = ver ? (ver + ' hito(s) verificado(s) por Etendo Go')
                   : 'Hitos declarados por el jugador, sin verificar';
    return td;
  }

  /* ---------------- ayuda ---------------- */

  function helpModal() {
    var o = overlay('modal--wide');
    o.box.appendChild(D.el('div', 'modal__speaker', 'Cómo se juega'));
    o.box.appendChild(D.el('h2', null, 'Sos el CEO. Tenés 24 meses y 2 decisiones por mes.'));
    o.box.appendChild(D.el('div', 'modal__text',
      'Ese es el recurso escaso: el foco. Se recupera delegando — un Team Lead y un Estratega ' +
      'en el equipo te devuelven una decisión por mes cada uno, hasta cuatro.'));
    o.box.appendChild(D.el('div', 'modal__text',
      'El mes corre solo: 30 días que avanzan mientras decidís. Podés pausar cuando ' +
      'quieras (ESPACIO), frenar o acelerar el reloj (- y +) según cuánto tengas que ' +
      'mirar, o saltar al cierre (ENTER). ' +
      'La decisión del mes no espera al balance: entra en caliente el día que le toca ' +
      'y congela el reloj hasta que la resuelvas.'));

    var grid = D.el('div', 'wr-grid');

    var p1 = D.el('div', 'panel panel--flat');
    p1.appendChild(D.el('div', 'panel__title', 'Las cuatro naturalezas del trabajo'));
    for (var i = 0; i < G.WORK.length; i++) {
      var c = G.WORK[i];
      var r = D.el('div');
      var sw = D.el('span', 'swatch');
      sw.style.background = WM[c].color;
      sw.style.marginRight = '4px';
      var h = D.el('div', 'small t-white');
      h.appendChild(sw);
      h.appendChild(document.createTextNode(WM[c].name.toUpperCase()));
      r.appendChild(h);
      r.appendChild(D.el('div', 'small mist', WM[c].desc));
      p1.appendChild(r);
    }
    grid.appendChild(p1);

    var p2 = D.el('div', 'panel panel--flat');
    p2.appendChild(D.el('div', 'panel__title', 'Las tres reglas que importan'));
    p2.appendChild(D.el('div', 'verdict good',
      '1. Los agentes no reemplazan personas: les sacan la rutina de encima. Cuando la rutina está cubierta, ' +
      'tu gente hace ejecución, relación y estrategia, gana experiencia y puede ascender.'));
    p2.appendChild(D.el('div', 'verdict warn',
      '2. Un agente sin ERP agéntico rinde al 45%: puede analizar y proponer, pero no ejecutar. ' +
      'Etendo es lo que le da manos, permisos y trazas.'));
    p2.appendChild(D.el('div', 'verdict bad',
      '3. Toda flota de agentes necesita supervisión humana. Sin gobierno, derivan, se equivocan ' +
      'y te cuestan reputación y plata.'));
    grid.appendChild(p2);

    var p3 = D.el('div', 'panel panel--flat');
    p3.appendChild(D.el('div', 'panel__title', 'Cómo se gana'));
    p3.appendChild(D.el('div', 'small mist',
      'El puntaje final —el Índice Agéntico— pesa patrimonio, reputación, cultura, valor estratégico ' +
      'y eficiencia. Cultura y valor estratégico juntos pesan más que la plata. Además hay dos ' +
      'multiplicadores: hibridez (equipo humano y flota de agentes en proporción sana) y elevación ' +
      '(cuánta de tu gente terminó en roles estratégicos). No se puede ganar solo con caja, ni solo ' +
      'automatizando, ni solo contratando.'));
    p3.appendChild(D.el('div', 'panel__title', 'Controles'));
    p3.appendChild(D.kv('V o TAB', 'alterna oficina / war room'));
    p3.appendChild(D.kv('1 a 6', 'cambia de panel de acción'));
    p3.appendChild(D.kv('ESPACIO', 'pausa / reanuda el mes'));
    p3.appendChild(D.kv('+ y -', 'acelera o frena el reloj'));
    p3.appendChild(D.kv('ENTER', 'salta al cierre del mes'));
    p3.appendChild(D.kv('H', 'esta ayuda'));
    p3.appendChild(D.kv('L', 'ranking'));
    p3.appendChild(D.kv('E', 'misiones en tu Etendo real'));
    grid.appendChild(p3);

    o.box.appendChild(grid);

    o.box.appendChild(D.el('div', 'panel__title', 'Y una cuarta regla, que es del mundo real'));
    o.box.appendChild(D.el('div', 'modal__text',
      'El ERP de este juego existe: es Etendo Go, es gratis y lo podés tener andando en tu empresa ' +
      'esta tarde. Cada cosa que hacés en tu cuenta real —cargar un cliente, emitir una factura, ' +
      'conectarle un asistente de IA— suma puntos acá, multiplica tu Índice Agéntico hasta un ' +
      Math.round(G.Rewards.MAX_MULT * 100) + '% y te da ventajas de arranque en la próxima partida. ' +
      'El simulador te enseña la tesis; tu Etendo te la demuestra.'));
    var hfoot = D.el('div', 'row');
    if (G.Promo) hfoot.appendChild(D.btn('Ver misiones Etendo', 'btn--go', function () { G.Promo.linkModal(); }));
    hfoot.appendChild(D.el('div', 'grow'));
    hfoot.appendChild(D.btn('Entendido', 'btn--go btn--big', function () { close(o.root); }));
    o.box.appendChild(hfoot);
    return mount(o.root);
  }

  function toast(msg, tone) {
    var t = D.el('div', 'panel');
    t.style.position = 'fixed';
    t.style.left = '50%';
    t.style.bottom = '16px';
    t.style.transform = 'translateX(-50%)';
    t.style.zIndex = '60';
    var color = tone === 'bad' ? 'var(--red)' : (tone === 'warn' ? 'var(--amber)' : 'var(--cyan)');
    var cls = tone === 'bad' ? 't-bad' : (tone === 'warn' ? 't-amber' : 't-cyan');
    t.style.borderColor = color;
    t.appendChild(D.el('div', 'small ' + cls, msg));
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  }

  G.Modals = {
    /* expuestos para que otros módulos de UI (por ejemplo el puente
       con Etendo Go) usen el mismo chrome de modales y el mismo
       manejo de pausa, en vez de inventarse otro */
    overlay: overlay,
    mount: mount,
    close: close,
    eventModal: eventModal,
    reportModal: reportModal,
    endModal: endModal,
    leaderboardModal: leaderboardModal,
    helpModal: helpModal,
    toast: toast
  };
})(globalThis.GOES || (globalThis.GOES = {}));
