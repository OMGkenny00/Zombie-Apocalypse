import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { EventBus } from '../core/EventBus';
import { ParticleManager } from '../effects/ParticleManager';
import { CollisionSystem } from '../utils/CollisionSystem';

export class PlayerController {
  readonly group = new THREE.Group();
  x = 0;
  z = 0;
  readonly radius = 0.45;

  health = 100;
  maxHealth = 100;
  armor = 25;
  maxArmor = 100;
  alive = true;

  private vx = 0;
  private vz = 0;
  private moveSpeed = 7.4;
  private aimYaw = 0;

  // Dash mechanics
  private dashCooldown = 1.4;
  private dashCooldownTimer = 0;
  private dashDuration = 0.16;
  private dashTimer = 0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private dashSpeed = 21;
  private invulnTimer = 0;

  // Melee & Sprint mechanics
  private meleeCooldown = 0.75;
  private meleeCooldownTimer = 0;
  private meleeAnimTimer = 0;
  isSprinting = false;

  // Procedural blocky Boxhead parts for animation
  private bodyPivot = new THREE.Group();
  private leftLeg = new THREE.Mesh();
  private rightLeg = new THREE.Mesh();
  private rightArm = new THREE.Group();
  private leftArm = new THREE.Group();
  private headGroup = new THREE.Group();
  private weaponMeshGroup = new THREE.Group();
  private muzzlePoint = new THREE.Object3D();
  private aimReticle: THREE.Mesh;
  private walkCycle = 0;
  private recoilOffset = 0;
  private hurtFlashTimer = 0;
  private vestMat: THREE.MeshStandardMaterial;

  constructor(
    private scene: THREE.Scene,
    private collision: CollisionSystem,
    private particles: ParticleManager,
    private audio: AudioManager,
    private events: EventBus,
  ) {
    this.group.name = 'Player';
    this.vestMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.72,
      metalness: 0.15,
    });

    this.buildCharacterModel();
    this.scene.add(this.group);

    // Subtle ground aim reticle
    const reticleGeo = new THREE.RingGeometry(0.28, 0.42, 20);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.aimReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.aimReticle.position.y = 0.08;
    this.scene.add(this.aimReticle);
  }

  private buildCharacterModel(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f3cfb2', roughness: 0.65, metalness: 0.04 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.88, metalness: 0.05 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.75, metalness: 0.2 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.2,
      metalness: 0.85,
      emissive: '#38bdf8',
      emissiveIntensity: 0.45,
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6, metalness: 0.1 });

    // Contact shadow disc
    const shadowGeo = new THREE.CircleGeometry(0.54, 18);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.03;
    this.group.add(contactShadow);

    this.group.add(this.bodyPivot);

    // Legs (pivoted at hip y = 0.68)
    const legGeo = new THREE.BoxGeometry(0.24, 0.56, 0.26);
    const bootGeo = new THREE.BoxGeometry(0.26, 0.16, 0.32);

    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.16, 0.4, 0);
    this.leftLeg.castShadow = true;
    const lBoot = new THREE.Mesh(bootGeo, bootMat);
    lBoot.position.set(0, -0.24, 0.03);
    this.leftLeg.add(lBoot);
    this.bodyPivot.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.16, 0.4, 0);
    this.rightLeg.castShadow = true;
    const rBoot = new THREE.Mesh(bootGeo, bootMat);
    rBoot.position.set(0, -0.24, 0.03);
    this.rightLeg.add(rBoot);
    this.bodyPivot.add(this.rightLeg);

    // Torso & Tactical Vest
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.64, 0.38), this.vestMat);
    torso.position.y = 0.96;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyPivot.add(torso);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 0.44), bootMat);
    chestPlate.position.set(0, 1.0, 0.02);
    this.bodyPivot.add(chestPlate);

    // Iconic Boxhead cubic head with tactical headband & visor
    this.headGroup.position.set(0, 1.54, 0);
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.52, 0.54), skinMat);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    const headband = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.13, 0.58), bandMat);
    headband.position.y = 0.13;
    this.headGroup.add(headband);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.08), visorMat);
    visor.position.set(0, 0.02, 0.27);
    this.headGroup.add(visor);
    this.bodyPivot.add(this.headGroup);

    // Arms + Weapon Mount
    const armGeo = new THREE.BoxGeometry(0.2, 0.2, 0.52);
    this.leftArm.position.set(-0.4, 1.06, 0.16);
    const lArmMesh = new THREE.Mesh(armGeo, skinMat);
    lArmMesh.position.z = 0.14;
    lArmMesh.castShadow = true;
    this.leftArm.add(lArmMesh);
    this.bodyPivot.add(this.leftArm);

    this.rightArm.position.set(0.38, 1.06, 0.14);
    const rArmMesh = new THREE.Mesh(armGeo, skinMat);
    rArmMesh.position.z = 0.16;
    rArmMesh.castShadow = true;
    this.rightArm.add(rArmMesh);

    this.weaponMeshGroup.position.set(-0.08, 0.02, 0.42);
    this.rightArm.add(this.weaponMeshGroup);
    this.weaponMeshGroup.add(this.muzzlePoint);
    this.bodyPivot.add(this.rightArm);

    this.setWeaponVisual('pistol', '#38bdf8');
  }

  setWeaponVisual(weaponId: string, accentColor: string): void {
    // Clear old weapon geometry (keep muzzlePoint)
    for (let i = this.weaponMeshGroup.children.length - 1; i >= 0; i--) {
      const ch = this.weaponMeshGroup.children[i];
      if (ch !== this.muzzlePoint) {
        this.weaponMeshGroup.remove(ch);
      }
    }

    const gunMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.35, metalness: 0.8 });
    const gripMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85, metalness: 0.1 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.3,
      metalness: 0.5,
      emissive: accentColor,
      emissiveIntensity: 0.25,
    });

    if (weaponId === 'pistol') {
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.36), gunMat);
      slide.position.set(0, 0.04, 0.14);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.1), gripMat);
      grip.position.set(0, -0.06, 0.02);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.14), accentMat);
      rail.position.set(0, 0.04, 0.2);
      this.weaponMeshGroup.add(slide, grip, rail);
      this.muzzlePoint.position.set(0, 0.05, 0.36);
    } else if (weaponId === 'smg') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.48), gunMat);
      body.position.set(0, 0.04, 0.2);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.09), accentMat);
      mag.position.set(0, -0.1, 0.25);
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.18), gunMat);
      barrel.position.set(0, 0.05, 0.5);
      this.weaponMeshGroup.add(body, mag, barrel);
      this.muzzlePoint.position.set(0, 0.05, 0.62);
    } else if (weaponId === 'shotgun') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.72), gunMat);
      body.position.set(0, 0.04, 0.28);
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.26), accentMat);
      pump.position.set(0, -0.01, 0.46);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.26), gripMat);
      stock.position.set(0, 0.01, -0.14);
      this.weaponMeshGroup.add(body, pump, stock);
      this.muzzlePoint.position.set(0, 0.05, 0.68);
    } else if (weaponId === 'rifle') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.68), gunMat);
      body.position.set(0, 0.04, 0.28);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.26, 0.12), accentMat);
      mag.position.set(0, -0.12, 0.34);
      mag.rotation.x = 0.22;
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.28), gunMat);
      barrel.position.set(0, 0.06, 0.7);
      this.weaponMeshGroup.add(body, mag, barrel);
      this.muzzlePoint.position.set(0, 0.06, 0.86);
    } else {
      // sniper
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.85), gunMat);
      body.position.set(0, 0.04, 0.34);
      const scope = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.34), accentMat);
      scope.position.set(0, 0.16, 0.28);
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.42), gunMat);
      barrel.position.set(0, 0.05, 0.9);
      this.weaponMeshGroup.add(body, scope, barrel);
      this.muzzlePoint.position.set(0, 0.05, 1.12);
    }
  }

  reset(spawnX: number, spawnZ: number): void {
    this.x = spawnX;
    this.z = spawnZ;
    this.vx = 0;
    this.vz = 0;
    this.health = this.maxHealth;
    this.armor = 25;
    this.alive = true;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.meleeCooldownTimer = 0;
    this.meleeAnimTimer = 0;
    this.isSprinting = false;
    this.invulnTimer = 0;
    this.hurtFlashTimer = 0;
    this.group.position.set(this.x, 0, this.z);
    this.group.visible = true;
    this.aimReticle.visible = true;
  }

  setMenuPreviewVisibility(visible: boolean): void {
    this.group.visible = visible;
    this.aimReticle.visible = visible;
  }

  triggerRecoil(amount = 0.14): void {
    this.recoilOffset = Math.min(0.24, this.recoilOffset + amount);
  }

  getMuzzleWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    return this.muzzlePoint.getWorldPosition(out);
  }

  getAimDirection(out: THREE.Vector2): THREE.Vector2 {
    return out.set(Math.sin(this.aimYaw), Math.cos(this.aimYaw));
  }

  getAimYaw(): number {
    return this.aimYaw;
  }

  getDashCooldownRatio(): number {
    if (this.dashCooldownTimer <= 0) return 1;
    return 1 - Math.min(1, this.dashCooldownTimer / this.dashCooldown);
  }

  getMeleeCooldownRatio(): number {
    if (this.meleeCooldownTimer <= 0) return 1;
    return 1 - Math.min(1, this.meleeCooldownTimer / this.meleeCooldown);
  }

  tryMelee(): { triggered: boolean; dirX: number; dirZ: number } {
    if (!this.alive || this.meleeCooldownTimer > 0) {
      return { triggered: false, dirX: 0, dirZ: 1 };
    }
    this.meleeCooldownTimer = this.meleeCooldown;
    this.meleeAnimTimer = 0.22;
    this.audio.playDash();
    return {
      triggered: true,
      dirX: Math.sin(this.aimYaw),
      dirZ: Math.cos(this.aimYaw),
    };
  }

  tryDash(moveInputX: number, moveInputZ: number): boolean {
    if (!this.alive || this.dashTimer > 0 || this.dashCooldownTimer > 0) return false;
    let dx = moveInputX;
    let dz = moveInputZ;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) {
      dx = Math.sin(this.aimYaw);
      dz = Math.cos(this.aimYaw);
    } else {
      dx /= len;
      dz /= len;
    }

    this.dashDirX = dx;
    this.dashDirZ = dz;
    this.dashTimer = this.dashDuration;
    this.dashCooldownTimer = this.dashCooldown;
    this.invulnTimer = this.dashDuration + 0.08;
    this.particles.spawnDashDust(this.x, this.z);
    this.audio.playDash();
    return true;
  }

  takeDamage(amount: number): number {
    if (!this.alive || this.invulnTimer > 0) return 0;

    let remaining = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, Math.round(amount * 0.65));
      this.armor -= absorbed;
      remaining -= absorbed;
    }
    this.health = Math.max(0, this.health - remaining);
    this.invulnTimer = 0.22;
    this.hurtFlashTimer = 0.16;

    this.audio.playPlayerHurt();
    this.events.emit('player:damaged', {
      amount,
      health: this.health,
      armor: this.armor,
    });
    this.events.emit('damage:number', {
      worldX: this.x,
      worldY: 2.2,
      worldZ: this.z,
      amount: remaining,
      isCrit: false,
      isPlayerHit: true,
    });

    if (this.health <= 0) {
      this.alive = false;
    }
    return remaining;
  }

  heal(amount: number): number {
    const before = this.health;
    this.health = Math.min(this.maxHealth, this.health + amount);
    return this.health - before;
  }

  addArmor(amount: number): number {
    const before = this.armor;
    this.armor = Math.min(this.maxArmor, this.armor + amount);
    return this.armor - before;
  }

  update(
    dt: number,
    inputX: number,
    inputZ: number,
    aimWorldX: number,
    aimWorldZ: number,
    sprintHeld = false,
  ): void {
    if (!this.alive) return;

    if (this.dashCooldownTimer > 0) {
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
    }
    if (this.meleeCooldownTimer > 0) {
      this.meleeCooldownTimer = Math.max(0, this.meleeCooldownTimer - dt);
    }
    if (this.meleeAnimTimer > 0) {
      this.meleeAnimTimer = Math.max(0, this.meleeAnimTimer - dt);
    }
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }
    if (this.hurtFlashTimer > 0) {
      this.hurtFlashTimer -= dt;
      this.vestMat.emissive.set('#ef4444');
      this.vestMat.emissiveIntensity = 0.9;
    } else {
      this.vestMat.emissive.set('#000000');
      this.vestMat.emissiveIntensity = 0;
    }

    // Movement or Dash velocity (preserving analogue stick magnitude up to 1.0)
    const inputMag = Math.min(1, Math.hypot(inputX, inputZ));
    this.isSprinting = sprintHeld && inputMag > 0.35 && this.dashTimer <= 0;
    const speedLimit = this.moveSpeed * (this.isSprinting ? 1.22 : 1.0);

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vx = this.dashDirX * this.dashSpeed;
      this.vz = this.dashDirZ * this.dashSpeed;
    } else {
      const dirX = inputMag > 0.01 ? inputX / Math.hypot(inputX, inputZ) : 0;
      const dirZ = inputMag > 0.01 ? inputZ / Math.hypot(inputX, inputZ) : 0;
      const targetVx = dirX * speedLimit * inputMag;
      const targetVz = dirZ * speedLimit * inputMag;
      const accelLambda = inputMag > 0.01 ? 18 : 22;
      this.vx = THREE.MathUtils.damp(this.vx, targetVx, accelLambda, dt);
      this.vz = THREE.MathUtils.damp(this.vz, targetVz, accelLambda, dt);
    }

    const nextX = this.x + this.vx * dt;
    const nextZ = this.z + this.vz * dt;
    const resolved = this.collision.resolveCircleMovement(nextX, nextZ, this.radius);
    this.x = resolved.x;
    this.z = resolved.z;

    // Smooth Aiming rotation (prevents snap jitter on controller stick release)
    const dxAim = aimWorldX - this.x;
    const dzAim = aimWorldZ - this.z;
    if (dxAim * dxAim + dzAim * dzAim > 0.02) {
      const targetYaw = Math.atan2(dxAim, dzAim);
      let diff = targetYaw - this.aimYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.aimYaw += diff * Math.min(1, dt * 24);
    }

    this.group.position.set(this.x, 0, this.z);
    this.bodyPivot.rotation.y = this.aimYaw;
    this.aimReticle.position.set(aimWorldX, 0.08, aimWorldZ);

    // Procedural walk animation + melee bash + recoil spring
    const speedMag = Math.hypot(this.vx, this.vz);
    if (speedMag > 0.35) {
      this.walkCycle += dt * speedMag * 2.1;
      const swing = Math.sin(this.walkCycle) * 0.55;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.bodyPivot.position.y = Math.abs(Math.cos(this.walkCycle)) * 0.06;
    } else {
      this.leftLeg.rotation.x = THREE.MathUtils.damp(this.leftLeg.rotation.x, 0, 14, dt);
      this.rightLeg.rotation.x = THREE.MathUtils.damp(this.rightLeg.rotation.x, 0, 14, dt);
      this.bodyPivot.position.y = THREE.MathUtils.damp(this.bodyPivot.position.y, 0, 14, dt);
    }

    if (this.meleeAnimTimer > 0) {
      const swingPhase = 1 - this.meleeAnimTimer / 0.22;
      this.leftArm.rotation.y = Math.sin(swingPhase * Math.PI) * 1.1;
      this.leftArm.position.z = 0.16 + Math.sin(swingPhase * Math.PI) * 0.32;
    } else {
      this.leftArm.rotation.y = THREE.MathUtils.damp(this.leftArm.rotation.y, 0, 16, dt);
      this.leftArm.position.z = THREE.MathUtils.damp(this.leftArm.position.z, 0.16, 16, dt);
    }

    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 20, dt);
    this.rightArm.position.z = 0.14 - this.recoilOffset;
  }
}
