import React, { useRef, useState } from 'react';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import { HUDState } from '../core/GameState';
import { ShopCatalogItem } from '../economy/ShopManager';
import { ControllerBindings } from '../input/InputTypes';
import { PromptBadge } from './InputPrompts';
import { useMenuNavigation } from './useMenuNavigation';

interface ShopUIProps {
  hud: HUDState;
  items: ShopCatalogItem[];
  events: EventBus | null;
  bindings: ControllerBindings;
  disabled?: boolean;
  onPurchase: (itemId: string) => void;
  onStartNextWave: () => void;
}

type ShopFilter = 'all' | 'weapon' | 'ammo' | 'upgrade' | 'supply';

const FILTER_TABS: Array<[ShopFilter, string]> = [
  ['all', 'All Items'],
  ['weapon', 'Weapons'],
  ['ammo', 'Ammo'],
  ['upgrade', 'Upgrades'],
  ['supply', 'Health & Armor'],
];

export const ShopUI: React.FC<ShopUIProps> = ({
  hud,
  items,
  events,
  bindings,
  disabled = false,
  onPurchase,
  onStartNextWave,
}) => {
  const [filter, setFilter] = useState<ShopFilter>('all');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const cycleFilter = (dir: -1 | 1) => {
    setFilter((prev) => {
      const idx = FILTER_TABS.findIndex(([k]) => k === prev);
      const nextIdx = (idx + dir + FILTER_TABS.length) % FILTER_TABS.length;
      return FILTER_TABS[nextIdx][0];
    });
  };

  useMenuNavigation({
    events,
    active: true,
    disabled,
    inputMode: hud.inputMode,
    containerRef,
    onTabPrev: () => cycleFilter(-1),
    onTabNext: () => cycleFilter(1),
    resetKey: filter,
  });

  const filtered = filter === 'all' ? items : items.filter((i) => i.kind === filter);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-20 flex items-center justify-center bg-zinc-950/80 p-4 sm:p-8"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl border border-white/12 bg-zinc-900 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
              <span>Wave {hud.wave} Cleared</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">+${hud.lastWaveReward} Bonus</span>
            </div>
            <h2 className="mt-0.5 flex items-center gap-2 font-display text-2xl font-bold text-zinc-100">
              <ShoppingBag className="h-5 w-5 text-amber-400" />
              <span>Supply Depot</span>
            </h2>
          </div>

          <div className="flex items-center gap-5">
            <div className="text-right">
              <div className="text-xs text-zinc-400">Available Cash</div>
              <div className="font-mono-tabular text-2xl font-bold text-amber-400">
                ${hud.currency.toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              data-nav-item="true"
              onClick={onStartNextWave}
              className="flex h-11 items-center gap-2 rounded-lg bg-amber-500 px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Start Wave {hud.wave + 1}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-zinc-950 p-1">
            {hud.inputMode === 'controller' && (
              <PromptBadge inputMode="controller" xboxLabel="LB" className="mx-1" />
            )}
            {FILTER_TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-nav-item="true"
                onClick={() => setFilter(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === key
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
            {hud.inputMode === 'controller' && (
              <PromptBadge inputMode="controller" xboxLabel="RB" className="mx-1" />
            )}
          </div>

          <div className="hidden sm:flex items-center gap-4 text-xs text-zinc-300 font-mono-tabular">
            <span>HP: {hud.health}/{hud.maxHealth}</span>
            <span>·</span>
            <span>Armor: {hud.armor}/{hud.maxArmor}</span>
          </div>
        </div>

        {/* Items Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto p-6">
          {filtered.map((item, index) => {
            const itemDisabled = Boolean(item.disabledReason);
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-lg border border-white/10 bg-zinc-950/75 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-semibold text-zinc-100">{item.name}</h3>
                    <span className="font-mono-tabular text-sm font-bold text-amber-400 shrink-0">
                      ${item.price}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {item.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-xs text-zinc-500 capitalize">{item.kind}</span>
                  <button
                    type="button"
                    data-nav-item="true"
                    data-nav-default={!itemDisabled && index === 0 ? 'true' : undefined}
                    disabled={itemDisabled}
                    onClick={() => onPurchase(item.id)}
                    className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      itemDisabled
                        ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        : 'bg-zinc-100 text-zinc-950 hover:bg-amber-400 cursor-pointer'
                    }`}
                  >
                    <span>
                      {item.disabledReason ?? (item.kind === 'weapon' ? 'Buy Weapon' : 'Purchase')}
                    </span>
                    {!itemDisabled && hud.inputMode === 'controller' && (
                      <PromptBadge inputMode="controller" action="CONFIRM" bindings={bindings} />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Controller Navigation Hint */}
        {hud.inputMode === 'controller' && (
          <div className="flex items-center justify-between border-t border-white/10 px-6 py-2.5 text-xs text-zinc-400">
            <span>LS / D-Pad Select Item · LB / RB Switch Category · A Confirm Purchase</span>
            <span>Select Start Wave to deploy</span>
          </div>
        )}
      </div>
    </div>
  );
};
