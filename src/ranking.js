/* ---------------------------------------------------------------
 * Ranking local con partidas verificables.
 *
 * Cada entrada guarda la seed, el rubro y el registro completo de
 * decisiones (acciones y elecciones de eventos). Con eso, cualquier
 * servidor puede re-simular la partida y confirmar el puntaje sin
 * confiar en el cliente: es la base del ranking online y del
 * multijugador que vienen después.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var KEY = 'goes.leaderboard.v1';
  var PROFILE = 'goes.profile.v1';

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function write(arr) {
    try { localStorage.setItem(KEY, JSON.stringify(arr.slice(0, 60))); } catch (e) { /* sin storage: el ranking vive solo en memoria */ }
  }

  function profile() {
    try {
      var raw = localStorage.getItem(PROFILE);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function saveProfile(p) {
    try { localStorage.setItem(PROFILE, JSON.stringify(p)); } catch (e) { /* ignorar */ }
  }

  /* Huella determinista de la partida: seed + rubro + decisiones.
     Dos partidas con la misma huella dan exactamente el mismo puntaje. */
  function fingerprint(s) {
    var parts = [s.seed, s.sectorId, s.version];
    var i;
    for (i = 0; i < (s.actionLog || []).length; i++) {
      parts.push(s.actionLog[i].t + '>' + s.actionLog[i].a + JSON.stringify(s.actionLog[i].arg || {}));
    }
    for (i = 0; i < s.eventChoiceLog.length; i++) {
      parts.push(s.eventChoiceLog[i].turn + ':' + s.eventChoiceLog[i].event + ':' + s.eventChoiceLog[i].choice);
    }
    return G.hashString(parts.join('|')).toString(36).toUpperCase();
  }

  /* Lo que la cuenta real de Etendo Go aporta a esta partida.
     Se guardan los dos números —lo declarado y lo verificado— para
     que el ranking local pueda ser generoso y un ranking online
     pueda ser estricto sin recalcular nada. */
  function realBlock(s) {
    if (!G.Rewards || !G.Link) return null;
    var b = G.Rewards.bonus(false);
    var bv = G.Rewards.bonus(true);
    return {
      linked: b.linked,
      code: G.Link.playerCode(),
      mode: G.Link.state().mode,
      account: G.Link.state().account || null,
      mult: b.mult,
      multVerified: bv.mult,
      pts: b.pts,
      ptsVerified: bv.pts,
      missions: b.progress.done.slice(),
      missionsVerified: b.progress.verified.slice(),
      perks: (s.perks || []).slice()
    };
  }

  function submit(s, playerName) {
    var sc = s.ended.score;
    var real = realBlock(s);
    var final = G.Rewards ? G.Rewards.finalScore(sc.total, false) : null;
    var finalVerified = G.Rewards ? G.Rewards.finalScore(sc.total, true) : null;
    var entry = {
      name: (playerName || 'CEO').slice(0, 16),
      company: s.companyName,
      sector: s.sectorId,
      seed: s.seed,
      score: sc.total,
      /* `score` es el Índice Agéntico puro: determinista y
         reproducible desde el replay. `final` es el que ordena el
         ranking e incluye lo que el jugador hizo en su Etendo real. */
      final: final ? final.total : sc.total,
      finalVerified: finalVerified ? finalVerified.total : sc.total,
      real: real,
      tier: sc.tier.code,
      turns: s.history.length,
      reason: s.ended.reason,
      cultura: Math.round(s.cultura),
      reputacion: Math.round(s.reputacion),
      ve: Math.round(s.valorEstrategico),
      hibridez: sc.hibridez,
      elevacion: sc.elevacion,
      headcount: s.people.length,
      agents: s.agents.length,
      modules: s.modules.length,
      fp: fingerprint(s),
      /* replay completo: seed + acciones + decisiones de evento.
         Con esto, G.Multiplayer.verify(entry.replay) recalcula el
         puntaje desde cero. El servidor nunca tiene que creerle al
         cliente. */
      replay: G.Multiplayer.exportReplay(s),
      at: new Date().toISOString().slice(0, 10)
    };
    var all = read();
    all.push(entry);
    all.sort(byFinal);
    write(all);
    var p = profile();
    p.name = entry.name;
    p.best = Math.max(p.best || 0, entry.score);
    p.bestFinal = Math.max(p.bestFinal || 0, entry.final);
    p.games = (p.games || 0) + 1;
    saveProfile(p);
    return { entry: entry, position: all.indexOf(entry) + 1, total: all.length };
  }

  /* Las partidas viejas no tienen `final`: valen su Índice puro. */
  function finalOf(e) { return e.final != null ? e.final : e.score; }

  function byFinal(a, b) { return finalOf(b) - finalOf(a); }

  function top(n, sector) {
    var all = read();
    if (sector) all = all.filter(function (e) { return e.sector === sector; });
    all.sort(byFinal);
    return all.slice(0, n || 10);
  }

  function clearAll() { write([]); }

  G.Ranking = { submit: submit, top: top, read: read, profile: profile,
                saveProfile: saveProfile, fingerprint: fingerprint, clearAll: clearAll,
                finalOf: finalOf, realBlock: realBlock };
})(globalThis.GOES || (globalThis.GOES = {}));
