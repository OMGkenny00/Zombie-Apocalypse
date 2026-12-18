import React, { useMemo, useRef, useState } from 'react';
import { Download, DoorOpen, FlaskConical, Plus } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import type { TestEnemyCategory, TestFacilityHUDState } from '../core/GameState';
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

type RosterFilter = 'all' | TestEnemyCategory;

const FILTERS: Array<{ id: RosterFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'basic', label: 'Basic' },
  { id: 'special', label: 'Special' },
  { id: 'heavy', label: 'Heavy' },
  { id: 'environmental', label: 'Environment' },
  { id: 'boss', label: 'Bosses' },
];

const CATEGORY_LABELS: Record<TestEnemyCategory, string> = {
  basic: 'Basic',
  special: 'Special',
  heavy: 'Heavy',
  environmental: 'Environment',
  boss: 'Boss',
};

export const TestFacilityPanel: React.FC<TestFacilityPanelProps> = ({
  state, events, inputMode, onSelectRoom, onSpawn, onDownload, onExit,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [filter, setFilter] = useState<RosterFilter>('all');
  useMenuNavigation({ events, active: true, inputMode, containerRef });

  const visibleRooms = useMemo(
    () => state.rooms
      .map((room, index) => ({ room, index }))
      .filter(({ room }) => filter === 'all' || room.category === filter),
    [state.rooms, filter],
  );

  return (
    <div ref={containerRef} className="pointer-events-auto fixed left-4 top-20 z-20 flex max-h-[calc(100vh-6rem)] w-[min(410px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-emerald-400/25 bg-zinc-950/95 p-4 shadow-2xl backdrop-blur">
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-emerald-300">Developer Test Environment</div>
          <h2 className="mt-1 font-display text-xl font-bold text-zinc-100">Zombie Test Facility</h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">{state.rooms.length} specimens · individual combat and ragdoll bays</p>
        </div>
        <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2 text-emerald-300">
          <FlaskConical className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-3 shrink-0 rounded-lg border border-white/10 bg-zinc-900/80 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Selected specimen</div>
          <span className="rounded bg-violet-400/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-violet-200">
            {state.rooms.find((room) => room.id === state.activeRoomId)?.category ?? 'basic'}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="font-semibold text-zinc-100">{state.activeEnemyName}</span>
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
        <div className="mt-1 text-[10px] text-zinc-400">
          {state.rooms.find((room) => room.id === state.activeRoomId)?.spawnCount ?? 0} specimens spawned in this bay
        </div>
        <div className="mt-2 border-t border-white/10 pt-2">
          <div className="text-[9px] font-bold uppercase tracking-wider text-amber-300">Design target · not yet implemented AI</div>
          <p className="mt-1 max-h-16 overflow-y-auto text-[11px] leading-relaxed text-zinc-300">{state.activeBehaviorSummary || 'No behaviour notes provided.'}</p>
        </div>
      </div>

      <div className="mt-3 shrink-0">
        <div className="mb-2 flex items-center justify-between">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Roster bays</div>
          <div className="text-[10px] text-zinc-500">{visibleRooms.length} shown / {state.rooms.length}</div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" data-nav-item="true" onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                filter === item.id
                  ? 'border-emerald-300/60 bg-emerald-300/15 text-emerald-200'
                  : 'border-white/10 bg-zinc-900 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
              }`}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto rounded-lg border border-white/10 bg-black/20 p-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          {visibleRooms.map(({ room, index }) => (
            <button key={room.id} type="button" data-nav-item="true"
              data-nav-default={room.id === state.activeRoomId ? 'true' : undefined}
              aria-pressed={room.id === state.activeRoomId}
              onClick={() => onSelectRoom(index)}
              className={`min-w-0 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                room.id === state.activeRoomId
                  ? 'border-emerald-400/70 bg-emerald-400/10'
                  : 'border-white/10 bg-zinc-900 hover:border-white/25'
              }`}>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">BAY {String(index + 1).padStart(2, '0')}</span>
                <span className="truncate text-[8px] uppercase tracking-wide text-zinc-500">{CATEGORY_LABELS[room.category]}</span>
              </div>
              <div className="mt-0.5 truncate text-xs font-semibold text-zinc-100">{room.label}</div>
              <div className="mt-1 truncate text-[9px] text-zinc-400">{room.specimenState} · {room.spawnCount} spawned</div>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 grid shrink-0 grid-cols-2 gap-2">
        <button type="button" data-nav-item="true" data-nav-default="true" onClick={onSpawn}
          className="flex items-center justify-center gap-2 rounded-lg bg-emerald-400 px-3 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-emerald-300 cursor-pointer">
          <Plus className="h-4 w-4" /><span>Spawn another</span>
        </button>
        <button type="button" data-nav-item="true" onClick={onDownload}
          className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-3 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/30 cursor-pointer">
          <Download className="h-4 w-4" /><span>Download log</span>
        </button>
      </div>

      <div className="mt-2 flex shrink-0 items-center justify-between text-[10px] text-zinc-500">
        <span>Session {Math.floor(state.elapsedSeconds / 60)}m {Math.floor(state.elapsedSeconds % 60)}s</span>
        <span>{state.logEventCount.toLocaleString()} recorded events</span>
      </div>

      <button type="button" data-nav-item="true" onClick={onExit}
        className="mt-2 flex w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2.5 text-sm font-semibold text-red-200 transition-colors hover:border-red-300/60 hover:bg-red-900/60 cursor-pointer">
        <DoorOpen className="h-4 w-4" /><span>Exit &amp; download session log</span>
      </button>
      <p className="mt-2 shrink-0 text-[9px] leading-relaxed text-zinc-500">
        WASD / left stick to move · select a bay to teleport and focus its specimen. Shared ragdoll baseline applies to all current models.
      </p>
    </div>
  );
};
