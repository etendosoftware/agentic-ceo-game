/* ---------------------------------------------------------------
 * Vista WAR ROOM: la misma empresa, pero en números.
 *
 * La oficina se mira; el war room se lee. Acá está lo que un CEO
 * necesita para decidir: dónde falta capacidad, quién está quemado,
 * qué agente no rinde y por qué, y cómo se está repartiendo el
 * tiempo de las personas entre rutina y criterio.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var D = G.D, U = G.U, S = G.State, WORK = G.WORK, WM = G.WORK_META;

  function panel(title, right) {
    var p = D.el('div', 'panel panel--flat');
    var t = D.el('div', 'panel__title');
    t.appendChild(D.el('span', null, title));
    if (right) t.appendChild(D.el('span', 'slate', right));
    p.appendChild(t);
    return p;
  }

  function barRow(label, human, agent, need, unitLabel) {
    var r = D.el('div', 'bar-row');
    r.appendChild(D.el('span', 'mist', label));
    var track = D.el('div', 'bar-track');
    var total = Math.max(need, human + agent, 0.01);
    var segH = D.el('span', 'bar-seg bar-seg--h');
    segH.style.width = (human / total * 100) + '%';
    var segA = D.el('span', 'bar-seg bar-seg--a');
    segA.style.width = (agent / total * 100) + '%';
    track.appendChild(segH);
    track.appendChild(segA);
    /* hueco: demanda que nadie puede cubrir */
    var gap = Math.max(0, need - human - agent);
    if (gap > 0) {
      var segG = D.el('span', 'bar-seg bar-seg--gap');
      segG.style.width = (gap / total * 100) + '%';
      track.appendChild(segG);
    }
    r.appendChild(track);
    var tone = gap > need * 0.15 ? 't-bad' : 't-good';
    r.appendChild(D.el('span', tone, Math.round(human + agent) + '/' + Math.round(need) + (unitLabel || '')));
    return r;
  }

  function queuePanel(s) {
    var fc = G.Capacity.forecast(s);
    var p = panel('Pronóstico del mes que viene', 'personas / agentes / sin cubrir');
    var bars = D.el('div', 'bars');
    for (var i = 0; i < WORK.length; i++) {
      var c = WORK[i];
      bars.appendChild(barRow(WM[c].name, fc.human[c], fc.agent[c], fc.need[c]));
    }
    p.appendChild(bars);

    var legend = D.el('div', 'legend');
    legend.style.marginTop = '8px';
    [['Personas', 'var(--cyan)'], ['Agentes', 'var(--magenta)'], ['Sin cubrir', 'var(--ink3)']]
      .forEach(function (l) {
        var i2 = D.el('span', 'legend__i');
        var sw = D.el('span', 'swatch');
        sw.style.background = l[1];
        i2.appendChild(sw);
        i2.appendChild(D.el('span', 'slate', l[0]));
        legend.appendChild(i2);
      });
    p.appendChild(legend);

    var note = D.el('div', 'small');
    var gapTotal = 0;
    for (var k = 0; k < WORK.length; k++) gapTotal += fc.gap[WORK[k]];
    if (gapTotal > 4) {
      note.className = 'small t-warn';
      note.textContent = 'Te falta capacidad para ' + Math.round(gapTotal) +
        ' unidades de trabajo. Eso son ' + U.fmtGo(gapTotal * G.sectorById(s.sectorId).valuePerWork) +
        ' GOes que no vas a facturar.';
    } else {
      note.className = 'small t-good';
      note.textContent = 'La capacidad alcanza y sobran ' + U.round1(fc.slack) +
        ' de tiempo humano, que se va a estrategia. Buen momento para tomar más trabajo o invertir.';
    }
    p.appendChild(note);
    return p;
  }

  function mixBar(alloc) {
    var track = D.el('div', 'bar-track');
    var total = 0, i;
    for (i = 0; i < WORK.length; i++) total += alloc[WORK[i]] || 0;
    if (total <= 0.01) {
      var idle = D.el('span', 'bar-seg bar-seg--gap');
      idle.style.width = '100%';
      track.appendChild(idle);
      return track;
    }
    for (i = 0; i < WORK.length; i++) {
      var c = WORK[i];
      if (!alloc[c]) continue;
      var seg = D.el('span', 'bar-seg');
      seg.style.width = (alloc[c] / total * 100) + '%';
      seg.style.background = WM[c].color;
      seg.title = WM[c].name + ': ' + Math.round(alloc[c] / total * 100) + '%';
      track.appendChild(seg);
    }
    return track;
  }

  function peoplePanel(s) {
    var p = panel('Personas', s.people.length + ' en el equipo');
    var t = D.el('table', 'tbl');
    var head = D.el('tr');
    ['Nombre', 'Rol', 'Ánimo', 'Carga', 'Exp.', 'En qué trabajó'].forEach(function (h) {
      head.appendChild(D.el('th', null, h));
    });
    t.appendChild(head);

    var sorted = s.people.slice().sort(function (a, b) {
      return G.ROLES_BY_ID[b.role].tier - G.ROLES_BY_ID[a.role].tier || b.xp - a.xp;
    });
    for (var i = 0; i < sorted.length; i++) {
      var pe = sorted[i];
      var role = G.ROLES_BY_ID[pe.role];
      var tr = D.el('tr');
      tr.appendChild(D.el('td', null, pe.name));
      var rt = D.el('td');
      rt.appendChild(D.tag(role.abbr, role.tier >= 4 ? 'mag' : (role.tier >= 3 ? 'amber' : null)));
      tr.appendChild(rt);
      var mt = D.el('td');
      mt.appendChild(D.meter(pe.moral, 100, pe.moral > 60 ? 'good' : (pe.moral < 38 ? 'bad' : 'warn')));
      tr.appendChild(mt);
      var ut = D.el('td');
      ut.appendChild(D.meter(pe.util, 1.2, pe.util > 0.95 ? 'bad' : 'slate'));
      tr.appendChild(ut);
      tr.appendChild(D.el('td', null, String(Math.round(pe.xp))));
      var at = D.el('td');
      at.appendChild(mixBar(pe.lastAlloc || S.emptyWork()));
      tr.appendChild(at);
      t.appendChild(tr);
    }
    var wrap1 = D.el('div', 'tbl-wrap'); wrap1.appendChild(t); p.appendChild(wrap1);

    if (s.last) {
      var rs = s.last.humanRoutineShare;
      var note = D.el('div', 'small ' + (rs > 0.4 ? 't-bad' : (rs < 0.25 ? 't-good' : 't-warn')));
      note.textContent = 'Tu gente pasó el ' + Math.round(rs * 100) +
        '% de su tiempo en rutina. Todo lo que baje ese número sube experiencia, cultura y estrategia.';
      p.appendChild(note);
    }
    return p;
  }

  function agentsPanel(s) {
    var ceil = S.agentCeiling(s);
    var p = panel('Flota de agentes', 'techo ' + Math.round(ceil * 100) + '%');
    if (!s.agents.length) {
      p.appendChild(D.el('div', 'small mist',
        'Todavía no desplegaste ningún agente. Tu equipo está haciendo a mano todo lo repetitivo.'));
      return p;
    }
    var t = D.el('table', 'tbl');
    var head = D.el('tr');
    ['Agente', 'Confiab.', 'Uso', 'Incid.', 'En qué trabajó'].forEach(function (h) {
      head.appendChild(D.el('th', null, h));
    });
    t.appendChild(head);
    for (var i = 0; i < s.agents.length; i++) {
      var a = s.agents[i];
      var def = G.AGENTS_BY_ID[a.def];
      var tr = D.el('tr');
      tr.appendChild(D.el('td', null, G.agentName(def, s.sectorId)));
      var rt = D.el('td');
      rt.appendChild(D.meter(a.reliability, 1, a.reliability > 0.85 ? 'good' : (a.reliability < 0.6 ? 'bad' : 'warn')));
      tr.appendChild(rt);
      var ut = D.el('td');
      ut.appendChild(D.meter(a.util, 1, 'mag'));
      tr.appendChild(ut);
      tr.appendChild(D.el('td', a.incidents ? 't-bad' : null, String(a.incidents)));
      var at = D.el('td');
      at.appendChild(mixBar(a.lastAlloc || S.emptyWork()));
      tr.appendChild(at);
      t.appendChild(tr);
    }
    var wrap2 = D.el('div', 'tbl-wrap'); wrap2.appendChild(t); p.appendChild(wrap2);

    var sup = s.supervisionRatio || 0;
    var note = D.el('div', 'small ' + (sup > 1 ? 't-bad' : 't-good'));
    note.textContent = sup > 1
      ? 'Supervisión insuficiente (' + Math.round(sup * 100) + '% de lo necesario ' +
        'sobre la capacidad humana disponible): los agentes se desvían y los incidentes se multiplican.'
      : 'La flota está gobernada. Los agentes tienen humanos que los miran y los corrigen.';
    p.appendChild(note);

    if (ceil < 0.7) {
      var warn = D.el('div', 'small t-warn');
      warn.textContent = 'Sin el Agentic Bus de Etendo, tus agentes trabajan al ' + Math.round(ceil * 100) +
        '% de su capacidad: analizan y proponen, pero no pueden ejecutar sobre el sistema.';
      p.appendChild(warn);
    }
    return p;
  }

  function etendoPanel(s) {
    var p = panel('Etendo', s.modules.length + ' de ' + G.MODULES.length + ' módulos');
    var list = D.el('div', 'bars');
    for (var i = 0; i < G.MODULES.length; i++) {
      var m = G.MODULES[i];
      var on = s.modules.indexOf(m.id) >= 0;
      var r = D.el('div', 'row row--tight');
      var dot = D.el('span', 'swatch');
      dot.style.background = on ? (m.keystone ? 'var(--magenta)' : 'var(--cyan)') : 'var(--steel)';
      r.appendChild(dot);
      var name = D.el('span', 'small ' + (on ? 't-white' : 'slate'), m.abbr + ' · ' + m.name);
      r.appendChild(name);
      list.appendChild(r);
    }
    p.appendChild(list);
    var mm = S.moduleMonthly(s);
    p.appendChild(D.kv('Licencias por mes', U.fmtGo(mm) + ' GOes'));
    p.appendChild(D.kv('Calidad del dato', Math.round(s.dataQuality) + ' / 100'));
    p.appendChild(D.kv('Techo de agentes', Math.round(S.agentCeiling(s) * 100) + '%'));
    return p;
  }

  function contractsPanel(s) {
    var sector = G.sectorById(s.sectorId);
    var p = panel('Cartera de clientes', s.contracts.length + ' contratos');
    if (!s.contracts.length) {
      p.appendChild(D.el('div', 'small t-bad', 'No tenés contratos activos. Sin demanda no hay facturación.'));
    } else {
      var t = D.el('table', 'tbl');
      var head = D.el('tr');
      ['Cliente', 'Tipo', 'Demanda', 'Valor', 'Meses'].forEach(function (h) { head.appendChild(D.el('th', null, h)); });
      t.appendChild(head);
      for (var i = 0; i < s.contracts.length; i++) {
        var k = s.contracts[i];
        var tt = G.CONTRACT_TYPES_BY_ID[k.type];
        var tr = D.el('tr');
        tr.appendChild(D.el('td', null, k.client));
        tr.appendChild(D.el('td', 'slate', tt.name));
        tr.appendChild(D.el('td', null, '+' + k.demand));
        tr.appendChild(D.el('td', k.valueMul > 1.2 ? 't-good' : null, 'x' + k.valueMul.toFixed(2)));
        tr.appendChild(D.el('td', k.turnsLeft <= 2 ? 't-warn' : null, String(k.turnsLeft)));
        t.appendChild(tr);
      }
      var wrap3 = D.el('div', 'tbl-wrap'); wrap3.appendChild(t); p.appendChild(wrap3);
    }
    if (s.products.length) {
      p.appendChild(D.el('div', 'panel__title', 'Líneas propias'));
      for (var j = 0; j < s.products.length; j++) {
        var prod = G.PRODUCTS_BY_ID[s.products[j]];
        p.appendChild(D.kv(G.productName(prod, s.sectorId), '+' + prod.income + ' GOes/mes', 'good'));
      }
    }
    return p;
  }

  function spark(values, tone) {
    var wrap = D.el('div', 'spark');
    var max = 1;
    for (var i = 0; i < values.length; i++) max = Math.max(max, Math.abs(values[i]));
    for (var j = 0; j < values.length; j++) {
      var b = D.el('span', 'spark__b' + (values[j] < 0 ? ' is-neg' : ''));
      b.style.height = Math.max(1, Math.round(Math.abs(values[j]) / max * 40)) + 'px';
      if (tone) b.style.background = tone;
      b.title = String(values[j]);
      wrap.appendChild(b);
    }
    return wrap;
  }

  function trendCell(title, values, tone, hint) {
    var box = D.el('div', 'trend');
    box.appendChild(D.el('div', 'small slate', title));
    box.appendChild(spark(values, tone));
    var lastV = values[values.length - 1];
    box.appendChild(D.el('div', 'small t-white', String(lastV)));
    if (hint) box.appendChild(D.el('div', 'small mist', hint));
    return box;
  }

  function historyPanel(s) {
    var p = panel('Cómo viene la película', s.history.length + ' meses');
    if (!s.history.length) {
      p.appendChild(D.el('div', 'small mist', 'Cerrá el primer mes para empezar a ver tendencias.'));
      return p;
    }
    var grid = D.el('div', 'trend-grid');
    grid.appendChild(trendCell('Resultado por mes (GOes)',
      s.history.map(function (h) { return h.profit; }), null,
      'Si esto es negativo mucho tiempo, la partida se termina.'));
    grid.appendChild(trendCell('Cultura',
      s.history.map(function (h) { return h.cultura; }), 'var(--green)',
      'Pesa un 20% del puntaje final.'));
    grid.appendChild(trendCell('Valor estratégico',
      s.history.map(function (h) { return h.valorEstrategico; }), 'var(--magenta)',
      'Solo sube si tu gente hace trabajo de estrategia.'));
    grid.appendChild(trendCell('Rutina en manos de personas (%)',
      s.history.map(function (h) { return Math.round(h.humanRoutineShare * 100); }), 'var(--amber)',
      'Cuanto más bajo, más crece tu equipo.'));
    p.appendChild(grid);
    return p;
  }

  function economyPanel(s) {
    var p = panel('Economía del mes', 'último cierre');
    var h = s.last;
    if (!h) {
      p.appendChild(D.el('div', 'small mist', 'Todavía no cerraste ningún mes.'));
      return p;
    }
    p.appendChild(D.kv('Facturado', U.fmtGo(h.revenue) + ' GOes', 'good'));
    p.appendChild(D.kv('Sueldos', '-' + U.fmtGo(S.payroll(s))));
    p.appendChild(D.kv('Agentes', '-' + U.fmtGo(S.agentRunCost(s))));
    p.appendChild(D.kv('Licencias Etendo', '-' + U.fmtGo(S.moduleMonthly(s))));
    p.appendChild(D.kv('Costo total', '-' + U.fmtGo(h.costs)));
    p.appendChild(D.kv('Resultado', U.fmtSigned(h.profit) + ' GOes', h.profit >= 0 ? 'good' : 'bad'));
    if (h.shared) p.appendChild(D.kv('Repartido al equipo', U.fmtGo(h.shared) + ' GOes', 'cyan'));
    p.appendChild(D.el('div', 'panel__title', 'Operación'));
    p.appendChild(D.kv('Calidad de entrega', Math.round(h.quality * 100) + '%',
                       h.quality > 0.8 ? 'good' : (h.quality < 0.65 ? 'bad' : 'warn')));
    p.appendChild(D.kv('Ritmo vs demanda', Math.round(h.flowLevel * 100) + '%',
                       h.flowLevel > 0.9 ? 'good' : 'warn'));
    p.appendChild(D.kv('Trabajo perdido', Math.round(h.dropped) + ' u.', h.dropped > 4 ? 'bad' : null));
    p.appendChild(D.kv('Hecho por personas', Math.round(h.doneByHuman) + ' u.'));
    p.appendChild(D.kv('Hecho por agentes', Math.round(h.doneByAgent) + ' u.'));
    return p;
  }

  function render(root, s) {
    D.clear(root);
    var grid = D.el('div', 'wr-grid');
    grid.appendChild(queuePanel(s));
    grid.appendChild(economyPanel(s));
    grid.appendChild(etendoPanel(s));
    grid.appendChild(peoplePanel(s));
    grid.appendChild(agentsPanel(s));
    grid.appendChild(contractsPanel(s));
    root.appendChild(grid);
    var wide = D.el('div');
    wide.style.marginTop = '8px';
    wide.appendChild(historyPanel(s));
    root.appendChild(wide);
  }

  G.WarRoom = { render: render, mixBar: mixBar };
})(globalThis.GOES || (globalThis.GOES = {}));
