import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { CameraController } from '../camera/CameraController';
import { ShopCatalogItem, ShopManager } from '../economy/ShopManager';
import { ParticleManager } from '../effects/ParticleManager';
import { EnemyManager } from '../enemies/EnemyManager';
import { NormalMode } from '../gameModes/NormalMode';
import { InputManager } from '../input/InputManager';
import { ProceduralMapProvider } from '../maps/MapProvider';
import { PlayerController } from '../player/PlayerController';
import { CollisionSystem } from '../utils/CollisionSystem';
import { SaveSystem } from '../utils/SaveSystem';
import { ProjectileManager } from '../weapons/ProjectileManager';
import { WeaponManager } from '../weapons/WeaponManager';
import { WorldManager } from '../world/WorldManager';
import { EventBus } from './EventBus';
import { GamePhase, GameSettings, HUDState, RadarMarker } from './GameState';
import { SceneManager } from './SceneManager';

const _raycaster = new THREE.Raycaster();
const _mouseNdc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
const _aimHit = new THREE.Vector3();
const _muzzlePos = new THREE.Vector3();
const _aimDir = new THREE.Vector2();
const _projVec = new THREE.Vector3();

export class Game {
  readonly events = new EventBus();
  readonly saveSystem = new SaveSystem();
  readonly audio: AudioManager;
  readonly input: InputManager;
  readonly sceneManager: SceneManager;
  readonly cameraController: CameraController;
  readonly collision = new CollisionSystem();
  readonly world: WorldManager;
  readonly particles: ParticleManager;
  readonly player: PlayerController;
  readonly weapons: WeaponManager;
  readonly projectiles: ProjectileManager;
  readonly enemies: EnemyManager;
  readonly normalMode: NormalMode;
  readonly shop: ShopManager;

  private phase: GamePhase = 'menu';
  private settings: GameSettings;
  private mapProvider = new ProceduralMapProvider();

  private score = 0;
  private kills = 0;
  private lastWaveReward = 0;
  private waveBannerText: string | null = null;
  private waveBannerTimer = 0;

  private aimWorldX = 0;
  private aimWorldZ = 4;
  private showObjectivesMap = false;
  private scavengedCratesThisWave = new Set<string>();
  private nearbyCrateId: string | null = null;
  private uiModalOpen = false;

  // Loop management (including Software WebGL pacing)
  private clock = new THREE.Clock();
  private rafId = 0;
  private timeoutId = 0;
  private disposed = false;
  private hudEmitTimer = 0;

  constructor(private container: HTMLElement) {
    this.settings = this.saveSystem.getSettings();
    this.audio = new AudioManager(this.settings);
    this.input = new InputManager(this.events, this.settings.controller);
    this.sceneManager = new SceneManager(container, this.settings);
    this.input.attachCanvas(this.sceneManager.renderer.domElement);

    this.cameraController = new CameraController(this.sceneManager.camera, this.settings);
    this.world = new WorldManager(this.sceneManager.scene, this.collision);
    this.particles = new ParticleManager(this.sceneManager.scene);
    this.player = new PlayerController(
      this.sceneManager.scene,
      this.collision,
      this.particles,
      this.audio,
      this.events,
    );
    this.weapons = new WeaponManager(this.audio);
    this.weapons.setAutoReload(this.settings.autoReload);
    this.projectiles = new ProjectileManager(
      this.sceneManager.scene,
      this.collision,
      this.particles,
      this.audio,
      this.events,
    );
    this.enemies = new EnemyManager(
      this.sceneManager.scene,
      this.collision,
      this.particles,
      this.audio,
      this.events,
    );
    this.normalMode = new NormalMode(this.enemies, this.collision, this.audio, this.events);
    this.shop = new ShopManager(this.weapons, this.player, this.audio, this.events);

    this.events.on('enemy:killed', (payload) => {
      this.kills += 1;
      this.score += payload.score;
      this.shop.addCurrency(payload.currency);
      this.saveSystem.recordXp(payload.xp);
    });

    this.events.on('input:device', () => this.emitHUD());
    this.events.on('input:controller', () => this.emitHUD());
  }

  async init(): Promise<void> {
    const blueprint = await this.mapProvider.generateBlueprint(
      { name: 'Sector 01 — Downtown Grid', latitude: 51.5074, longitude: -0.1278, radiusMeters: 120 },
      4207,
    );
    this.world.buildFromBlueprint(blueprint);
    this.normalMode.setSpawnZones(blueprint.zombieSpawnZones);
    this.setupMenuDiorama();
    this.sceneManager.precompile();
    this.emitHUD();
    this.startLoop();
  }

  setUIModalOpen(open: boolean): void {
    this.uiModalOpen = open;
    this.syncInputMenuMode();
  }

  private syncInputMenuMode(): void {
    this.input.setMenuActive(this.phase !== 'playing' || this.uiModalOpen);
  }

  private setupMenuDiorama(): void {
    this.phase = 'menu';
    this.showObjectivesMap = false;
    this.syncInputMenuMode();
    this.player.setMenuPreviewVisibility(false);
    this.enemies.clear();
    this.projectiles.clear();
    this.particles.clear();

    const spots: Array<[string, number, number]> = [
      ['walker', -3, -6],
      ['walker', 4, -10],
      ['runner', -8, 4],
      ['brute', 6, 8],
      ['exploder', -4, 14],
      ['walker', 12, -3],
    ];
    for (const [id, x, z] of spots) {
      this.enemies.spawnEnemy(id, x, z);
    }
  }

  startNewGame(): void {
    this.audio.playUIClick();
    this.audio.startAmbientMusic();

    const bp = this.world.getBlueprint();
    const spawn = bp?.playerSpawn ?? { x: 0, z: 0 };

    this.enemies.clear();
    this.projectiles.clear();
    this.particles.clear();
    this.weapons.reset();
    this.shop.reset();
    this.normalMode.reset();
    this.scavengedCratesThisWave.clear();
    this.nearbyCrateId = null;
    this.showObjectivesMap = false;

    this.score = 0;
    this.kills = 0;
    this.lastWaveReward = 0;
    this.aimWorldX = spawn.x;
    this.aimWorldZ = spawn.z + 5;
    this.player.reset(spawn.x, spawn.z);
    this.player.setWeaponVisual('pistol', '#38bdf8');
    this.cameraController.setTarget(spawn.x, spawn.z, true);

    this.phase = 'playing';
    this.syncInputMenuMode();
    const cfg = this.normalMode.startNextWave();
    this.showWaveBanner(cfg.label, 2.4);
    this.emitHUD();
  }

  startNextWaveFromShop(): void {
    if (this.phase !== 'shop') return;
    this.audio.playUIClick();
    this.enemies.clearCorpses();
    this.particles.clearBloodSplats();
    this.scavengedCratesThisWave.clear();
    this.phase = 'playing';
    this.syncInputMenuMode();
    const cfg = this.normalMode.startNextWave();
    this.showWaveBanner(cfg.label, 2.4);
    this.emitHUD();
  }

  pauseGame(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.input.clearHeldState();
      this.syncInputMenuMode();
      this.emitHUD();
    }
  }

  resumeGame(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.syncInputMenuMode();
      this.clock.getDelta();
      this.emitHUD();
    }
  }

  returnToMainMenu(): void {
    this.audio.stopAmbientMusic();
    this.input.clearHeldState();
    this.setupMenuDiorama();
    this.emitHUD();
  }

  switchWeapon(weaponId: string): void {
    if (this.phase !== 'playing' && this.phase !== 'shop') return;
    if (this.weapons.switchTo(weaponId)) {
      const st = this.weapons.getActiveState();
      this.player.setWeaponVisual(st.def.id, st.def.color);
      this.emitHUD();
    }
  }

  purchaseShopItem(itemId: string): boolean {
    const ok = this.shop.purchase(itemId);
    if (ok) this.emitHUD();
    return ok;
  }

  getShopCatalog(): ShopCatalogItem[] {
    return this.shop.getCatalog();
  }

  getSettings(): GameSettings {
    return {
      ...this.settings,
      controller: {
        ...this.settings.controller,
        bindings: { ...this.settings.controller.bindings },
      },
    };
  }

  updateSettings(partial: Partial<GameSettings>): GameSettings {
    this.settings = this.saveSystem.updateSettings(partial);
    this.audio.updateSettings(this.settings);
    this.input.updateSettings(this.settings.controller);
    this.sceneManager.applySettings(this.settings);
    this.cameraController.applySettings(this.settings);
    this.weapons.setAutoReload(this.settings.autoReload);
    this.events.emit('settings:changed', this.settings);
    this.emitHUD();
    return this.getSettings();
  }

  getHUDState(): HUDState {
    const active = this.weapons.getActiveState();
    const reload = this.weapons.getReloadState();
    const save = this.saveSystem.getData();

    const radarMarkers: RadarMarker[] = [];
    if (this.showObjectivesMap) {
      const activeEnemies = this.enemies.getActiveEnemies();
      for (let i = 0; i < activeEnemies.length; i++) {
        const e = activeEnemies[i];
        if (!e.alive) continue;
        radarMarkers.push({ x: e.x, z: e.z, kind: e.def.id });
      }
    }

    return {
      phase: this.phase,
      health: Math.ceil(this.player.health),
      maxHealth: this.player.maxHealth,
      armor: Math.ceil(this.player.armor),
      maxArmor: this.player.maxArmor,
      currency: this.shop.currency,
      score: this.score,
      kills: this.kills,
      wave: this.normalMode.currentWave,
      waveLabel: this.normalMode.waveLabel,
      enemiesRemaining: this.normalMode.getEnemiesRemaining(),
      enemiesTotalInWave: this.normalMode.getTotalEnemiesInWave(),
      activeWeaponId: active.def.id,
      activeWeaponName: active.def.name,
      magAmmo: active.magAmmo,
      magazineSize: active.def.magazineSize,
      reserveAmmo: active.reserveAmmo,
      infiniteReserve: active.def.infiniteReserve,
      isReloading: reload.isReloading,
      reloadProgress: reload.progress,
      dashCooldownRatio: this.player.getDashCooldownRatio(),
      meleeCooldownRatio: this.player.getMeleeCooldownRatio(),
      isSprinting: this.player.isSprinting,
      weapons: this.weapons.getHUDWeapons(),
      waveBannerText: this.waveBannerText,
      lastWaveReward: this.lastWaveReward,
      playerLevel: save.playerLevel,
      playerXp: save.playerXp,
      xpToNextLevel: this.saveSystem.getXpForNextLevel(save.playerLevel),
      inputMode: this.input.getDeviceMode(),
      controllerInfo: this.input.getControllerInfo(),
      showObjectivesMap: this.showObjectivesMap,
      playerPos: { x: this.player.x, z: this.player.z },
      radarMarkers,
      worldHalfSize: this.collision.getWorldHalfSize(),
      interactionHint: this.nearbyCrateId ? 'Scavenge Supply Crate (+$35 & Ammo)' : null,
    };
  }

  projectWorldToScreen(wx: number, wy: number, wz: number): { x: number; y: number } | null {
    _projVec.set(wx, wy, wz).project(this.sceneManager.camera);
    if (_projVec.z > 1) return null;
    const rect = this.sceneManager.renderer.domElement.getBoundingClientRect();
    return {
      x: ((_projVec.x + 1) * 0.5) * rect.width,
      y: ((-_projVec.y + 1) * 0.5) * rect.height,
    };
  }

  private showWaveBanner(text: string, duration = 2.4): void {
    this.waveBannerText = text;
    this.waveBannerTimer = duration;
  }

  private emitHUD(): void {
    this.events.emit('hud:update', this.getHUDState());
  }

  private updateAimFromPointer(): void {
    const canvas = this.sceneManager.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ptr = this.input.getPointerClient();
    _mouseNdc.x = ((ptr.x - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((ptr.y - rect.top) / rect.height) * 2 + 1;

    _raycaster.setFromCamera(_mouseNdc, this.sceneManager.camera);
    if (_raycaster.ray.intersectPlane(_groundPlane, _aimHit)) {
      this.aimWorldX = _aimHit.x;
      this.aimWorldZ = _aimHit.z;
    }
  }

  private updateAimFromController(
    stickX: number,
    stickY: number,
    camYaw: number,
    aimFocusHeld: boolean,
  ): void {
    const forwardX = -Math.sin(camYaw);
    const forwardZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    let worldDirX = rightX * stickX + forwardX * stickY;
    let worldDirZ = rightZ * stickX + forwardZ * stickY;
    const len = Math.hypot(worldDirX, worldDirZ);
    if (len < 0.01) return;

    worldDirX /= len;
    worldDirZ /= len;

    // Optional soft controller aim assistance toward closest zombie inside aim cone
    const assistStrength = this.settings.controller.aimAssistStrength;
    if (assistStrength > 0.02) {
      const activeWeapon = this.weapons.getActiveState();
      const maxRange = Math.min(28, activeWeapon.def.range);
      const maxConeAngle = aimFocusHeld ? 0.36 : 0.25; // ~14-20 deg soft cone
      let bestTargetDirX = worldDirX;
      let bestTargetDirZ = worldDirZ;
      let bestScore = Infinity;

      const enemies = this.enemies.getActiveEnemies();
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive) continue;
        const dx = e.x - this.player.x;
        const dz = e.z - this.player.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.5 || dist > maxRange) continue;

        const nx = dx / dist;
        const nz = dz / dist;
        const dot = Math.max(-1, Math.min(1, nx * worldDirX + nz * worldDirZ));
        const angle = Math.acos(dot);
        if (angle <= maxConeAngle) {
          const score = angle * 2.2 + dist * 0.015;
          if (score < bestScore) {
            bestScore = score;
            bestTargetDirX = nx;
            bestTargetDirZ = nz;
          }
        }
      }

      if (bestScore < Infinity) {
        const blend = assistStrength * (aimFocusHeld ? 0.62 : 0.44);
        worldDirX = THREE.MathUtils.lerp(worldDirX, bestTargetDirX, blend);
        worldDirZ = THREE.MathUtils.lerp(worldDirZ, bestTargetDirZ, blend);
        const norm = Math.hypot(worldDirX, worldDirZ) || 1;
        worldDirX /= norm;
        worldDirZ /= norm;
      }
    }

    const reticleDistance = aimFocusHeld ? 9.5 : 7.5;
    this.aimWorldX = this.player.x + worldDirX * reticleDistance;
    this.aimWorldZ = this.player.z + worldDirZ * reticleDistance;
  }

  private performMeleeBash(): void {
    const res = this.player.tryMelee();
    if (!res.triggered) return;

    this.input.vibrate(0.42, 0.62, 110);
    const enemies = this.enemies.getActiveEnemies();
    let hitAny = false;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const dx = e.x - this.player.x;
      const dz = e.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.65) continue;

      const nx = dist > 0.01 ? dx / dist : res.dirX;
      const nz = dist > 0.01 ? dz / dist : res.dirZ;
      const dot = nx * res.dirX + nz * res.dirZ;
      if (dot > 0.2 || dist < 1.2) {
        hitAny = true;
        this.enemies.damageEnemy(
          e,
          40,
          false,
          nx,
          nz,
          12,
          (aoeDmg) => {
            const pDist = Math.hypot(this.player.x - e.x, this.player.z - e.z);
            if (pDist <= e.def.explosionRadius) {
              const falloff = 1 - pDist / (e.def.explosionRadius * 1.15);
              this.handlePlayerDamaged(Math.max(8, Math.round(aoeDmg * falloff)));
            }
          },
          (shake) => this.cameraController.addShake(shake, this.settings.screenShake),
        );
        this.events.emit('damage:number', {
          worldX: e.x,
          worldY: e.def.heightScale * 1.9,
          worldZ: e.z,
          amount: 40,
          isCrit: false,
        });
      }
    }

    if (hitAny) {
      this.audio.playZombieHit(false);
      this.cameraController.addShake(0.16, this.settings.screenShake);
    }
  }

  private checkNearbyInteractable(): void {
    const bp = this.world.getBlueprint();
    if (!bp) {
      this.nearbyCrateId = null;
      return;
    }

    let closestId: string | null = null;
    let closestDist = 2.6;
    for (let i = 0; i < bp.props.length; i++) {
      const prop = bp.props[i];
      if (prop.type !== 'crate' || this.scavengedCratesThisWave.has(prop.id)) continue;
      const d = Math.hypot(prop.x - this.player.x, prop.z - this.player.z);
      if (d < closestDist) {
        closestDist = d;
        closestId = prop.id;
      }
    }
    this.nearbyCrateId = closestId;
  }

  private tryInteract(): void {
    if (!this.nearbyCrateId) return;
    this.scavengedCratesThisWave.add(this.nearbyCrateId);
    this.nearbyCrateId = null;

    this.shop.addCurrency(35);
    const active = this.weapons.getActiveState();
    if (!active.def.infiniteReserve) {
      this.weapons.addAmmo(active.def.id, Math.max(8, Math.round(active.def.ammoPackAmount * 0.4)));
    }
    this.audio.playShopPurchase();
    this.input.vibrate(0.25, 0.3, 80);
    this.emitHUD();
  }

  private tryFireWeapon(fireHeld: boolean, fireJustPressed: boolean): void {
    const st = this.weapons.getActiveState();
    if (!fireHeld && !fireJustPressed) return;
    if (!st.def.automatic && !fireJustPressed) return;

    if (!this.weapons.canFire()) {
      if (st.magAmmo <= 0 && !this.weapons.getReloadState().isReloading && fireJustPressed) {
        this.audio.playEmptyClick();
      }
      return;
    }

    const fired = this.weapons.consumeShot();
    if (!fired) return;

    const def = fired.def;
    const dmg = this.weapons.getEffectiveDamage(fired);

    this.player.getMuzzleWorldPosition(_muzzlePos);
    this.player.getAimDirection(_aimDir);
    this.player.triggerRecoil(def.category === 'shotgun' || def.category === 'sniper' ? 0.22 : 0.11);

    this.particles.spawnMuzzleFlash(
      _muzzlePos.x,
      _muzzlePos.y,
      _muzzlePos.z,
      _aimDir.x,
      _aimDir.y,
      def.muzzleColor,
    );

    if (def.category === 'shotgun') {
      this.cameraController.addShake(0.24, this.settings.screenShake);
      this.input.vibrate(0.45, 0.72, 120);
    } else if (def.category === 'sniper') {
      this.cameraController.addShake(0.16, this.settings.screenShake);
      this.input.vibrate(0.35, 0.65, 110);
    } else if (def.category === 'rifle') {
      this.cameraController.addShake(0.11, this.settings.screenShake);
      this.input.vibrate(0.24, 0.34, 65);
    } else if (def.category === 'smg') {
      this.input.vibrate(0.16, 0.18, 45);
    } else {
      this.input.vibrate(0.18, 0.22, 55);
    }

    const baseAngle = Math.atan2(_aimDir.x, _aimDir.y);
    for (let p = 0; p < def.pellets; p++) {
      const spreadOffset = (Math.random() - 0.5) * def.spread * 2;
      const angle = baseAngle + spreadOffset;
      this.projectiles.spawn({
        x: _muzzlePos.x,
        y: 1.08,
        z: _muzzlePos.z,
        dirX: Math.sin(angle),
        dirZ: Math.cos(angle),
        speed: def.projectileSpeed,
        damage: dmg,
        critChance: def.critChance,
        critMultiplier: def.critMultiplier,
        knockback: def.knockback,
        pierce: def.pierce,
        range: def.range,
        color: def.color,
      });
    }
  }

  private stepSimulation(dt: number): void {
    this.input.poll(dt);

    if (this.phase === 'menu') {
      this.cameraController.updateMenuDiorama(dt);
      this.enemies.updateMenuAmbient(dt);
      this.world.updateBuildingOcclusion(this.sceneManager.camera.position, 0, 0, false, dt);
      this.input.endFrame();
      return;
    }

    if (this.phase === 'paused') {
      if (!this.uiModalOpen && this.input.wasActionPressed('PAUSE')) {
        this.resumeGame();
      }
      this.input.endFrame();
      return;
    }

    if (this.phase === 'gameover') {
      this.input.endFrame();
      return;
    }

    if (this.phase === 'shop') {
      this.enemies.updateCorpses(dt);
      this.particles.update(dt);
      this.cameraController.update(dt);
      this.input.endFrame();
      return;
    }

    // Active Gameplay ('playing')
    if (this.input.wasActionPressed('PAUSE')) {
      this.pauseGame();
      this.input.endFrame();
      return;
    }

    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) {
        this.waveBannerText = null;
      }
    }

    const snap = this.input.getGameplaySnapshot();
    const camYaw = this.cameraController.getYaw();
    const forwardX = -Math.sin(camYaw);
    const forwardZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    const moveX = rightX * snap.moveX + forwardX * snap.moveY;
    const moveZ = rightZ * snap.moveX + forwardZ * snap.moveY;

    // Camera controls (keyboard, mouse wheel/drag, controller sticks/D-Pad)
    const wheelZoom = this.input.consumeWheelZoom();
    if (Math.abs(wheelZoom) > 0.001) {
      this.cameraController.zoomBy(wheelZoom);
    }
    if (Math.abs(snap.cameraZoomInput) > 0.01) {
      this.cameraController.zoomBy(snap.cameraZoomInput * dt * 14);
    }
    const mouseRot = this.input.consumeMouseRotateDelta();
    if (Math.abs(mouseRot) > 0.0001) {
      this.cameraController.rotateBy(mouseRot);
    }
    if (Math.abs(snap.cameraRotateInput) > 0.01) {
      this.cameraController.rotateBy(snap.cameraRotateInput * dt * 2.3);
    }
    if (this.input.wasActionPressed('CAMERA_RECENTER')) {
      this.cameraController.recenter(this.settings.cameraDistance);
    }

    // Aiming (controller stick vs mouse ground raycast)
    if (snap.deviceMode === 'controller') {
      if (snap.aimStickActive) {
        this.updateAimFromController(snap.aimStickX, snap.aimStickY, camYaw, snap.aimFocusHeld);
      } else {
        // Keep reticle ahead of current facing direction around player
        const yaw = this.player.getAimYaw();
        this.aimWorldX = this.player.x + Math.sin(yaw) * 7.0;
        this.aimWorldZ = this.player.z + Math.cos(yaw) * 7.0;
      }
    } else {
      this.updateAimFromPointer();
    }

    // Action triggers
    if (this.input.wasActionPressed('DASH')) {
      if (this.player.tryDash(moveX, moveZ)) {
        this.input.vibrate(0.28, 0.38, 75);
      }
    }
    if (this.input.wasActionPressed('MELEE')) {
      this.performMeleeBash();
    }
    if (this.input.wasActionPressed('INTERACT')) {
      this.tryInteract();
    }
    if (this.input.wasActionPressed('RELOAD')) {
      this.weapons.startReload();
    }
    if (this.input.wasActionPressed('PREV_WEAPON')) {
      if (this.weapons.cycleWeapon(-1)) {
        const st = this.weapons.getActiveState();
        this.player.setWeaponVisual(st.def.id, st.def.color);
        this.emitHUD();
      }
    }
    if (this.input.wasActionPressed('NEXT_WEAPON') || this.input.wasActionPressed('SWITCH_WEAPON')) {
      if (this.weapons.cycleWeapon(1)) {
        const st = this.weapons.getActiveState();
        this.player.setWeaponVisual(st.def.id, st.def.color);
        this.emitHUD();
      }
    }
    const digitWeapon = this.input.wasDigitPressed();
    if (digitWeapon) {
      this.switchWeapon(digitWeapon);
    }
    if (this.input.wasActionPressed('TOGGLE_OBJECTIVES')) {
      this.showObjectivesMap = !this.showObjectivesMap;
      this.audio.playUIClick();
      this.emitHUD();
    }

    this.player.update(dt, moveX, moveZ, this.aimWorldX, this.aimWorldZ, snap.sprintHeld);
    this.weapons.update(dt);
    this.checkNearbyInteractable();

    this.tryFireWeapon(snap.fireHeld, snap.fireJustPressed);

    // Update projectiles against enemies and walls
    this.projectiles.update(
      dt,
      this.enemies.getActiveEnemies(),
      (enemy, damage, isCrit, dirX, dirZ, knockback) => {
        this.enemies.damageEnemy(
          enemy,
          damage,
          isCrit,
          dirX,
          dirZ,
          knockback,
          (aoeDmg) => {
            this.input.vibrate(0.8, 1.0, 260);
            const dist = Math.hypot(this.player.x - enemy.x, this.player.z - enemy.z);
            if (dist <= enemy.def.explosionRadius) {
              const falloff = 1 - dist / (enemy.def.explosionRadius * 1.15);
              this.handlePlayerDamaged(Math.max(8, Math.round(aoeDmg * falloff)));
            }
          },
          (shake) => this.cameraController.addShake(shake, this.settings.screenShake),
        );
      },
      this.settings.bloodEffects,
    );

    // Update zombies AI & combat
    this.enemies.update(
      dt,
      this.player.x,
      this.player.z,
      this.player.radius,
      (dmg) => this.handlePlayerDamaged(dmg),
      (ex, ez, radius, dmg) => {
        this.input.vibrate(0.8, 1.0, 260);
        const dist = Math.hypot(this.player.x - ex, this.player.z - ez);
        if (dist <= radius) {
          const falloff = 1 - dist / (radius * 1.15);
          this.handlePlayerDamaged(Math.max(10, Math.round(dmg * falloff)));
        }
      },
      (shake) => this.cameraController.addShake(shake, this.settings.screenShake),
    );

    // Wave progression & shop transition
    this.normalMode.update(dt, this.player.x, this.player.z, (reward) => {
      this.lastWaveReward = reward;
      this.shop.addCurrency(reward);
      this.saveSystem.recordWaveCleared();
      this.showObjectivesMap = false;
      this.phase = 'shop';
      this.input.clearHeldState();
      this.syncInputMenuMode();
      this.emitHUD();
    });

    this.particles.update(dt);
    this.cameraController.setTarget(this.player.x, this.player.z);
    this.cameraController.update(dt);
    this.sceneManager.updateLightTarget(this.player.x, this.player.z);
    this.world.updateBuildingOcclusion(
      this.sceneManager.camera.position,
      this.player.x,
      this.player.z,
      this.settings.buildingFade,
      dt,
    );

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHUD();
    }

    this.input.endFrame();
  }

  private handlePlayerDamaged(amount: number): void {
    const taken = this.player.takeDamage(amount);
    if (taken > 0) {
      this.cameraController.addShake(0.32, this.settings.screenShake);
      this.input.vibrate(0.55, 0.85, 180);
    }
    if (!this.player.alive && this.phase === 'playing') {
      this.phase = 'gameover';
      this.showObjectivesMap = false;
      this.input.clearHeldState();
      this.syncInputMenuMode();
      this.saveSystem.recordRunEnd(this.normalMode.currentWave, this.score, this.kills);
      this.events.emit('player:died', {
        wave: this.normalMode.currentWave,
        score: this.score,
        kills: this.kills,
      });
      this.emitHUD();
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      this.stepSimulation(dt);
      this.sceneManager.render();

      if (this.sceneManager.isSoftwareGl) {
        this.scheduleAfterDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };

    if (this.sceneManager.isSoftwareGl) {
      this.scheduleAfterDraw(tick);
    } else {
      this.rafId = requestAnimationFrame(tick);
    }
  }

  private scheduleAfterDraw(cb: () => void): void {
    const gl = this.sceneManager.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timeoutId);
    this.input.dispose();
    this.events.clear();
    this.audio.dispose();
    this.sceneManager.dispose();
  }
}
