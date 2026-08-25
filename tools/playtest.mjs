/* ---------------------------------------------------------------
 * Playtest headless: corre bots con estrategias distintas sobre
 * muchas seeds y reporta el balance. Sirve para verificar que la
 * lección del juego se sostiene en los números: el equipo híbrido
 * con ERP agéntico tiene que ganarle tanto al "todo humano" como
 * al "todo IA".
 *
 * uso: node tools/playtest.mjs [seedsPorEstrategia] [rubro]
 * --------------------------------------------------------------- */
import { loadEngine } from './engine.mjs';

const G = loadEngine();
const N = parseInt(process.argv[2] || '50', 10);
const SECTOR = process.argv[3] || 'marketing';

function act(s, id, arg) { return G.Actions.perform(s, id, arg); }

/* ---------- bots ---------- */

const BOTS = {
  'no-hace-nada': () => {},

  'solo-humanos': (s) => {
    while (s.focus > 0) {
      const off = s.offers[0];
      if (off && s.contracts.length < 5 && s.backlogTotal < 12 && act(s, 'takeContract', { cid: off.cid }).ok) continue;
      const ready = s.people.find(p => promoteReady(s, p));
      if (ready && act(s, 'promote', { pid: ready.pid, toRole: G.PROMOTIONS[ready.role][0].to }).ok) continue;
      if (s.backlogTotal > 10 && s.goes > 900 && act(s, 'hire', { roleId: pickHire(s) }).ok) continue;
      if (s.backlogTotal > 6 && act(s, 'overtime', {}).ok) continue;
      break;
    }
  },

  'solo-ia': (s) => {
    while (s.focus > 0) {
      const off = s.offers[0];
      if (off && s.contracts.length < 6 && act(s, 'takeContract', { cid: off.cid }).ok) continue;
      const next = nextAgent(s);
      if (next && s.goes > 800 && act(s, 'deployAgent', { defId: next }).ok) continue;
      if (s.dataQuality < 55 && act(s, 'cleanData', {}).ok) continue;
      const mod = nextModule(s, ['core-ledger', 'agentic-bus']);
      if (mod && s.goes > 1500 && act(s, 'installModule', { moduleId: mod }).ok) continue;
      break;
    }
  },

  'hibrido-etendo': (s) => {
    const plan = ['core-ledger', 'agentic-bus', 'copilot-workspace', 'hr-people',
                  'insight-engine', 'projects-ops', 'crm-360', 'supply'];
    while (s.focus > 0) {
      /* 1. contratos que puedo sostener */
      const off = s.offers.find(o => o.demand <= 20);
      if (off && s.contracts.length < 6 && s.backlogTotal < 14 && act(s, 'takeContract', { cid: off.cid }).ok) continue;
      /* 2. el ERP primero: sin sistema, la IA no ejecuta */
      const mod = nextModule(s, plan);
      if (mod && s.goes > G.Actions.moduleCost(s, mod) + 700 && act(s, 'installModule', { moduleId: mod }).ok) continue;
      /* 3. agentes para la rutina */
      const ag = nextAgent(s);
      if (ag && s.agents.length < s.people.length + 1 && s.goes > G.Actions.agentCost(s, ag) + 600 &&
          act(s, 'deployAgent', { defId: ag }).ok) continue;
      /* 4. promover: la gente sube porque la rutina ya está cubierta */
      const ready = s.people.find(p => promoteReady(s, p));
      if (ready && act(s, 'promote', { pid: ready.pid, toRole: bestPath(s, ready) }).ok) continue;
      /* 5. gobierno de la IA */
      if (s.supervisionRatio > 1.05 && s.goes > 900 && act(s, 'hire', { roleId: 'agentops' }).ok) continue;
      /* 6. cultura y políticas */
      if (s.turn >= 3 && s.policies.transparency === 'opaque' &&
          act(s, 'setPolicy', { policyId: 'transparency', optionId: 'open' }).ok) continue;
      if (s.turn >= 8 && s.policies.valueShare === 'none' && s.goes > 2500 &&
          act(s, 'setPolicy', { policyId: 'valueShare', optionId: 'bonus' }).ok) continue;
      const prog = G.CULTURE_PROGRAMS.find(p => s.programs.indexOf(p.id) < 0 && s.goes > p.cost + 900);
      if (prog && s.turn >= 5 && act(s, 'investCulture', { programId: prog.id }).ok) continue;
      /* 7. producto propio cuando hay valor estratégico */
      const prod = G.PRODUCTS.find(p => s.products.indexOf(p.id) < 0 && G.State.meetsReq(s, p.req) && s.goes > p.cost + 500);
      if (prod && act(s, 'launchProduct', { productId: prod.id }).ok) continue;
      /* 8. capacidad humana si falta */
      if (s.backlogTotal > 16 && s.goes > 1200 && act(s, 'hire', { roleId: pickHire(s) }).ok) continue;
      if (s.deuda > 25 && s.goes > 1200 && act(s, 'payDebt', {}).ok) continue;
      break;
    }
  },

  'ia-sin-gobierno': (s) => {
    while (s.focus > 0) {
      if (s.turn === 1 && s.policies.aiPolicy !== 'shadow' &&
          act(s, 'setPolicy', { policyId: 'aiPolicy', optionId: 'shadow' }).ok) continue;
      const off = s.offers[0];
      if (off && act(s, 'takeContract', { cid: off.cid }).ok) continue;
      const ag = nextAgent(s);
      if (ag && s.goes > 700 && act(s, 'deployAgent', { defId: ag }).ok) continue;
      const mod = nextModule(s, ['core-ledger', 'agentic-bus']);
      if (mod && s.goes > 1400 && act(s, 'installModule', { moduleId: mod }).ok) continue;
      break;
    }
  }
};

function promoteReady(s, p) {
  const paths = G.PROMOTIONS[p.role];
  if (!paths) return false;
  return paths.some(pa => p.xp >= pa.xp && s.goes > G.Actions.promoCost(s, p.role, pa.to).cost + 400);
}
function bestPath(s, p) {
  const paths = G.PROMOTIONS[p.role].filter(pa => p.xp >= pa.xp);
  const pref = ['strategist', 'agentops', 'senior', 'lead', 'account', 'steward', 'specialist'];
  for (const t of pref) { const f = paths.find(pa => pa.to === t); if (f) return f.to; }
  return paths[0].to;
}
function pickHire(s) {
  const n = s.people.length;
  if (!s.people.some(p => p.role === 'account') && n >= 4) return 'account';
  if (!s.people.some(p => p.role === 'specialist')) return 'specialist';
  return n % 3 === 0 ? 'specialist' : 'junior';
}
function nextAgent(s) {
  const order = ['a-intake', 'a-billing', 'a-report', 'a-qa', 'a-craft', 'a-research', 'a-account', 'a-planner'];
  for (const id of order) {
    if (s.agents.some(a => a.def === id)) continue;
    const def = G.AGENTS_BY_ID[id];
    if (def.requires && def.requires.some(m => s.modules.indexOf(m) < 0)) continue;
    return id;
  }
  return null;
}
function nextModule(s, plan) {
  for (const id of plan) {
    if (s.modules.indexOf(id) >= 0) continue;
    const m = G.MODULES_BY_ID[id];
    if (m.requires && m.requires.some(r => s.modules.indexOf(r) < 0)) continue;
    return id;
  }
  return null;
}

/* ---------- runner ---------- */

function runGame(botName, seed) {
  const s = G.State.createGame({ seed, sectorId: SECTOR });
  const bot = BOTS[botName];
  let guard = 0;
  while (s.phase !== 'end' && guard++ < 300) {
    if (s.phase === 'event') {
      const ev = G.Sim.eventById(s.pendingEvent);
      /* el bot elige la última opción, que suele ser la "que invierte" */
      const idx = ev ? ev.choices.length - 1 : 0;
      G.Sim.resolveEvent(s, idx);
      continue;
    }
    bot(s);
    G.Sim.endTurn(s);
  }
  return s;
}

const seeds = [];
for (let i = 0; i < N; i++) seeds.push('SEED-' + G.hashString('pt' + i).toString(36).toUpperCase());

const rows = [];
for (const name of Object.keys(BOTS)) {
  let score = 0, survived = 0, turns = 0, cult = 0, ve = 0, rep = 0, hc = 0, ag = 0, mods = 0, dq = 0, routine = 0;
  const reasons = {};
  for (const seed of seeds) {
    const s = runGame(name, seed);
    const sc = s.ended.score;
    score += sc.total;
    turns += s.history.length;
    if (s.ended.reason === 'completo') survived++;
    reasons[s.ended.reason] = (reasons[s.ended.reason] || 0) + 1;
    cult += s.cultura; ve += s.valorEstrategico; rep += s.reputacion; dq += s.dataQuality;
    hc += s.people.length; ag += s.agents.length; mods += s.modules.length;
    routine += sc.stats.rutinaHumanaProm;
  }
  const k = seeds.length;
  rows.push({
    bot: name,
    score: Math.round(score / k),
    vive: Math.round((survived / k) * 100) + '%',
    turnos: (turns / k).toFixed(1),
    rep: (rep / k).toFixed(0),
    cult: (cult / k).toFixed(0),
    ve: (ve / k).toFixed(0),
    dato: (dq / k).toFixed(0),
    gente: (hc / k).toFixed(1),
    agts: (ag / k).toFixed(1),
    mods: (mods / k).toFixed(1),
    rutina: (routine / k).toFixed(2),
    finales: Object.entries(reasons).map(([r, c]) => r + ':' + c).join(' ')
  });
}

rows.sort((a, b) => b.score - a.score);
console.log('\nRubro: ' + SECTOR + '  |  seeds por estrategia: ' + N + '\n');
console.table(rows);
