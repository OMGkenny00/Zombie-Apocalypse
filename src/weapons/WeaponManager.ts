import { AudioManager } from '../audio/AudioManager';
import { WeaponSlotHUD } from '../core/GameState';
import { WEAPON_DEFINITIONS, WeaponDefinition } from './WeaponDefinitions';

export interface WeaponRuntimeState {
  def: WeaponDefinition;
  owned: boolean;
  magAmmo: number;
  reserveAmmo: number;
  upgradeLevel: number;
}

export class WeaponManager {
  private states = new Map<string, WeaponRuntimeState>();
  private order: string[] = [];
  private activeId = 'pistol';
  private fireCooldown = 0;
  private reloadTimer = 0;
  private isReloading = false;
  private autoReload = true;

  constructor(private audio: AudioManager) {
    this.reset();
  }

  setAutoReload(enabled: boolean): void {
    this.autoReload = enabled;
  }

  reset(): void {
    this.states.clear();
    this.order = [];
    for (const def of WEAPON_DEFINITIONS) {
      const starter = def.id === 'pistol';
      this.states.set(def.id, {
        def,
        owned: starter,
        magAmmo: def.magazineSize,
        reserveAmmo: def.infiniteReserve ? 9999 : Math.round(def.reserveMax * 0.5),
        upgradeLevel: 0,
      });
      this.order.push(def.id);
    }
    this.activeId = 'pistol';
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.isReloading = false;
  }

  getActiveState(): WeaponRuntimeState {
    return this.states.get(this.activeId)!;
  }

  getAllStates(): WeaponRuntimeState[] {
    return this.order.map((id) => this.states.get(id)!);
  }

  getStateById(id: string): WeaponRuntimeState | undefined {
    return this.states.get(id);
  }

  switchTo(id: string): boolean {
    const target = this.states.get(id);
    if (!target || !target.owned || id === this.activeId) return false;
    this.activeId = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = Math.min(this.fireCooldown, 0.12);
    this.audio.playUIClick();
    return true;
  }

  cycleWeapon(direction: 1 | -1): boolean {
    const ownedIds = this.order.filter((id) => this.states.get(id)?.owned);
    if (ownedIds.length <= 1) return false;
    const idx = ownedIds.indexOf(this.activeId);
    const nextIdx = (idx + direction + ownedIds.length) % ownedIds.length;
    return this.switchTo(ownedIds[nextIdx]);
  }

  unlockWeapon(id: string): boolean {
    const st = this.states.get(id);
    if (!st || st.owned) return false;
    st.owned = true;
    st.magAmmo = st.def.magazineSize;
    st.reserveAmmo = st.def.infiniteReserve ? 9999 : Math.round(st.def.reserveMax * 0.65);
    this.activeId = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    return true;
  }

  addAmmo(id: string, amount: number): number {
    const st = this.states.get(id);
    if (!st || !st.owned || st.def.infiniteReserve) return 0;
    const before = st.reserveAmmo;
    st.reserveAmmo = Math.min(st.def.reserveMax, st.reserveAmmo + amount);
    return st.reserveAmmo - before;
  }

  upgradeWeapon(id: string): boolean {
    const st = this.states.get(id);
    if (!st || !st.owned || st.upgradeLevel >= 5) return false;
    st.upgradeLevel += 1;
    return true;
  }

  startReload(): boolean {
    const st = this.getActiveState();
    if (this.isReloading) return false;
    if (st.magAmmo >= st.def.magazineSize) return false;
    if (!st.def.infiniteReserve && st.reserveAmmo <= 0) return false;

    this.isReloading = true;
    this.reloadTimer = st.def.reloadTime;
    this.audio.playReload();
    return true;
  }

  canFire(): boolean {
    if (this.isReloading || this.fireCooldown > 0) return false;
    const st = this.getActiveState();
    if (st.magAmmo <= 0) {
      if (this.autoReload) {
        this.startReload();
      }
      return false;
    }
    return true;
  }

  consumeShot(): WeaponRuntimeState | null {
    const st = this.getActiveState();
    if (!this.canFire()) return null;

    st.magAmmo -= 1;
    this.fireCooldown = 1 / st.def.fireRate;
    this.audio.playWeaponFire(st.def.soundProfile);

    if (st.magAmmo <= 0 && this.autoReload) {
      this.startReload();
    }
    return st;
  }

  getEffectiveDamage(st: WeaponRuntimeState): number {
    return Math.round(st.def.damage * (1 + st.upgradeLevel * 0.16));
  }

  update(dt: number): void {
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const st = this.getActiveState();
        const needed = st.def.magazineSize - st.magAmmo;
        if (st.def.infiniteReserve) {
          st.magAmmo = st.def.magazineSize;
        } else {
          const transfer = Math.min(needed, st.reserveAmmo);
          st.magAmmo += transfer;
          st.reserveAmmo -= transfer;
        }
        this.isReloading = false;
        this.reloadTimer = 0;
      }
    }
  }

  getReloadState(): { isReloading: boolean; progress: number } {
    const st = this.getActiveState();
    if (!this.isReloading) return { isReloading: false, progress: 0 };
    const progress = 1 - Math.max(0, this.reloadTimer / st.def.reloadTime);
    return { isReloading: true, progress };
  }

  getHUDWeapons(): WeaponSlotHUD[] {
    return this.order.map((id) => {
      const st = this.states.get(id)!;
      return {
        id: st.def.id,
        name: st.def.name,
        owned: st.owned,
        magAmmo: st.magAmmo,
        magazineSize: st.def.magazineSize,
        reserveAmmo: st.reserveAmmo,
        infiniteReserve: st.def.infiniteReserve,
        color: st.def.color,
        upgradeLevel: st.upgradeLevel,
      };
    });
  }
}
