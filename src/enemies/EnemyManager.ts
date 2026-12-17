import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { EventBus } from '../core/EventBus';
import { ParticleManager } from '../effects/ParticleManager';
import { CollisionSystem, SpatialGrid } from '../utils/CollisionSystem';
import { EnemyDefinition, getEnemyDefinition } from './EnemyTypes';

export interface EnemyInstance {
  uid: number;
  def: EnemyDefinition;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  headMesh: THREE.Mesh;
  torsoMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  vx: number;
  vz: number;
  knockVx: number;
  knockVz: number;
  yaw: number;
  health: number;
  maxHealth: number;
  speed: number;
  damage: number;
  attackTimer: number;
  hitFlashTimer: number;
  walkCycle: number;
  alive: boolean;
  deathTimer: number;
  dying: boolean;
  avoidDir: number;
  stuckTimer: number;
  leftArmDetached: boolean;
  rightArmDetached: boolean;
  leftLegDetached: boolean;
  rightLegDetached: boolean;
  crawling: boolean;
}

export class EnemyManager {
  private enemies: EnemyInstance[] = [];
  private detachedLimbs: DetachedLimb[] = [];
  private group = new THREE.Group();
  private grid = new SpatialGrid<EnemyInstance>(3.5);
  private neighborScratch: EnemyInstance[] = [];
  private nextUid = 1;

  // Shared base geometries for performance
  private legGeo = new THREE.BoxGeometry(0.22, 0.56, 0.24);
  private armGeo = new THREE.BoxGeometry(0.18, 0.18, 0.58);
  private torsoGeo = new THREE.BoxGeometry(0.6, 0.66, 0.36);
  private headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  private eyeGeo = new THREE.BoxGeometry(0.1, 0.08, 0.06);
  private shadowGeo = new THREE.CircleGeometry(0.5, 14);

  constructor(
    private scene: THREE.Scene,
    private collision: CollisionSystem,
    private particles: ParticleManager,
    private audio: AudioManager,
    private events: EventBus,
  ) {
    this.group.name = 'Enemies';
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.scene.add(this.group);
  }

  spawnEnemy(
    typeId: string,
    x: number,
    z: number,
    healthMult = 1,
    speedMult = 1,
    damageMult = 1,
  ): EnemyInstance {
    const def = getEnemyDefinition(typeId);
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({
      color: def.skinColor,
      roughness: 0.78,
      metalness: 0.04,
    });
    const torsoMat = new THREE.MeshStandardMaterial({
      color: def.clothColor,
      roughness: 0.88,
      metalness: 0.08,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: def.accentColor,
      roughness: def.id === 'brute' ? 0.35 : 0.5,
      metalness: def.id === 'brute' ? 0.75 : 0.15,
      emissive: def.id === 'exploder' ? '#f59e0b' : '#000000',
      emissiveIntensity: def.id === 'exploder' ? 1.1 : 0,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: def.eyeColor });
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });

    const shadow = new THREE.Mesh(this.shadowGeo, shadowMat);
    shadow.position.y = 0.03;
    shadow.scale.setScalar(def.widthScale);
    root.add(shadow);

    root.add(bodyPivot);

    // Legs
    const leftLeg = new THREE.Mesh(this.legGeo, torsoMat);
    leftLeg.position.set(-0.15, 0.32, 0);
    leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(this.legGeo, torsoMat);
    rightLeg.position.set(0.15, 0.32, 0);
    rightLeg.castShadow = true;
    bodyPivot.add(leftLeg, rightLeg);

    // Torso
    const torso = new THREE.Mesh(this.torsoGeo, torsoMat);
    torso.position.y = 0.92;
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyPivot.add(torso);

    // Distinct silhouette details per zombie class
    if (def.id === 'brute') {
      const armor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.44), accentMat);
      armor.position.set(0, 1.0, 0);
      armor.castShadow = true;
      const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.32), accentMat);
      shoulderL.position.set(-0.46, 1.16, 0);
      const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.32), accentMat);
      shoulderR.position.set(0.46, 1.16, 0);
      bodyPivot.add(armor, shoulderL, shoulderR);
    } else if (def.id === 'exploder') {
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.48), accentMat);
      core.position.set(0, 0.95, 0.04);
      bodyPivot.add(core);
    } else if (def.id === 'runner') {
      // Hunched forward posture
      torso.rotation.x = 0.24;
    }

    // Head + glowing eyes
    const headMesh = new THREE.Mesh(this.headGeo, skinMat);
    headMesh.position.set(0, 1.5, def.id === 'runner' ? 0.14 : 0);
    headMesh.castShadow = true;
    const eyeL = new THREE.Mesh(this.eyeGeo, eyeMat);
    eyeL.position.set(-0.12, 0.04, 0.24);
    const eyeR = new THREE.Mesh(this.eyeGeo, eyeMat);
    eyeR.position.set(0.12, 0.04, 0.24);
    headMesh.add(eyeL, eyeR);
    bodyPivot.add(headMesh);

    // Outstretched zombie arms
    const leftArm = new THREE.Mesh(this.armGeo, skinMat);
    leftArm.position.set(-0.39, 1.06, 0.28);
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(this.armGeo, skinMat);
    rightArm.position.set(0.39, 1.06, 0.28);
    rightArm.castShadow = true;
    bodyPivot.add(leftArm, rightArm);

    bodyPivot.scale.set(def.widthScale, def.heightScale, def.widthScale);
    root.position.set(x, 0, z);
    this.group.add(root);

    const maxHealth = Math.round(def.maxHealth * healthMult);
    const inst: EnemyInstance = {
      uid: this.nextUid++,
      def,
      group: root,
      bodyPivot,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      headMesh,
      torsoMat,
      skinMat,
      x,
      z,
      vx: 0,
      vz: 0,
      knockVx: 0,
      knockVz: 0,
      yaw: Math.random() * Math.PI * 2,
      health: maxHealth,
      maxHealth,
      speed: def.speed * speedMult,
      damage: Math.round(def.damage * damageMult),
      attackTimer: 0,
      hitFlashTimer: 0,
      walkCycle: Math.random() * 10,
      alive: true,
      deathTimer: 0,
      dying: false,
      avoidDir: Math.random() > 0.5 ? 1 : -1,
      stuckTimer: 0,
      leftArmDetached: false,
      rightArmDetached: false,
      leftLegDetached: false,
      rightLegDetached: false,
      crawling: false,
    };

    this.enemies.push(inst);
    return inst;
  }

  getActiveEnemies(): EnemyInstance[] {
    return this.enemies;
  }

  getAliveCount(): number {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive) count++;
    }
    return count;
  }

  damageEnemy(
    enemy: EnemyInstance,
    amount: number,
    isCrit: boolean,
    dirX: number,
    dirZ: number,
    knockback: number,
    onPlayerAoEDamage?: (dmg: number) => void,
    onCameraShake?: (intensity: number) => void,
  ): void {
    if (!enemy.alive) return;

    enemy.health -= amount;
    enemy.hitFlashTimer = 0.09;

    const effectiveKb = (knockback * (1 - enemy.def.knockbackResistance)) / Math.max(0.6, enemy.def.mass);
    enemy.knockVx += dirX * effectiveKb;
    enemy.knockVz += dirZ * effectiveKb;

    // Confirmed projectile hits roll independently for an injury. The current
    // weapon plane is 2.5D, so hit position cannot reliably identify a limb.
    this.tryRandomDismember(enemy, amount, dirX, dirZ, knockback);

    if (enemy.health <= 0) {
      // Make head-burst deaths occasional, with critical hits increasing the odds.
      const headshotKill = Math.random() < (isCrit ? 0.5 : 0.18);
      this.killEnemy(enemy, headshotKill, onPlayerAoEDamage, onCameraShake);
    }
  }

  private tryRandomDismember(
    enemy: EnemyInstance,
    damage: number,
    dirX: number,
    dirZ: number,
    force: number,
  ): void {
    if (damage < 14 || enemy.crawling) return;

    const damageFactor = THREE.MathUtils.clamp(damage / 120, 0, 1);
    const forceFactor = THREE.MathUtils.clamp(force / 10, 0, 1);
    let chance = 0.17 + damageFactor * 0.09 + forceFactor * 0.035;

    // After losing one leg, further hits are more likely to disable the other.
    const oneLegLost = enemy.leftLegDetached !== enemy.rightLegDetached;
    if (oneLegLost) chance *= 1.35;

    // Heavy / armoured enemies resist dismemberment, but powerful hits can still do it.
    if (enemy.def.id === 'brute') chance *= 0.48;
    chance = THREE.MathUtils.clamp(chance, 0.12, 0.36);
    if (Math.random() >= chance) return;

    const candidates: Array<{
      mesh: THREE.Mesh;
      key: 'leftArmDetached' | 'rightArmDetached' | 'leftLegDetached' | 'rightLegDetached';
      weight: number;
    }> = [];
    if (!enemy.leftArmDetached) candidates.push({ mesh: enemy.leftArm, key: 'leftArmDetached', weight: 1 });
    if (!enemy.rightArmDetached) candidates.push({ mesh: enemy.rightArm, key: 'rightArmDetached', weight: 1 });
    if (!enemy.leftLegDetached) candidates.push({ mesh: enemy.leftLeg, key: 'leftLegDetached', weight: oneLegLost ? 2.4 : 1.65 });
    if (!enemy.rightLegDetached) candidates.push({ mesh: enemy.rightLeg, key: 'rightLegDetached', weight: oneLegLost ? 2.4 : 1.65 });
    if (candidates.length === 0) return;

    // Randomly choose from remaining parts, with a modest leg bias so crawling can
    // emerge naturally without requiring the player to aim at a specific body part.
    const totalWeight = candidates.reduce((total, candidate) => total + candidate.weight, 0);
    let selection = Math.random() * totalWeight;
    let selected = candidates[candidates.length - 1];
    for (const candidate of candidates) {
      selection -= candidate.weight;
      if (selection <= 0) {
        selected = candidate;
        break;
      }
    }
    enemy[selected.key] = true;

    selected.mesh.updateWorldMatrix(true, false);
    const worldPosition = selected.mesh.getWorldPosition(new THREE.Vector3());
    const worldQuaternion = selected.mesh.getWorldQuaternion(new THREE.Quaternion());
    const worldScale = selected.mesh.getWorldScale(new THREE.Vector3());
    const detachedMesh = new THREE.Mesh(
      selected.mesh.geometry,
      (selected.mesh.material as THREE.Material).clone(),
    );
    detachedMesh.position.copy(worldPosition);
    detachedMesh.quaternion.copy(worldQuaternion);
    detachedMesh.scale.copy(worldScale);
    detachedMesh.castShadow = true;
    detachedMesh.frustumCulled = false;
    detachedMesh.renderOrder = 2;
    this.group.add(detachedMesh);
    selected.mesh.visible = false;

    // Keep loose limbs bounded in number so large hordes do not accumulate debris.
    if (this.detachedLimbs.length >= 64) {
      const oldest = this.detachedLimbs.shift()!;
      this.group.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }

    const impulse = THREE.MathUtils.clamp(2.2 + force * 0.16, 2.8, 9.5);
    this.detachedLimbs.push({
      mesh: detachedMesh,
      vx: dirX * impulse + (Math.random() - 0.5) * 2.2,
      vy: 2.4 + Math.random() * 3.2,
      vz: dirZ * impulse + (Math.random() - 0.5) * 2.2,
      spinX: (Math.random() - 0.5) * 14,
      spinY: (Math.random() - 0.5) * 14,
      spinZ: (Math.random() - 0.5) * 14,
      life: 4.5,
    });

    this.particles.spawnBloodBurst(enemy.x, worldPosition.y, enemy.z, dirX, dirZ, 12, false);

    // Only the smaller basic zombie silhouettes become crawlers after losing both legs.
    const canCrawl = enemy.def.category === 'basic' && enemy.def.widthScale <= 1.05;
    if (canCrawl && enemy.leftLegDetached && enemy.rightLegDetached) {
      enemy.crawling = true;
      enemy.vx *= 0.25;
      enemy.vz *= 0.25;
      enemy.bodyPivot.position.y = 0.2;
    }
  }

  private updateDetachedLimbs(dt: number): void {
    for (let i = this.detachedLimbs.length - 1; i >= 0; i--) {
      const limb = this.detachedLimbs[i];
      limb.life -= dt;
      limb.vy -= 18 * dt;
      limb.mesh.position.x += limb.vx * dt;
      limb.mesh.position.y += limb.vy * dt;
      limb.mesh.position.z += limb.vz * dt;
      limb.mesh.rotation.x += limb.spinX * dt;
      limb.mesh.rotation.y += limb.spinY * dt;
      limb.mesh.rotation.z += limb.spinZ * dt;

      if (limb.mesh.position.y < 0.06) {
        limb.mesh.position.y = 0.06;
        if (Math.abs(limb.vy) > 1.1) limb.vy = -limb.vy * 0.2;
        else limb.vy = 0;
        limb.vx *= 0.78;
        limb.vz *= 0.78;
        limb.spinX *= 0.76;
        limb.spinY *= 0.76;
        limb.spinZ *= 0.76;
      }

      // Fade detached pieces shortly before cleanup, keeping them visible in combat.
      if (limb.life < 0.75) {
        const material = limb.mesh.material as THREE.Material & { opacity?: number; transparent?: boolean };
        if ('opacity' in material) {
          material.transparent = true;
          material.opacity = Math.max(0, limb.life / 0.75);
        }
      }

      if (limb.life <= 0) {
        this.group.remove(limb.mesh);
        (limb.mesh.material as THREE.Material).dispose();
        this.detachedLimbs.splice(i, 1);
      }
    }
  }

  private killEnemy(
    enemy: EnemyInstance,
    isHeadshot: boolean,
    onPlayerAoEDamage?: (dmg: number) => void,
    onCameraShake?: (intensity: number) => void,
  ): void {
    if (!enemy.alive) return;
    enemy.alive = false;
    enemy.dying = true;
    enemy.deathTimer = 0.55;

    if (isHeadshot) {
      enemy.headMesh.visible = false;
      const explosiveHeadshot = Math.random() < 0.72;
      this.particles.spawnBloodBurst(
        enemy.x,
        enemy.def.heightScale * 1.5,
        enemy.z,
        0,
        0,
        explosiveHeadshot ? 26 : 14,
        true,
      );
    }

    if (enemy.def.explodesOnDeath) {
      this.triggerExplosion(
        enemy.x,
        enemy.z,
        enemy.def.explosionRadius,
        enemy.def.explosionDamage,
        enemy.uid,
        onPlayerAoEDamage,
        onCameraShake,
      );
    } else {
      this.audio.playZombieDeath();
    }

    this.events.emit('enemy:killed', {
      id: enemy.def.id,
      isHeadshot,
      currency: enemy.def.currencyReward,
      xp: enemy.def.xpReward,
      score: enemy.def.scoreReward,
    });
  }

  private triggerExplosion(
    ex: number,
    ez: number,
    radius: number,
    damage: number,
    sourceUid: number,
    onPlayerAoEDamage?: (dmg: number) => void,
    onCameraShake?: (intensity: number) => void,
  ): void {
    this.particles.spawnExplosion(ex, 0.5, ez, radius);
    this.audio.playExplosion();
    onCameraShake?.(0.75);

    // Damage nearby zombies (chain reactions!)
    for (let i = 0; i < this.enemies.length; i++) {
      const other = this.enemies[i];
      if (!other.alive || other.uid === sourceUid) continue;
      const dx = other.x - ex;
      const dz = other.z - ez;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        const falloff = 1 - dist / (radius * 1.15);
        const nx = dist > 0.01 ? dx / dist : 1;
        const nz = dist > 0.01 ? dz / dist : 0;
        this.damageEnemy(
          other,
          Math.round(damage * 1.35 * falloff),
          false,
          nx,
          nz,
          10 * falloff,
          onPlayerAoEDamage,
          onCameraShake,
        );
      }
    }

    if (onPlayerAoEDamage) {
      onPlayerAoEDamage(damage);
    }
  }

  updateMenuAmbient(dt: number): void {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      e.walkCycle += dt * 4.2;
      e.yaw += Math.sin(e.walkCycle * 0.25 + e.uid) * dt * 0.65;
      const nx = e.x + Math.sin(e.yaw) * e.speed * 0.45 * dt;
      const nz = e.z + Math.cos(e.yaw) * e.speed * 0.45 * dt;
      const res = this.collision.resolveCircleMovement(nx, nz, e.def.radius);
      if (res.hitWall) {
        e.yaw += Math.PI * 0.7;
      }
      e.x = res.x;
      e.z = res.z;
      e.group.position.set(e.x, 0, e.z);
      e.bodyPivot.rotation.y = e.yaw;
      e.leftLeg.rotation.x = Math.sin(e.walkCycle) * 0.45;
      e.rightLeg.rotation.x = -Math.sin(e.walkCycle) * 0.45;
    }
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    playerRadius: number,
    onAttackPlayer: (damage: number) => void,
    onExplosionCheckPlayer: (ex: number, ez: number, radius: number, dmg: number) => void,
    onCameraShake?: (intensity: number) => void,
  ): void {
    this.updateDetachedLimbs(dt);

    // Rebuild spatial hash grid for fast neighbor separation
    this.grid.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive) {
        this.grid.insert(this.enemies[i]);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (e.dying) {
        e.deathTimer -= dt;
        const progress = 1 - Math.max(0, e.deathTimer / 0.55);
        e.bodyPivot.rotation.x = -progress * (Math.PI * 0.48);
        e.bodyPivot.position.y = -progress * 0.25;
        if (e.deathTimer <= 0) {
          this.disposeEnemyAt(i);
        }
        continue;
      }

      if (!e.alive) continue;

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        e.skinMat.emissive.set('#ffffff');
        e.skinMat.emissiveIntensity = 0.75;
        e.torsoMat.emissive.set('#ffffff');
        e.torsoMat.emissiveIntensity = 0.55;
      } else {
        e.skinMat.emissive.set('#000000');
        e.skinMat.emissiveIntensity = 0;
        e.torsoMat.emissive.set('#000000');
        e.torsoMat.emissiveIntensity = 0;
      }

      if (e.attackTimer > 0) {
        e.attackTimer = Math.max(0, e.attackTimer - dt);
      }

      // Direction toward player
      const toPlayerX = playerX - e.x;
      const toPlayerZ = playerZ - e.z;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);
      let dirX = distToPlayer > 0.001 ? toPlayerX / distToPlayer : 0;
      let dirZ = distToPlayer > 0.001 ? toPlayerZ / distToPlayer : 1;

      // Neighbor separation so hordes fan out around the player cleanly
      let sepX = 0;
      let sepZ = 0;
      this.grid.queryRadius(e.x, e.z, e.def.radius * 2.6, this.neighborScratch);
      for (let n = 0; n < this.neighborScratch.length; n++) {
        const other = this.neighborScratch[n];
        if (other.uid === e.uid) continue;
        const dx = e.x - other.x;
        const dz = e.z - other.z;
        const dSq = dx * dx + dz * dz;
        const minSep = e.def.radius + other.def.radius + 0.12;
        if (dSq > 1e-5 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) / minSep;
          sepX += (dx / d) * push * 2.6;
          sepZ += (dz / d) * push * 2.6;
        }
      }

      // Check obstacle directly ahead; if blocked, apply tangent steering around building/car
      const lookAhead = e.def.radius + 0.85;
      if (this.collision.pointInStaticCollider(e.x + dirX * lookAhead, e.z + dirZ * lookAhead, e.def.radius * 0.4)) {
        const perpX = -dirZ * e.avoidDir;
        const perpZ = dirX * e.avoidDir;
        dirX = dirX * 0.25 + perpX * 0.95;
        dirZ = dirZ * 0.25 + perpZ * 0.95;
      }

      // Decay knockback velocity
      e.knockVx = THREE.MathUtils.damp(e.knockVx, 0, 10, dt);
      e.knockVz = THREE.MathUtils.damp(e.knockVz, 0, 10, dt);

      const legMobility = e.crawling
        ? (e.leftArmDetached && e.rightArmDetached ? 0.24 : 0.42)
        : (e.leftLegDetached || e.rightLegDetached ? 0.76 : 1);
      const effectiveSpeed = e.speed * legMobility;
      const effectiveAttackRange = e.crawling ? 0.98 : e.def.attackRange;
      const moveActive = distToPlayer > effectiveAttackRange * 0.72;
      const desiredVx = (moveActive ? dirX * effectiveSpeed : 0) + sepX;
      const desiredVz = (moveActive ? dirZ * effectiveSpeed : 0) + sepZ;

      e.vx = THREE.MathUtils.damp(e.vx, desiredVx, 10, dt);
      e.vz = THREE.MathUtils.damp(e.vz, desiredVz, 10, dt);

      const nextX = e.x + (e.vx + e.knockVx) * dt;
      const nextZ = e.z + (e.vz + e.knockVz) * dt;
      const resolved = this.collision.resolveCircleMovement(nextX, nextZ, e.def.radius);

      // If still stuck against a wall corner, flip avoidance side
      if (resolved.hitWall && Math.hypot(resolved.x - e.x, resolved.z - e.z) < e.speed * dt * 0.25) {
        e.stuckTimer += dt;
        if (e.stuckTimer > 0.45) {
          e.avoidDir *= -1;
          e.stuckTimer = 0;
        }
      } else {
        e.stuckTimer = 0;
      }

      e.x = resolved.x;
      e.z = resolved.z;

      // Face player
      const targetYaw = Math.atan2(toPlayerX, toPlayerZ);
      let angleDiff = targetYaw - e.yaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      e.yaw += angleDiff * Math.min(1, dt * 10);

      e.group.position.set(e.x, 0, e.z);
      e.bodyPivot.rotation.y = e.yaw;

      // Walk / crawl animation
      const speedMag = Math.hypot(e.vx, e.vz);
      e.walkCycle += dt * Math.max(2.5, speedMag * 1.9);
      if (e.crawling) {
        // Lay the small zombie forward and animate its arms against the ground.
        e.bodyPivot.rotation.x = Math.PI / 2;
        e.bodyPivot.position.y = 0.2;
        const crawlSwing = moveActive ? Math.sin(e.walkCycle * 1.35) * 0.28 : 0;
        if (!e.leftArmDetached) e.leftArm.rotation.set(-Math.PI / 2, 0, crawlSwing);
        if (!e.rightArmDetached) e.rightArm.rotation.set(-Math.PI / 2, 0, -crawlSwing);
      } else {
        e.bodyPivot.rotation.x = 0;
        e.bodyPivot.position.y = 0;
        const legSwing = moveActive ? Math.sin(e.walkCycle) * 0.55 : 0;
        if (!e.leftLegDetached) e.leftLeg.rotation.x = legSwing;
        if (!e.rightLegDetached) e.rightLeg.rotation.x = -legSwing;
      }

      // Attack player when in reach
      if (distToPlayer <= effectiveAttackRange + playerRadius * 0.5 && e.attackTimer <= 0) {
        if (e.def.id === 'exploder') {
          // Exploder detonates on contact
          this.killEnemy(
            e,
            false,
            (dmg) => onExplosionCheckPlayer(e.x, e.z, e.def.explosionRadius, dmg),
            onCameraShake,
          );
          continue;
        }
        e.attackTimer = e.def.attackCooldown;
        const missingArms = Number(e.leftArmDetached) + Number(e.rightArmDetached);
        const armDamageFactor = missingArms === 2 ? 0.35 : missingArms === 1 ? 0.72 : 1;
        const crawlDamageFactor = e.crawling ? 0.62 : 1;
        onAttackPlayer(Math.max(1, Math.round(e.damage * armDamageFactor * crawlDamageFactor)));
      }

      // Arm lunge animation; detached arms remain absent.
      if (!e.crawling) {
        const lunge = e.attackTimer > e.def.attackCooldown * 0.65 ? -0.55 : Math.sin(e.walkCycle * 0.5) * 0.12;
        if (!e.leftArmDetached) e.leftArm.rotation.set(lunge, 0, 0);
        if (!e.rightArmDetached) e.rightArm.rotation.set(lunge, 0, 0);
      }
    }
  }

  private disposeEnemyAt(index: number): void {
    const e = this.enemies[index];
    this.group.remove(e.group);
    e.skinMat.dispose();
    e.torsoMat.dispose();
    this.enemies.splice(index, 1);
  }

  clear(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      this.disposeEnemyAt(i);
    }
    for (const limb of this.detachedLimbs) {
      this.group.remove(limb.mesh);
      (limb.mesh.material as THREE.Material).dispose();
    }
    this.detachedLimbs.length = 0;
  }
}
