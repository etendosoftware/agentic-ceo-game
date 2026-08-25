/* ---------------------------------------------------------------
 * Paneles de acción: todo lo que el CEO puede decidir.
 *
 * Cada tarjeta dice el costo en GOes, el costo en foco y —lo más
 * importante— POR QUÉ conviene. La idea es que el jugador aprenda
 * el modelo mental leyendo el tablero, no un tutorial.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var D = G.D, U = G.U, S = G.State, A = G.Actions, WORK = G.WORK, WM = G.WORK_META;

  var TABS = [
    { id: 'equipo',    name: 'Personas',  role: 'coo' },
    { id: 'agentes',   name: 'Agentes IA', role: 'cto' },
    { id: 'etendo',    name: 'Etendo',    role: 'cto' },
    { id: 'mercado',   name: 'Mercado',   role: 'ceo' },
    { id: 'politicas', name: 'Políticas', role: 'ceo' },
    { id: 'cultura',   name: 'Cultura',   role: 'chro' }
  ];

  function effLine(eff) {
    var r = D.el('div', 'row row--tight');
    for (var i = 0; i < WORK.length; i++) {
      var c = WORK[i];
      if (!eff[c]) continue;
      var t = D.el('span', 'small');
      var sw = D.el('span', 'swatch');
      sw.style.background = WM[c].color;
      sw.style.marginRight = '2px';
      t.appendChild(sw);
      t.appendChild(document.createTextNode(WM[c].abbr + ' ' + U.round1(eff[c])));
      t.title = WM[c].name + ': ' + WM[c].desc;
      r.appendChild(t);
    }
    return r;
  }

  function cardBase(name, cost, desc, why) {
    var c = D.card();
    var head = D.el('div', 'card__head');
    head.appendChild(D.el('div', 'card__name', name));
    if (cost) head.appendChild(D.el('div', 'card__cost', cost));
    c.appendChild(head);
    if (desc) c.appendChild(D.el('div', 'card__desc', desc));
    if (why) c.appendChild(D.el('div', 'card__why', why));
    return c;
  }

  /* ---------------- Personas ---------------- */

  function tabEquipo(s, act) {
    var wrap = D.el('div', 'col');

    wrap.appendChild(D.el('div', 'panel__title', 'Contratar'));
    var grid = D.el('div', 'cards');
    for (var i = 0; i < G.ROLES.length; i++) {
      var role = G.ROLES[i];
      if (!role.hireable) continue;
      var c = cardBase(role.name, U.fmtGo(role.hireCost) + ' GOes · ' + role.salary + '/mes',
                       role.desc, role.note);
      c.appendChild(effLine(role.eff));
      var foot = D.el('div', 'card__foot');
      var can = s.goes >= role.hireCost && s.focus > 0 && s.people.length < G.CONFIG.MAX_HEADCOUNT;
      foot.appendChild(D.btn('Contratar', 'btn--sm', act('hire', { roleId: role.id }), !can));
      foot.appendChild(D.tag('1 foco'));
      foot.appendChild(D.tag(G.ROLES_PLAYER.coo.name, 'role'));
      c.appendChild(foot);
      grid.appendChild(c);
    }
    wrap.appendChild(grid);

    wrap.appendChild(D.el('div', 'panel__title', 'Tu equipo — formar y promover'));
    var grid2 = D.el('div', 'cards');
    var sorted = s.people.slice().sort(function (a, b) { return b.xp - a.xp; });
    for (var p = 0; p < sorted.length; p++) {
      var pe = sorted[p];
      var role2 = G.ROLES_BY_ID[pe.role];
      var card = cardBase(pe.name, role2.name, null, null);
      card.appendChild(D.kv('Ánimo', Math.round(pe.moral) + ' / 100',
                            pe.moral > 60 ? 'good' : (pe.moral < 38 ? 'bad' : 'warn')));
      card.appendChild(D.kv('Carga', Math.round(pe.util * 100) + '%', pe.util > 0.95 ? 'bad' : null));
      card.appendChild(D.kv('Experiencia', String(Math.round(pe.xp))));
      if (pe.lastAlloc) {
        var mix = D.el('div');
        mix.appendChild(D.el('div', 'small slate', 'Último mes'));
        mix.appendChild(G.WarRoom.mixBar(pe.lastAlloc));
        card.appendChild(mix);
      }
      var paths = G.PROMOTIONS[pe.role] || [];
      var foot2 = D.el('div', 'card__foot');
      for (var k = 0; k < paths.length; k++) {
        var pc = A.promoCost(s, pe.role, paths[k].to);
        var ready = pe.xp >= pc.xp && s.goes >= pc.cost && s.focus > 0;
        var lbl = G.ROLES_BY_ID[paths[k].to].abbr + ' ' + U.fmtGo(pc.cost);
        var b = D.btn(lbl, 'btn--sm', act('promote', { pid: pe.pid, toRole: paths[k].to }), !ready,
          'Promover a ' + G.ROLES_BY_ID[paths[k].to].name + '. Requiere ' + pc.xp +
          ' de experiencia (tiene ' + Math.round(pe.xp) + ').');
        foot2.appendChild(b);
      }
      if (!paths.length) foot2.appendChild(D.el('span', 'small slate', 'Rol tope de su camino'));
      foot2.appendChild(D.btn('Formar 190', 'btn--sm', act('train', { pid: pe.pid }),
                              s.goes < 190 || s.focus < 1, 'Suma experiencia sin cambiar de rol.'));
      foot2.appendChild(D.btn('Desvincular', 'btn--sm btn--danger', act('fire', { pid: pe.pid }),
                              s.people.length <= 1 || s.focus < 1,
                              'Cuesta indemnización y golpea fuerte la cultura.'));
      card.appendChild(foot2);
      grid2.appendChild(card);
    }
    wrap.appendChild(grid2);

    var tip = D.el('div', 'small t-cyan');
    tip.textContent = 'La experiencia se gana haciendo ejecución, relación y estrategia. ' +
      'La rutina casi no enseña: si querés gente lista para ascender, sacale la rutina de encima.';
    wrap.appendChild(tip);
    return wrap;
  }

  /* ---------------- Agentes ---------------- */

  function tabAgentes(s, act) {
    var wrap = D.el('div', 'col');
    var ceil = S.agentCeiling(s);

    var banner = D.el('div', 'small ' + (ceil >= 0.85 ? 't-good' : 't-warn'));
    banner.textContent = 'Techo de capacidad actual: ' + Math.round(ceil * 100) + '%. ' +
      (ceil >= 0.85
        ? 'Tus agentes ejecutan de verdad sobre el ERP.'
        : 'Los agentes rinden a este porcentaje porque todavía no tienen un sistema sobre el que actuar. El Agentic Bus de Etendo es lo que sube este número.');
    wrap.appendChild(banner);

    wrap.appendChild(D.el('div', 'panel__title', 'Desplegar agente'));
    var grid = D.el('div', 'cards');
    for (var i = 0; i < G.AGENTS.length; i++) {
      var def = G.AGENTS[i];
      var cost = A.agentCost(s, def.id);
      var owned = 0;
      for (var o = 0; o < s.agents.length; o++) if (s.agents[o].def === def.id) owned++;
      var locked = def.requires && def.requires.some(function (m) { return s.modules.indexOf(m) < 0; });
      var c = cardBase(G.agentName(def, s.sectorId),
                       U.fmtGo(cost) + ' GOes · ' + def.run + '/mes',
                       def.desc, def.lesson);
      if (locked) c.classList.add('is-locked');
      if (owned) c.classList.add('is-owned');
      c.appendChild(effLine(def.eff));
      c.appendChild(D.kv('Capacidad efectiva', U.round1(def.eff.rutina * ceil * (s.dataQuality / 100 * 0.78 + 0.22)) + ' u/mes'));
      c.appendChild(D.kv('Supervisión que exige', U.round1(def.supervision * G.CONFIG.SUPERVISION_PER_AGENT) + ' u.'));
      var foot = D.el('div', 'card__foot');
      var can = !locked && s.goes >= cost && s.focus > 0 && s.agents.length < G.CONFIG.MAX_AGENTS;
      foot.appendChild(D.btn(owned ? 'Sumar otro' : 'Desplegar', 'btn--sm',
                             act('deployAgent', { defId: def.id }), !can));
      if (owned) foot.appendChild(D.tag(owned + ' activo' + (owned > 1 ? 's' : ''), 'cyan'));
      if (locked) {
        foot.appendChild(D.tag('Requiere ' + G.MODULES_BY_ID[def.requires[0]].abbr, 'red'));
      }
      foot.appendChild(D.tag('1 foco'));
      c.appendChild(foot);
      grid.appendChild(c);
    }
    wrap.appendChild(grid);

    if (s.agents.length) {
      wrap.appendChild(D.el('div', 'panel__title', 'Flota desplegada'));
      var grid2 = D.el('div', 'cards');
      for (var a = 0; a < s.agents.length; a++) {
        var ag = s.agents[a];
        var d2 = G.AGENTS_BY_ID[ag.def];
        var c2 = cardBase(G.agentName(d2, s.sectorId), 'desde el mes ' + ag.deployedTurn, null, null);
        c2.appendChild(D.kv('Confiabilidad', Math.round(ag.reliability * 100) + '%',
                            ag.reliability > 0.85 ? 'good' : (ag.reliability < 0.6 ? 'bad' : 'warn')));
        c2.appendChild(D.kv('Uso el mes pasado', Math.round(ag.util * 100) + '%'));
        c2.appendChild(D.kv('Incidentes', String(ag.incidents), ag.incidents ? 'bad' : null));
        var foot2 = D.el('div', 'card__foot');
        foot2.appendChild(D.btn('Ajustar 210', 'btn--sm', act('tuneAgent', { aid: ag.aid }),
                                s.goes < 210 || s.focus < 1,
                                'Reglas, evaluaciones y límites. Sube la confiabilidad 9 puntos.'));
        foot2.appendChild(D.btn('Dar de baja', 'btn--sm btn--danger',
                                act('retireAgent', { aid: ag.aid }), s.focus < 1));
        c2.appendChild(foot2);
        grid2.appendChild(c2);
      }
      wrap.appendChild(grid2);
    }

    var sup = s.supervisionRatio || 0;
    if (sup > 1) {
      var warn = D.el('div', 'small t-bad');
      warn.textContent = 'La flota necesita más supervisión humana de la que tenés. ' +
        'Contratá un AI Ops o frená el despliegue: los agentes sin gobierno derivan y generan incidentes.';
      wrap.appendChild(warn);
    }
    return wrap;
  }

  /* ---------------- Etendo ---------------- */

  function tabEtendo(s, act) {
    var wrap = D.el('div', 'col');

    /* El tablero de misiones reales va arriba de los módulos del
       juego, no abajo: es el mismo catálogo, una versión de mentira
       y una de verdad, y la de verdad es la que importa. */
    if (G.Promo) wrap.appendChild(G.Promo.panelSection(s));

    var intro = D.el('div', 'small t-cyan');
    intro.textContent = 'Etendo hace tres cosas distintas: ordena el dato (los agentes rinden más), ' +
      'les da manos a los agentes (pasan de sugerir a ejecutar) y le da contexto a las personas (copiloto). ' +
      'No hace falta todo: hace falta el orden correcto.';
    wrap.appendChild(intro);

    var grid = D.el('div', 'cards');
    for (var i = 0; i < G.MODULES.length; i++) {
      var m = G.MODULES[i];
      var owned = s.modules.indexOf(m.id) >= 0;
      var cost = A.moduleCost(s, m.id);
      var missing = (m.requires || []).filter(function (r) { return s.modules.indexOf(r) < 0; });
      var c = cardBase(m.name, owned ? 'instalado' : (U.fmtGo(cost) + ' GOes · ' + m.monthly + '/mes'),
                       m.desc, m.why);
      if (owned) c.classList.add('is-owned');
      if (m.keystone) c.classList.add('is-key');
      if (!owned && missing.length) c.classList.add('is-locked');

      if (m.ceiling) c.appendChild(D.kv('Techo de agentes', '+' + Math.round(m.ceiling * 100) + ' pts', 'magenta'));
      if (m.dataQualityJump) c.appendChild(D.kv('Calidad del dato', '+' + m.dataQualityJump + ' ya'));
      if (m.dataQualityPerTurn) c.appendChild(D.kv('Dato por mes', '+' + m.dataQualityPerTurn));
      if (m.humanBoost) {
        var hb = [];
        for (var k in m.humanBoost) hb.push(WM[k].abbr + ' +' + Math.round(m.humanBoost[k] * 100) + '%');
        c.appendChild(D.kv('Personas', hb.join('  '), 'cyan'));
      }
      if (m.culturePerTurn) c.appendChild(D.kv('Cultura por mes', '+' + m.culturePerTurn, 'good'));
      if (m.strategyValuePerTurn) c.appendChild(D.kv('Valor estratégico por mes', '+' + m.strategyValuePerTurn, 'magenta'));
      if (m.costCut) c.appendChild(D.kv('Costos', '-' + Math.round(m.costCut * 100) + '%', 'good'));
      if (m.churnShield) c.appendChild(D.kv('Fuga de clientes', '-' + Math.round(m.churnShield * 100) + '%', 'good'));
      if (m.promotionDiscount) c.appendChild(D.kv('Promociones', '-' + Math.round(m.promotionDiscount * 100) + '%', 'good'));
      if (m.supervisionRelief) c.appendChild(D.kv('Supervisión requerida', '-' + Math.round(m.supervisionRelief * 100) + '%', 'good'));

      var foot = D.el('div', 'card__foot');
      if (owned) {
        foot.appendChild(D.tag('Activo', 'cyan'));
      } else if (missing.length) {
        foot.appendChild(D.tag('Requiere ' + G.MODULES_BY_ID[missing[0]].abbr, 'red'));
      } else {
        foot.appendChild(D.btn('Instalar', m.keystone ? 'btn--sm btn--go' : 'btn--sm',
                               act('installModule', { moduleId: m.id }),
                               s.goes < cost || s.focus < 1));
        foot.appendChild(D.tag('1 foco'));
      }
      if (m.keystone) foot.appendChild(D.tag('Módulo clave', 'mag'));
      c.appendChild(foot);
      grid.appendChild(c);
    }
    wrap.appendChild(grid);
    return wrap;
  }

  /* ---------------- Mercado ---------------- */

  function tabMercado(s, act) {
    var wrap = D.el('div', 'col');
    var sector = G.sectorById(s.sectorId);

    wrap.appendChild(D.el('div', 'panel__title', 'Oportunidades sobre la mesa'));
    var grid = D.el('div', 'cards');
    for (var i = 0; i < s.offers.length; i++) {
      var k = s.offers[i];
      var t = G.CONTRACT_TYPES_BY_ID[k.type];
      var c = cardBase(k.client, t.name, t.desc, null);
      c.appendChild(D.kv('Demanda que trae', '+' + k.demand + ' u/mes'));
      c.appendChild(D.kv('Valor por unidad', 'x' + k.valueMul.toFixed(2), k.valueMul > 1.2 ? 'good' : null));
      c.appendChild(D.kv('Duración', k.turnsLeft + ' meses'));
      c.appendChild(D.kv('Facturación estimada',
                         U.fmtGo(k.demand * sector.valuePerWork * k.valueMul) + ' GOes/mes', 'good'));
      var reqOk = S.meetsReq(s, t.req);
      if (!reqOk) {
        var reqTxt = [];
        for (var r in t.req) reqTxt.push(r + ' ' + t.req[r]);
        c.classList.add('is-locked');
        c.appendChild(D.kv('Te falta', reqTxt.join(', '), 'bad'));
      }
      if (t.premium) c.classList.add('is-key');
      var foot = D.el('div', 'card__foot');
      foot.appendChild(D.btn('Firmar', t.premium ? 'btn--sm btn--go' : 'btn--sm',
                             act('takeContract', { cid: k.cid }), !reqOk || s.focus < 1));
      foot.appendChild(D.tag('1 foco'));
      if (t.premium) foot.appendChild(D.tag('Premium', 'mag'));
      if (t.slaStrict) foot.appendChild(D.tag('Plazo estricto', 'amber'));
      c.appendChild(foot);
      grid.appendChild(c);
    }
    if (!s.offers.length) grid.appendChild(D.el('div', 'small mist', 'No hay ofertas este mes.'));
    wrap.appendChild(grid);

    wrap.appendChild(D.el('div', 'panel__title', 'Líneas propias — se pagan con valor estratégico'));
    var grid2 = D.el('div', 'cards');
    for (var p = 0; p < G.PRODUCTS.length; p++) {
      var prod = G.PRODUCTS[p];
      var have = s.products.indexOf(prod.id) >= 0;
      var c2 = cardBase(G.productName(prod, s.sectorId),
                        have ? 'lanzado' : U.fmtGo(prod.cost) + ' GOes', prod.desc, null);
      c2.appendChild(D.kv('Ingreso', '+' + prod.income + ' GOes/mes sin consumir capacidad', 'good'));
      var reqTxt2 = [];
      for (var rr in prod.req) reqTxt2.push(labelOf(rr) + ' ' + prod.req[rr]);
      c2.appendChild(D.kv('Requiere', reqTxt2.join(', '), S.meetsReq(s, prod.req) ? 'good' : 'warn'));
      if (have) c2.classList.add('is-owned');
      else if (!S.meetsReq(s, prod.req)) c2.classList.add('is-locked');
      var foot2 = D.el('div', 'card__foot');
      if (have) foot2.appendChild(D.tag('Activo', 'cyan'));
      else {
        foot2.appendChild(D.btn('Lanzar', 'btn--sm', act('launchProduct', { productId: prod.id }),
                                !S.meetsReq(s, prod.req) || s.goes < prod.cost || s.focus < 1));
        foot2.appendChild(D.tag('1 foco'));
      }
      c2.appendChild(foot2);
      grid2.appendChild(c2);
    }
    wrap.appendChild(grid2);

    if (s.contracts.length) {
      wrap.appendChild(D.el('div', 'panel__title', 'Contratos activos'));
      var grid3 = D.el('div', 'cards');
      for (var q = 0; q < s.contracts.length; q++) {
        var kk = s.contracts[q];
        var tt = G.CONTRACT_TYPES_BY_ID[kk.type];
        var c3 = cardBase(kk.client, tt.name + ' · ' + kk.turnsLeft + ' meses', null, null);
        c3.appendChild(D.kv('Demanda', '+' + kk.demand + ' u/mes'));
        c3.appendChild(D.kv('Valor', 'x' + kk.valueMul.toFixed(2)));
        var f3 = D.el('div', 'card__foot');
        f3.appendChild(D.btn('Rescindir', 'btn--sm btn--danger', act('dropContract', { cid: kk.cid }),
                             s.focus < 1, 'Libera capacidad y cuesta 4 de reputación.'));
        c3.appendChild(f3);
        grid3.appendChild(c3);
      }
      wrap.appendChild(grid3);
    }
    return wrap;
  }

  function labelOf(key) {
    var map = { reputacion: 'reputación', cultura: 'cultura', dataQuality: 'calidad de dato',
                valorEstrategico: 'valor estratégico' };
    return map[key] || key;
  }

  /* ---------------- Políticas ---------------- */

  function tabPoliticas(s, act) {
    var wrap = D.el('div', 'col');
    var grid = D.el('div', 'cards');
    for (var i = 0; i < G.POLICIES.length; i++) {
      var pol = G.POLICIES[i];
      var current = s.policies[pol.id];
      var c = cardBase(pol.name, null, pol.desc, null);
      c.appendChild(D.tag(G.ROLES_PLAYER[pol.role].name, 'role'));
      for (var o = 0; o < pol.options.length; o++) {
        var opt = pol.options[o];
        var isCur = opt.id === current;
        var b = D.btn(opt.name, 'btn--sm btn--block' + (isCur ? ' btn--go' : ''),
                      act('setPolicy', { policyId: pol.id, optionId: opt.id }),
                      isCur || s.focus < 1);
        b.style.marginTop = '4px';
        c.appendChild(b);
        c.appendChild(D.el('div', 'small ' + (isCur ? 't-white' : 'slate'), opt.hint));
      }
      grid.appendChild(c);
    }
    wrap.appendChild(grid);
    var note = D.el('div', 'small t-cyan');
    note.textContent = 'Cambiar una política cuesta foco, no GOes. Son las decisiones que definen qué ' +
      'clase de empresa estás construyendo, y todas tienen un canje incómodo.';
    wrap.appendChild(note);
    return wrap;
  }

  /* ---------------- Cultura y operación ---------------- */

  function tabCultura(s, act) {
    var wrap = D.el('div', 'col');

    wrap.appendChild(D.el('div', 'panel__title', 'Programas — el efecto es permanente'));
    var grid = D.el('div', 'cards');
    for (var i = 0; i < G.CULTURE_PROGRAMS.length; i++) {
      var pr = G.CULTURE_PROGRAMS[i];
      var have = s.programs.indexOf(pr.id) >= 0;
      var c = cardBase(pr.name, have ? 'activo' : U.fmtGo(pr.cost) + ' GOes', pr.desc, pr.effect);
      if (have) c.classList.add('is-owned');
      c.appendChild(D.kv('Cultura al instante', '+' + pr.culture, 'good'));
      var foot = D.el('div', 'card__foot');
      if (have) foot.appendChild(D.tag('Activo', 'cyan'));
      else {
        foot.appendChild(D.btn('Implementar', 'btn--sm', act('investCulture', { programId: pr.id }),
                               s.goes < pr.cost || s.focus < 1));
        foot.appendChild(D.tag('1 foco'));
      }
      foot.appendChild(D.tag(G.ROLES_PLAYER[pr.role].name, 'role'));
      c.appendChild(foot);
      grid.appendChild(c);
    }
    wrap.appendChild(grid);

    wrap.appendChild(D.el('div', 'panel__title', 'Movidas tácticas'));
    var grid2 = D.el('div', 'cards');

    var c1 = cardBase('Sanear datos', '270 GOes',
      'Una limpieza puntual del maestro de datos.', '+7,5 de calidad de dato. Todos los agentes rinden más.');
    var f1 = D.el('div', 'card__foot');
    f1.appendChild(D.btn('Ejecutar', 'btn--sm', act('cleanData', {}), s.goes < 270 || s.focus < 1));
    c1.appendChild(f1);
    grid2.appendChild(c1);

    var c2 = cardBase('Ordenar procesos', '320 GOes',
      'Sacarse parches, planillas e integraciones caseras de encima.', '-14 de deuda operativa.');
    var f2 = D.el('div', 'card__foot');
    f2.appendChild(D.btn('Ejecutar', 'btn--sm', act('payDebt', {}), s.goes < 320 || s.focus < 1 || s.deuda < 4));
    c2.appendChild(f2);
    grid2.appendChild(c2);

    var c3 = cardBase('Pedir un esfuerzo extra', 'gratis',
      'Descomprimir el atraso a pulmón.', 'Saca 9 unidades de atraso y cuesta 4 de cultura. Funciona una vez.');
    var f3 = D.el('div', 'card__foot');
    f3.appendChild(D.btn('Pedirlo', 'btn--sm btn--danger', act('overtime', {}),
                         s.focus < 1 || s.backlogTotal < 2));
    c3.appendChild(f3);
    grid2.appendChild(c3);

    wrap.appendChild(grid2);
    return wrap;
  }

  var RENDERERS = {
    equipo: tabEquipo, agentes: tabAgentes, etendo: tabEtendo,
    mercado: tabMercado, politicas: tabPoliticas, cultura: tabCultura
  };

  function renderTabs(root, activeId, onSelect) {
    D.clear(root);
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i];
      root.appendChild(D.btn(t.name, 'btn--tab' + (t.id === activeId ? ' is-active' : ''),
                             (function (id) { return function () { onSelect(id); }; })(t.id)));
    }
  }

  function renderPanel(root, s, tabId, actFactory) {
    D.clear(root);
    var fn = RENDERERS[tabId] || tabEquipo;
    root.appendChild(fn(s, actFactory));
  }

  G.Panels = { TABS: TABS, renderTabs: renderTabs, renderPanel: renderPanel };
})(globalThis.GOES || (globalThis.GOES = {}));
