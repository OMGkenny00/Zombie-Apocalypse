import { ENEMY_DEFINITIONS, getEnemyDefinition, type EnemyCategory } from '../enemies/EnemyTypes';

export interface TestRoomDefinition {
  id: string;
  label: string;
  typeId: string;
  category: EnemyCategory;
  centerX: number;
  centerZ: number;
  column: number;
  row: number;
}

// Five columns by six rows gives each specimen a dedicated combat/inspection bay.
export const TEST_GRID = {
  columns: 5,
  rows: 6,
  roomWidth: 18,
  roomDepth: 18,
  worldHalfSize: 60,
  doorwayWidth: 4.6,
} as const;

// Roster order is intentionally grouped by gameplay family, with bosses in the final row.
const TEST_ROSTER_ORDER = [
  'walker', 'exploder', 'spitter', 'screamer', 'child_screamer',
  'lurker', 'leaper', 'disruptor', 'runner', 'brute',
  'juggernaut', 'crusher', 'shielded', 'mutant', 'blind',
  'climber', 'fused', 'broodmother', 'darkling', 'tentacle_mutant',
  'drowned', 'burned', 'frostbitten', 'toxic', 'excavated',
  'abomination', 'butcher', 'nest_mother', 'juggernaut_prime', 'hollow',
] as const;

export const TEST_ROOMS: TestRoomDefinition[] = TEST_ROSTER_ORDER.map((id, index) => {
  const enemy = getEnemyDefinition(id);
  const column = index % TEST_GRID.columns;
  const row = Math.floor(index / TEST_GRID.columns);
  return {
    id: enemy.id,
    label: enemy.name,
    typeId: enemy.id,
    category: enemy.category,
    column,
    row,
    centerX: (column - (TEST_GRID.columns - 1) / 2) * TEST_GRID.roomWidth,
    centerZ: (row - (TEST_GRID.rows - 1) / 2) * TEST_GRID.roomDepth,
  };
});

if (TEST_ROOMS.length !== ENEMY_DEFINITIONS.length) {
  console.warn('Test facility roster and enemy definitions have different lengths.');
}
