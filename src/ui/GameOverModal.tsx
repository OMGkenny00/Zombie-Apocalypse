import React, { useRef } from 'react';
import { Home, RotateCcw } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import { HUDState } from '../core/GameState';
import { ControllerBindings } from '../input/InputTypes';
import { PromptBadge } from './InputPrompts';
import { useMenuNavigation } from './useMenuNavigation';

interface GameOverModalProps {
  hud: HUDState;
  events: EventBus | null;
  bindings: ControllerBindings;
  onRetry: () => void;
  onMainMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  hud,
  events,
  bindings,
  onRetry,
  onMainMenu,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useMenuNavigation({
    events,
    active: true,
    inputMode: hud.inputMode,
    containerRef,
    onCancel: onMainMenu,
  });

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/85 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-red-500/30 bg-zinc-900 p-7 text-center shadow-2xl">
        <div className="text-xs font-medium text-red-400">Survivor Overrun</div>
        <h2 className="mt-1 font-display text-3xl font-bold text-zinc-100">Game Over</h2>

        <div className="mt-6 grid grid-cols-3 gap-4 border-y border-white/10 py-4">
          <div>
            <div className="text-xs text-zinc-400">Wave Reached</div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-amber-400">
              {hud.wave}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-400">Kills</div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-zinc-100">
              {hud.kills}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-400">Final Score</div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-zinc-100">
              {hud.score.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            data-nav-item="true"
            data-nav-default="true"
            onClick={onRetry}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
            {hud.inputMode === 'controller' && (
              <PromptBadge inputMode="controller" action="CONFIRM" bindings={bindings} />
            )}
          </button>

          <button
            type="button"
            data-nav-item="true"
            onClick={onMainMenu}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-white/10 bg-zinc-950 px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>Main Menu</span>
            {hud.inputMode === 'controller' && (
              <PromptBadge inputMode="controller" action="CANCEL" bindings={bindings} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
