import React from 'react';
import { Crosshair, Gamepad2, Pause } from 'lucide-react';
import { DamageNumberEvent, HUDState } from '../core/GameState';
import { ControllerBindings } from '../input/InputTypes';
import { PromptBadge, getActionBindingLabel } from './InputPrompts';

interface HUDProps {
  hud: HUDState;
  bindings: ControllerBindings;
  damageNumbers: DamageNumberEvent[];
  onSwitchWeapon: (weaponId: string) => void;
  onPause: () => void;
  onReload: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  hud,
  bindings,
  damageNumbers,
  onSwitchWeapon,
  onPause,
  onReload,
}) => {
  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100));
  const isController = hud.inputMode === 'controller';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* Floating World-Space Damage Numbers */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {damageNumbers.map((dn) => (
          <div
            key={dn.id}
            style={{ transform: `translate3d(${dn.x}px, ${dn.y}px, 0) translate(-50%, -100%)` }}
            className={`absolute top-0 left-0 font-mono-tabular font-bold tracking-tight transition-opacity duration-200 ${
              dn.isPlayerHit
                ? 'text-base text-red-400'
                : dn.isCrit
                  ? 'text-lg text-amber-300'
                  : 'text-sm text-zinc-100'
            }`}
          >
            {dn.isPlayerHit ? `-${dn.amount}` : dn.amount}
          </div>
        ))}
      </div>

      {/* Top Row: Vitals (Left), Wave Readout (Center), Pause & Input Status (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Vitals & Cash */}
        <div className="pointer-events-auto w-64 rounded-lg border border-white/10 bg-zinc-950/90 p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-2">
              <span>Survivor Lv. {hud.playerLevel}</span>
              {hud.isSprinting && (
                <span className="font-mono-tabular text-[11px] font-semibold text-amber-400">
                  SPRINT
                </span>
              )}
            </span>
            <span className="font-mono-tabular font-bold text-amber-400">
              ${hud.currency.toLocaleString()}
            </span>
          </div>

          {/* Health Bar */}
          <div className="mb-2">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-200">Health</span>
              <span className="font-mono-tabular text-zinc-300">
                {hud.health} / {hud.maxHealth}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-sm bg-zinc-800">
              <div
                className={`h-full transition-all duration-150 ${
                  healthPct > 35 ? 'bg-emerald-500' : 'bg-red-500'
                }`}
                style={{ width: `${healthPct}%` }}
              />
            </div>
          </div>

          {/* Armor Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-300">Armor</span>
              <span className="font-mono-tabular text-zinc-400">
                {hud.armor} / {hud.maxArmor}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-zinc-800">
              <div
                className="h-full bg-sky-400 transition-all duration-150"
                style={{ width: `${armorPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center Wave Banner & Counter */}
        <div className="flex flex-col items-center gap-2">
          <div className="rounded-lg border border-white/10 bg-zinc-950/90 px-5 py-2.5 text-center shadow-lg">
            <div className="font-display text-base font-bold tracking-wide text-zinc-100">
              {hud.waveLabel}
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-3 text-xs text-zinc-400 font-mono-tabular">
              <span>Hostiles: {hud.enemiesRemaining}</span>
              <span aria-hidden="true">·</span>
              <span>Kills: {hud.kills}</span>
              <span aria-hidden="true">·</span>
              <span>Score: {hud.score.toLocaleString()}</span>
            </div>
          </div>

          {hud.waveBannerText && (
            <div className="rounded-md border border-amber-500/40 bg-zinc-950/95 px-6 py-2 text-center shadow-xl">
              <div className="font-display text-xl font-bold tracking-wide text-amber-400">
                {hud.waveBannerText}
              </div>
              <div className="text-xs text-zinc-300">
                Eliminate all zombies to unlock the Supply Shop
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Pause Action & Active Controller Readout */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={onPause}
            className="flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-zinc-950/90 px-3.5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pause className="h-4 w-4" />
            <span>Pause</span>
            <PromptBadge
              inputMode={hud.inputMode}
              action="PAUSE"
              bindings={bindings}
              keyboardLabel="Esc"
            />
          </button>

          {hud.controllerInfo.connected && (
            <div className="flex items-center gap-1.5 rounded bg-zinc-950/85 px-2.5 py-1 text-[11px] text-zinc-300 border border-white/10">
              <Gamepad2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="truncate max-w-[180px]">{hud.controllerInfo.name}</span>
            </div>
          )}
        </div>
      </div>

      {/* Tactical Radar & Objectives Overlay (View Button / Tab) */}
      {hud.showObjectivesMap && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-zinc-950/92 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-100">
                  Tactical Sector Radar
                </h3>
                <p className="text-xs text-zinc-400">
                  Sector 01 — Downtown Grid · {hud.waveLabel}
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                <span>Close</span>
                <PromptBadge
                  inputMode={hud.inputMode}
                  action="TOGGLE_OBJECTIVES"
                  bindings={bindings}
                  keyboardLabel="Tab"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row items-center gap-4">
              <TacticalRadarSvg
                playerPos={hud.playerPos}
                markers={hud.radarMarkers}
                worldHalfSize={hud.worldHalfSize}
              />

              <div className="flex-1 space-y-2.5 text-xs w-full">
                <div>
                  <div className="text-zinc-400">Active Objective</div>
                  <div className="mt-0.5 font-medium text-zinc-100">
                    Clear remaining hostiles ({hud.enemiesRemaining} / {hud.enemiesTotalInWave})
                  </div>
                </div>
                <div className="border-t border-white/10 pt-2 space-y-1">
                  <div className="flex items-center justify-between text-zinc-300">
                    <span className="flex items-center gap-2">
                      <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                      Survivor (You)
                    </span>
                    <span className="font-mono-tabular text-zinc-400">
                      {Math.round(hud.playerPos.x)}, {Math.round(hud.playerPos.z)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-zinc-300">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-400" />
                    Walker / Runner
                  </div>
                  <div className="flex items-center gap-2 text-zinc-300">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-400" />
                    Exploder / Brute
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Dock: Interaction Prompt, Weapon Slots, Active Ammo, Dash & Melee Cooldowns, Controls Hint */}
      <div className="flex flex-col items-center gap-2">
        {hud.interactionHint && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-400/50 bg-zinc-950/92 px-4 py-2 text-xs font-medium text-zinc-100 shadow-lg">
            <PromptBadge
              inputMode={hud.inputMode}
              action="INTERACT"
              bindings={bindings}
              keyboardLabel="F"
            />
            <span>{hud.interactionHint}</span>
          </div>
        )}

        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-4 rounded-lg border border-white/10 bg-zinc-950/92 px-4 py-2.5 shadow-xl">
          {/* Weapon Hotbar */}
          <div className="flex items-center gap-1.5">
            {isController && (
              <PromptBadge
                inputMode="controller"
                action="PREV_WEAPON"
                bindings={bindings}
                className="mr-0.5"
              />
            )}
            {hud.weapons.map((w, idx) => {
              const isActive = w.id === hud.activeWeaponId;
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={!w.owned}
                  onClick={() => w.owned && onSwitchWeapon(w.id)}
                  className={`flex h-10 items-center gap-2 rounded-md border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-amber-400/80 bg-zinc-800 text-zinc-100'
                      : w.owned
                        ? 'border-white/10 bg-zinc-900/90 text-zinc-300 hover:border-white/25 cursor-pointer'
                        : 'border-white/5 bg-zinc-950/60 text-zinc-600 cursor-not-allowed'
                  }`}
                >
                  <span className="font-mono-tabular text-zinc-400">{idx + 1}</span>
                  <span>{w.name.split(' ').slice(-1)[0]}</span>
                  {w.upgradeLevel > 0 && (
                    <span className="font-mono-tabular text-amber-400">+{w.upgradeLevel}</span>
                  )}
                </button>
              );
            })}
            {isController && (
              <PromptBadge
                inputMode="controller"
                action="NEXT_WEAPON"
                bindings={bindings}
                className="ml-0.5"
              />
            )}
          </div>

          <div className="h-7 w-px bg-white/10 hidden sm:block" />

          {/* Active Weapon Ammo & Reload */}
          <div className="flex items-center gap-3 min-w-[168px]">
            <div className="flex-1">
              <div className="text-xs font-medium text-zinc-300 truncate max-w-[150px]">
                {hud.activeWeaponName}
              </div>
              {hud.isReloading ? (
                <div className="mt-1">
                  <div className="h-1.5 w-28 overflow-hidden rounded-sm bg-zinc-800">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="font-mono-tabular text-sm font-bold text-zinc-100">
                  {hud.magAmmo} <span className="text-zinc-500">/</span>{' '}
                  <span className="text-zinc-300">
                    {hud.infiniteReserve ? '∞' : hud.reserveAmmo}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onReload}
              className="flex items-center gap-1.5 rounded-md border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Reload</span>
              <PromptBadge
                inputMode={hud.inputMode}
                action="RELOAD"
                bindings={bindings}
                keyboardLabel="R"
              />
            </button>
          </div>

          <div className="h-7 w-px bg-white/10 hidden sm:block" />

          {/* Dash & Melee Cooldown Meters */}
          <div className="flex items-center gap-3">
            <div className="flex flex-col gap-1 min-w-[84px]">
              <div className="flex items-center justify-between text-xs gap-1.5">
                <span className="text-zinc-400 flex items-center gap-1">
                  Dash
                  <PromptBadge
                    inputMode={hud.inputMode}
                    action="DASH"
                    bindings={bindings}
                    keyboardLabel="Space"
                    className="h-4 text-[10px]"
                  />
                </span>
                <span className="font-mono-tabular text-zinc-200">
                  {hud.dashCooldownRatio >= 0.99
                    ? 'Ready'
                    : `${Math.round(hud.dashCooldownRatio * 100)}%`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-sm bg-zinc-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.dashCooldownRatio >= 0.99 ? 'bg-amber-400' : 'bg-zinc-500'
                  }`}
                  style={{ width: `${Math.round(hud.dashCooldownRatio * 100)}%` }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1 min-w-[84px]">
              <div className="flex items-center justify-between text-xs gap-1.5">
                <span className="text-zinc-400 flex items-center gap-1">
                  Melee
                  <PromptBadge
                    inputMode={hud.inputMode}
                    action="MELEE"
                    bindings={bindings}
                    keyboardLabel="V"
                    className="h-4 text-[10px]"
                  />
                </span>
                <span className="font-mono-tabular text-zinc-200">
                  {hud.meleeCooldownRatio >= 0.99
                    ? 'Ready'
                    : `${Math.round(hud.meleeCooldownRatio * 100)}%`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-sm bg-zinc-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.meleeCooldownRatio >= 0.99 ? 'bg-sky-400' : 'bg-zinc-500'
                  }`}
                  style={{ width: `${Math.round(hud.meleeCooldownRatio * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Single-Line Control Hint */}
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-zinc-400 bg-zinc-950/80 px-3 py-1 rounded">
          {isController ? (
            <>
              <span>LS Move</span>
              <span aria-hidden="true">·</span>
              <span>RS Aim</span>
              <span aria-hidden="true">·</span>
              <span>
                {getActionBindingLabel('FIRE', bindings)} Fire
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {getActionBindingLabel('AIM_FOCUS', bindings)}+RS Orbit
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {getActionBindingLabel('RELOAD', bindings)} Reload
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {getActionBindingLabel('DASH', bindings)} Dash
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {getActionBindingLabel('MELEE', bindings)} Melee
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {getActionBindingLabel('SPRINT', bindings)} Sprint
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {getActionBindingLabel('TOGGLE_OBJECTIVES', bindings)} Radar
              </span>
              <span aria-hidden="true">·</span>
              <span>D-Pad Zoom/Cam</span>
            </>
          ) : (
            <span>
              WASD Move · Mouse Aim &amp; Shoot · Shift Sprint · Space Dash · V Melee · F Interact · R Reload · Q/E Weapons · Right-Drag Camera · Tab Radar
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

interface TacticalRadarSvgProps {
  playerPos: { x: number; z: number };
  markers: HUDState['radarMarkers'];
  worldHalfSize: number;
}

const TacticalRadarSvg: React.FC<TacticalRadarSvgProps> = ({
  playerPos,
  markers,
  worldHalfSize,
}) => {
  const size = 180;
  const half = Math.max(20, worldHalfSize);
  const toRadar = (coord: number) => ((coord + half) / (half * 2)) * size;
  const px = Math.max(6, Math.min(size - 6, toRadar(playerPos.x)));
  const py = Math.max(6, Math.min(size - 6, toRadar(playerPos.z)));

  return (
    <div className="relative rounded-lg border border-white/10 bg-zinc-900 p-2 shrink-0">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        {/* City grid blocks */}
        <rect x="0" y="0" width={size} height={size} fill="#18181b" rx="4" />
        <line x1={size / 2} y1={0} x2={size / 2} y2={size} stroke="#27272a" strokeWidth="14" />
        <line x1={0} y1={size / 2} x2={size} y2={size / 2} stroke="#27272a" strokeWidth="14" />
        <circle cx={size / 2} cy={size / 2} r={size * 0.25} fill="none" stroke="#3f3f46" strokeDasharray="3 3" />

        {/* Enemies */}
        {markers.map((m, idx) => {
          const mx = Math.max(4, Math.min(size - 4, toRadar(m.x)));
          const my = Math.max(4, Math.min(size - 4, toRadar(m.z)));
          const fill =
            m.kind === 'exploder' || m.kind === 'brute' ? '#fbbf24' : '#f87171';
          const r = m.kind === 'brute' ? 3.5 : 2.5;
          return <circle key={idx} cx={mx} cy={my} r={r} fill={fill} />;
        })}

        {/* Player Marker */}
        <circle cx={px} cy={py} r={5} fill="#34d399" stroke="#09090b" strokeWidth="1.5" />
      </svg>
      <Crosshair className="pointer-events-none absolute top-3 right-3 h-3.5 w-3.5 text-zinc-500" />
    </div>
  );
};
