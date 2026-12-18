import React, { useRef } from 'react';
import { Download, DoorOpen, FlaskConical, Plus } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import { TestFacilityHUDState } from '../core/GameState';
import { InputDeviceMode } from '../input/InputTypes';
import { useMenuNavigation } from './useMenuNavigation';

interface TestFacilityPanelProps {
  state: TestFacilityHUDState;
  events: EventBus | null;
  inputMode: InputDeviceMode;
  onSelectRoom: (index: number) => void;
  onSpawn: () => void;
  onDownload: () => void;
  onExit: () => void;
}

export const TestFacilityPanel: React.FC<TestFacilityPanelProps> = ({
  state, events, inputMode, onSelectRoom, onSpawn, onDownload, onExit,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useMenuNavigation({ events, active: true, inputMode, containerRef });

  return (
    <div ref={containerRef} className="pointer-events-auto fixed left-4 top-24 z-20 w-[min(370px,calc(100vw-2rem))] rounded-xl border border-emerald-400/25 bg-zinc-950/95 p-4 shadow-2xl backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-emerald-300">Developer Test Environment</div>
          <h2 className="mt-1 font-display text-xl font-bold text-zinc-100">Zombie Test Facility</h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">Each chamber keeps a specimen available for combat and animation testing.</p>
        </div>
        <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2 text-emerald-300">
          <FlaskConical className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-white/10 bg-zinc-900/80 p-3">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Active chamber</div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="font-semibold text-zinc-100">{state.activeRoomLabel}</span>
          <span className={`rounded px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${
            state.activeSpecimenState === 'alive'
              ? 'bg-emerald-400/15 text-emerald-300'
              : state.activeSpecimenState === 'dead'
                ? 'bg-red-400/15 text-red-300'
                : 'bg-zinc-700 text-zinc-300'
          }`}>
            {state.activeSpecimenState}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
          <span>{state.activeEnemyName}</span>
          <span>{state.rooms.find((room) => room.id === state.activeRoomId)?.spawnCount ?? 0} spawned</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {state.rooms.map((room, index) => (
          <button key={room.id} type="button" data-nav-item="true"
            data-nav-default={room.id === state.activeRoomId ? 'true' : undefined}
            aria-pressed={room.id === state.activeRoomId}
            onClick={() => onSelectRoom(index)}
            className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
              room.id === state.activeRoomId
                ? 'border-emerald-400/70 bg-emerald-400/10'
                : 'border-white/10 bg-zinc-900 hover:border-white/25'
            }`}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">ROOM {String(index + 1).padStart(2, '0')}</div>
            <div className="mt-0.5 text-sm font-semibold text-zinc-100">{room.label.replace(' Bay', '')}</div>
            <div className="mt-1 text-[10px] text-zinc-400">{room.specimenState} · {room.spawnCount} spawned</div>
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" data-nav-item="true" data-nav-default="true" onClick={onSpawn}
          className="flex items-center justify-center gap-2 rounded-lg bg-emerald-400 px-3 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-emerald-300 cursor-pointer">
          <Plus className="h-4 w-4" /><span>Spawn another</span>
        </button>
        <button type="button" data-nav-item="true" onClick={onDownload}
          className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-3 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/30 cursor-pointer">
          <Download className="h-4 w-4" /><span>Download log</span>
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between text-[10px] text-zinc-500">
        <span>Session {Math.floor(state.elapsedSeconds / 60)}m {Math.floor(state.elapsedSeconds % 60)}s</span>
        <span>{state.logEventCount.toLocaleString()} recorded events</span>
      </div>

      <button type="button" data-nav-item="true" onClick={onExit}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2.5 text-sm font-semibold text-red-200 transition-colors hover:border-red-300/60 hover:bg-red-900/60 cursor-pointer">
        <DoorOpen className="h-4 w-4" /><span>Exit &amp; download session log</span>
      </button>

      <p className="mt-2 text-[10px] leading-relaxed text-zinc-500">
        WASD / left stick to move · aim and fire normally. Select a chamber to focus its specimen. Other specimens remain in place until selected.
      </p>
    </div>
  );
};
