import { AudioManager } from '../audio/AudioManager';
import { EventBus } from '../core/EventBus';
import { PlayerController } from '../player/PlayerController';
import { WEAPON_DEFINITIONS } from '../weapons/WeaponDefinitions';
import { WeaponManager } from '../weapons/WeaponManager';

export interface ShopCatalogItem {
  id: string;
  kind: 'weapon' | 'ammo' | 'supply' | 'upgrade';
  name: string;
  description: string;
  price: number;
  weaponId?: string;
  owned?: boolean;
  disabledReason?: string;
  badgeText?: string;
}

export class ShopManager {
  currency = 150;

  constructor(
    private weapons: WeaponManager,
    private player: PlayerController,
    private audio: AudioManager,
    private events: EventBus,
  ) {}

  reset(): void {
    this.currency = 150;
  }

  addCurrency(amount: number): void {
    this.currency += amount;
  }

  getUpgradeCost(weaponId: string): number {
    const st = this.weapons.getStateById(weaponId);
    const level = st?.upgradeLevel ?? 0;
    return 200 + level * 175;
  }

  getCatalog(): ShopCatalogItem[] {
    const items: ShopCatalogItem[] = [];

    // 1. Weapons & Ammo
    for (const def of WEAPON_DEFINITIONS) {
      const st = this.weapons.getStateById(def.id);
      if (!st) continue;

      if (!st.owned) {
        items.push({
          id: `buy-weapon-${def.id}`,
          kind: 'weapon',
          weaponId: def.id,
          name: def.name,
          description: def.description,
          price: def.price,
          owned: false,
          disabledReason: this.currency < def.price ? 'Insufficient Funds' : undefined,
        });
      } else {
        if (!def.infiniteReserve) {
          const full = st.reserveAmmo >= def.reserveMax;
          items.push({
            id: `buy-ammo-${def.id}`,
            kind: 'ammo',
            weaponId: def.id,
            name: `${def.name} Ammo (+${def.ammoPackAmount})`,
            description: `Reserve: ${st.reserveAmmo} / ${def.reserveMax}`,
            price: def.ammoPrice,
            owned: true,
            disabledReason: full
              ? 'Ammo Full'
              : this.currency < def.ammoPrice
                ? 'Insufficient Funds'
                : undefined,
          });
        }

        const upgCost = this.getUpgradeCost(def.id);
        const maxed = st.upgradeLevel >= 5;
        items.push({
          id: `upgrade-${def.id}`,
          kind: 'upgrade',
          weaponId: def.id,
          name: `Upgrade ${def.name} (Mk ${st.upgradeLevel + 1})`,
          description: maxed
            ? 'Maximum firepower tier reached (+80% Damage).'
            : `Increases weapon damage by +16% (Current: Mk ${st.upgradeLevel}).`,
          price: upgCost,
          owned: true,
          disabledReason: maxed
            ? 'Max Tier'
            : this.currency < upgCost
              ? 'Insufficient Funds'
              : undefined,
        });
      }
    }

    // 2. Medical & Armor Supplies
    const hpFull = this.player.health >= this.player.maxHealth;
    items.push({
      id: 'buy-medkit',
      kind: 'supply',
      name: 'Field Medkit (+50 HP)',
      description: `Restores 50 Health (${Math.round(this.player.health)}/${this.player.maxHealth}).`,
      price: 90,
      disabledReason: hpFull ? 'Health Full' : this.currency < 90 ? 'Insufficient Funds' : undefined,
    });

    const armorFull = this.player.armor >= this.player.maxArmor;
    items.push({
      id: 'buy-armor',
      kind: 'supply',
      name: 'Tactical Kevlar Vest (+50 Armor)',
      description: `Absorbs 65% of incoming zombie damage (${Math.round(this.player.armor)}/${this.player.maxArmor}).`,
      price: 120,
      disabledReason: armorFull ? 'Armor Full' : this.currency < 120 ? 'Insufficient Funds' : undefined,
    });

    return items;
  }

  purchase(itemId: string): boolean {
    const item = this.getCatalog().find((i) => i.id === itemId);
    if (!item || item.disabledReason || this.currency < item.price) return false;

    if (item.kind === 'weapon' && item.weaponId) {
      if (!this.weapons.unlockWeapon(item.weaponId)) return false;
      const st = this.weapons.getActiveState();
      this.player.setWeaponVisual(st.def.id, st.def.color);
    } else if (item.kind === 'ammo' && item.weaponId) {
      const st = this.weapons.getStateById(item.weaponId);
      if (!st) return false;
      const added = this.weapons.addAmmo(item.weaponId, st.def.ammoPackAmount);
      if (added <= 0) return false;
    } else if (item.kind === 'upgrade' && item.weaponId) {
      if (!this.weapons.upgradeWeapon(item.weaponId)) return false;
    } else if (itemId === 'buy-medkit') {
      if (this.player.heal(50) <= 0) return false;
    } else if (itemId === 'buy-armor') {
      if (this.player.addArmor(50) <= 0) return false;
    } else {
      return false;
    }

    this.currency -= item.price;
    this.audio.playShopPurchase();
    this.events.emit('shop:purchased', { itemId, cost: item.price });
    return true;
  }
}
