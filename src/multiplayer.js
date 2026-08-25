/* ---------------------------------------------------------------
 * Andamiaje para multijugador y ranking verificable.
 *
 * Hoy el juego es de un jugador, pero todo está preparado para lo
 * que viene:
 *
 *  1. ROLES: cada acción del juego ya declara qué rol la ejecuta.
 *     `canPerform` es el único chequeo que hace falta agregar para
 *     que varios jugadores compartan una misma empresa, cada uno
 *     con su tablero y su alcance.
 *
 *  2. REPLAY: `verify` vuelve a simular una partida completa a
 *     partir de la seed, el rubro y el registro de decisiones. El
 *     puntaje no se le cree al cliente: se recalcula. Es la base
 *     del ranking entre jugadores y de cualquier torneo.
 *
 *  3. COMERCIO: `snapshotForTrade` expone lo que una empresa puede
 *     ofrecer a otra (capacidad libre por naturaleza de trabajo,
 *     agentes disponibles, valor estratégico). Es el enganche para
 *     la compra y venta de servicios entre jugadores.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  /* ---------- 1. roles ---------- */

  function roleOf(actionId) {
    var def = G.Actions.ACTIONS[actionId];
    return def ? def.role : null;
  }

  function actionsForRole(role) {
    var out = [];
    for (var id in G.Actions.ACTIONS) {
      if (G.Actions.ACTIONS[id].role === role) out.push(id);
    }
    return out;
  }

  /* El CEO puede todo; los demás roles, solo lo suyo.
     En un jugador único el jugador es el CEO y nada cambia. */
  function canPerform(playerRole, actionId) {
    if (!playerRole || playerRole === 'ceo') return true;
    var r = roleOf(actionId);
    return r === playerRole || r === null;
  }

  function roleBoard() {
    var out = {};
    for (var key in G.ROLES_PLAYER) {
      out[key] = { role: G.ROLES_PLAYER[key], actions: actionsForRole(key) };
    }
    out.ceo.actions = Object.keys(G.Actions.ACTIONS);
    return out;
  }

  /* ---------- 2. replay verificable ---------- */

  function exportReplay(s) {
    return {
      version: s.version,
      seed: s.seed,
      sector: s.sectorId,
      company: s.companyName,
      ceo: s.ceoName,
      actions: (s.actionLog || []).map(function (a) { return [a.t, a.a, a.arg]; }),
      events: s.eventChoiceLog.map(function (c) { return [c.turn, c.event, c.choice]; }),
      /* Las ventajas de arranque ganadas con actividad real en Etendo
         Go viajan con el replay: sin ellas la re-simulación arrancaría
         con otra caja y el puntaje no cerraría. El servidor puede,
         además, contrastarlas contra la actividad que él mismo
         registró para esa cuenta. */
      perks: (s.perks || []).slice(),
      claimedScore: s.ended ? s.ended.score.total : null
    };
  }

  /* Re-simula la partida y devuelve el puntaje real.
     Si `claimedScore` no coincide, la entrada del ranking es inválida. */
  function verify(replay) {
    /* Un replay sin registro de acciones es de una versión anterior:
       no se puede validar, y decir que sí sería peor que decir que no. */
    if (!replay || !replay.actions) {
      return { valid: false, score: null, claimed: replay ? replay.claimedScore : null,
               reason: 'replay-incompatible', turns: 0, actionsReplayed: 0, eventsReplayed: 0 };
    }
    var s = G.State.createGame({
      seed: replay.seed,
      sectorId: replay.sector,
      companyName: replay.company,
      ceoName: replay.ceo,
      perks: replay.perks || []
    });
    var actions = replay.actions || [];
    var events = replay.events || [];
    var ai = 0, ei = 0, guard = 0;

    while (s.phase !== 'end' && guard++ < 400) {
      if (s.phase === 'event') {
        var ev = G.Sim.eventById(s.pendingEvent);
        var idx = 0;
        if (ev && ei < events.length && events[ei][1] === ev.id) {
          for (var c = 0; c < ev.choices.length; c++) {
            if (ev.choices[c].label === events[ei][2]) idx = c;
          }
          ei++;
        }
        G.Sim.resolveEvent(s, idx);
        continue;
      }
      /* todas las acciones registradas para este turno, en orden */
      while (ai < actions.length && actions[ai][0] === s.turn) {
        G.Actions.perform(s, actions[ai][1], actions[ai][2]);
        ai++;
      }
      G.Sim.endTurn(s);
    }

    var score = s.ended ? s.ended.score.total : 0;
    return {
      valid: replay.claimedScore == null || replay.claimedScore === score,
      score: score,
      claimed: replay.claimedScore,
      reason: s.ended ? s.ended.reason : 'sin-terminar',
      turns: s.history.length,
      actionsReplayed: ai,
      eventsReplayed: ei,
      perks: (s.perks || []).slice()
    };
  }

  /* ---------- 3. comercio entre jugadores (futuro) ---------- */

  function snapshotForTrade(s) {
    var fc = G.Capacity.forecast(s);
    var free = {}, total = 0;
    for (var i = 0; i < G.WORK.length; i++) {
      var c = G.WORK[i];
      /* lo que podría vender: capacidad que hoy queda sin usar */
      free[c] = Math.max(0, Math.round((fc.done[c] - fc.need[c]) * 10) / 10);
      total += free[c];
    }
    return {
      company: s.companyName,
      sector: s.sectorId,
      reputacion: Math.round(s.reputacion),
      valorEstrategico: Math.round(s.valorEstrategico),
      cultura: Math.round(s.cultura),
      dataQuality: Math.round(s.dataQuality),
      agentCeiling: G.State.agentCeiling(s),
      freeCapacity: free,
      freeCapacityTotal: Math.round(total * 10) / 10,
      slackHours: Math.round(fc.slack * 10) / 10,
      askPricePerUnit: Math.round(G.sectorById(s.sectorId).valuePerWork * (0.8 + s.reputacion / 250))
    };
  }

  G.Multiplayer = {
    roleOf: roleOf,
    actionsForRole: actionsForRole,
    canPerform: canPerform,
    roleBoard: roleBoard,
    exportReplay: exportReplay,
    verify: verify,
    snapshotForTrade: snapshotForTrade
  };
})(globalThis.GOES || (globalThis.GOES = {}));
