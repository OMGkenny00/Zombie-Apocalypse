import {
  ConnectedControllerInfo,
  InputDeviceMode,
  MenuNavEvent,
} from '../input/InputTypes';
import { TestFacilityHUDState } from './GameState';

export type EventCallback<T = unknown> = (payload: T) => void;

export interface GameEvents {
  'hud:update': unknown;
  'wave:started': { wave: number; label: string; totalEnemies: number };
  'wave:completed': { wave: number; reward: number };
  'enemy:killed': { id: string; isHeadshot: boolean; currency: number; xp: number; score: number };
  'enemy:spawned': { id: string; uid: number; x: number; z: number };
  'enemy:damaged': { id: string; uid: number; damage: number; health: number; maxHealth: number; isCrit: boolean; x: number; z: number; crawling: boolean; knockback: number };
  'enemy:dismembered': { id: string; uid: number; part: string; x: number; z: number; crawling: boolean };
  'enemy:crawling': { id: string; uid: number; x: number; z: number; remainingLeg: boolean };
  'enemy:ragdoll_started': { id: string; uid: number; x: number; z: number; crawling: boolean; segmentCount: number; impulseX: number; impulseZ: number };
  'enemy:ragdoll_sample': { id: string; uid: number; x: number; z: number; torsoY: number; torsoRotationX: number; torsoRotationZ: number; maxSegmentSpeed: number; segmentCount: number };
  'enemy:ragdoll_settled': { id: string; uid: number; x: number; z: number; elapsedSeconds: number };
  'test:room_changed': { roomId: string; roomLabel: string; enemyId: string };
  'test:specimen_spawned': { roomId: string; roomLabel: string; enemyId: string; uid: number; spawnCount: number };
  'test:weapon_fired': { weaponId: string; weaponName: string; ammo: number; x: number; z: number };
  'test:state': TestFacilityHUDState | null;
  'player:damaged': { amount: number; health: number; armor: number };
  'player:died': { wave: number; score: number; kills: number };
  'damage:number': { worldX: number; worldY: number; worldZ: number; amount: number; isCrit: boolean; isPlayerHit?: boolean };
  'shop:purchased': { itemId: string; cost: number };
  'settings:changed': unknown;
  'input:device': InputDeviceMode;
  'input:controller': ConnectedControllerInfo;
  'input:menuNav': MenuNavEvent;
  'input:rawButton': number;
}

export class EventBus {
  private listeners = new Map<string, Set<EventCallback<unknown>>>();

  on<K extends keyof GameEvents>(event: K, cb: EventCallback<GameEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const wrapped = cb as EventCallback<unknown>;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const cb of set) {
      cb(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
