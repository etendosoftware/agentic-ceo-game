/* Prueba de extremo a extremo del ranking verificable: juega una
   partida con un bot, exporta el replay y lo vuelve a simular desde
   cero para confirmar que el puntaje se puede validar sin confiar
   en el cliente. */
import { loadEngine } from './engine.mjs';
const G = loadEngine();

const sector = process.argv[2] || 'marketing';
const seed = process.argv[3] || 'VERIFY-1';
const s = G.State.createGame({ seed, sectorId: sector, companyName: 'Prueba', ceoName: 'Bot' });
const A = G.Actions;
const plan = ['core-ledger', 'agentic-bus', 'copilot-workspace', 'hr-people', 'insight-engine'];
const agents = ['a-intake', 'a-billing', 'a-report', 'a-qa'];

let guard = 0;
while (s.phase !== 'end' && guard++ < 200) {
  if (s.phase === 'event') { G.Sim.resolveEvent(s, 1); continue; }
  let acted = true;
  while (s.focus > 0 && acted) {
    acted = false;
    const off = s.offers.find((o) => o.demand <= 20);
    if (off && s.contracts.length < 5 && s.backlogTotal < 14 && A.perform(s, 'takeContract', { cid: off.cid }).ok) { acted = true; continue; }
    const mod = plan.find((id) => s.modules.indexOf(id) < 0 && !(G.MODULES_BY_ID[id].requires || []).some((r) => s.modules.indexOf(r) < 0));
    if (mod && s.goes > A.moduleCost(s, mod) + 700 && A.perform(s, 'installModule', { moduleId: mod }).ok) { acted = true; continue; }
    const ag = agents.find((id) => !s.agents.some((a) => a.def === id));
    if (ag && s.goes > A.agentCost(s, ag) + 600 && A.perform(s, 'deployAgent', { defId: ag }).ok) { acted = true; continue; }
    const ready = s.people.find((p) => (G.PROMOTIONS[p.role] || []).some((pa) => p.xp >= pa.xp && s.goes > A.promoCost(s, p.role, pa.to).cost + 400));
    if (ready) {
      const path = G.PROMOTIONS[ready.role].filter((pa) => ready.xp >= pa.xp)[0];
      if (A.perform(s, 'promote', { pid: ready.pid, toRole: path.to }).ok) { acted = true; continue; }
    }
  }
  G.Sim.endTurn(s);
}

const replay = G.Multiplayer.exportReplay(s);
const check = G.Multiplayer.verify(replay);

console.log('partida original : puntaje', s.ended.score.total, '| rango', s.ended.score.tier.code,
            '| final', s.ended.reason, '| acciones', replay.actions.length, '| eventos', replay.events.length);
console.log('re-simulación    : puntaje', check.score, '| final', check.reason,
            '| acciones', check.actionsReplayed, '| eventos', check.eventsReplayed);
console.log(check.valid ? 'OK: el replay reproduce el puntaje exacto' : 'FALLA: el replay no coincide');

/* tablero de roles para el multijugador */
const board = G.Multiplayer.roleBoard();
console.log('\nreparto de acciones por rol (para multijugador):');
for (const k of Object.keys(board)) {
  console.log('  ' + board[k].role.name.padEnd(5) + ' ' + board[k].actions.join(', '));
}
console.log('\ninstantánea para comercio entre jugadores:');
console.log(G.Multiplayer.snapshotForTrade(s));
process.exit(check.valid ? 0 : 1);
