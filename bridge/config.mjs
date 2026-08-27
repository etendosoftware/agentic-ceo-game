/* ---------------------------------------------------------------
 * Configuración del bridge, toda por variables de entorno.
 *
 * Nada de secretos en el repo. El bridge arranca sin ninguna
 * variable definida —sirve para probar el circuito en local— pero
 * en ese estado rechaza webhooks sin firma y lo dice al arrancar.
 * --------------------------------------------------------------- */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

function env(name, fallback) {
  const v = process.env[name];
  return v == null || v === '' ? fallback : v;
}

function list(name) {
  return env(name, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function bool(name, fallback) {
  const v = env(name, null);
  if (v == null) return fallback;
  return /^(1|true|yes|si|sí|on)$/i.test(v);
}

const appUrl = env('ETENDO_APP_URL', 'https://go.staging.etendo.cloud/').replace(/\/+$/, '/');

export const CFG = {
  port: Number(env('PORT', '8787')),
  host: env('HOST', '0.0.0.0'),

  /* Dónde vive el estado. Un JSON alcanza: son unos pocos cientos
     de bytes por jugador y las escrituras son atómicas. Si el
     volumen crece, este archivo es el único que cambia. */
  dataFile: resolve(env('BRIDGE_DATA', join(root, 'bridge/data/state.json'))),

  /* Orígenes autorizados para CORS. Vacío = cualquiera, que es lo
     razonable acá: el endpoint de progreso no expone datos
     personales y el juego se publica en varios dominios. */
  origins: list('BRIDGE_ORIGINS'),

  /* Etendo Go */
  appUrl,
  authorizeUrl: env('ETENDO_AUTHORIZE_URL', appUrl + 'authorize'),
  /* La ruta real del endpoint de token hay que confirmarla contra
     la instancia; se deja configurable justamente por eso. */
  tokenUrl: env('ETENDO_TOKEN_URL', appUrl + 'oauth/token'),
  userinfoUrl: env('ETENDO_USERINFO_URL', ''),
  clientId: env('ETENDO_CLIENT_ID', ''),
  clientSecret: env('ETENDO_CLIENT_SECRET', ''),

  /* Secreto compartido con el ERP para firmar los webhooks. Sin
     esto el bridge no acepta eventos, salvo que se lo autorice
     explícitamente para desarrollo. */
  webhookSecret: env('ETENDO_WEBHOOK_SECRET', ''),
  trustUnsigned: bool('BRIDGE_TRUST_UNSIGNED', false),
  /* Tolerancia del timestamp del webhook, en segundos. */
  signatureWindow: Number(env('BRIDGE_SIGNATURE_WINDOW', '300')),

  /* Token para los endpoints de administración (`/admin/*`). Sin
     token, esos endpoints quedan apagados. */
  adminToken: env('BRIDGE_ADMIN_TOKEN', ''),

  /* Sondeo activo de la API de Etendo con el refresh token del
     jugador. Apagado por defecto: requiere confirmar las rutas de
     la API real. Ver bridge/probes.example.json. */
  probesFile: env('BRIDGE_PROBES', ''),
  probeMs: Number(env('BRIDGE_PROBE_MS', '300000')),

  /* Límite de pedidos por IP y por minuto. */
  rateLimit: Number(env('BRIDGE_RATE_LIMIT', '240')),

  /* Cuántos eventos crudos se guardan para depurar. */
  eventLog: Number(env('BRIDGE_EVENT_LOG', '200'))
};

export function describe() {
  const modo = CFG.clientId && CFG.clientSecret ? 'oauth + webhooks' : 'webhooks';
  return [
    'bridge de AGENTIC CEO',
    '  escuchando        http://' + CFG.host + ':' + CFG.port,
    '  estado            ' + CFG.dataFile,
    '  Etendo Go         ' + CFG.appUrl,
    '  modo              ' + modo,
    '  webhooks firmados ' + (CFG.webhookSecret ? 'sí' : CFG.trustUnsigned ? 'NO (BRIDGE_TRUST_UNSIGNED)' : 'sin secreto: se rechazan'),
    '  admin             ' + (CFG.adminToken ? 'habilitado' : 'apagado'),
    '  sondeo activo     ' + (CFG.probesFile ? CFG.probesFile : 'apagado')
  ].join('\n');
}
