import {
  ConnectedControllerInfo,
  ControllerSettings,
  DEFAULT_CONTROLLER_SETTINGS,
  InputDeviceMode,
} from '../input/InputTypes';

export type GamePhase = 'menu' | 'playing' | 'testing' | 'shop' | 'paused' | 'gameover';
export type TestEnemyCategory = 'basic' | 'heavy' | 'special' | 'environmental' | 'boss';

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  cameraDistance: number;
  cameraAngleDeg: number;
  cameraSmoothing: number;
  screenShake: boolean;
  damageNumbers: boolean;
  bloodEffects: boolean;
  autoReload: boolean;
  buildingFade: boolean;
  shadowsEnabled: boolean;
  controller: ControllerSettings;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.7,
  sfxVolume: 0.85,
  musicVolume: 0.45,
  cameraDistance: 21,
  cameraAngleDeg: 54,
  cameraSmoothing: 10,
  screenShake: true,
  damageNumbers: true,
  bloodEffects: true,
  autoReload: true,
  buildingFade: true,
  shadowsEnabled: true,
  controller: {
    ...DEFAULT_CONTROLLER_SETTINGS,
    bindings: { ...DEFAULT_CONTROLLER_SETTINGS.bindings },
  },
};

export interface WeaponSlotHUD {
  id: string;
  name: string;
  owned: boolean;
  magAmmo: number;
  magazineSize: number;
  reserveAmmo: number;
  infiniteReserve: boolean;
  color: string;
  upgradeLevel: number;
}

export interface DamageNumberEvent {
  id: number;
  x: number;
  y: number;
  amount: number;
  isCrit: boolean;
  isPlayerHit?: boolean;
}

export interface RadarMarker {
  x: number;
  z: number;
  kind: string;
}

export interface TestFacilityRoomState {
  id: string;
  label: string;
  enemyId: string;
  category: TestEnemyCategory;
  behaviorSummary: string;
  specimenState: 'alive' | 'dead' | 'not spawned';
  spawnCount: number;
}

export interface TestFacilityHUDState {
  rooms: TestFacilityRoomState[];
  activeRoomId: string;
  activeRoomLabel: string;
  activeEnemyName: string;
  activeBehaviorSummary: string;
  activeSpecimenState: 'alive' | 'dead' | 'not spawned';
  elapsedSeconds: number;
  logEventCount: number;
}

export interface HUDState {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  currency: number;
  score: number;
  kills: number;
  wave: number;
  waveLabel: string;
  enemiesRemaining: number;
  enemiesTotalInWave: number;
  activeWeaponId: string;
  activeWeaponName: string;
  magAmmo: number;
  magazineSize: number;
  reserveAmmo: number;
  infiniteReserve: boolean;
  isReloading: boolean;
  reloadProgress: number;
  dashCooldownRatio: number;
  meleeCooldownRatio: number;
  isSprinting: boolean;
  weapons: WeaponSlotHUD[];
  waveBannerText: string | null;
  lastWaveReward: number;
  playerLevel: number;
  playerXp: number;
  xpToNextLevel: number;
  inputMode: InputDeviceMode;
  controllerInfo: ConnectedControllerInfo;
  showObjectivesMap: boolean;
  playerPos: { x: number; z: number };
  radarMarkers: RadarMarker[];
  worldHalfSize: number;
  interactionHint: string | null;
}

export interface PersistentSaveData {
  saveVersion: number;
  playerLevel: number;
  playerXp: number;
  highestWave: number;
  highestScore: number;
  totalKills: number;
  totalWavesCleared: number;
  gamesPlayed: number;
  settings: GameSettings;
}

export const DEFAULT_SAVE_DATA: PersistentSaveData = {
  saveVersion: 1,
  playerLevel: 1,
  playerXp: 0,
  highestWave: 0,
  highestScore: 0,
  totalKills: 0,
  totalWavesCleared: 0,
  gamesPlayed: 0,
  settings: {
    ...DEFAULT_SETTINGS,
    controller: {
      ...DEFAULT_CONTROLLER_SETTINGS,
      bindings: { ...DEFAULT_CONTROLLER_SETTINGS.bindings },
    },
  },
};
