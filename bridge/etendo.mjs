/* ---------------------------------------------------------------
 * El lado de Etendo Go: canje del código OAuth2 y sondeo de la API.
 *
 * Dos cosas viven acá y en ningún otro lado:
 *
 *   1. EL CLIENT_SECRET. Nunca toca el navegador. El juego manda el
 *      `code` y el `code_verifier` de PKCE; el canje contra el
 *      endpoint de token lo hace este módulo.
 *
 *   2. LAS RUTAS DE LA API REAL. El estándar OAuth2 está fijo, pero
 *      las rutas concretas de la instancia (token, userinfo, y las
 *      consultas de actividad) se configuran por entorno. Es lo
 *      honesto: son lo único de este contrato que hay que confirmar
 *      contra la instancia antes de producción.
 *
 * El sondeo activo (`probe`) es el plan B de los webhooks. Con un
 * archivo de reglas declarativo, el bridge consulta la API con el
 * token del jugador y otorga un hito cuando la respuesta trae algo.
 * Viene apagado por defecto.
 * --------------------------------------------------------------- */
import { readFileSync } from 'node:fs';
import { isMission } from './missions.mjs';

const TIMEOUT = 15000;

async function post(url, body, headers) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: Object.assign({ Accept: 'application/json' }, headers || {}),
      body,
      signal: ctl.signal
    });
    const text = await r.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (_) { json = null; }
    if (!r.ok) {
      const detail = (json && (json.error_description || json.error)) || text.slice(0, 200);
      throw new Error('HTTP ' + r.status + (detail ? ' — ' + detail : ''));
    }
    return json || {};
  } finally {
    clearTimeout(to);
  }
}

async function getJson(url, token) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
      signal: ctl.signal
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(to);
  }
}

/* Autenticación del cliente: se manda por Basic si hay secreto,
   que es lo que pide el RFC, y también en el cuerpo porque varias
   implementaciones solo leen ahí. */
function clientAuth(cfg, form) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
  form.set('client_id', cfg.clientId);
  if (cfg.clientSecret) {
    const basic = Buffer.from(cfg.clientId + ':' + cfg.clientSecret, 'utf8').toString('base64');
    headers.Authorization = 'Basic ' + basic;
    form.set('client_secret', cfg.clientSecret);
  }
  return headers;
}

function tokens(j) {
  const expiresIn = Number(j.expires_in || 0);
  return {
    accessToken: j.access_token || null,
    refreshToken: j.refresh_token || null,
    scope: j.scope || null,
    expiresAt: expiresIn ? Date.now() + expiresIn * 1000 : null
  };
}

/* Canje del `authorization_code` que el juego recibió en su
   redirect_uri. Devuelve tokens; el `refresh_token` es lo que
   permite seguir leyendo actividad después. */
export async function exchangeCode(cfg, { code, codeVerifier, redirectUri }) {
  if (!cfg.clientId) throw new Error('falta ETENDO_CLIENT_ID');
  const form = new URLSearchParams();
  form.set('grant_type', 'authorization_code');
  form.set('code', code);
  form.set('redirect_uri', redirectUri);
  if (codeVerifier) form.set('code_verifier', codeVerifier);
  const headers = clientAuth(cfg, form);
  return tokens(await post(cfg.tokenUrl, form.toString(), headers));
}

export async function refresh(cfg, refreshToken) {
  const form = new URLSearchParams();
  form.set('grant_type', 'refresh_token');
  form.set('refresh_token', refreshToken);
  const headers = clientAuth(cfg, form);
  return tokens(await post(cfg.tokenUrl, form.toString(), headers));
}

/* Un access token vigente para este jugador, renovando si hace
   falta. Devuelve null en vez de lanzar: el sondeo de un jugador no
   puede tirar el sondeo de los demás. */
export async function accessTokenFor(cfg, store, playerId) {
  const p = store.getPlayer(playerId);
  if (!p || !p.oauth) return null;
  const o = p.oauth;
  if (o.accessToken && o.expiresAt && o.expiresAt - Date.now() > 60000) return o.accessToken;
  if (!o.refreshToken) return o.accessToken || null;
  try {
    const t = await refresh(cfg, o.refreshToken);
    store.saveOAuth(playerId, {
      accessToken: t.accessToken,
      refreshToken: t.refreshToken || o.refreshToken,
      expiresAt: t.expiresAt
    });
    return t.accessToken;
  } catch (e) {
    console.error('[bridge] refresh falló para', playerId, '—', e.message);
    return null;
  }
}

/* Quién es el dueño de este token. Solo se usa para mostrar
   "cuenta conectada: …" en el juego, así que si el endpoint no está
   configurado no pasa nada. */
export async function identify(cfg, accessToken) {
  if (!cfg.userinfoUrl || !accessToken) return null;
  try {
    const j = await getJson(cfg.userinfoUrl, accessToken);
    return {
      email: j.email || j.username || null,
      name: j.name || j.given_name || null,
      org: j.organization || j.org || j.client_name || null,
      tenant: j.tenant || j.client || j.organization_id || null
    };
  } catch (e) {
    return null;
  }
}

/* ---------------- sondeo activo ---------------- */

/* Reglas declarativas. Cada una consulta una ruta de la API con el
   token del jugador y otorga un hito si la respuesta "tiene algo":
   un array no vacío, un `count > 0`, o el campo que indique `when`.
   Formato en bridge/probes.example.json. */
export function loadProbes(file) {
  if (!file) return [];
  const rules = JSON.parse(readFileSync(file, 'utf8'));
  const out = [];
  for (const r of Array.isArray(rules) ? rules : rules.probes || []) {
    if (!r || !r.path || !isMission(r.mission)) continue;
    out.push({
      mission: r.mission,
      path: r.path,
      when: r.when || 'nonEmpty',
      field: r.field || null,
      min: Number(r.min || 1)
    });
  }
  return out;
}

function satisfied(rule, data) {
  if (data == null) return false;
  const pick = rule.field ? data[rule.field] : data;
  if (rule.when === 'count') {
    const n = Number(Array.isArray(pick) ? pick.length : pick && pick.count != null ? pick.count : pick);
    return Number.isFinite(n) && n >= rule.min;
  }
  if (rule.when === 'truthy') return !!pick;
  /* nonEmpty */
  if (Array.isArray(pick)) return pick.length >= rule.min;
  if (pick && Array.isArray(pick.data)) return pick.data.length >= rule.min;
  if (pick && typeof pick === 'object') return Object.keys(pick).length > 0;
  return !!pick;
}

/* Sondea a un jugador. Devuelve los hitos nuevos que otorgó. */
export async function probePlayer(cfg, store, playerId, probes) {
  if (!probes.length) return [];
  const token = await accessTokenFor(cfg, store, playerId);
  if (!token) return [];
  const base = cfg.appUrl.replace(/\/+$/, '/');
  const gained = [];
  for (const rule of probes) {
    const p = store.getPlayer(playerId);
    if (p && p.missions[rule.mission]) continue;   /* ya lo tiene */
    try {
      const url = /^https?:\/\//.test(rule.path) ? rule.path : base + rule.path.replace(/^\/+/, '');
      const data = await getJson(url, token);
      if (!satisfied(rule, data)) continue;
      const r = store.award(playerId, rule.mission, { source: 'probe', event: 'probe:' + rule.path });
      if (r.ok && !r.already) gained.push(rule.mission);
    } catch (e) {
      /* Una ruta que no existe o un permiso que falta no es un
         error del bridge: se salta la regla. */
    }
  }
  return gained;
}

export function startProbing(cfg, store, probes) {
  if (!probes.length || !cfg.probeMs) return null;
  const tick = async () => {
    for (const id of store.playersWithOAuth()) {
      try {
        const gained = await probePlayer(cfg, store, id, probes);
        if (gained.length) console.log('[bridge] sondeo otorgó', gained.join(', '), 'a', id);
      } catch (e) { /* siguiente jugador */ }
    }
    store.flush();
  };
  const t = setInterval(tick, cfg.probeMs);
  t.unref();
  return t;
}
