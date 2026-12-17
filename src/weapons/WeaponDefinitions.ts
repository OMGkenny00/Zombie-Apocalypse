import weaponsRaw from '../data/weapons.json';

export interface WeaponDefinition {
  id: string;
  name: string;
  category: 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper';
  description: string;
  damage: number;
  fireRate: number;
  reloadTime: number;
  magazineSize: number;
  reserveMax: number;
  infiniteReserve: boolean;
  projectileSpeed: number;
  spread: number;
  pellets: number;
  pierce: number;
  range: number;
  critChance: number;
  critMultiplier: number;
  knockback: number;
  automatic: boolean;
  price: number;
  ammoPrice: number;
  ammoPackAmount: number;
  color: string;
  muzzleColor: string;
  barrelLength: number;
  soundProfile: string;
}

export const WEAPON_DEFINITIONS: WeaponDefinition[] = weaponsRaw as WeaponDefinition[];

export function getWeaponDefinition(id: string): WeaponDefinition {
  return WEAPON_DEFINITIONS.find((w) => w.id === id) ?? WEAPON_DEFINITIONS[0];
}
