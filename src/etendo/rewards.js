/* ---------------------------------------------------------------
 * Cómo la actividad real se convierte en puntaje.
 *
 * Hay una regla que no se negocia: el Índice Agéntico de la
 * partida (G.Score) es determinista y verificable por replay. Si
 * los puntos de Etendo real entraran ahí adentro, cualquier
 * servidor que re-simulara la partida obtendría otro número y el
 * ranking dejaría de poder validarse. Por eso el puntaje real vive
 * en una capa separada, encima:
 *
 *      puntaje final = Índice Agéntico  x  multiplicador real
 *                                        +  puntos de misiones
 *
 * La actividad real entra al juego por dos caminos distintos:
 *
 *   1. PERKS (antes de jugar). Ventajas de arranque —caja, dato,
 *      reputación— que se aplican al crear la partida y quedan
 *      escritas en el replay. Son deterministas: el verificador
 *      re-simula con los mismos perks y llega al mismo número.
 *
 *   2. BONUS (después de jugar). Multiplicador y puntos sobre el
 *      Índice ya calculado. No tocan la simulación, se guardan
 *      aparte y solo cuentan para el ranking cuando el bridge los
 *      verificó: lo declarado a mano se muestra, pero no compite.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var U = G.U;

  /* techo del multiplicador: completar todas las misiones reales
     vale un 25% sobre el Índice, más los puntos sueltos. Es mucho
     a propósito — el mensaje es que la empresa real gana. */
  var MAX_MULT = 0.25;

  /* ---------------- perks: ventajas de arranque ---------------- */

  /* Qué perks corresponden a un conjunto de misiones cumplidas.
     Recibe una lista de ids para poder calcularse igual en el
     cliente, en un bot de playtest y en un verificador de servidor. */
  function perksFor(missionIds) {
    var have = {}, out = [];
    for (var i = 0; i < (missionIds || []).length; i++) have[missionIds[i]] = true;
    for (var p = 0; p < G.REAL_PERKS.length; p++) {
      var perk = G.REAL_PERKS[p], all = true;
      for (var n = 0; n < perk.needs.length; n++) if (!have[perk.needs[n]]) all = false;
      if (all) out.push(perk.id);
    }
    return out;
  }

  /* Los perks de la cuenta vinculada de este navegador. */
  function currentPerks() {
    if (!G.Link) return [];
    return perksFor(G.Link.doneList());
  }

  /* Se llama desde State.createGame. Aplica en orden fijo para que
     el resultado no dependa del orden de la lista de entrada. */
  function applyPerks(s, perkIds) {
    var applied = [];
    for (var i = 0; i < G.REAL_PERKS.length; i++) {
      var perk = G.REAL_PERKS[i];
      if ((perkIds || []).indexOf(perk.id) < 0) continue;
      perk.apply(s);
      applied.push(perk.id);
    }
    return applied;
  }

  /* ---------------- bonus: puntaje real ---------------- */

  /* `onlyVerified` decide si cuentan los hitos declarados a mano.
     El ranking lo llama en true; la pantalla de final, en false,
     para que el jugador vea lo que se está perdiendo por no tener
     el vínculo verificado. */
  function progress(onlyVerified) {
    var out = { pts: 0, ptsVerified: 0, done: [], verified: [], missing: [], total: G.Missions.totalPoints() };
    /* Fuera del navegador (bots de playtest, verificador de servidor)
       no hay vínculo posible: nadie completó nada y todo está pendiente. */
    var link = G.Link || null;
    for (var i = 0; i < G.REAL_MISSIONS.length; i++) {
      var m = G.REAL_MISSIONS[i];
      if (link && link.done(m.id)) {
        out.done.push(m.id);
        out.pts += m.pts;
        if (link.verified(m.id)) { out.verified.push(m.id); out.ptsVerified += m.pts; }
      } else {
        out.missing.push(m.id);
      }
    }
    out.counted = onlyVerified ? out.ptsVerified : out.pts;
    return out;
  }

  /* El multiplicador crece con lo hecho, no con lo prometido.
     Vincular la cuenta ya vale algo (5%) para que el primer sí
     tenga premio inmediato; el resto se gana operando. */
  function bonus(onlyVerified) {
    var pr = progress(onlyVerified);
    var linked = !!(G.Link && G.Link.isLinked());
    var base = linked ? 0.05 : 0;
    var earned = pr.total > 0 ? (MAX_MULT - 0.05) * (pr.counted / pr.total) : 0;
    var mult = 1 + U.round2(base + earned);
    return {
      linked: linked,
      mult: U.round2(mult),
      pts: pr.counted,
      ptsAll: pr.pts,
      ptsVerified: pr.ptsVerified,
      doneCount: pr.done.length,
      verifiedCount: pr.verified.length,
      totalCount: G.REAL_MISSIONS.length,
      totalPts: pr.total,
      progress: pr
    };
  }

  /* El número grande del final de partida. */
  function finalScore(indexTotal, onlyVerified) {
    var b = bonus(onlyVerified);
    var total = Math.round(indexTotal * b.mult + b.pts);
    return {
      index: indexTotal,
      mult: b.mult,
      realPts: b.pts,
      total: total,
      delta: total - indexTotal,
      bonus: b
    };
  }

  /* Lo que el jugador se está perdiendo, dicho en el número que le
     importa: cuántos puntos más habría hecho esta misma partida con
     la cuenta real conectada. Es el argumento de venta más honesto
     que tiene el juego, porque usa su propia partida. */
  function upside(indexTotal) {
    var now = finalScore(indexTotal, false).total;
    var max = Math.round(indexTotal * (1 + MAX_MULT) + G.Missions.totalPoints());
    return { now: now, max: max, gap: Math.max(0, max - now) };
  }

  G.Rewards = {
    MAX_MULT: MAX_MULT,
    perksFor: perksFor,
    currentPerks: currentPerks,
    applyPerks: applyPerks,
    progress: progress,
    bonus: bonus,
    finalScore: finalScore,
    upside: upside
  };
})(globalThis.GOES || (globalThis.GOES = {}));
