/* ---------------------------------------------------------------
 * Prueba de punta a punta del bridge, sin red externa.
 *
 *   node bridge/test.mjs
 *
 * Levanta el servidor real en un puerto libre, con un archivo de
 * estado temporal, y recorre el circuito completo: el juego
 * consulta progreso, el ERP manda eventos firmados, un referido
 * llega antes que el jugador, un webhook se reintenta, y un código
 * de canje se usa dos veces. Cada caso es un bug que este contrato
 * invita a cometer.
 *
 * Lo que NO prueba: el canje OAuth contra Etendo Go, porque
 * requiere la instancia. Eso se verifica con `curl` contra el
 * entorno de staging (ver bridge/README.md).
 * --------------------------------------------------------------- */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'bridge-test-'));
const SECRET = 'secreto-de-prueba';

process.env.BRIDGE_DATA = join(dir, 'state.json');
process.env.ETENDO_WEBHOOK_SECRET = SECRET;
process.env.BRIDGE_ADMIN_TOKEN = 'token-admin';
process.env.BRIDGE_RATE_LIMIT = '0';
process.env.PORT = '0';

const { createBridge, store } = await import('./server.mjs');
const { sign, playerCode } = await import('./ids.mjs');

const server = createBridge();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;

let pass = 0;
const fails = [];

function check(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); return true; }
  fails.push(name + (detail ? ' — ' + detail : ''));
  console.log('  FALLA ' + name + (detail ? ' — ' + detail : ''));
  return false;
}

async function get(path, headers) {
  const r = await fetch(base + path, { headers: headers || {} });
  return { status: r.status, body: await r.json().catch(() => null) };
}

async function post(path, obj, headers) {
  const body = JSON.stringify(obj);
  const r = await fetch(base + path, {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}),
    body
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}

/* Un webhook como lo mandaría el ERP: firmado y con timestamp.
   `signature: null` manda el pedido SIN la cabecera de firma —es un
   caso distinto de mandarla mal y hay que poder probar los dos—. */
async function hook(payload, opts) {
  const o = opts || {};
  const body = JSON.stringify(payload);
  const ts = o.ts === undefined ? String(Math.floor(Date.now() / 1000)) : o.ts;
  const headers = { 'Content-Type': 'application/json' };
  if (ts) headers['X-Etendo-Timestamp'] = ts;
  if (o.signature !== null) {
    headers['X-Etendo-Signature'] = o.signature || sign(o.secret || SECRET, body, ts || null);
  }
  const r = await fetch(base + '/webhooks/etendo', { method: 'POST', headers, body });
  return { status: r.status, body: await r.json().catch(() => null) };
}

console.log('bridge — prueba de punta a punta\n');

/* ---------------- salud ---------------- */
{
  const r = await get('/health');
  check('health responde', r.status === 200 && r.body.ok === true);
  check('health cuenta las 9 misiones del juego', r.body.missions === 9, 'vio ' + r.body.missions);
  check('health confirma webhooks firmados', r.body.signedWebhooks === true);
}

/* ---------------- el juego se presenta ---------------- */
const PLAYER = 'abcdefghijkmnpqrstuv';
const CODE = playerCode(PLAYER);
{
  const r = await get('/players/' + PLAYER + '/progress');
  check('progreso de un jugador nuevo: sin vínculo y sin hitos',
    r.status === 200 && r.body.linked === false && r.body.missions.length === 0);
  check('el bridge devuelve el mismo código que calcula el cliente',
    r.body.code === CODE, r.body.code + ' vs ' + CODE);
}

/* ---------------- el ERP avisa ---------------- */
{
  const r = await hook({ event: 'user.created', ref: CODE, event_id: 'ev-1', email: 'ana@acme.com' });
  check('webhook firmado: acepta y otorga signup',
    r.status === 200 && r.body.awarded === 1, JSON.stringify(r.body));

  const p = await get('/players/' + PLAYER + '/progress');
  check('el juego ya ve el hito verificado',
    p.body.linked === true && p.body.missions.some((m) => m.id === 'signup'));
  check('la cuenta conectada llega al cliente',
    p.body.account && p.body.account.email === 'ana@acme.com');
}

/* ---------------- idempotencia ---------------- */
{
  const r = await hook({ event: 'user.created', ref: CODE, event_id: 'ev-1' });
  check('reintento del mismo event_id: no duplica', r.body.awarded === 0);

  const r2 = await hook({ event: 'signup.completed', ref: CODE, event_id: 'ev-2' });
  check('otro evento del mismo hito: tampoco duplica', r2.body.awarded === 0);

  const p = await get('/players/' + PLAYER + '/progress');
  check('sigue habiendo un solo signup',
    p.body.missions.filter((m) => m.id === 'signup').length === 1);
}

/* ---------------- alias y nombres de evento ---------------- */
{
  const r = await hook({
    events: [
      { event: 'BusinessPartner.Customer.Created', ref: CODE, event_id: 'ev-3' },
      { event: 'invoice_sales_completed', ref: CODE, event_id: 'ev-4' },
      { event: 'oauth.client.authorized', ref: CODE, event_id: 'ev-5' },
      { event: 'connect-ai', ref: CODE, event_id: 'ev-6' },
      { event: 'algo.que.no.existe', ref: CODE, event_id: 'ev-7' }
    ]
  });
  check('lote de eventos: mayúsculas, guiones bajos e id directo se mapean',
    r.body.awarded === 3, JSON.stringify(r.body));
  check('evento desconocido no otorga nada y no es error',
    r.status === 200 && r.body.results[4].ok === false);

  const p = await get('/players/' + PLAYER + '/progress');
  const ids = p.body.missions.map((m) => m.id).sort();
  check('hitos acumulados correctos',
    ids.join(',') === 'connect-ai,customer,invoice,signup', ids.join(','));
}

/* ---------------- firma inválida ---------------- */
{
  const r = await hook({ event: 'user.invited', ref: CODE, event_id: 'ev-8' }, { secret: 'otro-secreto' });
  check('firma con secreto equivocado: 401', r.status === 401);

  const r2 = await hook({ event: 'user.invited', ref: CODE, event_id: 'ev-9' }, { signature: null });
  check('sin cabecera de firma: 401', r2.status === 401);

  const viejo = String(Math.floor(Date.now() / 1000) - 4000);
  const r3 = await hook({ event: 'user.invited', ref: CODE, event_id: 'ev-10' }, { ts: viejo });
  check('timestamp fuera de ventana: 401', r3.status === 401);

  const p = await get('/players/' + PLAYER + '/progress');
  check('nada de eso otorgó el hito', !p.body.missions.some((m) => m.id === 'invite'));
}

/* ---------------- referido antes que el jugador ---------------- */
const NUEVO = 'zyxwvutsrqpnmkjihgfe';
const CODE2 = playerCode(NUEVO);
{
  const r = await hook({ event: 'user.created', ref: CODE2, event_id: 'ev-11', email: 'bea@acme.com' });
  check('actividad de un jugador que el bridge no vio: queda en cuarentena',
    r.body.held === 1 && r.body.awarded === 0, JSON.stringify(r.body));

  const r2 = await hook({ event: 'invoice.sales.completed', ref: CODE2, event_id: 'ev-12' });
  check('se sigue acumulando en cuarentena', r2.body.held === 1);

  const p = await get('/players/' + NUEVO + '/progress');
  check('cuando el jugador aparece, se le acredita todo',
    p.body.linked === true && p.body.missions.length === 2, JSON.stringify(p.body.missions));
  check('y la cuenta también', p.body.account && p.body.account.email === 'bea@acme.com');

  const p2 = await get('/players/' + NUEVO + '/progress');
  check('la cuarentena no se acredita dos veces', p2.body.missions.length === 2);
}

/* ---------------- resolución por tenant y por correo ---------------- */
{
  const r = await hook({ event: 'user.invited', event_id: 'ev-13', email: 'bea@acme.com' });
  check('un evento sin ref se resuelve por el correo ya vinculado',
    r.body.awarded === 1, JSON.stringify(r.body));

  const r2 = await hook({ event: 'report.opened', event_id: 'ev-14' });
  check('un evento sin ningún dato de jugador no otorga nada',
    r2.body.awarded === 0 && r2.body.results[0].reason === 'jugador-no-resuelto');
}

/* ---------------- códigos de canje ---------------- */
{
  const emitido = await post('/admin/claims', { mission: 'agent-action' }, { Authorization: 'Bearer token-admin' });
  check('admin emite un código de canje', emitido.status === 200 && /^GOE-/.test(emitido.body.code));
  const code = emitido.body.code;

  const r = await post('/claims', { code, player_id: PLAYER });
  check('el jugador lo canjea', r.status === 200 && r.body.mission === 'agent-action');

  const r2 = await post('/claims', { code, player_id: NUEVO });
  check('otro jugador no puede reusarlo', r2.status === 404);

  const r3 = await post('/claims', { code: 'GOE-XXXX-YYYY', player_id: PLAYER });
  check('un código inventado se rechaza', r3.status === 404);
}

/* ---------------- validación de entrada ---------------- */
{
  const r = await get('/players/no/progress');
  check('player_id corto: 404 de ruta', r.status === 404);

  const r2 = await post('/claims', { code: 'GOE-AAAA-BBBB' });
  check('claims sin player_id: 400', r2.status === 400);

  const bad = await fetch(base + '/claims', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{no-json'
  });
  check('cuerpo que no es JSON: 400', bad.status === 400);

  const r3 = await post('/oauth/exchange', { player_id: PLAYER, code: 'x' });
  check('oauth sin configurar: 501 y no 500', r3.status === 501);
}

/* ---------------- administración ---------------- */
{
  const sin = await get('/admin/stats');
  check('admin sin token: 404 (no revela que existe)', sin.status === 404);

  const r = await get('/admin/stats', { Authorization: 'Bearer token-admin' });
  check('admin/stats con token', r.status === 200 && r.body.players === 2, JSON.stringify(r.body));
  check('el embudo cuenta signup en los dos jugadores', r.body.funnel.signup === 2);

  const p = await get('/admin/players', { Authorization: 'Bearer token-admin' });
  check('admin/players lista los dos', p.body.players.length === 2);

  const mal = await get('/admin/stats', { Authorization: 'Bearer token-equivocado' });
  check('token equivocado: 404', mal.status === 404);
}

/* ---------------- persistencia ---------------- */
{
  store.flush();
  const { createStore } = await import('./store.mjs');
  const recargado = createStore(process.env.BRIDGE_DATA, {});
  const p = recargado.progress(PLAYER);
  check('el estado sobrevive a un reinicio',
    p.linked === true && p.missions.length === 5, JSON.stringify(p.missions.map((m) => m.id)));
}

/* ---------------- cierre ---------------- */
server.close();
rmSync(dir, { recursive: true, force: true });

console.log('\n' + pass + ' verificaciones pasaron, ' + fails.length + ' fallaron');
if (fails.length) {
  for (const f of fails) console.log('  - ' + f);
  process.exit(1);
}
