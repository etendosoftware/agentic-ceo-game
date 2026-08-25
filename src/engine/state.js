/* ---------------------------------------------------------------
 * Estado de la partida + derivados.
 *
 * El estado es JSON puro y serializable: eso permite guardar,
 * repetir una partida a partir de la seed y, más adelante, que
 * un servidor autoritativo la valide en multijugador.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var U = G.U;

  function emptyWork() { return { rutina: 0, ejecucion: 0, relacion: 0, estrategia: 0 }; }

  function newPerson(state, roleId, rng, opts) {
    opts = opts || {};
    var first = rng.pick(G.FIRST_NAMES);
    var last = rng.pick(G.LAST_NAMES);
    return {
      pid: 'p' + (state.nextId++),
      name: first + ' ' + last,
      role: roleId,
      xp: opts.xp || 0,
      moral: opts.moral != null ? opts.moral : 66,
      hiredTurn: state.turn,
      promotions: 0,
      lastAlloc: emptyWork(),
      util: 0,
      /* posición en la oficina, la asigna el render */
      slot: -1
    };
  }

  function newAgent(state, defId) {
    var def = G.AGENTS_BY_ID[defId];
    return {
      aid: 'a' + (state.nextId++),
      def: defId,
      reliability: def.reliability,
      tuned: 0,
      deployedTurn: state.turn,
      lastAlloc: emptyWork(),
      util: 0,
      incidents: 0,
      slot: -1
    };
  }

  function createGame(opts) {
    opts = opts || {};
    var seed = G.normalizeSeed(opts.seed);
    var sector = G.sectorById(opts.sectorId || 'marketing');
    var rng = new G.Rng(seed + '|' + sector.id);
    var C = G.CONFIG;

    var s = {
      version: 1,
      seed: seed,
      sectorId: sector.id,
      companyName: opts.companyName || 'Mi Empresa',
      ceoName: opts.ceoName || 'CEO',
      turn: 1,
      nextId: 1,
      phase: 'play',            /* play | event | report | end */
      focus: C.FOCUS_PER_TURN,
      focusMax: C.FOCUS_PER_TURN,

      goes: sector.startCash,
      reputacion: C.START_REPUTATION,
      cultura: C.START_CULTURE,
      dataQuality: C.START_DATA,
      valorEstrategico: 0,
      deuda: 6,

      people: [],
      agents: [],
      modules: [],
      products: [],
      programs: [],
      contracts: [],
      offers: [],

      policies: {},
      flags: {},
      mods: {                   /* modificadores permanentes acumulados */
        costCut: 0, demandMul: 0, marginHit: 0, ceilingBonus: 0,
        adoption: 0, xpBoost: 0, strategyBoost: 0, burnoutShield: 0,
        retention: 0, promoDiscount: 0, agentReliability: 0
      },
      discounts: [],            /* {module|agent, pct, turn} */
      backlog: { fresh: emptyWork(), overdue: emptyWork() },
      backlogTotal: 0,
      seenEvents: [],
      pendingEvent: null,
      eventChoiceLog: [],
      log: [],
      history: [],
      last: null,               /* resultado del último cierre de turno */
      bankruptTurns: 0,
      ended: null,
      actions: 0,               /* acciones ejecutadas: métrica de eficiencia */
      /* ventajas de arranque ganadas con actividad real en Etendo Go.
         Van en el estado y en el replay porque son deterministas: el
         verificador re-simula con la misma lista y llega al mismo
         puntaje. Ver src/etendo/rewards.js. */
      perks: [],
      rng: null                 /* se setea abajo */
    };

    /* políticas por defecto */
    for (var i = 0; i < G.POLICIES.length; i++) s.policies[G.POLICIES[i].id] = G.POLICIES[i].def;

    /* equipo inicial: lo justo para sobrevivir */
    for (var j = 0; j < sector.startTeam.length; j++) {
      s.people.push(newPerson(s, sector.startTeam[j], rng, { moral: 68 }));
    }

    /* un contrato inicial para que haya de qué vivir */
    s.contracts.push(makeContract(s, 'retainer-small', rng, sector));
    s.contracts.push(makeContract(s, 'retainer-small', rng, sector));

    s.rngState = rng.snapshot();
    s.startCash = sector.startCash;
    s.cashSpent = 0;
    s.cashEarned = 0;

    /* Los perks entran acá: después de que la partida está armada y
       antes de calcular el foco, y sin tocar el RNG. Así una partida
       con perks sigue siendo la misma partida —mismos eventos, mismo
       mercado— jugada con mejores condiciones de largada. */
    if (opts.perks && opts.perks.length && G.Rewards) {
      s.perks = G.Rewards.applyPerks(s, opts.perks);
    }

    s.focusMax = focusMaxOf(s);
    s.focus = s.focusMax;
    refreshOffers(s, rng);
    s.rngState = rng.snapshot();
    return s;
  }

  function makeContract(s, typeId, rng, sector) {
    var t = G.CONTRACT_TYPES_BY_ID[typeId];
    sector = sector || G.sectorById(s.sectorId);
    var client = rng.pick(sector.clientNames);
    return {
      cid: 'c' + (s.nextId++),
      type: typeId,
      client: client,
      demand: Math.round(t.demand * rng.range(0.85, 1.15)),
      valueMul: U.round2(t.valueMul * rng.range(0.96, 1.06)),
      turnsLeft: t.duration,
      signedTurn: s.turn,
      strain: 0
    };
  }

  /* Ofertas disponibles en el mercado: se renuevan cada turno.
     Solo aparecen las que tus indicadores habilitan: la reputación,
     el dato limpio y el valor estratégico son literalmente llaves. */
  function refreshOffers(s, rng) {
    var pool = [];
    for (var i = 0; i < G.CONTRACT_TYPES.length; i++) {
      var t = G.CONTRACT_TYPES[i];
      if (meetsReq(s, t.req)) pool.push(t);
    }
    var n = 2 + (s.turn >= 6 ? 1 : 0);
    var picks = rng.shuffle(pool).slice(0, n);
    s.offers = [];
    var sector = G.sectorById(s.sectorId);
    for (var k = 0; k < picks.length; k++) {
      s.offers.push(makeContract(s, picks[k].id, rng, sector));
    }
  }

  function meetsReq(s, req) {
    if (!req) return true;
    var keys = Object.keys(req);
    for (var i = 0; i < keys.length; i++) {
      if ((s[keys[i]] || 0) < req[keys[i]]) return false;
    }
    return true;
  }

  /* ---------- derivados de solo lectura ---------- */

  function moduleSum(s, key) {
    var t = 0;
    for (var i = 0; i < s.modules.length; i++) {
      var m = G.MODULES_BY_ID[s.modules[i]];
      if (m && m[key]) t += m[key];
      if (m && m.sectorBonus && m.sectorBonus[s.sectorId] && m.sectorBonus[s.sectorId][key]) {
        t += m.sectorBonus[s.sectorId][key];
      }
    }
    return t;
  }

  function moduleHumanBoost(s) {
    var out = emptyWork();
    for (var i = 0; i < s.modules.length; i++) {
      var m = G.MODULES_BY_ID[s.modules[i]];
      if (m && m.humanBoost) {
        for (var k in m.humanBoost) out[k] = (out[k] || 0) + m.humanBoost[k];
      }
    }
    return out;
  }

  function programSum(s, key) {
    var t = 0;
    for (var i = 0; i < s.programs.length; i++) {
      var p = null;
      for (var j = 0; j < G.CULTURE_PROGRAMS.length; j++) {
        if (G.CULTURE_PROGRAMS[j].id === s.programs[i]) p = G.CULTURE_PROGRAMS[j];
      }
      if (p && p[key]) t += p[key];
    }
    return t;
  }

  function roleSum(s, key) {
    var t = 0;
    for (var i = 0; i < s.people.length; i++) {
      var r = G.ROLES_BY_ID[s.people[i].role];
      if (r && r[key]) t += r[key];
    }
    return t;
  }

  /* Techo de capacidad de los agentes: la métrica que resume
     "¿tu IA sugiere o ejecuta?". Arranca en 0,45 y Etendo la sube. */
  function agentCeiling(s) {
    var c = G.CONFIG.AGENT_CAP_NO_ERP;
    c += moduleSum(s, 'ceiling');
    c += s.mods.ceilingBonus || 0;
    var pol = G.policyOption('aiPolicy', s.policies.aiPolicy);
    if (pol && pol.agentCap) c += pol.agentCap;
    for (var i = 0; i < s.agents.length; i++) {
      var d = G.AGENTS_BY_ID[s.agents[i].def];
      if (d && d.ceilingBoost) c += d.ceilingBoost;
    }
    return U.clamp(c, 0.18, 1.35);
  }

  function payroll(s) {
    var t = 0;
    for (var i = 0; i < s.people.length; i++) t += G.ROLES_BY_ID[s.people[i].role].salary;
    return t;
  }

  function agentRunCost(s) {
    var t = 0;
    for (var i = 0; i < s.agents.length; i++) t += G.AGENTS_BY_ID[s.agents[i].def].run;
    return t;
  }

  function moduleMonthly(s) {
    var t = 0;
    for (var i = 0; i < s.modules.length; i++) t += G.MODULES_BY_ID[s.modules[i]].monthly;
    return t;
  }

  function productIncome(s) {
    var t = 0;
    for (var i = 0; i < s.products.length; i++) t += G.PRODUCTS_BY_ID[s.products[i]].income;
    return t;
  }

  /* El foco del CEO no es fijo: se recupera delegando.
     Un Team Lead te devuelve una decisión por mes; un Estratega,
     otra. Es la traducción mecánica de "no podés escalar una
     empresa si todas las decisiones pasan por vos". */
  function focusMaxOf(s) {
    var f = G.CONFIG.FOCUS_PER_TURN;
    var hasLead = false, hasStrategist = false;
    for (var i = 0; i < s.people.length; i++) {
      if (s.people[i].role === 'lead') hasLead = true;
      if (s.people[i].role === 'strategist') hasStrategist = true;
    }
    if (hasLead) f++;
    if (hasStrategist) f++;
    return Math.min(G.CONFIG.FOCUS_MAX, f);
  }

  function actOf(turn) {
    for (var i = 0; i < G.ACTS.length; i++) {
      if (turn >= G.ACTS[i].from && turn <= G.ACTS[i].to) return G.ACTS[i];
    }
    return G.ACTS[G.ACTS.length - 1];
  }

  function backlogSum(b) {
    return b.rutina + b.ejecucion + b.relacion + b.estrategia;
  }

  G.State = {
    createGame: createGame,
    newPerson: newPerson,
    newAgent: newAgent,
    makeContract: makeContract,
    refreshOffers: refreshOffers,
    meetsReq: meetsReq,
    moduleSum: moduleSum,
    moduleHumanBoost: moduleHumanBoost,
    programSum: programSum,
    roleSum: roleSum,
    agentCeiling: agentCeiling,
    payroll: payroll,
    agentRunCost: agentRunCost,
    moduleMonthly: moduleMonthly,
    productIncome: productIncome,
    actOf: actOf,
    focusMaxOf: focusMaxOf,
    emptyWork: emptyWork,
    backlogSum: backlogSum
  };
})(globalThis.GOES || (globalThis.GOES = {}));
