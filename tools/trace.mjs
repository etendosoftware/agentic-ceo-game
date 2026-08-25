/* Traza turno a turno una partida sin acciones, para calibrar la economía. */
import { loadEngine } from './engine.mjs';
const G = loadEngine();
const s = G.State.createGame({ seed: process.argv[2] || 'TRACE-01', sectorId: process.argv[3] || 'marketing' });
console.log('caja inicial', s.goes, '| payroll', G.State.payroll(s), '| equipo', s.people.map(p=>p.role).join(','));
let guard = 0;
while (s.phase !== 'end' && guard++ < 40) {
  if (s.phase === 'event') { G.Sim.resolveEvent(s, 0); continue; }
  const t = s.turn;
  G.Sim.endTurn(s);
  const h = s.last;
  console.log(
    'T' + String(t).padStart(2) ,
    '| dem', String(h.demand).padStart(5),
    'hecho', String(h.done).padStart(5),
    '| ing', String(h.revenue).padStart(5),
    'cost', String(h.costs).padStart(5),
    'util', String(h.profit).padStart(6),
    '| caja', String(h.goes).padStart(6),
    '| back', String(h.backlog).padStart(5),
    '| q', h.quality, 'sl', h.serviceLevel, 'ut', h.utilization,
    '| rep', h.reputacion, 'cult', h.cultura, 'dq', h.dataQuality, 've', h.valorEstrategico
  );
}
console.log('fin:', s.ended && s.ended.reason, 'score', s.ended && s.ended.score.total);
