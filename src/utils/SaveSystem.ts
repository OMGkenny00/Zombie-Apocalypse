import {
  DEFAULT_SAVE_DATA,
  DEFAULT_SETTINGS,
  GameSettings,
  PersistentSaveData,
} from '../core/GameState';
import { DEFAULT_CONTROLLER_SETTINGS } from '../input/InputTypes';

const STORAGE_KEY = 'boxhead_apocalypse_save_v1';

export class SaveSystem {
  private data: PersistentSaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): PersistentSaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
      const parsed = JSON.parse(raw) as Partial<PersistentSaveData>;
      if (!parsed || typeof parsed !== 'object') {
        return structuredClone(DEFAULT_SAVE_DATA);
      }
      const parsedSettings = parsed.settings;
      const parsedController = parsedSettings?.controller;
      return {
        ...DEFAULT_SAVE_DATA,
        ...parsed,
        saveVersion: 1,
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsedSettings ?? {}),
          controller: {
            ...DEFAULT_CONTROLLER_SETTINGS,
            ...(parsedController ?? {}),
            bindings: {
              ...DEFAULT_CONTROLLER_SETTINGS.bindings,
              ...(parsedController?.bindings ?? {}),
            },
          },
        },
      };
    } catch {
      return structuredClone(DEFAULT_SAVE_DATA);
    }
  }

  save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Storage quota or restricted iframe storage — ignore safely
    }
  }

  getData(): PersistentSaveData {
    return this.data;
  }

  getSettings(): GameSettings {
    return this.data.settings;
  }

  updateSettings(partial: Partial<GameSettings>): GameSettings {
    const nextController = partial.controller
      ? {
          ...this.data.settings.controller,
          ...partial.controller,
          bindings: {
            ...this.data.settings.controller.bindings,
            ...(partial.controller.bindings ?? {}),
          },
        }
      : this.data.settings.controller;

    this.data.settings = {
      ...this.data.settings,
      ...partial,
      controller: nextController,
    };
    this.save();
    return this.data.settings;
  }

  getXpForNextLevel(level: number): number {
    return Math.round(100 * Math.pow(1.28, level - 1));
  }

  recordXp(amount: number): { level: number; xp: number; leveledUp: boolean } {
    let leveledUp = false;
    this.data.playerXp += amount;
    let needed = this.getXpForNextLevel(this.data.playerLevel);
    while (this.data.playerXp >= needed) {
      this.data.playerXp -= needed;
      this.data.playerLevel += 1;
      leveledUp = true;
      needed = this.getXpForNextLevel(this.data.playerLevel);
    }
    this.save();
    return { level: this.data.playerLevel, xp: this.data.playerXp, leveledUp };
  }

  recordRunEnd(wave: number, score: number, kills: number): void {
    this.data.gamesPlayed += 1;
    this.data.totalKills += kills;
    if (wave > this.data.highestWave) this.data.highestWave = wave;
    if (score > this.data.highestScore) this.data.highestScore = score;
    this.save();
  }

  recordWaveCleared(): void {
    this.data.totalWavesCleared += 1;
    this.save();
  }
}
