import { RefObject, useEffect, useRef } from 'react';
import { EventBus } from '../core/EventBus';
import { InputDeviceMode, MenuNavEvent } from '../input/InputTypes';

interface UseMenuNavigationOptions {
  events: EventBus | null;
  active: boolean;
  disabled?: boolean;
  inputMode: InputDeviceMode;
  containerRef: RefObject<HTMLElement | null>;
  onCancel?: () => void;
  onTabPrev?: () => void;
  onTabNext?: () => void;
  resetKey?: string | number;
}

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const candidates = Array.from(container.querySelectorAll<HTMLElement>('[data-nav-item]'));
  return candidates.filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

function clearAllPadFocus(container: HTMLElement | null): void {
  if (!container) return;
  const marked = container.querySelectorAll<HTMLElement>('[data-pad-focused="true"]');
  marked.forEach((el) => el.removeAttribute('data-pad-focused'));
}

function findSpatialNeighbor(
  current: HTMLElement,
  items: HTMLElement[],
  dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT',
): HTMLElement | null {
  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width * 0.5;
  const cy = curRect.top + curRect.height * 0.5;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < items.length; i++) {
    const candidate = items[i];
    if (candidate === current) continue;
    const r = candidate.getBoundingClientRect();
    const tx = r.left + r.width * 0.5;
    const ty = r.top + r.height * 0.5;
    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let secondary = 0;
    if (dir === 'UP') {
      if (dy >= -4) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    } else if (dir === 'DOWN') {
      if (dy <= 4) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else if (dir === 'LEFT') {
      if (dx >= -4) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (dir === 'RIGHT') {
      if (dx <= 4) continue;
      primary = dx;
      secondary = Math.abs(dy);
    }

    // Strongly favor aligned candidates along the axis of movement
    const score = primary + secondary * 2.25;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

export function useMenuNavigation({
  events,
  active,
  disabled = false,
  inputMode,
  containerRef,
  onCancel,
  onTabPrev,
  onTabNext,
  resetKey,
}: UseMenuNavigationOptions): void {
  const focusedElRef = useRef<HTMLElement | null>(null);
  const callbacksRef = useRef({ onCancel, onTabPrev, onTabNext });
  callbacksRef.current = { onCancel, onTabPrev, onTabNext };

  const inputModeRef = useRef(inputMode);
  inputModeRef.current = inputMode;

  const applyFocus = (el: HTMLElement | null, paintRing: boolean) => {
    clearAllPadFocus(containerRef.current);
    focusedElRef.current = el;
    if (!el) return;
    if (paintRing) {
      el.setAttribute('data-pad-focused', 'true');
    }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    el.focus({ preventScroll: true });
  };

  // Auto-focus first item when menu opens or resetKey changes
  useEffect(() => {
    const container = containerRef.current;
    if (!active || disabled || !container) {
      clearAllPadFocus(container ?? null);
      return;
    }

    const items = getFocusableElements(container);
    if (items.length === 0) return;

    const currentStillValid =
      focusedElRef.current &&
      container.contains(focusedElRef.current) &&
      items.includes(focusedElRef.current);

    if (!currentStillValid) {
      const preferred =
        items.find((el) => el.getAttribute('data-nav-default') === 'true') ?? items[0];
      applyFocus(preferred, inputModeRef.current === 'controller');
    } else if (inputModeRef.current === 'controller') {
      applyFocus(focusedElRef.current, true);
    }
  }, [active, disabled, resetKey, containerRef]);

  // Clear or restore focus ring on input device switch
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (inputMode === 'keyboard_mouse') {
      clearAllPadFocus(container);
    } else if (active && !disabled) {
      const items = getFocusableElements(container);
      const target =
        focusedElRef.current && items.includes(focusedElRef.current)
          ? focusedElRef.current
          : items.find((el) => el.getAttribute('data-nav-default') === 'true') ?? items[0] ?? null;
      applyFocus(target, true);
    }
  }, [inputMode, active, disabled, containerRef]);

  // Subscribe to menu navigation events
  useEffect(() => {
    if (!events || !active || disabled) return;

    const handleNav = (nav: MenuNavEvent) => {
      const container = containerRef.current;
      if (!container) return;

      if (nav === 'CANCEL') {
        callbacksRef.current.onCancel?.();
        return;
      }
      if (nav === 'TAB_PREV') {
        callbacksRef.current.onTabPrev?.();
        return;
      }
      if (nav === 'TAB_NEXT') {
        callbacksRef.current.onTabNext?.();
        return;
      }

      const items = getFocusableElements(container);
      if (items.length === 0) return;

      let current = focusedElRef.current;
      if (!current || !container.contains(current) || !items.includes(current)) {
        current = items.find((el) => el.getAttribute('data-nav-default') === 'true') ?? items[0];
        applyFocus(current, inputModeRef.current === 'controller');
        return;
      }

      if (nav === 'CONFIRM') {
        applyFocus(current, inputModeRef.current === 'controller');
        current.click();
        return;
      }

      // Range slider value adjustment on LEFT / RIGHT
      if (
        (nav === 'LEFT' || nav === 'RIGHT') &&
        current instanceof HTMLInputElement &&
        current.type === 'range'
      ) {
        current.dispatchEvent(
          new CustomEvent('pad-adjust', {
            detail: { delta: nav === 'RIGHT' ? 1 : -1 },
          }),
        );
        applyFocus(current, true);
        return;
      }

      let next = findSpatialNeighbor(current, items, nav);
      if (!next) {
        // Fallback linear wrap for 1D vertical lists
        const idx = items.indexOf(current);
        if (nav === 'DOWN') {
          next = items[(idx + 1) % items.length];
        } else if (nav === 'UP') {
          next = items[(idx - 1 + items.length) % items.length];
        }
      }

      if (next) {
        applyFocus(next, true);
      }
    };

    return events.on('input:menuNav', handleNav);
  }, [events, active, disabled, containerRef]);
}
