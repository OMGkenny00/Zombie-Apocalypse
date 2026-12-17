import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { EventBus } from '../core/EventBus';
import { ParticleManager } from '../effects/ParticleManager';
import { classifyEnemyHitRegion, type EnemyHitRegion, type EnemyInstance } from '../enemies/EnemyManager';
import { CollisionSystem } from '../utils/CollisionSystem';

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  dirX: number;
  dirZ: number;
  damage: number;
  critChance: number;
  critMultiplier: number;
  knockback: number;
  pierceLeft: number;
  distanceLeft: number;
  hitIds: Set<number>;
  active: boolean;
}

export class ProjectileManager {
  private pool: Projectile[] = [];
  private group = new THREE.Group();
  private sharedGeo = new THREE.BoxGeometry(0.11, 0.11, 0.85);

  constructor(
    private scene: THREE.Scene,
    private collision: CollisionSystem,
    private particles: ParticleManager,
    private audio: AudioManager,
    private events: EventBus,
    maxProjectiles = 120,
  ) {
    this.group.name = 'Projectiles';
    this.scene.add(this.group);

    for (let i = 0; i < maxProjectiles; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        x: 0,
        y: 1.0,
        z: 0,
        vx: 0,
        vz: 0,
        dirX: 0,
        dirZ: 1,
        damage: 25,
        critChance: 0.1,
        critMultiplier: 1.5,
        knockback: 3,
        pierceLeft: 1,
        distanceLeft: 30,
        hitIds: new Set(),
        active: false,
      });
    }
  }

  spawn(params: {
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirZ: number;
    speed: number;
    damage: number;
    critChance: number;
    critMultiplier: number;
    knockback: number;
    pierce: number;
    range: number;
    color: string;
  }): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) {
        p.active = true;
        p.x = params.x;
        p.y = params.y;
        p.z = params.z;
        p.dirX = params.dirX;
        p.dirZ = params.dirZ;
        p.vx = params.dirX * params.speed;
        p.vz = params.dirZ * params.speed;
        p.damage = params.damage;
        p.critChance = params.critChance;
        p.critMultiplier = params.critMultiplier;
        p.knockback = params.knockback;
        p.pierceLeft = params.pierce;
        p.distanceLeft = params.range;
        p.hitIds.clear();

        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.rotation.y = Math.atan2(params.dirX, params.dirZ);
        (p.mesh.material as THREE.MeshBasicMaterial).color.set(params.color);
        p.mesh.visible = true;
        return;
      }
    }
  }

  update(
    dt: number,
    enemies: EnemyInstance[],
    onHitEnemy: (
      enemy: EnemyInstance,
      damage: number,
      isCrit: boolean,
      dirX: number,
      dirZ: number,
      knockback: number,
      hitRegion: EnemyHitRegion,
    ) => void,
    showBlood: boolean,
  ): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      const stepX = p.vx * dt;
      const stepZ = p.vz * dt;
      const stepDist = Math.hypot(stepX, stepZ);
      const nextX = p.x + stepX;
      const nextZ = p.z + stepZ;

      // 1. Check static obstacle/building intersection first
      const wallHit = this.collision.segmentHitStatic(p.x, p.z, nextX, nextZ, p.y);
      const maxTravelDist = wallHit ? Math.hypot(wallHit.x - p.x, wallHit.z - p.z) : stepDist;

      // 2. Check segment-vs-circle against active enemies
      let stoppedByZombie = false;
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const enemy = enemies[eIdx];
        if (!enemy.alive || p.hitIds.has(enemy.uid)) continue;

        const ex = enemy.x - p.x;
        const ez = enemy.z - p.z;
        const segLenSq = stepX * stepX + stepZ * stepZ;
        const proj = segLenSq > 1e-6 ? THREE.MathUtils.clamp((ex * stepX + ez * stepZ) / segLenSq, 0, 1) : 0;
        const closestX = p.x + stepX * proj;
        const closestZ = p.z + stepZ * proj;
        const distToTravel = proj * stepDist;

        if (distToTravel > maxTravelDist) continue;

        const dx = enemy.x - closestX;
        const dz = enemy.z - closestZ;
        const hitRadius = enemy.def.radius + 0.16;

        if (dx * dx + dz * dz <= hitRadius * hitRadius) {
          p.hitIds.add(enemy.uid);
          const impactX = enemy.x - p.dirX * enemy.def.radius * 0.72;
          const impactZ = enemy.z - p.dirZ * enemy.def.radius * 0.72;
          let hitRegion = classifyEnemyHitRegion(enemy, impactX, impactZ);

          // The fixed-height top-down projectile is a 2.5D approximation. Keep
          // frontal head hits impactful without making every centered shot one.
          if (hitRegion === 'head' && Math.random() > 0.28) hitRegion = 'torso';

          const rolledCrit = Math.random() < p.critChance;
          const isHeadshot = hitRegion === 'head';
          const isCrit = rolledCrit || isHeadshot;
          const regionMultiplier = isHeadshot
            ? 2.0
            : hitRegion === 'torso'
              ? 1
              : 0.82;
          const dmg = Math.round(
            p.damage * (rolledCrit ? p.critMultiplier : 1) * regionMultiplier,
          );

          onHitEnemy(enemy, dmg, isCrit, p.dirX, p.dirZ, p.knockback, hitRegion);
          this.audio.playZombieHit(isCrit);

          if (showBlood) {
            this.particles.spawnBloodBurst(
              closestX,
              1.15,
              closestZ,
              p.dirX,
              p.dirZ,
              isCrit ? 10 : 6,
              isCrit,
            );
          }

          this.events.emit('damage:number', {
            worldX: enemy.x,
            worldY: enemy.def.heightScale * 1.9,
            worldZ: enemy.z,
            amount: dmg,
            isCrit,
          });

          p.pierceLeft -= 1;
          if (p.pierceLeft <= 0) {
            p.active = false;
            p.mesh.visible = false;
            stoppedByZombie = true;
            break;
          }
        }
      }

      if (stoppedByZombie) continue;

      if (wallHit) {
        this.particles.spawnWallSparks(wallHit.x, p.y, wallHit.z);
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.x = nextX;
      p.z = nextZ;
      p.distanceLeft -= stepDist;

      const halfBound = this.collision.getWorldHalfSize() + 2;
      if (p.distanceLeft <= 0 || Math.abs(p.x) > halfBound || Math.abs(p.z) > halfBound) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.mesh.position.set(p.x, p.y, p.z);
    }
  }

  clear(): void {
    for (const p of this.pool) {
      p.active = false;
      p.mesh.visible = false;
    }
  }
}
