import React, { useRef } from 'react';
import { Home, Play, RotateCcw, Settings } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import { ControllerBindings, InputDeviceMode } from '../input/InputTypes';
import { PromptBadge } from './InputPrompts';
import { useMenuNavigation } from './useMenuNavigation';

interface PauseMenuProps {
  events: EventBus | null;
  inputMode: InputDeviceMode;
  bindings: ControllerBindings;
  disabled?: boolean;
  onResume: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  events,
  inputMode,
  bindings,
  disabled = false,
  onResume,
  onOpenSettings,
  onRestart,
  onMainMenu,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useMenuNavigation({
    events,
    active: true,
    disabled,
    inputMode,
    containerRef,
    onCancel: onResume,
  });

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/80 p-4"
    >
      <div className="w-full max-w-sm rounded-xl border border-white/12 bg-zinc-900 p-6 shadow-2xl">
        <h2 className="font-display text-2xl font-bold text-zinc-100">Game Paused</h2>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
          <span>Simulation halted. Press</span>
          <PromptBadge
            inputMode={inputMode}
            action="CANCEL"
            bindings={bindings}
            keyboardLabel="Esc"
          />
          <span>to resume.</span>
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            data-nav-item="true"
            data-nav-default="true"
            onClick={onResume}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Resume</span>
            {inputMode === 'controller' && (
              <PromptBadge inputMode="controller" action="CONFIRM" bindings={bindings} />
            )}
          </button>

          <button
            type="button"
            data-nav-item="true"
            onClick={onOpenSettings}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/10 bg-zinc-950 px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-zinc-800 cursor-pointer"
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            data-nav-item="true"
            onClick={onRestart}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/10 bg-zinc-950 px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-zinc-800 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Restart Run</span>
          </button>

          <button
            type="button"
            data-nav-item="true"
            onClick={onMainMenu}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/10 bg-zinc-950 px-4 text-sm font-medium text-red-300 transition-colors hover:border-red-400/40 hover:bg-zinc-800 cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>Return to Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
