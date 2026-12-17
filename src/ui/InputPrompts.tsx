import React from 'react';
import {
  ControllerBindings,
  DEFAULT_CONTROLLER_BINDINGS,
  GameAction,
  InputDeviceMode,
  XBOX_BUTTON_LABELS,
} from '../input/InputTypes';

export function getXboxButtonLabel(buttonIdx: number): string {
  return XBOX_BUTTON_LABELS[buttonIdx] ?? `Btn ${buttonIdx}`;
}

export function getActionBindingLabel(
  action: GameAction,
  bindings?: ControllerBindings,
): string {
  const map = bindings ?? DEFAULT_CONTROLLER_BINDINGS;
  const idx = map[action];
  if (typeof idx === 'number') {
    return getXboxButtonLabel(idx);
  }
  return '?';
}

function getBadgePalette(label: string): string {
  switch (label) {
    case 'A':
      return 'border-emerald-500/50 bg-emerald-950/80 text-emerald-300';
    case 'B':
      return 'border-red-500/50 bg-red-950/80 text-red-300';
    case 'X':
      return 'border-sky-500/50 bg-sky-950/80 text-sky-300';
    case 'Y':
      return 'border-amber-500/50 bg-amber-950/80 text-amber-300';
    case 'RT':
    case 'LT':
    case 'RB':
    case 'LB':
      return 'border-white/25 bg-zinc-800 text-zinc-100';
    default:
      return 'border-white/20 bg-zinc-800/90 text-zinc-200';
  }
}

interface PromptBadgeProps {
  inputMode: InputDeviceMode;
  action?: GameAction;
  xboxLabel?: string;
  keyboardLabel?: string;
  bindings?: ControllerBindings;
  className?: string;
}

export const PromptBadge: React.FC<PromptBadgeProps> = ({
  inputMode,
  action,
  xboxLabel,
  keyboardLabel,
  bindings,
  className = '',
}) => {
  const resolvedLabel =
    inputMode === 'controller'
      ? xboxLabel ?? (action ? getActionBindingLabel(action, bindings) : '?')
      : keyboardLabel ?? '';

  if (!resolvedLabel) return null;

  const palette =
    inputMode === 'controller'
      ? getBadgePalette(resolvedLabel)
      : 'border-white/15 bg-zinc-800/90 text-zinc-200';

  return (
    <kbd
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded border px-1.5 font-mono-tabular text-[11px] font-bold leading-none whitespace-nowrap shrink-0 ${palette} ${className}`}
    >
      {resolvedLabel}
    </kbd>
  );
};
