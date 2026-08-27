/* ---------------------------------------------------------------
 * El bridge de AGENTIC CEO: donde la actividad real en Etendo Go se
 * convierte en puntos del juego.
 *
 * Sin dependencias. `node bridge/server.mjs` y listo.
 *
 * Los cuatro endpoints del contrato (docs/ETENDO-BRIDGE.md):
 *
 *   GET  /players/:id/progress   lo que el juego consulta al
 *                                arrancar y cada 45 s
 *   POST /oauth/exchange         canje del código de /authorize
 *   POST /claims                 canje manual de un código GOE-…
 *   POST /webhooks/etendo        ENTRADA: lo llama el ERP
 *
 * Más lo que hace falta para operarlo:
 *
 *   GET  /health                 para el balanceador
 *   GET  /admin/stats            embudo: cuántos se registraron,
 *                                cuántos conectaron un agente
 *   GET  /admin/players
 *   POST /admin/award            otorgar a mano (eventos, demos)
 *   POST /admin/claims           emitir un código de canje
 *
 * Reglas de diseño que importan más que el código:
 *
 *   - El bridge NUNCA rechaza un pedido del juego con un 5xx si
 *     puede responder algo útil. Un bridge caído no puede romper
 *     una partida.
 *   - Un webhook sin firma válida se rechaza siempre. El puntaje
 *     verificado es lo único que compite en el ranking; si se puede
 *     falsificar, el ranking no significa nada.
 *   - El endpoint de progreso no expone datos personales más allá de
 *     lo que el propio jugador ya conectó, y solo a quien tiene su
 *     `player_id`, que es un secreto de su navegador.
 * --------------------------------------------------------------- */
import { createServer } from 'node:http';
import { CFG, describe } from './config.mjs';
import { createStore } from './store.mjs';
import { normalizeCode, sign, sameSignature, hashString } from './ids.mjs';
import { MISSIONS, isMission, missionForEvent, knownEvents, totalPoints, missionSignature } from './missions.mjs';
import { exchangeCode, identify, loadProbes, probePlayer, startProbing } from './etendo.mjs';

const store = createStore(CFG.dataFile, { eventLog: CFG.eventLog });
const probes = (() => {
  try {
    return loadProbes(CFG.probesFile);
  } catch (e) {
    console.error('[bridge] no se pudieron leer las reglas de sondeo:', e.message);
    return [];
  }
})();

/* ---------------- utilidades HTTP ---------------- */

function cors(req, res) {
  const origin = req.headers.origin;
  if (!CFG.origins.length) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (origin && CFG.origins.indexOf(origin) >= 0) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Etendo-Signature, X-Etendo-Timestamp');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function send(res, code, body) {
  const text = JSON.stringify(body == null ? {} : body);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text)
  });
  res.end(text);
}

const MAX_BODY = 256 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('cuerpo demasiado grande')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseJson(buf) {
  if (!buf || !buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch (e) { return null; }
}

/* Límite por IP, ventana de un minuto. No es defensa contra un
   ataque serio —eso va adelante, en el proxy— pero evita que un
   cliente con un bucle roto tire el servicio. */
const hits = new Map();
setInterval(() => hits.clear(), 60000).unref();

function rateLimited(req) {
  if (!CFG.rateLimit) return false;
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress || 'desconocida';
  const n = (hits.get(ip) || 0) + 1;
  hits.set(ip, n);
  return n > CFG.rateLimit;
}

function isAdmin(req) {
  if (!CFG.adminToken) return false;
  const h = String(req.headers.authorization || '');
  const token = h.replace(/^Bearer\s+/i, '');
  return !!token && sameSignature(token, CFG.adminToken);
}

/* ---------------- webhook: verificación de firma ---------------- */

/* Devuelve `{ok}` o `{ok:false, reason}`. Sin secreto configurado
   solo pasa si el operador lo habilitó explícitamente para
   desarrollo, y en ese caso los hitos se marcan igual como
   verificados: la decisión de confiar es suya y está registrada en
   el arranque del proceso. */
function verifyWebhook(req, raw) {
  if (!CFG.webhookSecret) {
    return CFG.trustUnsigned
      ? { ok: true, unsigned: true }
      : { ok: false, reason: 'el bridge no tiene ETENDO_WEBHOOK_SECRET configurado' };
  }
  const given = req.headers['x-etendo-signature'] || req.headers['x-hub-signature-256'] || '';
  if (!given) return { ok: false, reason: 'falta X-Etendo-Signature' };

  const ts = req.headers['x-etendo-timestamp'] || '';
  if (ts && CFG.signatureWindow > 0) {
    const t = Number(ts);
    const seconds = t > 1e12 ? t / 1000 : t;      /* admite ms o s */
    if (!Number.isFinite(seconds)) return { ok: false, reason: 'timestamp inválido' };
    const skew = Math.abs(Date.now() / 1000 - seconds);
    if (skew > CFG.signatureWindow) return { ok: false, reason: 'timestamp fuera de ventana' };
  }

  /* Se aceptan las dos convenciones: con timestamp en la firma y
     sin él, porque no se puede saber de antemano cuál usa el ERP. */
  const candidates = [sign(CFG.webhookSecret, raw, ts || null)];
  if (ts) candidates.push(sign(CFG.webhookSecret, raw, null));
  const bare = String(given).replace(/^sha256=/, '');
  for (const c of candidates) {
    if (sameSignature(given, c) || sameSignature(bare, c.replace(/^sha256=/, ''))) return { ok: true };
  }
  return { ok: false, reason: 'firma inválida' };
}

/* ---------------- webhook: un evento ---------------- */

/* Traduce un evento del ERP a un hito y lo acredita. Si el jugador
   todavía no existe para el bridge —llegó el referido antes que el
   jugador— el hito va a cuarentena y se acredita solo cuando el
   juego se presente con ese `player_id`. */
function ingest(e) {
  const name = e.event || e.type || e.mission || e.name;
  const mission = missionForEvent(name);
  if (!mission) return { ok: false, reason: 'evento-no-mapeado', event: name || null };

  const hints = {
    playerId: e.player_id || e.playerId || null,
    ref: e.ref || e.referral || e.player_code || null,
    tenant: e.tenant || e.tenant_id || e.client || e.organization_id || null,
    email: e.email || (e.account && e.account.email) || null
  };
  const playerId = store.resolvePlayerId(hints);
  const at = e.at || e.timestamp || null;
  const eventId = e.event_id || e.id || null;
  const account = e.account || (hints.email ? { email: hints.email } : null);

  if (!playerId) {
    const code = normalizeCode(hints.ref);
    if (!code) return { ok: false, reason: 'jugador-no-resuelto', mission, event: name };
    store.hold(code, { mission, at, event: name, eventId, account, tenant: hints.tenant });
    return { ok: true, held: true, mission, code };
  }

  if (account || hints.tenant) store.linkAccount(playerId, account, hints.tenant);
  const r = store.award(playerId, mission, { at, source: 'webhook', event: name, eventId });
  return Object.assign({ playerId }, r);
}

/* ---------------- rutas ---------------- */

async function route(req, res, url, raw) {
  const path = url.pathname.replace(/\/+$/, '') || '/';

  /* --- salud --- */
  if (req.method === 'GET' && (path === '/' || path === '/health')) {
    return send(res, 200, {
      ok: true,
      service: 'agentic-ceo-bridge',
      missions: MISSIONS.length,
      totalPoints: totalPoints(),
      oauth: !!(CFG.clientId && CFG.clientSecret),
      signedWebhooks: !!CFG.webhookSecret,
      probes: probes.length
    });
  }

  /* --- lo que el juego consulta --- */
  const prog = path.match(/^\/players\/([A-Za-z0-9]{8,64})\/progress$/);
  if (req.method === 'GET' && prog) {
    const playerId = prog[1];
    /* Registrar al jugador acá es lo que le permite al bridge
       resolver su código de referido más adelante, y lo que vacía
       la cuarentena si ya había actividad esperándolo. */
    store.ensurePlayer(playerId);
    const gained = store.drainPending(playerId);
    if (gained) console.log('[bridge]', gained, 'hito(s) en cuarentena acreditados a', playerId);
    return send(res, 200, store.progress(playerId));
  }

  /* --- canje del código de OAuth --- */
  if (req.method === 'POST' && path === '/oauth/exchange') {
    const body = parseJson(raw);
    if (!body) return send(res, 400, { error: 'json-invalido' });
    const playerId = String(body.player_id || body.playerId || '');
    if (!store.ensurePlayer(playerId)) return send(res, 400, { error: 'player_id-invalido' });
    if (!body.code) return send(res, 400, { error: 'falta-code' });
    if (!CFG.clientId || !CFG.clientSecret) {
      return send(res, 501, { error: 'oauth-no-configurado' });
    }
    try {
      const t = await exchangeCode(CFG, {
        code: String(body.code),
        codeVerifier: body.code_verifier || body.codeVerifier || null,
        redirectUri: String(body.redirect_uri || body.redirectUri || '')
      });
      store.saveOAuth(playerId, t);
      const who = await identify(CFG, t.accessToken);
      if (who) store.linkAccount(playerId, { email: who.email, name: who.name, org: who.org }, who.tenant);
      /* Autorizar el juego contra el ERP ya es la prueba de que la
         cuenta existe: el primer hito se acredita acá mismo. */
      store.award(playerId, 'signup', { source: 'oauth', event: 'oauth.exchange' });
      if (probes.length) {
        probePlayer(CFG, store, playerId, probes).catch(() => {});
      }
      store.flush();
      return send(res, 200, { ok: true, progress: store.progress(playerId) });
    } catch (e) {
      console.error('[bridge] canje OAuth falló:', e.message);
      return send(res, 502, { error: 'canje-fallido', detail: e.message });
    }
  }

  /* --- canje manual de un código --- */
  if (req.method === 'POST' && path === '/claims') {
    const body = parseJson(raw);
    if (!body) return send(res, 400, { error: 'json-invalido' });
    const playerId = String(body.player_id || body.playerId || '');
    if (!store.ensurePlayer(playerId)) return send(res, 400, { error: 'player_id-invalido' });
    const r = store.useClaim(body.code, playerId);
    store.flush();
    if (!r.ok) return send(res, 404, { error: 'codigo-no-valido', reason: r.reason });
    return send(res, 200, { mission: r.mission, at: r.at });
  }

  /* --- entrada del ERP --- */
  if (req.method === 'POST' && path === '/webhooks/etendo') {
    const v = verifyWebhook(req, raw);
    if (!v.ok) {
      store.logEvent({ rejected: v.reason, bytes: raw.length });
      store.flush();
      return send(res, 401, { error: 'firma', reason: v.reason });
    }
    const body = parseJson(raw);
    if (!body) return send(res, 400, { error: 'json-invalido' });
    const events = Array.isArray(body) ? body : Array.isArray(body.events) ? body.events : [body];
    const results = events.map((e) => {
      const r = ingest(e || {});
      store.logEvent({ event: e && (e.event || e.type), result: r.ok ? (r.held ? 'cuarentena' : r.already ? 'repetido' : 'otorgado') : r.reason, mission: r.mission || null });
      return r;
    });
    store.flush();
    const awarded = results.filter((r) => r.ok && !r.already && !r.held).length;
    const held = results.filter((r) => r.held).length;
    if (awarded || held) console.log('[bridge] webhook:', awarded, 'otorgado(s),', held, 'en cuarentena');
    /* 200 aunque haya eventos no mapeados: el ERP no tiene que
       reintentar algo que este bridge no va a entender nunca. */
    return send(res, 200, { ok: true, received: results.length, awarded, held, results });
  }

  /* --- administración --- */
  if (path.indexOf('/admin/') === 0) {
    if (!isAdmin(req)) return send(res, 404, { error: 'no-encontrado' });

    if (req.method === 'GET' && path === '/admin/stats') {
      const s = store.stats();
      /* El embudo, que es la pregunta de negocio: de los que
         jugaron, cuántos llegaron a cada tier. */
      const byMission = {};
      for (const m of MISSIONS) byMission[m.id] = 0;
      const db = store.raw();
      for (const id of Object.keys(db.players)) {
        for (const mid of Object.keys(db.players[id].missions)) {
          if (byMission[mid] != null) byMission[mid]++;
        }
      }
      return send(res, 200, Object.assign(s, { funnel: byMission }));
    }

    if (req.method === 'GET' && path === '/admin/players') {
      const limit = Number(url.searchParams.get('limit') || '200');
      return send(res, 200, { players: store.listPlayers(limit) });
    }

    if (req.method === 'GET' && path === '/admin/events') {
      return send(res, 200, { events: store.raw().events.slice(-100), knownEvents: knownEvents() });
    }

    if (req.method === 'POST' && path === '/admin/award') {
      const body = parseJson(raw) || {};
      const playerId = String(body.player_id || body.playerId || '');
      if (!store.ensurePlayer(playerId)) return send(res, 400, { error: 'player_id-invalido' });
      if (!isMission(body.mission)) return send(res, 400, { error: 'hito-desconocido', missions: MISSIONS.map((m) => m.id) });
      const r = store.award(playerId, body.mission, { source: 'admin', event: 'admin.award' });
      store.flush();
      return send(res, 200, r);
    }

    if (req.method === 'POST' && path === '/admin/claims') {
      const body = parseJson(raw) || {};
      if (!isMission(body.mission)) return send(res, 400, { error: 'hito-desconocido' });
      /* Código con la misma forma que el cliente entiende:
         GOE-<4 al azar>-<firma del hito>. */
      const rnd = hashString(body.mission + ':' + Date.now() + ':' + Math.random())
        .toString(36).toUpperCase().slice(-4).padStart(4, '0');
      const code = 'GOE-' + rnd + '-' + missionSignature(body.mission, hashString);
      store.putClaim(code, body.mission, { note: body.note || null });
      store.flush();
      return send(res, 200, { code, mission: body.mission });
    }

    if (req.method === 'POST' && path === '/admin/reset') {
      const body = parseJson(raw) || {};
      const ok = store.resetPlayer(String(body.player_id || body.playerId || ''));
      return send(res, ok ? 200 : 404, { ok });
    }
  }

  return send(res, 404, { error: 'no-encontrado' });
}

/* ---------------- servidor ---------------- */

export function createBridge() {
  return createServer(async (req, res) => {
    cors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (rateLimited(req)) return send(res, 429, { error: 'demasiados-pedidos' });

    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch (e) {
      return send(res, 400, { error: 'url-invalida' });
    }

    let raw = Buffer.alloc(0);
    if (req.method === 'POST') {
      try { raw = await readBody(req); } catch (e) { return send(res, 413, { error: 'cuerpo-grande' }); }
    }

    try {
      await route(req, res, url, raw);
    } catch (e) {
      console.error('[bridge] error no previsto en', req.method, url.pathname, '—', e.stack || e.message);
      if (!res.headersSent) send(res, 500, { error: 'interno' });
    }
  });
}

export { store, probes };

/* Arranque directo: `node bridge/server.mjs` */
const isMain = process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href;
if (isMain) {
  const server = createBridge();
  server.listen(CFG.port, CFG.host, () => {
    console.log(describe());
    if (!CFG.webhookSecret && !CFG.trustUnsigned) {
      console.log('\n  aviso: sin ETENDO_WEBHOOK_SECRET los webhooks se rechazan.');
      console.log('         para probar en local: BRIDGE_TRUST_UNSIGNED=1');
    }
    if (probes.length) console.log('  reglas de sondeo: ' + probes.length);
    startProbing(CFG, store, probes);
  });

  const bye = () => {
    store.flush();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
}
