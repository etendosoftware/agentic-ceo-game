/* Carga el motor (scripts planos con namespace global) en Node. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const FILES = [
  'src/core/rng.js',
  'src/core/util.js',
  'src/data/const.js',
  'src/data/sectors.js',
  'src/data/roles.js',
  'src/data/agents.js',
  'src/data/etendo.js',
  'src/data/missions.js',
  'src/data/policies.js',
  'src/data/market.js',
  'src/data/events.js',
  'src/engine/clock.js',
  'src/engine/state.js',
  'src/engine/capacity.js',
  'src/engine/effects.js',
  'src/engine/score.js',
  'src/engine/sim.js',
  'src/engine/actions.js',
  'src/etendo/rewards.js',
  'src/multiplayer.js'
];

export function loadEngine() {
  globalThis.GOES = {};
  for (const f of FILES) {
    const code = readFileSync(join(root, f), 'utf8');
    // eslint-disable-next-line no-new-func
    new Function(code)();
  }
  return globalThis.GOES;
}
