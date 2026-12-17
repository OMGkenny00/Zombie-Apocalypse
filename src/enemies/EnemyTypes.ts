import enemiesRaw from '../data/enemies.json';

export interface EnemyDefinition {
  id: 'walker' | 'runner' | 'brute' | 'exploder';
  name: string;
  category: 'basic' | 'heavy' | 'special';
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
  accentColor: string;
  eyeColor: string;
  explodesOnDeath: boolean;
  explosionRadius: number;
  explosionDamage: number;
  unlockWave: number;
}

export const ENEMY_DEFINITIONS: EnemyDefinition[] = enemiesRaw as EnemyDefinition[];

export function getEnemyDefinition(id: string): EnemyDefinition {
  return ENEMY_DEFINITIONS.find((e) => e.id === id) ?? ENEMY_DEFINITIONS[0];
}
