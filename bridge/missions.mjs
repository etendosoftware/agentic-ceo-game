/* ---------------------------------------------------------------
 * Las misiones reales y el mapa de eventos del ERP.
 *
 * La lista de misiones NO se duplica acá: se lee de
 * `src/data/missions.js`, que es el archivo que también consume el
 * juego. Así no hay forma de que el bridge otorgue un hito que el
 * cliente descarta por desconocido —era el bug más fácil de
 * cometer en este contrato—.
 *
 * Lo único propio de este archivo es la traducción de nombres de
 * eventos del ERP a ids de misión. Es un mapa con muchos alias a
 * propósito: el nombre exacto que emita Etendo Go puede cambiar, y
 * agregar un alias no debería obligar a tocar nada más.
 * --------------------------------------------------------------- */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadMissions() {
  const G = {};
  const code = readFileSync(join(root, 'src/data/missions.js'), 'utf8');
  /* missions.js es un script plano con namespace global; se lo
     ejecuta con un objeto propio en vez de contaminar globalThis. */
  const prev = globalThis.GOES;
  globalThis.GOES = G;
  try {
    new Function(code)();
  } finally {
    if (prev === undefined) delete globalThis.GOES;
    else globalThis.GOES = prev;
  }
  if (!G.REAL_MISSIONS || !G.REAL_MISSIONS.length) {
    throw new Error('No se pudieron leer las misiones de src/data/missions.js');
  }
  return G;
}

const GAME = loadMissions();

export const MISSIONS = GAME.REAL_MISSIONS.map((m) => ({
  id: m.id,
  tier: m.tier,
  pts: m.pts,
  name: m.name
}));

export const MISSION_IDS = MISSIONS.map((m) => m.id);

export function isMission(id) {
  return MISSION_IDS.indexOf(String(id)) >= 0;
}

export function totalPoints() {
  return MISSIONS.reduce((t, m) => t + m.pts, 0);
}

/* Traducción evento -> hito. Las claves se comparan normalizadas
   (minúsculas, y `.`/`_`/`-`/espacios unificados a `.`), así que
   `Invoice.Sales.Completed`, `invoice_sales_completed` e
   `invoice sales completed` son la misma cosa. */
const EVENT_MAP = {
  /* tier 1 — cuenta */
  'user.created': 'signup',
  'tenant.created': 'signup',
  'account.created': 'signup',
  'signup.completed': 'signup',
  'organization.created': 'org',
  'organization.configured': 'org',
  'organization.updated': 'org',

  /* tier 2 — operación */
  'journal.created': 'ledger',
  'journalentry.created': 'ledger',
  'gljournal.created': 'ledger',
  'invoice.purchase.completed': 'ledger',
  'purchaseinvoice.completed': 'ledger',
  'businesspartner.customer.created': 'customer',
  'customer.created': 'customer',
  'bpartner.customer.created': 'customer',
  'invoice.sales.completed': 'invoice',
  'salesinvoice.completed': 'invoice',
  'salesorder.invoiced': 'invoice',

  /* tier 3 — agéntico */
  'oauth.client.authorized': 'connect-ai',
  'oauthclient.authorized': 'connect-ai',
  'ai.assistant.connected': 'connect-ai',
  'assistant.connected': 'connect-ai',
  'mcp.client.authorized': 'connect-ai',
  'agent.action.completed': 'agent-action',
  'agent.write': 'agent-action',
  'agent.token.write': 'agent-action',
  'assistant.action.completed': 'agent-action',
  'report.opened': 'insight',
  'report.financial.opened': 'insight',
  'reportviewer.opened': 'insight',

  /* tier 4 — equipo */
  'user.invited': 'invite',
  'user.second.active': 'invite',
  'role.assigned': 'invite',
  'teammember.activated': 'invite'
};

function normalizeEvent(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '.')
    .replace(/\.+/g, '.')
    .replace(/^\.|\.$/g, '');
}

/* Un evento puede venir ya traducido (el ERP manda `mission`) o
   como nombre de evento. Se acepta cualquiera de las dos formas:
   el bridge es el lado tolerante de este contrato. */
export function missionForEvent(name) {
  const key = normalizeEvent(name);
  if (!key) return null;
  if (EVENT_MAP[key]) return EVENT_MAP[key];
  /* El ERP también puede mandar directamente el id de la misión. */
  const direct = key.replace(/\./g, '-');
  if (isMission(direct)) return direct;
  if (isMission(key)) return key;
  return null;
}

export function knownEvents() {
  return Object.keys(EVENT_MAP).sort();
}

/* La firma de 4 caracteres que el cliente usa para reconocer un
   código de canje en modo demo (`G.Link.demoCodeFor`). El bridge la
   replica para poder emitir códigos canjeables desde el ERP. */
export function missionSignature(missionId, hashString) {
  let sig = hashString('mission:' + missionId).toString(36).toUpperCase().slice(-4);
  while (sig.length < 4) sig = '0' + sig;
  return sig;
}
