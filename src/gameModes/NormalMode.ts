import { AudioManager } from '../audio/AudioManager';
import { EventBus } from '../core/EventBus';
import { EnemyManager } from '../enemies/EnemyManager';
import { SpawnZone } from '../maps/GeographicData';
import { CollisionSystem } from '../utils/CollisionSystem';

export interface WaveConfig {
  wave: number;
  label: string;
  totalEnemies: number;
  spawnInterval: number;
  maxConcurrent: number;
  healthMultiplier: number;
  speedMultiplier: number;
  damageMultiplier: number;
  weights: Record<'walker' | 'runner' | 'brute' | 'exploder', number>;
}

export class NormalMode {
  currentWave = 0;
  waveActive = false;
  waveLabel = 'Sector Clear';
  private waveConfig: WaveConfig | null = null;
  private spawnedInWave = 0;
  private spawnTimer = 0;
  private spawnZones: SpawnZone[] = [];

  constructor(
    private enemies: EnemyManager,
    private collision: CollisionSystem,
    private audio: AudioManager,
    private events: EventBus,
  ) {}

  setSpawnZones(zones: SpawnZone[]): void {
    this.spawnZones = zones;
  }

  reset(): void {
    this.currentWave = 0;
    this.waveActive = false;
    this.waveLabel = 'Ready';
    this.waveConfig = null;
    this.spawnedInWave = 0;
    this.spawnTimer = 0;
  }

  buildWaveConfig(wave: number): WaveConfig {
    const isRunnerRush = wave >= 3 && wave % 4 === 3;
    const isBruteSquad = wave >= 4 && wave % 5 === 0;
    const isVolatileWave = wave >= 5 && wave % 4 === 1;

    let label = `Wave ${wave}`;
    let weights: WaveConfig['weights'] = {
      walker: Math.max(25, 80 - wave * 5),
      runner: wave >= 1 ? Math.min(45, 18 + wave * 3) : 0,
      brute: wave >= 2 ? Math.min(26, 6 + wave * 2.5) : 0,
      exploder: wave >= 3 ? Math.min(20, 4 + wave * 2) : 0,
    };

    if (isRunnerRush) {
      label = `Wave ${wave} · Runner Swarm`;
      weights = { walker: 20, runner: 65, brute: 5, exploder: 10 };
    } else if (isBruteSquad) {
      label = `Wave ${wave} · Heavy Vanguard`;
      weights = { walker: 35, runner: 20, brute: 35, exploder: 10 };
    } else if (isVolatileWave) {
      label = `Wave ${wave} · Volatile Outbreak`;
      weights = { walker: 35, runner: 25, brute: 10, exploder: 30 };
    }

    return {
      wave,
      label,
      totalEnemies: Math.round(7 + wave * 3.6 + Math.pow(wave, 1.25)),
      spawnInterval: Math.max(0.32, 1.25 - wave * 0.08),
      maxConcurrent: Math.min(46, 12 + wave * 3),
      healthMultiplier: 1 + (wave - 1) * 0.14,
      speedMultiplier: Math.min(1.38, 1 + (wave - 1) * 0.03),
      damageMultiplier: 1 + (wave - 1) * 0.09,
      weights,
    };
  }

  startNextWave(): WaveConfig {
    this.currentWave += 1;
    const cfg = this.buildWaveConfig(this.currentWave);
    this.waveConfig = cfg;
    this.waveLabel = cfg.label;
    this.waveActive = true;
    this.spawnedInWave = 0;
    this.spawnTimer = 0.4; // Immediate initial spawn burst

    this.audio.playWaveStart();
    this.events.emit('wave:started', {
      wave: cfg.wave,
      label: cfg.label,
      totalEnemies: cfg.totalEnemies,
    });
    return cfg;
  }

  getEnemiesRemaining(): number {
    if (!this.waveConfig) return 0;
    const unspawned = Math.max(0, this.waveConfig.totalEnemies - this.spawnedInWave);
    return unspawned + this.enemies.getAliveCount();
  }

  getTotalEnemiesInWave(): number {
    return this.waveConfig?.totalEnemies ?? 0;
  }

  private pickEnemyType(weights: WaveConfig['weights']): string {
    const entries = Object.entries(weights) as Array<[keyof WaveConfig['weights'], number]>;
    const total = entries.reduce((acc, [, w]) => acc + w, 0);
    let roll = Math.random() * total;
    for (const [id, w] of entries) {
      roll -= w;
      if (roll <= 0) return id;
    }
    return 'walker';
  }

  private pickSpawnPosition(playerX: number, playerZ: number): { x: number; z: number } {
    const zones = this.spawnZones.length > 0 ? this.spawnZones : [{ x: 0, z: -36, radius: 4 }];
    for (let attempt = 0; attempt < 12; attempt++) {
      const zone = zones[Math.floor(Math.random() * zones.length)];
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * zone.radius;
      const sx = zone.x + Math.cos(ang) * dist;
      const sz = zone.z + Math.sin(ang) * dist;
      const distToPlayer = Math.hypot(sx - playerX, sz - playerZ);
      if (distToPlayer >= 16 && !this.collision.pointInStaticCollider(sx, sz, 0.7)) {
        return { x: sx, z: sz };
      }
    }
    // Fallback street coordinate
    return { x: playerX > 0 ? -36 : 36, z: 0 };
  }

  update(dt: number, playerX: number, playerZ: number, onWaveComplete: (reward: number) => void): void {
    if (!this.waveActive || !this.waveConfig) return;

    if (this.spawnedInWave < this.waveConfig.totalEnemies) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.getAliveCount() < this.waveConfig.maxConcurrent) {
        const batch = Math.min(
          this.currentWave >= 4 ? 2 : 1,
          this.waveConfig.totalEnemies - this.spawnedInWave,
        );
        for (let b = 0; b < batch; b++) {
          const pos = this.pickSpawnPosition(playerX, playerZ);
          const typeId = this.pickEnemyType(this.waveConfig.weights);
          this.enemies.spawnEnemy(
            typeId,
            pos.x,
            pos.z,
            this.waveConfig.healthMultiplier,
            this.waveConfig.speedMultiplier,
            this.waveConfig.damageMultiplier,
          );
          this.spawnedInWave += 1;
        }
        this.spawnTimer = this.waveConfig.spawnInterval;
      }
    } else if (this.enemies.getAliveCount() === 0) {
      this.waveActive = false;
      const reward = 85 + this.currentWave * 35;
      this.audio.playWaveClear();
      this.events.emit('wave:completed', { wave: this.currentWave, reward });
      onWaveComplete(reward);
    }
  }
}
