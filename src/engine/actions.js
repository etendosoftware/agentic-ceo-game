/* ---------------------------------------------------------------
 * Action space.
 *
 * Cada acción declara el ROL que la ejecuta (ceo/coo/cto/cfo/chro).
 * Hoy el jugador único es el CEO y puede todo, pero el espacio ya
 * está etiquetado para el multijugador por roles: en esa versión,
 * cada jugador solo verá habilitadas las acciones de su rol y el
 * foco será un recurso compartido del comité.
 *
 * Toda acción cuesta FOCO (1 por defecto). El foco es el recurso
 * verdaderamente escaso: hay más cosas buenas que hacer que
 * turnos para hacerlas.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var U = G.U, S = G.State, FX = G.Effects;

  function fail(msg) { return { ok: false, error: msg }; }
  function ok(msg) { return { ok: true, message: msg }; }

  function spend(s, focus, goes) {
    s.focus -= focus;
    s.goes -= goes;
    s.cashSpent += goes;
    s.actions++;
  }

  function moduleCost(s, id) {
    var m = G.MODULES_BY_ID[id];
    var d = FX.discountFor(s, 'module', id);
    return Math.round(m.setup * (1 - d));
  }
  function agentCost(s, id) {
    var a = G.AGENTS_BY_ID[id];
    var d = FX.discountFor(s, 'agent', id);
    return Math.round(a.setup * (1 - d));
  }
  function promoCost(s, from, to) {
    var paths = G.PROMOTIONS[from] || [];
    for (var i = 0; i < paths.length; i++) {
      if (paths[i].to === to) {
        var disc = U.clamp(S.moduleSum(s, 'promotionDiscount') + S.programSum(s, 'promoDiscount') + s.mods.promoDiscount, 0, 0.6);
        return { cost: Math.round(paths[i].cost * (1 - disc)), xp: paths[i].xp };
      }
    }
    return null;
  }

  var ACTIONS = {

    hire: {
      role: 'coo', focus: 1,
      run: function (s, arg, rng) {
        var role = G.ROLES_BY_ID[arg.roleId];
        if (!role || !role.hireable) return fail('Ese rol no se contrata: se forma promoviendo gente.');
        if (s.people.length >= G.CONFIG.MAX_HEADCOUNT) return fail('No hay más lugar en la oficina.');
        if (s.goes < role.hireCost) return fail('No alcanza la caja.');
        spend(s, 1, role.hireCost);
        var p = S.newPerson(s, arg.roleId, rng, { moral: Math.max(48, s.cultura) });
        s.people.push(p);
        FX.push(s, 'Se incorporó ' + p.name + ' como ' + role.name + '.', 'good');
        return ok('Contrataste a ' + p.name + '.');
      }
    },

    promote: {
      role: 'coo', focus: 1,
      run: function (s, arg) {
        var p = null;
        for (var i = 0; i < s.people.length; i++) if (s.people[i].pid === arg.pid) p = s.people[i];
        if (!p) return fail('Esa persona ya no está en la empresa.');
        var pc = promoCost(s, p.role, arg.toRole);
        if (!pc) return fail('Ese camino de carrera no existe.');
        if (p.xp < pc.xp) return fail('Le falta experiencia: ' + Math.round(p.xp) + ' de ' + pc.xp + '. La gana haciendo trabajo con criterio, no rutina.');
        if (s.goes < pc.cost) return fail('No alcanza la caja para la formación.');
        spend(s, 1, pc.cost);
        var from = G.ROLES_BY_ID[p.role].name;
        p.role = arg.toRole;
        p.promotions++;
        p.moral = U.clamp(p.moral + 14, 0, 100);
        s.cultura = U.clamp(s.cultura + 1.6, 0, 100);
        FX.push(s, p.name + ' pasó de ' + from + ' a ' + G.ROLES_BY_ID[arg.toRole].name + '.', 'good');
        return ok(p.name + ' ascendió.');
      }
    },

    train: {
      role: 'coo', focus: 1, cost: 190,
      run: function (s, arg) {
        var p = null;
        for (var i = 0; i < s.people.length; i++) if (s.people[i].pid === arg.pid) p = s.people[i];
        if (!p) return fail('Esa persona ya no está.');
        if (s.goes < 190) return fail('No alcanza la caja.');
        spend(s, 1, 190);
        var boost = 1 + S.moduleSum(s, 'xpBoost') + S.programSum(s, 'xpBoost');
        p.xp += 11 * boost;
        p.moral = U.clamp(p.moral + 6, 0, 100);
        FX.push(s, p.name + ' hizo una formación intensiva.', 'info');
        return ok('Formación aplicada.');
      }
    },

    fire: {
      role: 'coo', focus: 1,
      run: function (s, arg) {
        if (s.people.length <= 1) return fail('No podés quedarte sin equipo.');
        var idx = -1;
        for (var i = 0; i < s.people.length; i++) if (s.people[i].pid === arg.pid) idx = i;
        if (idx < 0) return fail('Esa persona ya no está.');
        var p = s.people[idx];
        var sev = Math.round(G.ROLES_BY_ID[p.role].salary * 1.5);
        if (s.goes < sev) return fail('No alcanza para la indemnización (' + sev + ' GOes).');
        spend(s, 1, sev);
        s.people.splice(idx, 1);
        var hit = s.flags.noLayoffs ? 12 : 7;
        s.cultura = U.clamp(s.cultura - hit, 0, 100);
        for (var j = 0; j < s.people.length; j++) s.people[j].moral = U.clamp(s.people[j].moral - 6, 0, 100);
        FX.push(s, 'Se desvinculó a ' + p.name + '. El equipo tomó nota.', 'bad');
        return ok('Desvinculación ejecutada.');
      }
    },

    deployAgent: {
      role: 'cto', focus: 1,
      run: function (s, arg) {
        var def = G.AGENTS_BY_ID[arg.defId];
        if (!def) return fail('Ese agente no existe.');
        if (s.agents.length >= G.CONFIG.MAX_AGENTS) return fail('Llegaste al máximo de agentes.');
        if (def.requires) {
          for (var i = 0; i < def.requires.length; i++) {
            if (s.modules.indexOf(def.requires[i]) < 0) {
              return fail('Necesita el módulo ' + G.MODULES_BY_ID[def.requires[i]].name + '.');
            }
          }
        }
        var cost = agentCost(s, arg.defId);
        if (s.goes < cost) return fail('No alcanza la caja.');
        spend(s, 1, cost);
        var a = S.newAgent(s, arg.defId);
        s.agents.push(a);
        FX.push(s, 'Se desplegó ' + G.agentName(def, s.sectorId) + '.', 'good');
        return ok('Agente desplegado.');
      }
    },

    tuneAgent: {
      role: 'cto', focus: 1, cost: 210,
      run: function (s, arg) {
        var a = null;
        for (var i = 0; i < s.agents.length; i++) if (s.agents[i].aid === arg.aid) a = s.agents[i];
        if (!a) return fail('Ese agente no está desplegado.');
        if (s.goes < 210) return fail('No alcanza la caja.');
        spend(s, 1, 210);
        a.reliability = U.clamp(a.reliability + 0.09, 0.28, 1.05);
        a.tuned++;
        FX.push(s, G.agentName(G.AGENTS_BY_ID[a.def], s.sectorId) + ': se ajustaron reglas y evaluaciones.', 'info');
        return ok('Agente ajustado.');
      }
    },

    retireAgent: {
      role: 'cto', focus: 1,
      run: function (s, arg) {
        var idx = -1;
        for (var i = 0; i < s.agents.length; i++) if (s.agents[i].aid === arg.aid) idx = i;
        if (idx < 0) return fail('Ese agente no está desplegado.');
        var name = G.agentName(G.AGENTS_BY_ID[s.agents[idx].def], s.sectorId);
        s.agents.splice(idx, 1);
        spend(s, 1, 0);
        FX.push(s, 'Se dio de baja ' + name + '.', 'info');
        return ok('Agente retirado.');
      }
    },

    installModule: {
      role: 'cto', focus: 1,
      run: function (s, arg) {
        var m = G.MODULES_BY_ID[arg.moduleId];
        if (!m) return fail('Ese módulo no existe.');
        if (s.modules.indexOf(arg.moduleId) >= 0) return fail('Ya está instalado.');
        if (m.requires) {
          for (var i = 0; i < m.requires.length; i++) {
            if (s.modules.indexOf(m.requires[i]) < 0) {
              return fail('Requiere primero ' + G.MODULES_BY_ID[m.requires[i]].name + '.');
            }
          }
        }
        var cost = moduleCost(s, arg.moduleId);
        if (s.goes < cost) return fail('No alcanza la caja.');
        spend(s, 1, cost);
        s.modules.push(arg.moduleId);
        if (m.dataQualityJump) s.dataQuality = U.clamp(s.dataQuality + m.dataQualityJump, 0, 100);
        if (m.debtRelief) s.deuda = U.clamp(s.deuda * (1 - m.debtRelief), 0, 100);
        FX.push(s, 'Etendo: se activó ' + m.name + '.', 'good');
        if (m.keystone) {
          FX.push(s, 'Los agentes ahora pueden leer y escribir en el ERP con permisos y trazas. Techo de capacidad: ' +
                     Math.round(S.agentCeiling(s) * 100) + '%.', 'good');
        }
        return ok(m.name + ' instalado.');
      }
    },

    setPolicy: {
      role: 'ceo', focus: 1,
      run: function (s, arg) {
        var pol = G.POLICIES_BY_ID[arg.policyId];
        if (!pol) return fail('Esa política no existe.');
        if (s.policies[arg.policyId] === arg.optionId) return fail('Ya está en esa opción.');
        var opt = G.policyOption(arg.policyId, arg.optionId);
        spend(s, 1, 0);
        s.policies[arg.policyId] = arg.optionId;
        FX.push(s, pol.name + ': ' + opt.name + '.', 'info');
        return ok(pol.name + ' actualizada.');
      }
    },

    investCulture: {
      role: 'chro', focus: 1,
      run: function (s, arg) {
        var prog = null;
        for (var i = 0; i < G.CULTURE_PROGRAMS.length; i++) {
          if (G.CULTURE_PROGRAMS[i].id === arg.programId) prog = G.CULTURE_PROGRAMS[i];
        }
        if (!prog) return fail('Ese programa no existe.');
        if (s.programs.indexOf(prog.id) >= 0) return fail('Ya está implementado.');
        if (s.goes < prog.cost) return fail('No alcanza la caja.');
        spend(s, 1, prog.cost);
        s.programs.push(prog.id);
        s.cultura = U.clamp(s.cultura + prog.culture, 0, 100);
        for (var j = 0; j < s.people.length; j++) s.people[j].moral = U.clamp(s.people[j].moral + 5, 0, 100);
        FX.push(s, 'Programa activo: ' + prog.name + '.', 'good');
        return ok(prog.name + ' implementado.');
      }
    },

    takeContract: {
      role: 'ceo', focus: 1,
      run: function (s, arg) {
        var idx = -1;
        for (var i = 0; i < s.offers.length; i++) if (s.offers[i].cid === arg.cid) idx = i;
        if (idx < 0) return fail('Esa oferta ya no está disponible.');
        var k = s.offers[idx];
        var t = G.CONTRACT_TYPES_BY_ID[k.type];
        if (!S.meetsReq(s, t.req)) return fail('No cumplís los requisitos de ese contrato.');
        spend(s, 1, 0);
        s.offers.splice(idx, 1);
        s.contracts.push(k);
        FX.push(s, 'Firmaste con ' + k.client + ' (' + t.name + '): +' + k.demand + ' de demanda por ' + k.turnsLeft + ' turnos.', 'good');
        return ok('Contrato firmado con ' + k.client + '.');
      }
    },

    dropContract: {
      role: 'ceo', focus: 1,
      run: function (s, arg) {
        var idx = -1;
        for (var i = 0; i < s.contracts.length; i++) if (s.contracts[i].cid === arg.cid) idx = i;
        if (idx < 0) return fail('Ese contrato no existe.');
        var k = s.contracts[idx];
        spend(s, 1, 0);
        s.contracts.splice(idx, 1);
        s.reputacion = U.clamp(s.reputacion - 4, 0, 100);
        FX.push(s, 'Se dio de baja el contrato con ' + k.client + '. Cuesta reputación pero libera capacidad.', 'warn');
        return ok('Contrato rescindido.');
      }
    },

    launchProduct: {
      role: 'ceo', focus: 1,
      run: function (s, arg) {
        var prod = G.PRODUCTS_BY_ID[arg.productId];
        if (!prod) return fail('Ese producto no existe.');
        if (s.products.indexOf(prod.id) >= 0) return fail('Ya está lanzado.');
        if (!S.meetsReq(s, prod.req)) return fail('Todavía no tenés el valor estratégico necesario.');
        if (s.goes < prod.cost) return fail('No alcanza la caja.');
        spend(s, 1, prod.cost);
        s.products.push(prod.id);
        s.reputacion = U.clamp(s.reputacion + prod.reputacion, 0, 100);
        FX.push(s, 'Lanzaste ' + G.productName(prod, s.sectorId) + ': +' + prod.income + ' GOes por turno sin consumir capacidad.', 'good');
        return ok('Producto lanzado.');
      }
    },

    cleanData: {
      role: 'cto', focus: 1, cost: 270,
      run: function (s) {
        if (s.goes < 270) return fail('No alcanza la caja.');
        spend(s, 1, 270);
        s.dataQuality = U.clamp(s.dataQuality + 7.5, 0, 100);
        FX.push(s, 'Saneamiento de datos: los agentes van a rendir mejor este mes.', 'info');
        return ok('Datos saneados.');
      }
    },

    payDebt: {
      role: 'cfo', focus: 1, cost: 320,
      run: function (s) {
        if (s.deuda < 4) return fail('No hay deuda operativa que valga la pena atacar.');
        if (s.goes < 320) return fail('No alcanza la caja.');
        spend(s, 1, 320);
        s.deuda = U.clamp(s.deuda - 14, 0, 100);
        FX.push(s, 'Se ordenaron procesos y se sacaron parches de encima.', 'info');
        return ok('Deuda operativa reducida.');
      }
    },

    overtime: {
      role: 'ceo', focus: 1,
      run: function (s) {
        if (s.backlogTotal < 2) return fail('No hay atrasos que justifiquen pedir un esfuerzo extra.');
        spend(s, 1, 0);
        FX.applyFx(s, { backlogClear: 9, cultura: -4, moral: -6,
                        log: 'Se pidió un esfuerzo extra para descomprimir. Funciona una vez; dos ya es una política.' },
                   new G.Rng(s.seed));
        return ok('Esfuerzo extra aplicado.');
      }
    }
  };

  function perform(s, actionId, arg) {
    if (s.phase === 'end') return fail('La partida terminó.');
    if (s.phase === 'event') return fail('Primero resolvé la decisión del turno.');
    var def = ACTIONS[actionId];
    if (!def) return fail('Acción desconocida.');
    var focus = def.focus == null ? 1 : def.focus;
    if (s.focus < focus) return fail('No te queda foco este mes. Cerrá el turno.');
    var rng = new G.Rng(s.seed).restore(s.rngState);
    var res = def.run(s, arg || {}, rng);
    s.rngState = rng.snapshot();
    /* Registro de decisiones: es lo que permite re-simular la partida
       desde la seed y validar el puntaje sin confiar en el cliente.
       Los ids de personas, agentes y contratos salen de un contador
       determinista, así que repetir la misma secuencia de acciones
       vuelve a generar exactamente los mismos ids. */
    if (res.ok) {
      if (!s.actionLog) s.actionLog = [];
      var copy = {}, k;
      for (k in (arg || {})) copy[k] = arg[k];
      s.actionLog.push({ t: s.turn, a: actionId, arg: copy });
    }
    return res;
  }

  G.Actions = {
    ACTIONS: ACTIONS,
    perform: perform,
    moduleCost: moduleCost,
    agentCost: agentCost,
    promoCost: promoCost
  };
})(globalThis.GOES || (globalThis.GOES = {}));
