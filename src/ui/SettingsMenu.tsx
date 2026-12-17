import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, RotateCcw, Vibrate, X } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import { DEFAULT_SETTINGS, GameSettings } from '../core/GameState';
import {
  ConnectedControllerInfo,
  ControllerSettings,
  DEFAULT_CONTROLLER_SETTINGS,
  GameAction,
  InputDeviceMode,
} from '../input/InputTypes';
import { PromptBadge, getXboxButtonLabel } from './InputPrompts';
import { useMenuNavigation } from './useMenuNavigation';

interface SettingsMenuProps {
  settings: GameSettings;
  events: EventBus | null;
  inputMode: InputDeviceMode;
  controllerInfo: ConnectedControllerInfo;
  onSetCaptureMode: (capturing: boolean) => void;
  onTestVibration: () => void;
  onChange: (partial: Partial<GameSettings>) => void;
  onClose: () => void;
}

type SettingsTab = 'audio' | 'camera' | 'gameplay' | 'graphics' | 'controller';

const TABS: Array<[SettingsTab, string]> = [
  ['audio', 'Audio'],
  ['camera', 'Camera'],
  ['gameplay', 'Gameplay'],
  ['graphics', 'Graphics'],
  ['controller', 'Controller'],
];

const REMAPPABLE_ACTIONS: Array<{ action: GameAction; label: string; group: 'gameplay' | 'ui' }> = [
  { action: 'FIRE', label: 'Fire Weapon', group: 'gameplay' },
  { action: 'AIM_FOCUS', label: 'Focus Aim / Orbit Camera', group: 'gameplay' },
  { action: 'RELOAD', label: 'Reload Weapon', group: 'gameplay' },
  { action: 'DASH', label: 'Dash / Dodge', group: 'gameplay' },
  { action: 'MELEE', label: 'Melee Bash', group: 'gameplay' },
  { action: 'INTERACT', label: 'Interact / Scavenge Crate', group: 'gameplay' },
  { action: 'SWITCH_WEAPON', label: 'Switch Weapon', group: 'gameplay' },
  { action: 'PREV_WEAPON', label: 'Previous Weapon', group: 'gameplay' },
  { action: 'NEXT_WEAPON', label: 'Next Weapon', group: 'gameplay' },
  { action: 'SPRINT', label: 'Sprint', group: 'gameplay' },
  { action: 'CAMERA_RECENTER', label: 'Recenter Camera', group: 'gameplay' },
  { action: 'TOGGLE_OBJECTIVES', label: 'Tactical Radar / Objectives', group: 'gameplay' },
  { action: 'PAUSE', label: 'Pause Game', group: 'gameplay' },
  { action: 'CONFIRM', label: 'Menu Confirm', group: 'ui' },
  { action: 'CANCEL', label: 'Menu Back / Cancel', group: 'ui' },
];

const LAYOUT_REFERENCE: Array<[string, string]> = [
  ['Left Stick', 'Move Player (Analog Speed)'],
  ['Right Stick', 'Aim Weapon / Rotate Camera'],
  ['RT / LT', 'Fire / Focus Aim & Camera Orbit'],
  ['A / B', 'Interact & Confirm / Dash & Cancel'],
  ['X / Y', 'Reload / Switch Weapon'],
  ['LB / RB', 'Prev & Next Weapon / UI Tabs'],
  ['L3 / R3', 'Sprint / Melee Bash'],
  ['View / Menu', 'Tactical Radar / Pause'],
  ['D-Pad', 'Menu Nav / Zoom & Camera Recenter'],
];

export const SettingsMenu: React.FC<SettingsMenuProps> = ({
  settings,
  events,
  inputMode,
  controllerInfo,
  onSetCaptureMode,
  onTestVibration,
  onChange,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('audio');
  const [capturingAction, setCapturingAction] = useState<GameAction | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const cycleTab = (dir: -1 | 1) => {
    setTab((prev) => {
      const idx = TABS.findIndex(([k]) => k === prev);
      const nextIdx = (idx + dir + TABS.length) % TABS.length;
      return TABS[nextIdx][0];
    });
  };

  useMenuNavigation({
    events,
    active: true,
    disabled: capturingAction !== null,
    inputMode,
    containerRef,
    onCancel: onClose,
    onTabPrev: () => cycleTab(-1),
    onTabNext: () => cycleTab(1),
    resetKey: tab,
  });

  // Ensure capture mode stays synced and exits cleanly on unmount or Esc
  useEffect(() => {
    onSetCaptureMode(capturingAction !== null);
    return () => {
      onSetCaptureMode(false);
    };
  }, [capturingAction, onSetCaptureMode]);

  useEffect(() => {
    if (!capturingAction || !events) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setCapturingAction(null);
      }
    };
    window.addEventListener('keydown', handleEsc);

    const unsubRaw = events.on('input:rawButton', (btnIdx) => {
      const curBindings = { ...settings.controller.bindings };
      const previousBtn = curBindings[capturingAction];
      const targetMeta = REMAPPABLE_ACTIONS.find((a) => a.action === capturingAction);

      // Swap any conflicting action in the same group (gameplay vs UI)
      for (const item of REMAPPABLE_ACTIONS) {
        if (
          item.action !== capturingAction &&
          item.group === targetMeta?.group &&
          curBindings[item.action] === btnIdx
        ) {
          curBindings[item.action] = previousBtn;
        }
      }
      curBindings[capturingAction] = btnIdx;

      onChange({
        controller: {
          ...settings.controller,
          bindings: curBindings,
        },
      });
      setCapturingAction(null);
    });

    return () => {
      window.removeEventListener('keydown', handleEsc);
      unsubRaw();
    };
  }, [capturingAction, events, settings.controller, onChange]);

  const updateController = (partial: Partial<ControllerSettings>) => {
    onChange({
      controller: {
        ...settings.controller,
        ...partial,
      },
    });
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/85 p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-xl border border-white/12 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="font-display text-xl font-bold text-zinc-100">Settings</h2>
          <button
            type="button"
            data-nav-item="true"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-zinc-300 hover:border-white/25 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-white/10 px-6 py-3">
          {inputMode === 'controller' && (
            <PromptBadge inputMode="controller" xboxLabel="LB" className="mr-1" />
          )}
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              data-nav-item="true"
              data-nav-default={key === tab ? 'true' : undefined}
              onClick={() => setTab(key)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === key
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
          {inputMode === 'controller' && (
            <PromptBadge inputMode="controller" xboxLabel="RB" className="ml-1" />
          )}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {tab === 'audio' && (
            <>
              <SliderRow
                label="Master Volume"
                value={settings.masterVolume}
                min={0}
                max={1}
                step={0.05}
                display={`${Math.round(settings.masterVolume * 100)}%`}
                onChange={(v) => onChange({ masterVolume: v })}
              />
              <SliderRow
                label="Sound Effects Volume"
                value={settings.sfxVolume}
                min={0}
                max={1}
                step={0.05}
                display={`${Math.round(settings.sfxVolume * 100)}%`}
                onChange={(v) => onChange({ sfxVolume: v })}
              />
              <SliderRow
                label="Ambient Music Volume"
                value={settings.musicVolume}
                min={0}
                max={1}
                step={0.05}
                display={`${Math.round(settings.musicVolume * 100)}%`}
                onChange={(v) => onChange({ musicVolume: v })}
              />
            </>
          )}

          {tab === 'camera' && (
            <>
              <SliderRow
                label="Camera Distance"
                value={settings.cameraDistance}
                min={12}
                max={34}
                step={1}
                display={`${settings.cameraDistance}m`}
                onChange={(v) => onChange({ cameraDistance: v })}
              />
              <SliderRow
                label="Camera Pitch Angle"
                value={settings.cameraAngleDeg}
                min={35}
                max={75}
                step={1}
                display={`${settings.cameraAngleDeg}°`}
                onChange={(v) => onChange({ cameraAngleDeg: v })}
              />
              <SliderRow
                label="Follow Smoothing"
                value={settings.cameraSmoothing}
                min={4}
                max={20}
                step={1}
                display={`${settings.cameraSmoothing}`}
                onChange={(v) => onChange({ cameraSmoothing: v })}
              />
              <ToggleRow
                label="Building Occlusion Fade"
                description="Automatically fade tall buildings obstructing the player."
                checked={settings.buildingFade}
                onChange={(v) => onChange({ buildingFade: v })}
              />
            </>
          )}

          {tab === 'gameplay' && (
            <>
              <ToggleRow
                label="Auto-Reload Empty Magazine"
                description="Automatically trigger reload when firing the last round."
                checked={settings.autoReload}
                onChange={(v) => onChange({ autoReload: v })}
              />
              <ToggleRow
                label="Floating Damage Numbers"
                description="Display hit and critical damage values above zombies."
                checked={settings.damageNumbers}
                onChange={(v) => onChange({ damageNumbers: v })}
              />
              <ToggleRow
                label="Screen Shake"
                description="Camera shake on heavy shots, explosions, and damage taken."
                checked={settings.screenShake}
                onChange={(v) => onChange({ screenShake: v })}
              />
              <ToggleRow
                label="Blood & Impact Particles"
                description="Spawn blood bursts on bullet hits and headshots."
                checked={settings.bloodEffects}
                onChange={(v) => onChange({ bloodEffects: v })}
              />
            </>
          )}

          {tab === 'graphics' && (
            <ToggleRow
              label="Dynamic Shadows"
              description="Enable real-time directional shadows (hardware GPU only)."
              checked={settings.shadowsEnabled}
              onChange={(v) => onChange({ shadowsEnabled: v })}
            />
          )}

          {tab === 'controller' && (
            <div className="space-y-6">
              {/* Connected Controller Status */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-zinc-950/75 p-4">
                <div className="flex items-center gap-3">
                  <Gamepad2
                    className={`h-5 w-5 shrink-0 ${
                      controllerInfo.connected ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-zinc-100">
                      {controllerInfo.name}
                    </div>
                    <div className="text-xs text-zinc-400">
                      {controllerInfo.connected
                        ? `Mapping: ${controllerInfo.mapping} · Rumble: ${
                            controllerInfo.vibrationSupported ? 'Supported' : 'Unavailable'
                          }`
                        : 'Connect an Xbox controller via USB or Bluetooth and press any button'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  data-nav-item="true"
                  disabled={!controllerInfo.connected || !controllerInfo.vibrationSupported}
                  onClick={onTestVibration}
                  className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    controllerInfo.connected && controllerInfo.vibrationSupported
                      ? 'border-white/15 bg-zinc-900 text-zinc-200 hover:border-amber-400/60 hover:text-white cursor-pointer'
                      : 'border-white/5 bg-zinc-950 text-zinc-600 cursor-not-allowed'
                  }`}
                >
                  <Vibrate className="h-3.5 w-3.5" />
                  <span>Test Rumble</span>
                </button>
              </div>

              {/* Stick Deadzones & Sensitivity */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Analog Sticks &amp; Sensitivity
                </h3>
                <SliderRow
                  label="Left-Stick Dead Zone"
                  value={settings.controller.leftDeadZone}
                  min={0.05}
                  max={0.4}
                  step={0.01}
                  display={`${Math.round(settings.controller.leftDeadZone * 100)}%`}
                  onChange={(v) => updateController({ leftDeadZone: Number(v.toFixed(2)) })}
                />
                <SliderRow
                  label="Right-Stick Dead Zone"
                  value={settings.controller.rightDeadZone}
                  min={0.05}
                  max={0.4}
                  step={0.01}
                  display={`${Math.round(settings.controller.rightDeadZone * 100)}%`}
                  onChange={(v) => updateController({ rightDeadZone: Number(v.toFixed(2)) })}
                />
                <SliderRow
                  label="Movement Sensitivity"
                  value={settings.controller.moveSensitivity}
                  min={0.5}
                  max={1.5}
                  step={0.05}
                  display={`${settings.controller.moveSensitivity.toFixed(2)}x`}
                  onChange={(v) => updateController({ moveSensitivity: Number(v.toFixed(2)) })}
                />
                <SliderRow
                  label="Aim Sensitivity"
                  value={settings.controller.aimSensitivity}
                  min={0.4}
                  max={2.0}
                  step={0.05}
                  display={`${settings.controller.aimSensitivity.toFixed(2)}x`}
                  onChange={(v) => updateController({ aimSensitivity: Number(v.toFixed(2)) })}
                />
                <SliderRow
                  label="Camera Rotation Sensitivity"
                  value={settings.controller.cameraSensitivity}
                  min={0.4}
                  max={2.5}
                  step={0.05}
                  display={`${settings.controller.cameraSensitivity.toFixed(2)}x`}
                  onChange={(v) => updateController({ cameraSensitivity: Number(v.toFixed(2)) })}
                />
                <SliderRow
                  label="Aim Assistance Strength"
                  value={settings.controller.aimAssistStrength}
                  min={0}
                  max={1}
                  step={0.05}
                  display={`${Math.round(settings.controller.aimAssistStrength * 100)}%`}
                  onChange={(v) => updateController({ aimAssistStrength: Number(v.toFixed(2)) })}
                />
              </div>

              {/* Right-Stick Camera Mode */}
              <div className="space-y-2 border-t border-white/10 pt-4">
                <div className="text-sm font-medium text-zinc-200">Right-Stick Camera Mode</div>
                <div className="text-xs text-zinc-400">
                  Choose how the right stick rotates the elevated Boxhead camera during combat.
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  {(
                    [
                      ['lt_orbit', 'LT + Right Stick'],
                      ['auto_follow', 'Auto Follow Aim'],
                      ['dpad_only', 'D-Pad Only'],
                    ] as Array<[ControllerSettings['rightStickCameraMode'], string]>
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      data-nav-item="true"
                      onClick={() => updateController({ rightStickCameraMode: mode })}
                      className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        settings.controller.rightStickCameraMode === mode
                          ? 'border-amber-400 bg-amber-500/20 text-amber-300 font-semibold'
                          : 'border-white/10 bg-zinc-950 text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Vibration */}
              <div className="space-y-4 border-t border-white/10 pt-4">
                <ToggleRow
                  label="Controller Vibration"
                  description="Dual-rumble feedback for gunfire, explosions, melee, and damage."
                  checked={settings.controller.vibrationEnabled}
                  onChange={(v) => updateController({ vibrationEnabled: v })}
                />
                <SliderRow
                  label="Vibration Intensity"
                  value={settings.controller.vibrationIntensity}
                  min={0}
                  max={1}
                  step={0.05}
                  display={`${Math.round(settings.controller.vibrationIntensity * 100)}%`}
                  onChange={(v) => updateController({ vibrationIntensity: Number(v.toFixed(2)) })}
                />
              </div>

              {/* Button Remapping */}
              <div className="space-y-3 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-medium text-zinc-200">Button Remapping</h3>
                    <p className="text-xs text-zinc-400">
                      Select an action and press any Xbox controller button to rebind.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-nav-item="true"
                    onClick={() =>
                      onChange({
                        controller: {
                          ...DEFAULT_CONTROLLER_SETTINGS,
                          bindings: { ...DEFAULT_CONTROLLER_SETTINGS.bindings },
                        },
                      })
                    }
                    className="rounded-md border border-white/10 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Reset Pad Defaults
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {REMAPPABLE_ACTIONS.map(({ action, label }) => {
                    const isCapturing = capturingAction === action;
                    const assignedIdx = settings.controller.bindings[action];
                    return (
                      <div
                        key={action}
                        className="flex items-center justify-between rounded-md border border-white/10 bg-zinc-950/70 px-3 py-2"
                      >
                        <span className="text-xs text-zinc-200">{label}</span>
                        <button
                          type="button"
                          data-nav-item="true"
                          onClick={() => setCapturingAction(isCapturing ? null : action)}
                          className={`min-w-[78px] rounded border px-2.5 py-1 text-xs font-mono-tabular font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isCapturing
                              ? 'border-amber-400 bg-amber-500 text-zinc-950'
                              : 'border-white/15 bg-zinc-800 text-zinc-100 hover:border-amber-400/60'
                          }`}
                        >
                          {isCapturing ? 'Press Btn...' : getXboxButtonLabel(assignedIdx)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Xbox Series S/X Layout Reference */}
              <div className="space-y-2 border-t border-white/10 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Xbox Series S / X Default Reference
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  {LAYOUT_REFERENCE.map(([btn, desc]) => (
                    <div key={btn} className="flex items-center justify-between border-b border-white/5 py-1">
                      <span className="font-mono-tabular font-semibold text-amber-400">{btn}</span>
                      <span className="text-zinc-300">{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 px-6 py-4">
          <button
            type="button"
            data-nav-item="true"
            onClick={() =>
              onChange({
                ...DEFAULT_SETTINGS,
                controller: {
                  ...DEFAULT_CONTROLLER_SETTINGS,
                  bindings: { ...DEFAULT_CONTROLLER_SETTINGS.bindings },
                },
              })
            }
            className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset All Defaults</span>
          </button>

          <button
            type="button"
            data-nav-item="true"
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg bg-zinc-100 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 cursor-pointer"
          >
            <span>Done</span>
            {inputMode === 'controller' && (
              <PromptBadge inputMode="controller" action="CANCEL" bindings={settings.controller.bindings} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const latestRef = useRef({ value, min, max, step, onChange });
  latestRef.current = { value, min, max, step, onChange };

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const handler = (ev: Event) => {
      const ce = ev as CustomEvent<{ delta: number }>;
      const dir = ce.detail?.delta ?? 0;
      const { value: cur, min: lo, max: hi, step: st, onChange: emit } = latestRef.current;
      const jump = dir * Math.max(st, (hi - lo) / 25);
      const next = Math.max(lo, Math.min(hi, Math.round((cur + jump) / st) * st));
      emit(next);
    };
    el.addEventListener('pad-adjust', handler);
    return () => el.removeEventListener('pad-adjust', handler);
  }, []);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="font-medium text-zinc-200">{label}</span>
        <span className="font-mono-tabular text-xs text-amber-400">{display}</span>
      </div>
      <input
        ref={inputRef}
        type="range"
        data-nav-item="true"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-amber-500 cursor-pointer"
      />
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4">
    <div>
      <div className="text-sm font-medium text-zinc-200">{label}</div>
      <div className="text-xs text-zinc-400">{description}</div>
    </div>
    <button
      type="button"
      data-nav-item="true"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`h-6 w-11 rounded-md p-0.5 transition-colors shrink-0 cursor-pointer ${
        checked ? 'bg-amber-500' : 'bg-zinc-700'
      }`}
    >
      <div
        className={`h-5 w-5 rounded-sm bg-zinc-950 transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);
