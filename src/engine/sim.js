/* ---------------------------------------------------------------
 * Cierre de turno: la simulación completa de un mes.
 *
 * Orden: demanda -> asignación -> calidad -> caja -> métricas
 * blandas -> personas -> agentes -> contratos -> evento.
 * Todo con el RNG sembrado: dos partidas con la misma seed y las
 * mismas decisiones dan exactamente el mismo resultado.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var U = G.U, S = G.State, Cap = G.Capacity, FX = G.Effects, WORK = G.WORK, C = G.CONFIG;

  function sumWork(w) { return w.rutina + w.ejecucion + w.relacion + w.estrategia; }

  function endTurn(s) {
    var rng = new G.Rng(s.seed).restore(s.rngState);
    var sector = G.sectorById(s.sectorId);

    var ctx = Cap.buildContext(s);
    var demand = Cap.computeDemand(s, rng);
    var demandTotal = sumWork(demand);
    var backlogBefore = S.backlogSum(s.backlog.fresh) + S.backlogSum(s.backlog.overdue);

    var alloc = Cap.allocate(s, ctx, demand);
    var done = alloc.done;
    var doneTotal = sumWork(done);

    /* ---------- utilización y reparto humano ---------- */
    var humanTime0 = 0, humanBusy = 0, humanRoutine = 0, humanAll = 0;
    var agentTime0 = 0, agentBusy = 0;
    for (var i = 0; i < alloc.workers.length; i++) {
      var w = alloc.workers[i];
      if (w.kind === 'human') {
        humanTime0 += w.time0; humanBusy += w.busy;
        humanRoutine += w.alloc.rutina;
        humanAll += w.alloc.rutina + w.alloc.ejecucion + w.alloc.relacion + w.alloc.estrategia;
      } else {
        agentTime0 += w.time0; agentBusy += w.busy;
      }
      w.ref.lastAlloc = w.alloc;
      w.ref.util = w.time0 > 0 ? U.clamp(w.busy / w.time0, 0, 1.4) : 0;
    }
    var utilization = humanTime0 > 0 ? humanBusy / humanTime0 : 0;
    var agentUtil = agentTime0 > 0 ? agentBusy / agentTime0 : 0;
    var humanRoutineShare = humanAll > 0.01 ? humanRoutine / humanAll : 0;

    /* ---------- calidad de la entrega ---------- */
    var craftRel = done.ejecucion + done.relacion;
    var agentCR = alloc.doneByAgent.ejecucion + alloc.doneByAgent.relacion;
    var agentShareCR = craftRel > 0.01 ? agentCR / craftRel : 0;
    var humanShareCR = 1 - agentShareCR;

    var relSum = 0, errShield = 0;
    for (var ai = 0; ai < s.agents.length; ai++) {
      relSum += U.clamp(s.agents[ai].reliability + s.mods.agentReliability, 0.2, 1.05);
      var ad = G.AGENTS_BY_ID[s.agents[ai].def];
      if (ad.errorShield) errShield += ad.errorShield;
      if (ad.errorProne) errShield -= ad.errorProne * 0.5;
    }
    var avgRel = s.agents.length ? relSum / s.agents.length : 0.86;

    var quality = 0.58
      + 0.17 * avgRel
      + 0.11 * (s.dataQuality / 100)
      + 0.17 * humanShareCR
      - 0.24 * Math.max(0, agentShareCR - 0.55)
      + 0.11 * U.clamp(errShield, -0.4, 0.5)
      - 0.13 * U.clamp(ctx.governanceGap, 0, 2)
      - 0.45 * Math.max(0, utilization - 0.95);
    quality = U.clamp(quality, 0.32, 1);

    /* ---------- backlog: lo fresco que no se hizo vence ---------- */
    var overdueLeft = S.emptyWork(), freshLeft = S.emptyWork();
    var dropped = 0, overdueTotal = 0;
    for (var ci = 0; ci < WORK.length; ci++) {
      var c = WORK[ci];
      var od = Math.max(0, alloc.remaining.overdue[c]);
      var fr = Math.max(0, alloc.remaining.fresh[c]);
      /* lo vencido que sigue sin hacerse: parte se pierde (cliente que se va) */
      var drop = od * 0.35;
      dropped += drop;
      overdueLeft[c] = (od - drop) + fr;      /* lo fresco no hecho pasa a vencido */
      freshLeft[c] = 0;
      overdueTotal += overdueLeft[c];
    }
    s.backlog.overdue = overdueLeft;
    s.backlog.fresh = freshLeft;
    s.backlogTotal = overdueTotal;

    var offered = demandTotal + backlogBefore;
    var serviceLevel = offered > 0.01 ? U.clamp(doneTotal / offered, 0, 1) : 1;
    var slaMissed = Math.round(dropped / 4);

    /* ---------- caja ---------- */
    var billable = done.rutina + done.ejecucion + done.relacion;
    var qualityPay = 0.82 + 0.18 * quality;
    var cashAgent = 0;
    for (var bi = 0; bi < s.agents.length; bi++) {
      var bd = G.AGENTS_BY_ID[s.agents[bi].def];
      if (bd.cashBoost) cashAgent += bd.cashBoost;
    }
    var marginBonus = (ctx.pol.priority.marginBonus || 0) - s.mods.marginHit;
    var revenue = billable * sector.valuePerWork * alloc.avgMul * qualityPay *
                  (1 + marginBonus) * (1 + U.clamp(cashAgent, 0, 0.15));
    revenue += S.productIncome(s);

    var costCut = U.clamp(S.moduleSum(s, 'costCut') + s.mods.costCut, 0, 0.35);
    var salaries = S.payroll(s);
    var agentCost = S.agentRunCost(s);
    var licenses = S.moduleMonthly(s);
    var overhead = 70 + 10 * s.people.length + 5 * s.agents.length + s.deuda * 2.0;
    var costs = (salaries + agentCost + licenses + overhead) * (1 - costCut);

    var profit = revenue - costs;
    var share = ctx.pol.share.profitShare || 0;
    var shared = profit > 0 ? profit * share : 0;
    profit -= shared;

    s.goes += profit;
    s.cashEarned += Math.max(0, revenue);
    s.cashSpent += costs + shared;

    /* ---------- métricas blandas ---------- */
    /* La reputación mide dos cosas: si entregás bien (calidad) y si
       seguís el ritmo de lo que entra (flujo). El atraso acumulado
       pesa, pero lo que de verdad duele es el trabajo que se cae. */
    var flowLevel = demandTotal > 0.01 ? U.clamp(doneTotal / demandTotal, 0, 1.4) : 1;
    var backlogPressure = U.clamp(overdueTotal / Math.max(10, demandTotal), 0, 3);
    var repDelta = (quality - 0.74) * 7 + (flowLevel - 0.78) * 9 - dropped * 0.07 - backlogPressure * 1.5;
    /* la reputación en la cima no se sostiene sola: el mercado sube la vara */
    repDelta += (72 - s.reputacion) * 0.028;
    repDelta = U.clamp(repDelta, -7, 6);
    s.reputacion = U.clamp(s.reputacion + repDelta, 0, 100);

    var burnShield = U.clamp(S.roleSum(s, 'burnoutShield') + S.programSum(s, 'burnoutShield') +
                             s.mods.burnoutShield - (ctx.pol.workday.burnout || 0), -0.5, 0.75);
    var burnout = Math.max(0, utilization - C.BURNOUT_UTIL) * 15 * (1 - burnShield);
    var routinePenalty = Math.max(0, humanRoutineShare - 0.40) * 7;
    var xpGainTotal = 0;

    var cultDelta =
        (ctx.pol.workday.cultureDelta || 0)
      + (ctx.pol.share.cultureDelta || 0)
      + (s.agents.length > 0 ? (ctx.pol.transp.cultureDelta || 0) : 0)
      + (ctx.pol.ai.cultureDelta || 0)
      + S.roleSum(s, 'cultureGain') + S.roleSum(s, 'cultureBoost')
      + S.moduleSum(s, 'culturePerTurn')
      - burnout - routinePenalty
      - (s.flags.gutted ? 1.2 : 0);

    /* ---------- personas ---------- */
    var xpBoost = 1 + S.programSum(s, 'xpBoost') + S.moduleSum(s, 'xpBoost') + s.mods.xpBoost;
    var quits = [];
    var retention = U.clamp((ctx.pol.workday.retention || 0) + (ctx.pol.share.retention || 0) +
                            S.programSum(s, 'retention') + s.mods.retention, 0, 0.85);

    for (var pi = 0; pi < s.people.length; pi++) {
      var p = s.people[pi];
      var a = p.lastAlloc;
      var gain = (a.rutina * G.XP_PER_WORK.rutina + a.ejecucion * G.XP_PER_WORK.ejecucion +
                  a.relacion * G.XP_PER_WORK.relacion + a.estrategia * G.XP_PER_WORK.estrategia) * xpBoost * 3.4;
      p.xp += gain;
      xpGainTotal += gain;

      var personalAll = a.rutina + a.ejecucion + a.relacion + a.estrategia;
      var personalRoutine = personalAll > 0.01 ? a.rutina / personalAll : 0;
      var target = U.clamp(s.cultura * 0.78 + 22
        - Math.max(0, p.util - 0.85) * 90
        - personalRoutine * 20
        + (G.ROLES_BY_ID[p.role].tier >= 3 ? 6 : 0), 0, 100);
      p.moral = U.clamp(p.moral + (target - p.moral) * 0.34, 0, 100);

      if (p.moral < 34 && s.people.length > 1) {
        var pQuit = ((34 - p.moral) / 90) * (1 - retention);
        if (rng.chance(pQuit)) quits.push(p);
      }
    }
    for (var qi = 0; qi < quits.length; qi++) {
      var idx = s.people.indexOf(quits[qi]);
      if (idx >= 0 && s.people.length > 1) {
        s.people.splice(idx, 1);
        FX.push(s, quits[qi].name + ' renunció. Se fue con todo lo que sabía.', 'bad');
        cultDelta -= 3.2;
      }
    }

    var avgXp = s.people.length ? xpGainTotal / s.people.length : 0;
    cultDelta += U.clamp(avgXp * 0.18, 0, 3);
    /* reversión suave a la media: la cultura no se desploma ni se regala,
       se sostiene con decisiones sostenidas turno a turno */
    cultDelta += (52 - s.cultura) * (s.cultura > 75 ? 0.10 : (s.cultura > 62 ? 0.055 : 0.035));
    cultDelta = U.clamp(cultDelta, -13, 8);
    s.cultura = U.clamp(s.cultura + cultDelta, 0, 100);

    /* ---------- calidad del dato ---------- */
    var dqDelta = S.roleSum(s, 'dataQuality') + S.moduleSum(s, 'dataQualityPerTurn');
    if (s.modules.indexOf('core-ledger') < 0) {
      dqDelta -= 0.7 + 0.13 * (s.people.length + s.agents.length);
    }
    s.dataQuality = U.clamp(s.dataQuality + dqDelta, 0, 100);

    /* ---------- valor estratégico ---------- */
    var stratAssist = 0;
    for (var si = 0; si < s.agents.length; si++) {
      var sd = G.AGENTS_BY_ID[s.agents[si].def];
      if (sd.strategyAssist) stratAssist += sd.strategyAssist;
    }
    var veDelta = done.estrategia * 0.55 * (1 + U.clamp(stratAssist, 0, 0.4)) +
                  S.moduleSum(s, 'strategyValuePerTurn') - (0.5 + s.valorEstrategico * 0.035);
    s.valorEstrategico = U.clamp(s.valorEstrategico + veDelta, 0, 100);

    /* ---------- deuda operativa ---------- */
    var debtDelta = 0;
    if (s.modules.indexOf('core-ledger') < 0 && (s.people.length + s.agents.length) > 4) debtDelta += 1.1;
    debtDelta += ctx.governanceGap * 2.0;
    debtDelta -= S.moduleSum(s, 'debtRelief') * 4.5;
    s.deuda = U.clamp(s.deuda + debtDelta, 0, 100);

    /* ---------- agentes: deriva e incidentes ---------- */
    var incidents = 0;
    for (var gi = 0; gi < s.agents.length; gi++) {
      var ag = s.agents[gi];
      var drift = 0.006 + ctx.governanceGap * 0.055;
      drift -= ag.tuned * 0.004;
      ag.reliability = U.clamp(ag.reliability - drift, 0.28, 1.05);
      var risk = (ctx.pol.ai.incidentRisk || 0.04) + ctx.governanceGap * 0.16 +
                 (1 - s.dataQuality / 100) * 0.06;
      if (rng.chance(U.clamp(risk, 0, 0.6))) {
        incidents++;
        ag.incidents++;
        s.reputacion = U.clamp(s.reputacion - 2.5, 0, 100);
        s.goes -= 140;
        FX.push(s, 'Incidente con ' + G.agentName(G.AGENTS_BY_ID[ag.def], s.sectorId) +
                   ': ejecutó algo que no debía. Cuesta reputación y plata.', 'bad');
      }
    }

    /* ---------- contratos: vencimiento y fuga ---------- */
    var churnShield = U.clamp(S.roleSum(s, 'churnShield') + S.moduleSum(s, 'churnShield'), 0, 0.7);
    for (var ki = 0; ki < s.agents.length; ki++) {
      var kd = G.AGENTS_BY_ID[s.agents[ki].def];
      if (kd.churnShield) churnShield = U.clamp(churnShield + kd.churnShield, 0, 0.8);
    }
    var churnP = U.clamp(0.04 + (0.86 - serviceLevel) * 0.55 + (0.76 - quality) * 0.45, 0, 0.65) * (1 - churnShield);
    var lostContracts = [];
    for (var ti = s.contracts.length - 1; ti >= 0; ti--) {
      var k = s.contracts[ti];
      k.turnsLeft--;
      if (k.turnsLeft <= 0) {
        /* renovación: si cumpliste bien, se renueva casi solo */
        if (rng.chance(U.clamp(0.25 + serviceLevel * 0.5 + (quality - 0.7), 0.1, 0.9))) {
          k.turnsLeft = G.CONTRACT_TYPES_BY_ID[k.type].duration;
          FX.push(s, k.client + ' renovó el contrato.', 'good');
        } else {
          lostContracts.push(k.client);
          s.contracts.splice(ti, 1);
        }
        continue;
      }
      if (rng.chance(churnP * 0.5)) {
        lostContracts.push(k.client);
        s.contracts.splice(ti, 1);
      }
    }
    for (var li = 0; li < lostContracts.length; li++) {
      FX.push(s, lostContracts[li] + ' se fue. La demanda baja y la reputación lo siente.', 'bad');
      s.reputacion = U.clamp(s.reputacion - 1.5, 0, 100);
    }

    /* ---------- registro del turno ---------- */
    var snap = {
      turn: s.turn,
      goes: Math.round(s.goes),
      revenue: Math.round(revenue),
      costs: Math.round(costs),
      profit: Math.round(profit),
      shared: Math.round(shared),
      demand: U.round1(demandTotal),
      done: U.round1(doneTotal),
      doneByHuman: U.round1(sumWork(alloc.doneByHuman)),
      doneByAgent: U.round1(sumWork(alloc.doneByAgent)),
      byClass: { rutina: U.round1(done.rutina), ejecucion: U.round1(done.ejecucion),
                 relacion: U.round1(done.relacion), estrategia: U.round1(done.estrategia) },
      humanByClass: { rutina: U.round1(alloc.doneByHuman.rutina), ejecucion: U.round1(alloc.doneByHuman.ejecucion),
                      relacion: U.round1(alloc.doneByHuman.relacion), estrategia: U.round1(alloc.doneByHuman.estrategia) },
      agentByClass: { rutina: U.round1(alloc.doneByAgent.rutina), ejecucion: U.round1(alloc.doneByAgent.ejecucion),
                      relacion: U.round1(alloc.doneByAgent.relacion), estrategia: U.round1(alloc.doneByAgent.estrategia) },
      backlog: U.round1(overdueTotal),
      dropped: U.round1(dropped),
      slaMissed: slaMissed,
      quality: U.round2(quality),
      serviceLevel: U.round2(serviceLevel),
      flowLevel: U.round2(flowLevel),
      backlogPressure: U.round2(backlogPressure),
      utilization: U.round2(utilization),
      agentUtil: U.round2(agentUtil),
      humanRoutineShare: U.round2(humanRoutineShare),
      agentShareCraft: U.round2(agentShareCR),
      reputacion: U.round1(s.reputacion),
      cultura: U.round1(s.cultura),
      dataQuality: U.round1(s.dataQuality),
      valorEstrategico: U.round1(s.valorEstrategico),
      deuda: U.round1(s.deuda),
      ceiling: U.round2(ctx.ceiling),
      supervisionRatio: U.round2(ctx.supervisionRatio),
      governanceGap: U.round2(ctx.governanceGap),
      headcount: s.people.length,
      agentCount: s.agents.length,
      incidents: incidents,
      quits: quits.length,
      repDelta: U.round1(repDelta),
      cultDelta: U.round1(cultDelta),
      veDelta: U.round1(veDelta)
    };
    s.last = snap;
    s.supervisionRatio = ctx.supervisionRatio;
    s.history.push(snap);

    /* ---------- fin de partida por quiebra o colapso ---------- */
    if (s.goes < 0) s.bankruptTurns++; else s.bankruptTurns = 0;
    if (s.bankruptTurns >= C.BANKRUPT_GRACE) return finish(s, 'quiebra');
    if (s.reputacion <= C.LOSE_REPUTATION) return finish(s, 'reputacion');
    if (s.cultura <= C.LOSE_CULTURE) return finish(s, 'cultura');
    if (s.people.length === 0) return finish(s, 'sin-equipo');

    /* ---------- avanzar turno ---------- */
    s.turn++;
    if (s.turn > C.TURNS) return finish(s, 'completo');

    s.focusMax = S.focusMaxOf(s);
    s.focus = s.focusMax;
    S.refreshOffers(s, rng);
    for (var di = s.discounts.length - 1; di >= 0; di--) {
      if (s.discounts[di].expires < s.turn) s.discounts.splice(di, 1);
    }

    s.pendingEvent = pickEvent(s, rng);
    s.phase = s.pendingEvent ? 'event' : 'play';
    s.rngState = rng.snapshot();
    return snap;
  }

  /* ---------- selección de evento ---------- */
  function pickEvent(s, rng) {
    var act = S.actOf(s.turn).id;
    var pool = [];
    for (var i = 0; i < G.EVENTS.length; i++) {
      var e = G.EVENTS[i];
      if (e.once && s.seenEvents.indexOf(e.id) >= 0) continue;
      if (e.act && e.act > act) continue;
      var ok = true;
      try { ok = e.when ? e.when(withSector(s)) : true; } catch (err) { ok = false; }
      if (!ok) continue;
      pool.push(e);
    }
    if (!pool.length) return null;
    /* 78% de chance de evento por turno: que no sea todos los turnos */
    if (!rng.chance(0.78)) return null;
    var total = 0;
    for (var j = 0; j < pool.length; j++) total += (pool[j].weight || 5);
    var r = rng.next() * total, acc = 0;
    for (var k = 0; k < pool.length; k++) {
      acc += (pool[k].weight || 5);
      if (r <= acc) { s.seenEvents.push(pool[k].id); return pool[k].id; }
    }
    s.seenEvents.push(pool[pool.length - 1].id);
    return pool[pool.length - 1].id;
  }

  function withSector(s) {
    s.sector = G.sectorById(s.sectorId);
    return s;
  }

  function eventById(id) {
    for (var i = 0; i < G.EVENTS.length; i++) if (G.EVENTS[i].id === id) return G.EVENTS[i];
    return null;
  }

  function resolveEvent(s, choiceIndex) {
    var ev = eventById(s.pendingEvent);
    if (!ev) { s.phase = 'play'; return null; }
    var rng = new G.Rng(s.seed).restore(s.rngState);
    var choice = ev.choices[U.clamp(choiceIndex, 0, ev.choices.length - 1)];
    FX.applyFx(s, choice.fx, rng);
    s.eventChoiceLog.push({ turn: s.turn, event: ev.id, choice: choice.label });
    s.pendingEvent = null;
    s.phase = 'play';
    s.rngState = rng.snapshot();
    if (s.goes < 0) s.bankruptTurns++;
    if (s.cultura <= C.LOSE_CULTURE) finish(s, 'cultura');
    return choice;
  }

  function finish(s, reason) {
    s.ended = { reason: reason };
    s.phase = 'end';
    s.ended.score = G.Score.compute(s);
    return s.last;
  }

  G.Sim = { endTurn: endTurn, resolveEvent: resolveEvent, eventById: eventById, finish: finish, sumWork: sumWork };
})(globalThis.GOES || (globalThis.GOES = {}));
