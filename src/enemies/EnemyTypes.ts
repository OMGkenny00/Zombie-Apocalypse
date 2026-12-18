import enemiesRaw from '../data/enemies.json';

export type EnemyCategory = 'basic' | 'heavy' | 'special' | 'environmental' | 'boss';

export interface EnemyDefinition {
  id: string;
  name: string;
  category: EnemyCategory;
  maxHealth: number;
  speed: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  radius: number;
  heightScale: number;
  widthScale: number;
  mass: number;
  knockbackResistance: number;
  currencyReward: number;
  xpReward: number;
  scoreReward: number;
  skinColor: string;
  clothColor: string;
  pantsColor: string;
  accentColor: string;
  eyeColor: string;
  explodesOnDeath: boolean;
  explosionRadius: number;
  explosionDamage: number;
  unlockWave: number;
  behaviorSummary?: string;
}

export const ENEMY_DEFINITIONS: EnemyDefinition[] = enemiesRaw as EnemyDefinition[];

export function getEnemyDefinition(id: string): EnemyDefinition {
  return ENEMY_DEFINITIONS.find((enemy) => enemy.id === id) ?? ENEMY_DEFINITIONS[0];
}
