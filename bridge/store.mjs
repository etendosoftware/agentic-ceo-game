/* ---------------------------------------------------------------
 * El estado del bridge: quién es cada jugador y qué hizo de verdad.
 *
 * Un JSON en disco. No es una limitación disimulada: son unos
 * cientos de bytes por jugador, las escrituras son atómicas
 * (archivo temporal + rename) y todo el acceso pasa por este
 * módulo, así que cambiarlo por Postgres el día que haga falta es
 * reescribir un archivo y nada más.
 *
 * Tres reglas que el resto del bridge da por hechas:
 *
 *   1. IDEMPOTENCIA. Un hito se otorga una sola vez por jugador. Un
 *      webhook reintentado no duplica nada y devuelve el mismo
 *      resultado.
 *   2. UN HITO VERIFICADO NO SE BORRA. Ni por el cliente ni por un
 *      evento posterior. Solo `admin/reset`, y queda registrado.
 *   3. LA CUARENTENA NO SE PIERDE. Si llega actividad de un código
 *      cuyo `player_id` el bridge todavía no vio, se guarda; cuando
 *      el jugador aparece, se le acredita.
 * --------------------------------------------------------------- */
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { playerCode, normalizeCode } from './ids.mjs';
import { isMission } from './missions.mjs';

const EMPTY = () => ({
  version: 1,
  players: {},   /* player_id -> jugador */
  codes: {},     /* GOE-XXXX-XXXX -> player_id */
  tenants: {},   /* tenant/org del ERP -> player_id */
  emails: {},    /* correo normalizado -> player_id */
  pending: {},   /* código sin jugador conocido -> [eventos en cuarentena] */
  claims: {},    /* código de canje -> {mission, playerId, usedAt} */
  events: []     /* últimos eventos crudos, para depurar */
});

export function createStore(file, opts) {
  const options = opts || {};
  const eventLog = options.eventLog == null ? 200 : options.eventLog;
  let db = load(file);
  let dirty = false;
  let timer = null;

  function load(f) {
    try {
      if (!existsSync(f)) return EMPTY();
      const raw = JSON.parse(readFileSync(f, 'utf8'));
      const base = EMPTY();
      for (const k of Object.keys(base)) if (raw[k] != null) base[k] = raw[k];
      return base;
    } catch (e) {
      /* Un estado corrupto no puede impedir que el bridge arranque:
         se lo aparta con la marca del momento y se empieza limpio. */
      try {
        renameSync(f, f + '.corrupto-' + Date.now());
      } catch (_) { /* si no se puede mover, se sobrescribe */ }
      return EMPTY();
    }
  }

  /* Escritura atómica: el archivo definitivo nunca queda a medias. */
  function flush() {
    if (!dirty) return;
    dirty = false;
    if (timer) { clearTimeout(timer); timer = null; }
    try {
      mkdirSync(dirname(file), { recursive: true });
      const tmp = file + '.tmp';
      writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
      renameSync(tmp, file);
    } catch (e) {
      /* Perder la persistencia es grave pero no debe tirar el
         proceso: el estado sigue en memoria y se reintenta. */
      dirty = true;
      console.error('[bridge] no se pudo guardar el estado:', e.message);
    }
  }

  /* Se agrupan escrituras cercanas: un webhook con diez eventos
     escribe una vez, no diez. */
  function touch() {
    dirty = true;
    if (timer) return;
    timer = setTimeout(() => { timer = null; flush(); }, 250);
  }

  function now() { return new Date().toISOString(); }

  /* ---------------- jugadores ---------------- */

  /* Registra (o recupera) un jugador por su id opaco. Es el momento
     en que el bridge aprende la relación código -> player_id, y por
     lo tanto el momento de vaciar la cuarentena de ese código. */
  function ensurePlayer(playerId) {
    const id = String(playerId || '').trim();
    if (!/^[a-z0-9]{8,64}$/i.test(id)) return null;
    let p = db.players[id];
    if (!p) {
      p = db.players[id] = {
        code: playerCode(id),
        createdAt: now(),
        lastSeen: now(),
        linked: false,
        account: null,
        missions: {},
        tenants: [],
        seenEvents: {},
        oauth: null
      };
      db.codes[p.code] = id;
      touch();
      drainPending(id);
    } else {
      p.lastSeen = now();
      if (!p.code) { p.code = playerCode(id); db.codes[p.code] = id; }
      if (!p.seenEvents) p.seenEvents = {};
      touch();
    }
    return p;
  }

  function getPlayer(playerId) {
    return db.players[String(playerId || '')] || null;
  }

  /* Resuelve a qué jugador pertenece un evento del ERP, por orden de
     confianza: id explícito, código de referido, tenant ya
     vinculado, correo de una cuenta ya vinculada. */
  function resolvePlayerId(hints) {
    const h = hints || {};
    if (h.playerId && db.players[h.playerId]) return h.playerId;
    const code = normalizeCode(h.ref || h.code);
    if (code && db.codes[code]) return db.codes[code];
    if (h.tenant && db.tenants[String(h.tenant)]) return db.tenants[String(h.tenant)];
    const email = h.email ? String(h.email).trim().toLowerCase() : '';
    if (email && db.emails[email]) return db.emails[email];
    return null;
  }

  function linkAccount(playerId, account, tenant) {
    const p = ensurePlayer(playerId);
    if (!p) return null;
    if (account) {
      p.account = Object.assign({}, p.account, account);
      const email = account.email ? String(account.email).trim().toLowerCase() : '';
      if (email) db.emails[email] = playerId;
    }
    if (tenant) {
      const t = String(tenant);
      if (p.tenants.indexOf(t) < 0) p.tenants.push(t);
      db.tenants[t] = playerId;
    }
    p.linked = true;
    touch();
    return p;
  }

  function saveOAuth(playerId, tokens) {
    const p = ensurePlayer(playerId);
    if (!p) return null;
    p.oauth = Object.assign({}, p.oauth, tokens, { savedAt: now() });
    p.linked = true;
    touch();
    return p;
  }

  /* ---------------- hitos ---------------- */

  /* Otorga un hito. Devuelve `{ok, mission, at, already}` — nunca
     lanza. `eventId` permite deduplicar reintentos del ERP incluso
     antes de mirar el hito. */
  function award(playerId, missionId, meta) {
    const m = String(missionId || '');
    if (!isMission(m)) return { ok: false, reason: 'hito-desconocido' };
    const p = ensurePlayer(playerId);
    if (!p) return { ok: false, reason: 'jugador-invalido' };
    const info = meta || {};

    if (info.eventId) {
      const key = String(info.eventId);
      if (p.seenEvents[key]) {
        const prev = p.missions[m];
        return { ok: true, already: true, mission: m, at: prev ? prev.at : p.seenEvents[key] };
      }
      p.seenEvents[key] = now();
      /* No dejar crecer el registro sin techo. */
      const keys = Object.keys(p.seenEvents);
      if (keys.length > 500) delete p.seenEvents[keys[0]];
    }

    if (p.missions[m]) {
      touch();
      return { ok: true, already: true, mission: m, at: p.missions[m].at };
    }

    p.missions[m] = {
      at: info.at || now(),
      source: info.source || 'webhook',
      event: info.event || null
    };
    p.linked = true;
    touch();
    return { ok: true, already: false, mission: m, at: p.missions[m].at };
  }

  /* Lo que el juego consume: exactamente el JSON de
     `GET /players/:id/progress` documentado en docs/ETENDO-BRIDGE.md. */
  function progress(playerId) {
    const p = getPlayer(playerId);
    if (!p) return { linked: false, missions: [] };
    const missions = Object.keys(p.missions)
      .filter(isMission)
      .map((id) => ({ id, at: p.missions[id].at }))
      .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    const out = { linked: !!p.linked, missions, code: p.code };
    if (p.account) {
      /* Solo lo que el cliente muestra: nada más. */
      out.account = {
        email: p.account.email || null,
        org: p.account.org || null,
        name: p.account.name || null
      };
    }
    return out;
  }

  /* ---------------- cuarentena ---------------- */

  /* Actividad real de un código cuyo `player_id` el bridge todavía
     no conoce. Pasa cada vez que alguien se registra en Etendo Go
     con `?ref=` desde un juego en modo demo y después configura el
     bridge, o cuando el ERP avisa antes de que el jugador vuelva al
     juego. Perder esto sería perder conversiones ya logradas. */
  function hold(code, entry) {
    const c = normalizeCode(code);
    if (!c) return false;
    if (!db.pending[c]) db.pending[c] = [];
    if (db.pending[c].length >= 50) db.pending[c].shift();
    db.pending[c].push(Object.assign({ heldAt: now() }, entry));
    touch();
    return true;
  }

  function drainPending(playerId) {
    const p = db.players[playerId];
    if (!p) return 0;
    const held = db.pending[p.code];
    if (!held || !held.length) return 0;
    let n = 0;
    for (const e of held) {
      const r = award(playerId, e.mission, {
        at: e.at,
        source: e.source || 'webhook',
        event: e.event,
        eventId: e.eventId
      });
      if (r.ok && !r.already) n++;
      if (e.account || e.tenant) linkAccount(playerId, e.account, e.tenant);
    }
    delete db.pending[p.code];
    touch();
    return n;
  }

  function pendingCount() {
    return Object.keys(db.pending).reduce((t, k) => t + db.pending[k].length, 0);
  }

  /* ---------------- códigos de canje ---------------- */

  /* Un código que el ERP le muestra al jugador al completar un hito,
     para el caso en que no haya OAuth ni webhook por jugador. Se
     canjea una sola vez. */
  function putClaim(code, missionId, meta) {
    const c = normalizeCode(code);
    if (!c || !isMission(missionId)) return false;
    db.claims[c] = Object.assign({ mission: missionId, createdAt: now(), usedAt: null }, meta || {});
    touch();
    return true;
  }

  function useClaim(code, playerId) {
    const c = normalizeCode(code);
    if (!c) return { ok: false, reason: 'formato' };
    const cl = db.claims[c];
    if (!cl) return { ok: false, reason: 'desconocido' };
    if (cl.usedAt && cl.playerId && cl.playerId !== playerId) {
      return { ok: false, reason: 'ya-usado' };
    }
    const r = award(playerId, cl.mission, { source: 'claim', event: 'claim:' + c });
    if (!r.ok) return r;
    cl.usedAt = cl.usedAt || now();
    cl.playerId = playerId;
    touch();
    return r;
  }

  /* ---------------- registro de eventos ---------------- */

  function logEvent(entry) {
    if (eventLog <= 0) return;
    db.events.push(Object.assign({ at: now() }, entry));
    while (db.events.length > eventLog) db.events.shift();
    touch();
  }

  /* ---------------- administración ---------------- */

  function stats() {
    const ids = Object.keys(db.players);
    let linked = 0, withMissions = 0, missions = 0;
    for (const id of ids) {
      const p = db.players[id];
      if (p.linked) linked++;
      const n = Object.keys(p.missions).length;
      if (n) { withMissions++; missions += n; }
    }
    return {
      players: ids.length,
      linked,
      withMissions,
      missionsAwarded: missions,
      pending: pendingCount(),
      claims: Object.keys(db.claims).length
    };
  }

  function listPlayers(limit) {
    return Object.keys(db.players)
      .map((id) => {
        const p = db.players[id];
        return {
          playerId: id,
          code: p.code,
          linked: !!p.linked,
          account: p.account || null,
          missions: Object.keys(p.missions),
          lastSeen: p.lastSeen,
          hasOAuth: !!(p.oauth && p.oauth.refreshToken)
        };
      })
      .sort((a, b) => (a.lastSeen < b.lastSeen ? 1 : -1))
      .slice(0, limit || 200);
  }

  function playersWithOAuth() {
    return Object.keys(db.players).filter((id) => {
      const p = db.players[id];
      return !!(p.oauth && p.oauth.refreshToken);
    });
  }

  function resetPlayer(playerId) {
    const p = db.players[playerId];
    if (!p) return false;
    if (p.code) delete db.codes[p.code];
    if (p.account && p.account.email) delete db.emails[String(p.account.email).toLowerCase()];
    for (const t of p.tenants || []) delete db.tenants[t];
    delete db.players[playerId];
    touch();
    flush();
    return true;
  }

  function raw() { return db; }

  return {
    ensurePlayer,
    getPlayer,
    resolvePlayerId,
    linkAccount,
    saveOAuth,
    award,
    progress,
    hold,
    drainPending,
    pendingCount,
    putClaim,
    useClaim,
    logEvent,
    stats,
    listPlayers,
    playersWithOAuth,
    resetPlayer,
    flush,
    raw
  };
}
