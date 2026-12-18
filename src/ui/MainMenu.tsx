import React, { useRef } from 'react';
import { FlaskConical, Gamepad2, Play, Settings } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import { PersistentSaveData } from '../core/GameState';
import {
  ConnectedControllerInfo,
  ControllerBindings,
  InputDeviceMode,
} from '../input/InputTypes';
import { PromptBadge } from './InputPrompts';
import { useMenuNavigation } from './useMenuNavigation';

interface MainMenuProps {
  saveData: PersistentSaveData;
  events: EventBus | null;
  inputMode: InputDeviceMode;
  controllerInfo: ConnectedControllerInfo;
  bindings: ControllerBindings;
  disabled?: boolean;
  onPlay: () => void;
  onTestFacility: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  saveData,
  events,
  inputMode,
  controllerInfo,
  bindings,
  disabled = false,
  onPlay,
  onTestFacility,
  onOpenSettings,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useMenuNavigation({
    events,
    active: true,
    disabled,
    inputMode,
    containerRef,
  });

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed inset-0 z-20 flex items-center bg-gradient-to-r from-zinc-950/92 via-zinc-950/60 to-transparent p-8 sm:p-14"
    >
      <div className="pointer-events-auto max-w-xl">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-amber-400">
          <span>Normal Mode · Survival</span>
          <span aria-hidden="true">/</span>
          <span className="text-zinc-300">Sector 01 — Downtown Grid</span>
        </div>

        <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-zinc-50 text-balance">
          Boxhead: Apocalypse
        </h1>

        <p className="mt-4 max-w-md text-base leading-relaxed text-zinc-300">
          Hold the intersection against escalating waves of walkers, sprinters, armoured brutes, and volatile exploders. Earn cash every kill to unlock and upgrade your arsenal between waves.
        </p>

        {/* Primary Actions */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-nav-item="true"
            data-nav-default="true"
            onClick={onPlay}
            className="flex h-12 items-center gap-2.5 rounded-lg bg-amber-500 px-6 text-base font-semibold text-zinc-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>Play Survival</span>
            {inputMode === 'controller' && (
              <PromptBadge inputMode={inputMode} action="CONFIRM" bindings={bindings} />
            )}
          </button>

          <button
            type="button"
            data-nav-item="true"
            onClick={onTestFacility}
            className="flex h-12 items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-950/70 px-5 text-sm font-semibold text-emerald-200 transition-colors hover:border-emerald-300/70 hover:bg-emerald-900/80 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FlaskConical className="h-4 w-4" />
            <span>Zombie Test Facility</span>
          </button>

          <button
            type="button"
            data-nav-item="true"
            onClick={onOpenSettings}
            className="flex h-12 items-center gap-2 rounded-lg border border-white/15 bg-zinc-900/95 px-5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/30 hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </button>
        </div>

        {/* Controller Connection Readout & Hint */}
        <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <Gamepad2
              className={`h-4 w-4 ${
                controllerInfo.connected ? 'text-emerald-400' : 'text-zinc-500'
              }`}
            />
            <span>
              {controllerInfo.connected
                ? `${controllerInfo.name} (${controllerInfo.mapping})`
                : 'No controller detected — plug in or press any Xbox button'}
            </span>
          </span>
          {inputMode === 'controller' && (
            <span className="text-zinc-400">· LS / D-Pad Navigate · A Confirm</span>
          )}
        </div>

        {/* Career Progression Summary (Unboxed Tabular Readout) */}
        <div className="mt-8 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
            <div>
              <div className="text-xs text-zinc-400">Survivor Level</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-zinc-100">
                {saveData.playerLevel}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Highest Wave</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-amber-400">
                {saveData.highestWave}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Best Score</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-zinc-100">
                {saveData.highestScore.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Total Kills</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-zinc-100">
                {saveData.totalKills.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
