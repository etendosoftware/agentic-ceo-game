/* ---------------------------------------------------------------
 * Aplicación de efectos (eventos y acciones).
 * Los efectos son datos: así el motor sigue siendo determinista
 * y una partida se puede reproducir desde la seed.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var U = G.U, S = G.State;

  function push(s, text, tone) {
    s.log.push({ turn: s.turn, text: text, tone: tone || 'info' });
    if (s.log.length > 260) s.log.shift();
  }

  function applyFx(s, fx, rng) {
    if (!fx) return;
    var notes = [];

    if (fx.goes) { s.goes += fx.goes; if (fx.goes < 0) s.cashSpent -= fx.goes; else s.cashEarned += fx.goes; }
    if (fx.reputacion) s.reputacion = U.clamp(s.reputacion + fx.reputacion, 0, 100);
    if (fx.cultura) s.cultura = U.clamp(s.cultura + fx.cultura, 0, 100);
    if (fx.dataQuality) s.dataQuality = U.clamp(s.dataQuality + fx.dataQuality, 0, 100);
    if (fx.valorEstrategico) s.valorEstrategico = U.clamp(s.valorEstrategico + fx.valorEstrategico, 0, 100);
    if (fx.deuda) s.deuda = U.clamp(s.deuda + fx.deuda, 0, 100);
    if (fx.deudaMul != null) s.deuda = U.clamp(s.deuda * fx.deudaMul, 0, 100);

    if (fx.moral) {
      for (var i = 0; i < s.people.length; i++) {
        s.people[i].moral = U.clamp(s.people[i].moral + fx.moral, 0, 100);
      }
    }
    if (fx.xpAll) {
      for (var j = 0; j < s.people.length; j++) s.people[j].xp += fx.xpAll;
    }

    if (fx.hire) {
      if (s.people.length < G.CONFIG.MAX_HEADCOUNT) {
        var p = S.newPerson(s, fx.hire, rng, { moral: Math.max(45, s.cultura) });
        s.people.push(p);
        notes.push('Se incorporó ' + p.name + ' (' + G.ROLES_BY_ID[fx.hire].name + ').');
      }
    }
    if (fx.addAgent) {
      if (s.agents.length < G.CONFIG.MAX_AGENTS) {
        var a = S.newAgent(s, fx.addAgent);
        s.agents.push(a);
        notes.push('Se desplegó ' + G.agentName(G.AGENTS_BY_ID[fx.addAgent], s.sectorId) + '.');
      }
    }
    if (fx.removeAgent) {
      for (var r = 0; r < fx.removeAgent && s.agents.length; r++) s.agents.pop();
      notes.push('Se dio de baja un agente.');
    }
    if (fx.quit) {
      for (var q = 0; q < fx.quit && s.people.length > 1; q++) {
        var idx = rng.int(0, s.people.length - 1);
        notes.push(s.people[idx].name + ' dejó la empresa.');
        s.people.splice(idx, 1);
      }
    }
    if (fx.promote) {
      var promoted = 0;
      /* promueve a los de mayor experiencia disponibles */
      var sorted = s.people.slice().sort(function (x, y) { return y.xp - x.xp; });
      for (var pi = 0; pi < sorted.length && promoted < fx.promote; pi++) {
        var paths = G.PROMOTIONS[sorted[pi].role];
        if (!paths || !paths.length) continue;
        var target = paths[0].to;
        sorted[pi].role = target;
        sorted[pi].promotions++;
        sorted[pi].moral = U.clamp(sorted[pi].moral + 12, 0, 100);
        promoted++;
        notes.push(sorted[pi].name + ' ahora es ' + G.ROLES_BY_ID[target].name + '.');
      }
    }

    if (fx.backlogAdd) {
      var mix = U.normalizeMix(G.sectorById(s.sectorId).mix);
      for (var k in mix) s.backlog.fresh[k] += fx.backlogAdd * mix[k];
    }
    if (fx.backlogClear) {
      var left = fx.backlogClear;
      var order = ['overdue', 'fresh'];
      for (var oi = 0; oi < order.length; oi++) {
        var b = s.backlog[order[oi]];
        for (var c in b) {
          var take = Math.min(b[c], left);
          b[c] -= take; left -= take;
          if (left <= 0) break;
        }
        if (left <= 0) break;
      }
    }
    if (fx.demandSpike) {
      var mix2 = U.normalizeMix(G.sectorById(s.sectorId).mix);
      for (var c2 in mix2) s.backlog.fresh[c2] += fx.demandSpike * mix2[c2];
    }
    if (fx.demandMul) s.mods.demandMul += fx.demandMul;
    if (fx.costCut) s.mods.costCut += fx.costCut;
    if (fx.marginHit) s.mods.marginHit += fx.marginHit;
    if (fx.ceilingBonus) s.mods.ceilingBonus += fx.ceilingBonus;
    if (fx.adoption) s.mods.adoption += fx.adoption;
    if (fx.agentReliability) s.mods.agentReliability += fx.agentReliability;

    if (fx.discount) {
      s.discounts.push({
        module: fx.discount.module || null,
        agent: fx.discount.agent || null,
        pct: fx.discount.pct,
        turn: s.turn,
        expires: s.turn + 3
      });
    }
    if (fx.setPolicy) s.policies[fx.setPolicy.id] = fx.setPolicy.option;
    if (fx.flag) s.flags[fx.flag] = true;
    if (fx.agentStress) {
      for (var ag = 0; ag < s.agents.length; ag++) {
        s.agents[ag].reliability = U.clamp(s.agents[ag].reliability - 0.04, 0.3, 1.05);
      }
    }

    if (fx.log) push(s, fx.log, fx.tone || 'event');
    for (var n = 0; n < notes.length; n++) push(s, notes[n], 'info');
  }

  function discountFor(s, kind, id) {
    var best = 0;
    for (var i = 0; i < s.discounts.length; i++) {
      var d = s.discounts[i];
      if (d.expires < s.turn) continue;
      if (kind === 'module' && d.module === id) best = Math.max(best, d.pct);
      if (kind === 'agent' && d.agent === id) best = Math.max(best, d.pct);
    }
    return best;
  }

  G.Effects = { applyFx: applyFx, discountFor: discountFor, push: push };
})(globalThis.GOES || (globalThis.GOES = {}));
