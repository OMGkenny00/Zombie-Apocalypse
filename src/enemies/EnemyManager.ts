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
  torsoGroup: THREE.Group;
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
  hopTimer: number;
  bloodTrailTimer: number;
  injuryCooldown: number;
  ragdollLimbVelocity: THREE.Vector4;
  ragdollAge: number;
  ragdollVelocityX: number;
  ragdollVelocityZ: number;
  ragdollAngularVelocityX: number;
  ragdollAngularVelocityZ: number;
  ragdollTargetX: number;
  ragdollTargetZ: number;
}

interface RagdollSegment {
  owner: EnemyInstance;
  object: THREE.Object3D;
  localAnchor: THREE.Vector3;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  groundRadius: number;
}

export class EnemyManager {
  private enemies: EnemyInstance[] = [];
  private detachedLimbs: DetachedLimb[] = [];
  private ragdollSegments: RagdollSegment[] = [];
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
    // Apply yaw after the prone rotation so crawlers still face the player.
    bodyPivot.rotation.order = 'YXZ';
    const bodyModel = new THREE.Group();
    bodyPivot.position.y = 0.92 * def.heightScale;
    bodyModel.position.y = -0.92 * def.heightScale;
    bodyPivot.add(bodyModel);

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
    bodyModel.add(leftLeg, rightLeg);

    // Torso and class-specific chest pieces share a single rigid core for ragdolling.
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.92;
    const torso = new THREE.Mesh(this.torsoGeo, torsoMat);
    torso.position.y = 0;
    torso.castShadow = true;
    torso.receiveShadow = true;
    torsoGroup.add(torso);

    // Distinct silhouette details per zombie class
    if (def.id === 'brute') {
      const armor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.44), accentMat);
      armor.position.set(0, 0.08, 0);
      armor.castShadow = true;
      const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.32), accentMat);
      shoulderL.position.set(-0.46, 0.24, 0);
      const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.32), accentMat);
      shoulderR.position.set(0.46, 0.24, 0);
      torsoGroup.add(armor, shoulderL, shoulderR);
    } else if (def.id === 'exploder') {
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.48), accentMat);
      core.position.set(0, 0.03, 0.04);
      torsoGroup.add(core);
    }
    bodyModel.add(torsoGroup);

    // Head + glowing eyes
    const headMesh = new THREE.Mesh(this.headGeo, skinMat);
    headMesh.position.set(0, 1.5, 0);
    headMesh.castShadow = true;
    const eyeL = new THREE.Mesh(this.eyeGeo, eyeMat);
    eyeL.position.set(-0.12, 0.04, 0.24);
    const eyeR = new THREE.Mesh(this.eyeGeo, eyeMat);
    eyeR.position.set(0.12, 0.04, 0.24);
    headMesh.add(eyeL, eyeR);
    bodyModel.add(headMesh);

    // Outstretched zombie arms
    const leftArm = new THREE.Mesh(this.armGeo, skinMat);
    leftArm.position.set(-0.39, 1.06, 0.28);
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(this.armGeo, skinMat);
    rightArm.position.set(0.39, 1.06, 0.28);
    rightArm.castShadow = true;
    bodyModel.add(leftArm, rightArm);

    bodyModel.scale.set(def.widthScale, def.heightScale, def.widthScale);
    root.position.set(x, 0, z);
    this.group.add(root);

    const maxHealth = Math.round(def.maxHealth * healthMult);
    const inst: EnemyInstance = {
      uid: this.nextUid++,
      def,
      group: root,
      bodyPivot,
      torsoGroup,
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
      hopTimer: 0,
      bloodTrailTimer: 0.06 + Math.random() * 0.12,
      injuryCooldown: 0,
      ragdollLimbVelocity: new THREE.Vector4(),
      ragdollAge: 0,
      ragdollVelocityX: 0,
      ragdollVelocityZ: 0,
      ragdollAngularVelocityX: 0,
      ragdollAngularVelocityZ: 0,
      ragdollTargetX: 0,
      ragdollTargetZ: 0,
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

    if (Math.random() < 0.22) {
      this.particles.spawnBloodSplat(
        enemy.x + (Math.random() - 0.5) * 0.45,
        enemy.z + (Math.random() - 0.5) * 0.45,
        0.35 + Math.random() * 0.3,
      );
    }
    if (Math.random() < 0.3) {
      this.particles.spawnBloodBurst(enemy.x, 0.58, enemy.z, dirX, dirZ, 3, false);
    }

    this.tryRandomDismember(enemy, amount, dirX, dirZ, knockback, enemy.health > 0);

    if (enemy.health <= 0) {
      const headshotKill = Math.random() < (isCrit ? 0.38 : 0.14);
      this.killEnemy(enemy, headshotKill, onPlayerAoEDamage, onCameraShake);
    }
  }

  private detachLimb(
    enemy: EnemyInstance,
    mesh: THREE.Mesh,
    key: 'leftArmDetached' | 'rightArmDetached' | 'leftLegDetached' | 'rightLegDetached',
    dirX: number,
    dirZ: number,
    force: number,
  ): void {
    if (enemy[key] || !mesh.visible) return;

    mesh.updateWorldMatrix(true, false);
    const worldPosition = mesh.getWorldPosition(new THREE.Vector3());
    const worldQuaternion = mesh.getWorldQuaternion(new THREE.Quaternion());
    const worldScale = mesh.getWorldScale(new THREE.Vector3());
    const detachedMesh = new THREE.Mesh(mesh.geometry, (mesh.material as THREE.Material).clone());
    detachedMesh.position.copy(worldPosition);
    detachedMesh.quaternion.copy(worldQuaternion);
    detachedMesh.scale.copy(worldScale);
    detachedMesh.castShadow = true;
    detachedMesh.frustumCulled = false;
    detachedMesh.renderOrder = 3;
    this.group.add(detachedMesh);
    mesh.visible = false;
    enemy[key] = true;

    if (this.detachedLimbs.length >= 72) {
      const oldest = this.detachedLimbs.shift()!;
      this.group.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }

    const impulse = THREE.MathUtils.clamp(2.4 + force * 0.17, 2.8, 10);
    this.detachedLimbs.push({
      mesh: detachedMesh,
      vx: dirX * impulse + (Math.random() - 0.5) * 2.6,
      vy: 2.8 + Math.random() * 3.8,
      vz: dirZ * impulse + (Math.random() - 0.5) * 2.6,
      spinX: (Math.random() - 0.5) * 16,
      spinY: (Math.random() - 0.5) * 16,
      spinZ: (Math.random() - 0.5) * 16,
      life: 9999,
    });

    this.particles.spawnBloodBurst(enemy.x, worldPosition.y, enemy.z, dirX, dirZ, 15, false);
    this.particles.spawnBloodSplat(enemy.x, enemy.z, 0.72 + Math.random() * 0.38);
  }

  private tryRandomDismember(
    enemy: EnemyInstance,
    damage: number,
    dirX: number,
    dirZ: number,
    force: number,
    canBecomeCrawler: boolean,
  ): void {
    if (enemy.crawling || damage < 14 || enemy.injuryCooldown > 0) return;

    const damageFactor = THREE.MathUtils.clamp(damage / 120, 0, 1);
    const forceFactor = THREE.MathUtils.clamp(force / 10, 0, 1);
    const oneLegLost = enemy.leftLegDetached !== enemy.rightLegDetached;
    const isLarge = enemy.def.category === 'heavy' || enemy.def.widthScale > 1.05;

    let chance = 0.38 + damageFactor * 0.09 + forceFactor * 0.04;
    if (oneLegLost) chance += 0.18;
    if (enemy.def.id === 'brute') chance *= 0.45;
    chance = THREE.MathUtils.clamp(chance, 0.12, 0.68);

    // Keep multi-pellet weapons from removing several parts in a single frame.
    enemy.injuryCooldown = 0.16;
    if (Math.random() >= chance) return;

    const canCrawl =
      canBecomeCrawler &&
      enemy.def.category === 'basic' &&
      enemy.def.widthScale <= 1.05;

    const candidates: Array<{
      mesh: THREE.Mesh;
      key: 'leftArmDetached' | 'rightArmDetached' | 'leftLegDetached' | 'rightLegDetached';
      weight: number;
    }> = [];

    // Larger silhouettes and existing crawlers can only lose arms.
    // Smaller upright zombies can lose legs; after the first injury the
    // remaining leg is strongly favoured to create a one-leg hop state.
    if (!enemy.leftArmDetached) {
      candidates.push({
        mesh: enemy.leftArm,
        key: 'leftArmDetached',
        weight: enemy.crawling || isLarge ? 1.1 : 0.62,
      });
    }
    if (!enemy.rightArmDetached) {
      candidates.push({
        mesh: enemy.rightArm,
        key: 'rightArmDetached',
        weight: enemy.crawling || isLarge ? 1.1 : 0.62,
      });
    }
    if (!enemy.crawling && !isLarge && !enemy.leftLegDetached) {
      candidates.push({
        mesh: enemy.leftLeg,
        key: 'leftLegDetached',
        weight: oneLegLost ? 7.5 : 3.2,
      });
    }
    if (!enemy.crawling && !isLarge && !enemy.rightLegDetached) {
      candidates.push({
        mesh: enemy.rightLeg,
        key: 'rightLegDetached',
        weight: oneLegLost ? 7.5 : 3.2,
      });
    }
    if (candidates.length === 0) return;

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

    const selectedIsLeg =
      selected.key === 'leftLegDetached' || selected.key === 'rightLegDetached';
    this.detachLimb(enemy, selected.mesh, selected.key, dirX, dirZ, force);

    // A first leg injury triggers a short, weak one-foot hop before the zombie
    // drops into a crawl while retaining its remaining leg.
    if (selectedIsLeg && canCrawl && !oneLegLost) {
      enemy.hopTimer = 0.82 + Math.random() * 0.2;
      enemy.vx *= 0.7;
      enemy.vz *= 0.7;
      this.particles.spawnBloodBurst(enemy.x, 0.54, enemy.z, dirX, dirZ, 8, false);
      this.particles.spawnBloodSplat(enemy.x, enemy.z, 0.72);
    }

    // A second leg injury, during the hop or later, enters the same crawl state.
    if (canCrawl && enemy.leftLegDetached && enemy.rightLegDetached) {
      this.enterCrawler(enemy, dirX, dirZ);
    }
  }

  private enterCrawler(enemy: EnemyInstance, dirX: number, dirZ: number): void {
    if (enemy.crawling) return;
    enemy.crawling = true;
    enemy.hopTimer = 0;
    enemy.vx *= 0.18;
    enemy.vz *= 0.18;
    enemy.bodyPivot.rotation.order = 'YXZ';
    enemy.bodyPivot.rotation.x = Math.PI / 2;
    enemy.bodyPivot.rotation.y = enemy.yaw;
    enemy.bodyPivot.rotation.z = 0;
    enemy.bodyPivot.position.y = 0.2;
    enemy.bloodTrailTimer = 0.02;
    this.particles.spawnBloodBurst(enemy.x, 0.42, enemy.z, dirX, dirZ, 18, false);
    this.particles.spawnBloodSplat(enemy.x, enemy.z, 0.95);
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

  private startRagdoll(enemy: EnemyInstance): void {
    enemy.ragdollAge = 0;

    // Death inherits only a small amount of the hit momentum. The old scale made
    // a heavy impact translate into a long backward launch instead of a collapse.
    enemy.ragdollVelocityX = THREE.MathUtils.clamp(enemy.knockVx * 0.025, -0.32, 0.32);
    enemy.ragdollVelocityZ = THREE.MathUtils.clamp(enemy.knockVz * 0.025, -0.32, 0.32);

    const impulseX = Math.cos(enemy.yaw) * enemy.knockVx - Math.sin(enemy.yaw) * enemy.knockVz;
    const impulseZ = Math.sin(enemy.yaw) * enemy.knockVx + Math.cos(enemy.yaw) * enemy.knockVz;
    const impulseLength = Math.hypot(impulseX, impulseZ);

    if (enemy.crawling) {
      // A crawler is already prone; allow only a small shoulder roll.
      enemy.ragdollTargetX = Math.PI / 2 + (Math.random() - 0.5) * 0.08;
      enemy.ragdollTargetZ = (Math.random() - 0.5) * 0.16;
    } else if (impulseLength > 0.12) {
      // Convert the incoming world-space impulse to the zombie's local axes.
      // The body tips in the direction it was pushed, rather than receiving
      // an arbitrary backwards spin.
      const fallAngle = 0.92 + THREE.MathUtils.clamp(impulseLength / 10, 0, 1) * 0.22;
      enemy.ragdollTargetX = (impulseZ / impulseLength) * fallAngle;
      enemy.ragdollTargetZ = (-impulseX / impulseLength) * fallAngle * 0.82;
    } else {
      // No meaningful hit direction: let gravity take it onto one shoulder.
      enemy.ragdollTargetX = (Math.random() < 0.5 ? -1 : 1) * 0.94;
      enemy.ragdollTargetZ = (Math.random() - 0.5) * 0.28;
    }

    // Begin with modest angular velocity and let the damped fall do the work.
    enemy.ragdollAngularVelocityX = enemy.ragdollTargetX * 0.18;
    enemy.ragdollAngularVelocityZ = enemy.ragdollTargetZ * 0.18;

    // Small joint motion gives the attached limbs some weight without separating them.
    const flinch = THREE.MathUtils.clamp(0.24 + impulseLength * 0.025, 0.24, 0.62);
    enemy.ragdollLimbVelocity.set(
      (Math.random() - 0.5) * flinch,
      (Math.random() - 0.5) * flinch,
      (Math.random() - 0.5) * flinch * 0.8,
      (Math.random() - 0.5) * flinch * 0.8,
    );

    enemy.bodyPivot.rotation.order = 'YXZ';
    if (enemy.crawling) {
      enemy.bodyPivot.rotation.x = Math.PI / 2;
      enemy.bodyPivot.rotation.y = enemy.yaw;
      enemy.bodyPivot.rotation.z = 0;
      enemy.bodyPivot.position.y = 0.2;
      enemy.ragdollAngularVelocityX = 0;
      enemy.ragdollAngularVelocityZ = 0;
      enemy.ragdollLimbVelocity.multiplyScalar(0.25);
    }
  }

  private updateRagdollBodies(dt: number): void {
    // A spring-damped angular controller approximates gravity settling the body
    // into the fall pose, without the large initial spin that looked like a launch.
    const angularSpring = 17;
    const angularDamping = 8.25;
    const limbDamping = Math.exp(-5.6 * dt);

    for (const enemy of this.enemies) {
      if (!enemy.dying) continue;

      enemy.ragdollAge += dt;

      enemy.ragdollAngularVelocityX += (
        (enemy.ragdollTargetX - enemy.bodyPivot.rotation.x) * angularSpring -
        enemy.ragdollAngularVelocityX * angularDamping
      ) * dt;
      enemy.ragdollAngularVelocityZ += (
        (enemy.ragdollTargetZ - enemy.bodyPivot.rotation.z) * angularSpring -
        enemy.ragdollAngularVelocityZ * angularDamping
      ) * dt;

      enemy.bodyPivot.rotation.x += enemy.ragdollAngularVelocityX * dt;
      enemy.bodyPivot.rotation.z += enemy.ragdollAngularVelocityZ * dt;
      enemy.bodyPivot.rotation.x = THREE.MathUtils.clamp(enemy.bodyPivot.rotation.x, -1.35, 1.72);
      enemy.bodyPivot.rotation.z = THREE.MathUtils.clamp(enemy.bodyPivot.rotation.z, -1.25, 1.25);

      // Low-amplitude joint flops follow the fall and quickly settle.
      const joint = enemy.ragdollLimbVelocity;
      if (!enemy.leftArmDetached) {
        if (enemy.crawling) enemy.leftArm.rotation.z += joint.x * dt * 0.24;
        else enemy.leftArm.rotation.x += joint.x * dt;
      }
      if (!enemy.rightArmDetached) {
        if (enemy.crawling) enemy.rightArm.rotation.z += joint.y * dt * 0.24;
        else enemy.rightArm.rotation.x += joint.y * dt;
      }
      if (!enemy.leftLegDetached) enemy.leftLeg.rotation.x += joint.z * dt;
      if (!enemy.rightLegDetached) enemy.rightLeg.rotation.x += joint.w * dt;
      joint.multiplyScalar(limbDamping);

      const rx = enemy.bodyPivot.rotation.x;
      const rz = enemy.bodyPivot.rotation.z;
      const uprightExtent = 0.92 * enemy.def.heightScale;
      const sideExtent = 0.22 * Math.max(enemy.def.widthScale, enemy.def.heightScale);
      const supportHeight =
        uprightExtent * Math.abs(Math.cos(rx) * Math.cos(rz)) +
        sideExtent * (Math.abs(Math.sin(rx)) + Math.abs(Math.sin(rz)));
      enemy.bodyPivot.position.y = Math.max(sideExtent, supportHeight);

      // Only a short residual slide remains after the impact; friction brings it to rest.
      const moved = this.collision.resolveCircleMovement(
        enemy.x + enemy.ragdollVelocityX * dt,
        enemy.z + enemy.ragdollVelocityZ * dt,
        enemy.def.radius * 0.72,
      );
      enemy.x = moved.x;
      enemy.z = moved.z;
      enemy.group.position.set(enemy.x, 0, enemy.z);
      enemy.ragdollVelocityX *= Math.exp(-6.8 * dt);
      enemy.ragdollVelocityZ *= Math.exp(-6.8 * dt);
    }
  }

  private updateRagdollSegments(dt: number): void {
    for (const segment of this.ragdollSegments) {
      const target = segment.owner.bodyPivot.localToWorld(segment.localAnchor.clone());
      const delta = target.sub(segment.object.position);

      const springStrength = 28;
      const springDamping = 7.2;
      segment.velocity.x += (delta.x * springStrength - segment.velocity.x * springDamping) * dt;
      segment.velocity.y += (delta.y * springStrength - segment.velocity.y * springDamping - 11.5) * dt;
      segment.velocity.z += (delta.z * springStrength - segment.velocity.z * springDamping) * dt;
      segment.object.position.addScaledVector(segment.velocity, dt);

      segment.object.rotation.x += segment.angularVelocity.x * dt;
      segment.object.rotation.y += segment.angularVelocity.y * dt;
      segment.object.rotation.z += segment.angularVelocity.z * dt;
      segment.angularVelocity.multiplyScalar(Math.exp(-4.8 * dt));

      if (segment.object.position.y < segment.groundRadius) {
        segment.object.position.y = segment.groundRadius;
        if (segment.velocity.y < -1.2) segment.velocity.y *= -0.16;
        else segment.velocity.y = 0;
        segment.velocity.x *= 0.68;
        segment.velocity.z *= 0.68;
        segment.angularVelocity.multiplyScalar(0.62);
      }
    }
  }

  public updateCorpses(dt: number): void {
    this.updateDetachedLimbs(dt);
    this.updateRagdollBodies(dt);
    this.updateRagdollSegments(dt);
  }

  clearCorpses(): void {
    const deadIds = new Set(this.enemies.filter((enemy) => !enemy.alive).map((enemy) => enemy.uid));
    for (let i = this.ragdollSegments.length - 1; i >= 0; i--) {
      if (deadIds.has(this.ragdollSegments[i].owner.uid)) {
        this.group.remove(this.ragdollSegments[i].object);
        this.ragdollSegments.splice(i, 1);
      }
    }
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (!this.enemies[i].alive) this.disposeEnemyAt(i);
    }
    for (const limb of this.detachedLimbs) {
      this.group.remove(limb.mesh);
      (limb.mesh.material as THREE.Material).dispose();
    }
    this.detachedLimbs.length = 0;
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
    enemy.deathTimer = 0;

    if (isHeadshot) {
      enemy.headMesh.visible = false;
      const explosiveHeadshot = Math.random() < 0.72;
      this.particles.spawnBloodBurst(
        enemy.x,
        enemy.def.heightScale * 1.5,
        enemy.z,
        0,
        0,
        explosiveHeadshot ? 30 : 17,
        true,
      );
    }

    this.startRagdoll(enemy);
    this.particles.spawnBloodBurst(
      enemy.x,
      0.82,
      enemy.z,
      enemy.ragdollVelocityX,
      enemy.ragdollVelocityZ,
      16,
      false,
    );
    this.particles.spawnBloodSplat(enemy.x, enemy.z, 0.9 + Math.random() * 0.45);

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
    this.updateCorpses(dt);

    // Rebuild spatial hash grid for fast neighbor separation
    this.grid.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive) {
        this.grid.insert(this.enemies[i]);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (e.dying) continue;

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
      if (e.injuryCooldown > 0) {
        e.injuryCooldown = Math.max(0, e.injuryCooldown - dt);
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

      const oneLegLost = e.leftLegDetached !== e.rightLegDetached;
      const legMobility = e.crawling
        ? (e.leftArmDetached && e.rightArmDetached ? 0.14 : 0.42)
        : (oneLegLost ? 0.58 : 1);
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

      // A single remaining leg gives a short, weak hop before the zombie collapses.
      if (!e.crawling && e.hopTimer > 0) {
        e.hopTimer = Math.max(0, e.hopTimer - dt);
        if (e.hopTimer <= 0) this.enterCrawler(e, dirX, dirZ);
      }

      // Walk / crawl animation
      const speedMag = Math.hypot(e.vx, e.vz);
      e.walkCycle += dt * Math.max(2.5, speedMag * 1.9) * (e.hopTimer > 0 ? 1.35 : 1);
      if (e.crawling) {
        e.bodyPivot.rotation.order = 'YXZ';
        e.bodyPivot.rotation.x = Math.PI / 2;
        e.bodyPivot.rotation.z = Math.sin(e.walkCycle * 0.8) * 0.025;
        const crawlPhase = e.walkCycle * 1.55;
        const crawlBob = moveActive ? Math.abs(Math.sin(crawlPhase * 2)) * 0.025 : 0;
        e.bodyPivot.position.y = 0.2 + crawlBob;

        // The shoulders alternately reach forward, plant, and pull the chest along.
        // Arm reach is animated on local Y; with the prone body rotation this becomes
        // forward movement while the small local-Z offset keeps hands above the floor.
        const leftPhase = crawlPhase;
        const rightPhase = crawlPhase + Math.PI;
        const leftReach = moveActive ? Math.max(0, Math.sin(leftPhase)) * 0.2 : 0.04;
        const rightReach = moveActive ? Math.max(0, Math.sin(rightPhase)) * 0.2 : 0.04;
        const leftPull = moveActive ? Math.max(0, -Math.sin(leftPhase)) : 0;
        const rightPull = moveActive ? Math.max(0, -Math.sin(rightPhase)) : 0;

        if (!e.leftArmDetached) {
          e.leftArm.position.set(-0.39, 1.06 + leftReach, 0.07);
          e.leftArm.rotation.set(-Math.PI / 2 + leftPull * 0.22, 0, Math.cos(leftPhase) * 0.11);
        }
        if (!e.rightArmDetached) {
          e.rightArm.position.set(0.39, 1.06 + rightReach, 0.07);
          e.rightArm.rotation.set(-Math.PI / 2 + rightPull * 0.22, 0, -Math.cos(rightPhase) * 0.11);
        }

        // Chest and head shift with the alternating arm pulls; the remaining leg drags.
        e.torsoGroup.rotation.x = moveActive ? Math.sin(crawlPhase) * 0.045 : 0;
        e.torsoGroup.rotation.z = moveActive ? Math.sin(crawlPhase * 0.5) * 0.04 : 0;
        e.headMesh.rotation.x = moveActive ? 0.035 + Math.sin(crawlPhase + 0.7) * 0.055 : 0.025;
        e.headMesh.rotation.z = moveActive ? Math.sin(crawlPhase * 0.5) * 0.035 : 0;

        if (!e.leftLegDetached) {
          e.leftLeg.rotation.x = 0.18 + (moveActive ? Math.sin(crawlPhase + Math.PI) * 0.15 : 0);
        }
        if (!e.rightLegDetached) {
          e.rightLeg.rotation.x = -0.18 + (moveActive ? Math.sin(crawlPhase) * 0.15 : 0);
        }

        // A wider, irregular smear and separated droplets follow the damaged body.
        e.bloodTrailTimer -= dt;
        if (e.bloodTrailTimer <= 0 && speedMag > 0.18) {
          const moveX = e.vx / speedMag;
          const moveZ = e.vz / speedMag;
          const trailWeight = e.leftLegDetached && e.rightLegDetached ? 1 : 0.72;
          this.particles.spawnBloodTrail(e.x, e.z, moveX, moveZ, trailWeight);
          e.bloodTrailTimer = 0.16 + Math.random() * 0.09;
        }
      } else {
        e.bodyPivot.rotation.x = 0;
        const oneLegHopping = (e.leftLegDetached !== e.rightLegDetached) && e.hopTimer > 0;
        const hop = oneLegHopping
          ? (moveActive ? Math.max(0, Math.sin(e.walkCycle * 2.8)) * 0.12 : 0.015)
          : 0;
        e.bodyPivot.rotation.z = moveActive
          ? Math.sin(e.walkCycle * 0.5) * 0.035 + hop * 0.18
          : Math.sin(e.walkCycle * 0.25) * 0.012;
        e.bodyPivot.position.y = 0.92 * e.def.heightScale + hop;
        const legSwing = moveActive ? Math.sin(e.walkCycle) * (oneLegHopping ? 0.34 : 0.58) : 0;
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
        const lunge = e.attackTimer > e.def.attackCooldown * 0.65 ? -0.55 : 0;
        const armSwing = moveActive ? Math.sin(e.walkCycle) * 0.26 : Math.sin(e.walkCycle * 0.5) * 0.045;
        if (!e.leftArmDetached) e.leftArm.rotation.set(lunge + armSwing, 0, 0.04);
        if (!e.rightArmDetached) e.rightArm.rotation.set(lunge - armSwing, 0, -0.04);
        e.headMesh.rotation.z = Math.sin(e.walkCycle * 0.45) * 0.045;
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
    for (const segment of this.ragdollSegments) {
      this.group.remove(segment.object);
    }
    this.ragdollSegments.length = 0;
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
