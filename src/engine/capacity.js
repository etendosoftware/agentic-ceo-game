/* ---------------------------------------------------------------
 * Asignación de capacidad: el corazón de la simulación.
 *
 * Cada persona y cada agente tienen 1,0 de tiempo por turno.
 * El motor reparte ese tiempo entre las cuatro naturalezas de
 * trabajo con un algoritmo goloso: atiende primero lo que más
 * vale (según la política del CEO y la urgencia), y para cada
 * necesidad usa a quien mejor rinde en ella.
 *
 * Consecuencia emergente —y es todo el punto del juego—: cuando
 * los agentes cubren la rutina, las personas dejan de ser
 * elegidas para rutina y su tiempo se reasigna solo hacia
 * ejecución, relación y estrategia. Nadie "despide" a nadie:
 * la gente sube de nivel porque el trabajo de abajo ya está hecho.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var U = G.U, S = G.State, WORK = G.WORK, C = G.CONFIG;

  function supCapacityOf(role) {
    if (role.supervision != null) return role.supervision;
    if (role.tier >= 3) return 0.9;
    if (role.tier >= 2) return 0.6;
    return 0.25;
  }

  /* ---------- eficacia efectiva ---------- */

  function humanEff(s, person, ctx) {
    var role = G.ROLES_BY_ID[person.role];
    var out = {};
    var moralFactor = 0.72 + 0.0056 * person.moral;          /* 50 -> 1.0 ; 100 -> 1.28 */
    var debtDrag = 1 - U.clamp(s.deuda / 260, 0, 0.26);
    for (var i = 0; i < WORK.length; i++) {
      var c = WORK[i];
      var v = role.eff[c];
      if (v <= 0) { out[c] = 0; continue; }
      v *= moralFactor * debtDrag;
      v *= (1 + (ctx.humanBoost[c] || 0));                    /* copiloto Etendo */
      v *= (1 + ctx.workdayCap);                              /* régimen de trabajo */
      v *= (1 + ctx.teamBoost);                               /* team leads */
      if (c === 'estrategia') v *= (1 + ctx.strategyBoost);
      out[c] = v;
    }
    return out;
  }

  function agentEff(s, agent, ctx) {
    var def = G.AGENTS_BY_ID[agent.def];
    var out = {};
    var dataFactor = 1 - def.dataSens * (1 - s.dataQuality / 100) * 0.78;
    dataFactor = U.clamp(dataFactor, 0.12, 1);
    var gov = ctx.governanceGap > 0 ? 1 / Math.sqrt(1 + ctx.governanceGap) : 1;
    var mult = ctx.ceiling * dataFactor * U.clamp(agent.reliability + s.mods.agentReliability, 0.25, 1.05) *
               (1 + ctx.adoption) * (1 + ctx.fleetBoost) * (1 + ctx.agentOpsBoost) * gov;
    for (var i = 0; i < WORK.length; i++) {
      var c = WORK[i];
      out[c] = def.eff[c] > 0 ? def.eff[c] * mult : 0;
    }
    return out;
  }

  /* ---------- contexto del turno ---------- */

  function buildContext(s) {
    var pol = {
      priority: G.policyOption('priority', s.policies.priority),
      ai: G.policyOption('aiPolicy', s.policies.aiPolicy),
      workday: G.policyOption('workday', s.policies.workday),
      share: G.policyOption('valueShare', s.policies.valueShare),
      transp: G.policyOption('transparency', s.policies.transparency)
    };

    /* supervisión: necesidad vs capacidad humana disponible */
    var need = 0;
    for (var i = 0; i < s.agents.length; i++) {
      need += G.AGENTS_BY_ID[s.agents[i].def].supervision * C.SUPERVISION_PER_AGENT;
    }
    need *= (1 - S.moduleSum(s, 'supervisionRelief'));
    need *= (1 + (pol.ai.supervisionExtra || 0));

    var supCap = 0;
    for (var j = 0; j < s.people.length; j++) supCap += supCapacityOf(G.ROLES_BY_ID[s.people[j].role]);

    var ratio = supCap > 0.001 ? need / supCap : (need > 0 ? 99 : 0);
    var gap = Math.max(0, ratio - 1);

    /* boosts de flota */
    var fleetBoost = 0;
    for (var k = 0; k < s.agents.length; k++) {
      var d = G.AGENTS_BY_ID[s.agents[k].def];
      if (d.fleetBoost) fleetBoost += d.fleetBoost;
    }
    var opsCount = 0;
    for (var m = 0; m < s.people.length; m++) if (s.people[m].role === 'agentops') opsCount++;
    var agentOpsBoost = U.clamp(opsCount * (G.ROLES_BY_ID.agentops.agentBoost || 0), 0, 0.3);

    var teamBoost = U.clamp(S.roleSum(s, 'teamBoost'), 0, 0.21);
    var adoption = U.clamp((pol.transp.adoption || 0) + S.programSum(s, 'adoption') + s.mods.adoption, -0.25, 0.45);

    return {
      pol: pol,
      humanBoost: S.moduleHumanBoost(s),
      workdayCap: pol.workday.humanCap || 0,
      teamBoost: teamBoost,
      strategyBoost: S.programSum(s, 'strategyBoost') + s.mods.strategyBoost + S.roleSum(s, 'strategyBoost') * 0.08,
      ceiling: S.agentCeiling(s),
      adoption: adoption,
      fleetBoost: U.clamp(fleetBoost, 0, 0.35),
      agentOpsBoost: agentOpsBoost,
      supervisionNeed: need,
      supervisionCap: supCap,
      supervisionRatio: ratio,
      governanceGap: gap
    };
  }

  /* ---------- demanda del turno ---------- */

  function computeDemand(s, rng) {
    var sector = G.sectorById(s.sectorId);
    var base = sector.startDemand;
    var repFactor = 1 + (s.reputacion - 45) / 170;
    var demandMul = 1 + s.mods.demandMul + S.roleSum(s, 'demandBoost');
    var contractDemand = 0;
    for (var i = 0; i < s.contracts.length; i++) contractDemand += s.contracts[i].demand;

    var seasonal = 1;
    if (sector.seasonal) {
      var m = s.turn % 12;
      seasonal = 1 + 0.32 * Math.sin((m / 12) * Math.PI * 2 - 1.2);
    }
    var noise = rng.gauss(1, sector.volatility * 0.5, 2);
    var total = (base * 0.45 + contractDemand) * repFactor * demandMul * seasonal * U.clamp(noise, 0.6, 1.5);

    var mix = U.normalizeMix(sector.mix);
    var out = S.emptyWork();
    for (var k = 0; k < WORK.length; k++) out[WORK[k]] = total * mix[WORK[k]];
    return out;
  }

  /* ---------- el asignador ---------- */

  function allocate(s, ctx, demandFresh) {
    var sector = G.sectorById(s.sectorId);
    var avgMul = 1;
    if (s.contracts.length) {
      var t = 0;
      for (var i = 0; i < s.contracts.length; i++) t += s.contracts[i].valueMul;
      avgMul = t / s.contracts.length;
    }

    /* trabajadores con su tiempo y su eficacia */
    var workers = [];
    var p, a;
    /* la supervisión consume tiempo humano real */
    var supTime = Math.min(ctx.supervisionNeed, ctx.supervisionCap) * 0.12;
    var supCapTotal = ctx.supervisionCap || 1;

    for (var hi = 0; hi < s.people.length; hi++) {
      p = s.people[hi];
      var role = G.ROLES_BY_ID[p.role];
      var share = supCapacityOf(role) / supCapTotal;
      var time = U.clamp(1 - supTime * share, 0.35, 1);
      workers.push({ kind: 'human', ref: p, time: time, time0: time, eff: humanEff(s, p, ctx), alloc: S.emptyWork() });
    }
    for (var ai = 0; ai < s.agents.length; ai++) {
      a = s.agents[ai];
      workers.push({ kind: 'agent', ref: a, time: 1, time0: 1, eff: agentEff(s, a, ctx), alloc: S.emptyWork() });
    }

    /* Asignación en DOS PASADAS, y este orden es una decisión de diseño:
       primero los agentes, después las personas.

       Motivo: el agente ya está pagado y solo sabe hacer unas pocas
       cosas; el tiempo humano es escaso y sirve para todo. Poner a una
       persona a hacer rutina porque "rinde un poco más que el agente"
       es exactamente el error que el juego quiere mostrar. Con este
       orden, los agentes absorben lo que pueden y las personas se
       reasignan solas hacia ejecución, relación y estrategia. */
    var classValue = {
      rutina: 1.0, ejecucion: 1.08, relacion: 1.06, estrategia: 1.14
    };

    var done = S.emptyWork();
    var doneByHuman = S.emptyWork();
    var doneByAgent = S.emptyWork();
    var remaining = { overdue: S.emptyWork(), fresh: S.emptyWork() };
    for (var z = 0; z < WORK.length; z++) {
      remaining.overdue[WORK[z]] = s.backlog.overdue[WORK[z]];
      remaining.fresh[WORK[z]] = s.backlog.fresh[WORK[z]] + demandFresh[WORK[z]];
    }

    /* Los agentes eligen por CAPACIDAD (van a lo que mejor saben hacer);
       las personas eligen por VALOR DE NEGOCIO, con el peso que fija la
       política de prioridad del CEO. Ese contraste es el que hace que la
       política importe: si priorizás plazos, tu gente tapa los huecos
       de rutina que el agente no alcanzó; si protegés la estrategia,
       ese hueco queda sin cubrir y el tiempo humano va a pensar. */
    function buildNeeds(pool, byCapability) {
      var list = [];
      for (var ci = 0; ci < WORK.length; ci++) {
        var c = WORK[ci];
        var w;
        if (byCapability) {
          var best = 0;
          for (var pi = 0; pi < pool.length; pi++) best = Math.max(best, pool[pi].eff[c]);
          w = best * (0.9 + 0.1 * classValue[c]);
        } else {
          w = ctx.pol.priority.weights[c] * classValue[c] * sector.valuePerWork * avgMul;
        }
        if (w <= 0) continue;
        if (remaining.overdue[c] > 0.01) {
          list.push({ c: c, kind: 'overdue', score: w * 1.55 });
        }
        if (remaining.fresh[c] > 0.01) {
          list.push({ c: c, kind: 'fresh', score: w });
        }
      }
      list.sort(function (x, y) { return y.score - x.score; });
      return list;
    }

    function runPass(pool, byCapability) {
      var needs = buildNeeds(pool, byCapability);
      for (var ni = 0; ni < needs.length; ni++) {
        var need = needs[ni];
        var left = remaining[need.kind][need.c];
        if (left <= 0.01) continue;
        var cands = pool.filter(function (w2) { return w2.eff[need.c] > 0.01 && w2.time > 0.001; });
        cands.sort(function (x, y) { return y.eff[need.c] - x.eff[need.c]; });
        for (var wi = 0; wi < cands.length && left > 0.01; wi++) {
          var wk = cands[wi];
          var canDo = wk.eff[need.c] * wk.time;
          var use = Math.min(canDo, left);
          var timeUsed = use / wk.eff[need.c];
          wk.time -= timeUsed;
          wk.alloc[need.c] += timeUsed;
          left -= use;
          done[need.c] += use;
          if (wk.kind === 'human') doneByHuman[need.c] += use; else doneByAgent[need.c] += use;
        }
        remaining[need.kind][need.c] = left;
      }
    }

    var agentPool = workers.filter(function (w3) { return w3.kind === 'agent'; });
    var humanPool = workers.filter(function (w3) { return w3.kind === 'human'; });
    runPass(agentPool, true);
    runPass(humanPool, false);

    /* tiempo realmente ocupado en demanda real, antes de la holgura:
       es lo que define la utilización y el burnout */
    for (var bi = 0; bi < workers.length; bi++) {
      workers[bi].busy = workers[bi].time0 - workers[bi].time;
    }

    /* holgura humana: el tiempo que sobra se va a estrategia.
       La holgura no es desperdicio: es de donde sale pensar. */
    var slack = 0, slackStrategy = 0;
    for (var si = 0; si < workers.length; si++) {
      var wsl = workers[si];
      if (wsl.kind !== 'human' || wsl.time <= 0.02) continue;
      slack += wsl.time;
      var e = wsl.eff.estrategia;
      if (e > 0.01) {
        var extra = e * wsl.time * 0.70;             /* la holgura rinde algo menos que el foco pleno */
        wsl.alloc.estrategia += wsl.time;
        done.estrategia += extra;
        doneByHuman.estrategia += extra;
        slackStrategy += extra;
        wsl.time = 0;
      }
    }

    return {
      workers: workers, done: done, doneByHuman: doneByHuman, doneByAgent: doneByAgent,
      remaining: remaining, slack: slack, slackStrategy: slackStrategy, avgMul: avgMul
    };
  }

  /* Vista previa para la UI: cuánta capacidad hay por naturaleza de
     trabajo si todos se dedicaran a ella. No simula nada, solo informa
     para que el jugador pueda decidir con datos. */
  function preview(s) {
    var ctx = buildContext(s);
    var out = { human: S.emptyWork(), agent: S.emptyWork(), ctx: ctx };
    var i, c, e;
    for (i = 0; i < s.people.length; i++) {
      e = humanEff(s, s.people[i], ctx);
      for (c in out.human) out.human[c] += e[c];
    }
    for (i = 0; i < s.agents.length; i++) {
      e = agentEff(s, s.agents[i], ctx);
      for (c in out.agent) out.agent[c] += e[c];
    }
    return out;
  }

  /* Demanda esperada del próximo cierre, sin ruido: sirve para que el
     jugador vea si su capacidad alcanza antes de cerrar el mes. */
  function expectedDemand(s, includeBacklog) {
    var sector = G.sectorById(s.sectorId);
    var contractDemand = 0;
    for (var i = 0; i < s.contracts.length; i++) contractDemand += s.contracts[i].demand;
    var repFactor = 1 + (s.reputacion - 45) / 170;
    var demandMul = 1 + s.mods.demandMul + S.roleSum(s, 'demandBoost');
    var seasonal = 1;
    if (sector.seasonal) {
      var m = s.turn % 12;
      seasonal = 1 + 0.32 * Math.sin((m / 12) * Math.PI * 2 - 1.2);
    }
    var total = (sector.startDemand * 0.45 + contractDemand) * repFactor * demandMul * seasonal;
    var mix = U.normalizeMix(sector.mix);
    var out = S.emptyWork();
    for (var k = 0; k < WORK.length; k++) {
      out[WORK[k]] = total * mix[WORK[k]] + (includeBacklog === false ? 0 : s.backlog.overdue[WORK[k]]);
    }
    return out;
  }

  /* Pronóstico honesto: corre el mismo asignador sobre una copia del
     estado con la demanda esperada sin ruido. Devuelve exactamente
     qué se va a hacer, quién lo va a hacer y qué va a quedar sin
     cubrir. Mostrar "capacidad por clase" sería mentir: el tiempo de
     una persona no se puede gastar dos veces. */
  function forecast(s) {
    var clone = JSON.parse(JSON.stringify(s));
    var ctx = buildContext(clone);
    var fresh = expectedDemand(clone, false);
    var alloc = allocate(clone, ctx, fresh);
    var need = S.emptyWork(), gap = S.emptyWork();
    for (var i = 0; i < WORK.length; i++) {
      var c = WORK[i];
      need[c] = fresh[c] + s.backlog.overdue[c];
      gap[c] = Math.max(0, alloc.remaining.overdue[c] + alloc.remaining.fresh[c]);
    }
    return {
      ctx: ctx,
      need: need,
      human: alloc.doneByHuman,
      agent: alloc.doneByAgent,
      done: alloc.done,
      gap: gap,
      slack: alloc.slack
    };
  }

  G.Capacity = {
    preview: preview,
    forecast: forecast,
    expectedDemand: expectedDemand,
    buildContext: buildContext,
    computeDemand: computeDemand,
    allocate: allocate,
    humanEff: humanEff,
    agentEff: agentEff,
    supCapacityOf: supCapacityOf
  };
})(globalThis.GOES || (globalThis.GOES = {}));
