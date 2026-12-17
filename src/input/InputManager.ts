import { EventBus } from '../core/EventBus';
import {
  ConnectedControllerInfo,
  ControllerSettings,
  DEFAULT_CONTROLLER_SETTINGS,
  GameAction,
  InputDeviceMode,
  InputSnapshot,
  MenuNavEvent,
} from './InputTypes';

const TRIGGER_THRESHOLD = 0.28;
const STICK_NAV_THRESHOLD = 0.55;

export class InputManager {
  private settings: ControllerSettings;
  private deviceMode: InputDeviceMode = 'keyboard_mouse';
  private activeGamepadIndex: number | null = null;
  private controllerInfo: ConnectedControllerInfo = {
    connected: false,
    index: -1,
    id: '',
    name: 'No Controller Connected',
    mapping: 'none',
    vibrationSupported: false,
  };

  // Keyboard & Mouse state
  private keysDown = new Set<string>();
  private keysJustPressed = new Set<string>();
  private mouseLeftHeld = false;
  private mouseLeftJustPressed = false;
  private mouseRightHeld = false;
  private pointerClientX = 0;
  private pointerClientY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mouseRotateDelta = 0;
  private wheelZoomDelta = 0;

  // Gamepad previous/current button states
  private prevPadButtons: boolean[] = new Array(20).fill(false);
  private currPadButtons: boolean[] = new Array(20).fill(false);
  private prevStickDir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | null = null;
  private stickRepeatTimer = 0;
  private dpadRepeatTimer = 0;
  private prevDpadDir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | null = null;

  private menuActive = true;
  private captureMode = false;
  private canvas: HTMLElement | null = null;
  private disposed = false;

  constructor(private events: EventBus, initialSettings?: ControllerSettings) {
    this.settings = initialSettings
      ? {
          ...initialSettings,
          bindings: { ...initialSettings.bindings },
        }
      : {
          ...DEFAULT_CONTROLLER_SETTINGS,
          bindings: { ...DEFAULT_CONTROLLER_SETTINGS.bindings },
        };
    this.bindEvents();
    this.refreshConnectedGamepads();
  }

  attachCanvas(canvas: HTMLElement): void {
    this.canvas = canvas;
    canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  updateSettings(settings: ControllerSettings): void {
    this.settings = {
      ...settings,
      bindings: { ...settings.bindings },
    };
  }

  setMenuActive(active: boolean): void {
    if (this.menuActive !== active) {
      this.menuActive = active;
      // Prevent stale held trigger/click bleeding across menu transitions
      this.mouseLeftHeld = false;
      this.mouseLeftJustPressed = false;
      this.keysJustPressed.clear();
    }
  }

  setCaptureMode(capturing: boolean): void {
    this.captureMode = capturing;
  }

  getDeviceMode(): InputDeviceMode {
    return this.deviceMode;
  }

  getControllerInfo(): ConnectedControllerInfo {
    return { ...this.controllerInfo };
  }

  getPointerClient(): { x: number; y: number } {
    return { x: this.pointerClientX, y: this.pointerClientY };
  }

  consumeWheelZoom(): number {
    const z = this.wheelZoomDelta;
    this.wheelZoomDelta = 0;
    return z;
  }

  consumeMouseRotateDelta(): number {
    const d = this.mouseRotateDelta;
    this.mouseRotateDelta = 0;
    return d;
  }

  private setDeviceMode(mode: InputDeviceMode): void {
    if (this.deviceMode !== mode) {
      this.deviceMode = mode;
      this.events.emit('input:device', mode);
    }
  }

  private refreshConnectedGamepads(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let chosen: Gamepad | null = null;

    if (this.activeGamepadIndex !== null && pads[this.activeGamepadIndex]?.connected) {
      chosen = pads[this.activeGamepadIndex];
    } else {
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (p && p.connected) {
          chosen = p;
          break;
        }
      }
    }

    if (chosen) {
      const changed = !this.controllerInfo.connected || this.controllerInfo.index !== chosen.index;
      this.activeGamepadIndex = chosen.index;
      const vib = Boolean(
        (chosen as Gamepad & { vibrationActuator?: { playEffect?: unknown } }).vibrationActuator
          ?.playEffect,
      );
      this.controllerInfo = {
        connected: true,
        index: chosen.index,
        id: chosen.id,
        name: this.formatGamepadName(chosen.id),
        mapping: chosen.mapping || 'non-standard',
        vibrationSupported: vib,
      };
      if (changed) {
        this.events.emit('input:controller', { ...this.controllerInfo });
      }
    } else if (this.controllerInfo.connected) {
      this.handleDisconnectCleanup();
    }
  }

  private formatGamepadName(rawId: string): string {
    if (/xbox|045e/i.test(rawId)) return 'Xbox Wireless / Series Controller';
    if (/dualshock|dualsense|054c/i.test(rawId)) return 'PlayStation Controller';
    const clean = rawId.replace(/\s*\(.*?\)\s*/g, '').trim();
    return clean || 'Standard Gamepad';
  }

  private handleDisconnectCleanup(): void {
    this.activeGamepadIndex = null;
    this.prevPadButtons.fill(false);
    this.currPadButtons.fill(false);
    this.prevStickDir = null;
    this.prevDpadDir = null;
    this.controllerInfo = {
      connected: false,
      index: -1,
      id: '',
      name: 'No Controller Connected',
      mapping: 'none',
      vibrationSupported: false,
    };
    this.setDeviceMode('keyboard_mouse');
    this.events.emit('input:controller', { ...this.controllerInfo });
  }

  private getActiveGamepad(): Gamepad | null {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    if (this.activeGamepadIndex !== null) {
      const p = pads[this.activeGamepadIndex];
      if (p && p.connected) return p;
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) {
        this.activeGamepadIndex = p.index;
        this.refreshConnectedGamepads();
        return p;
      }
    }
    return null;
  }

  private readPadButton(pad: Gamepad, idx: number): { pressed: boolean; value: number } {
    const btn = pad.buttons[idx];
    if (btn) {
      const val = typeof btn.value === 'number' ? btn.value : btn.pressed ? 1 : 0;
      return {
        pressed: btn.pressed || val > TRIGGER_THRESHOLD,
        value: val,
      };
    }

    // Fallback for non-standard mappings where triggers/D-pad may be mapped to axes
    if (pad.mapping !== 'standard') {
      if (idx === 6 && pad.axes.length > 4) {
        const v = (pad.axes[4] + 1) * 0.5;
        return { pressed: v > TRIGGER_THRESHOLD, value: Math.max(0, Math.min(1, v)) };
      }
      if (idx === 7 && pad.axes.length > 5) {
        const v = (pad.axes[5] + 1) * 0.5;
        return { pressed: v > TRIGGER_THRESHOLD, value: Math.max(0, Math.min(1, v)) };
      }
      if (pad.axes.length > 9 && idx >= 12 && idx <= 15) {
        // Common HID hat switch axis 9 in [-1..1]
        const hat = pad.axes[9];
        if (hat >= -1 && hat <= 1.05) {
          if (idx === 12) return { pressed: hat < -0.75 || hat > 0.85, value: 1 };
          if (idx === 15) return { pressed: hat > -0.7 && hat < -0.2, value: 1 };
          if (idx === 13) return { pressed: hat > -0.15 && hat < 0.25, value: 1 };
          if (idx === 14) return { pressed: hat > 0.3 && hat < 0.8, value: 1 };
        }
      }
    }
    return { pressed: false, value: 0 };
  }

  private applyRadialDeadzone(
    rawX: number,
    rawY: number,
    deadZone: number,
    sensitivity = 1.0,
  ): { x: number; y: number; magnitude: number } {
    const len = Math.hypot(rawX, rawY);
    if (len <= deadZone) return { x: 0, y: 0, magnitude: 0 };
    const clampedLen = Math.min(1, len);
    const rescaled = Math.min(1, ((clampedLen - deadZone) / Math.max(0.05, 1 - deadZone)) * sensitivity);
    const nx = rawX / len;
    const ny = rawY / len;
    return {
      x: nx * rescaled,
      y: ny * rescaled,
      magnitude: rescaled,
    };
  }

  /**
   * Must be called once per frame at the start of simulation tick.
   */
  poll(dt: number): void {
    if (this.disposed) return;

    this.refreshConnectedGamepads();
    const pad = this.getActiveGamepad();

    // Copy previous button states
    for (let i = 0; i < 20; i++) {
      this.prevPadButtons[i] = this.currPadButtons[i];
      this.currPadButtons[i] = false;
    }

    if (pad) {
      let anyPadActivity = false;
      const maxButtons = Math.min(20, Math.max(16, pad.buttons.length));
      for (let i = 0; i < maxButtons; i++) {
        const b = this.readPadButton(pad, i);
        this.currPadButtons[i] = b.pressed;
        if (b.pressed) {
          anyPadActivity = true;
          if (!this.prevPadButtons[i] && this.captureMode) {
            this.events.emit('input:rawButton', i);
          }
        }
      }

      const lx = pad.axes[0] ?? 0;
      const ly = pad.axes[1] ?? 0;
      const rx = pad.axes[2] ?? 0;
      const ry = pad.axes[3] ?? 0;
      if (
        Math.hypot(lx, ly) > this.settings.leftDeadZone + 0.05 ||
        Math.hypot(rx, ry) > this.settings.rightDeadZone + 0.05
      ) {
        anyPadActivity = true;
      }

      if (anyPadActivity) {
        this.setDeviceMode('controller');
      }

      // Emit menu navigation events when a menu/modal is active
      if (this.menuActive && !this.captureMode) {
        this.processPadMenuNavigation(pad, dt);
      }
    }

    // Clear per-frame keyboard/mouse edge flags at end of poll? No—cleared via endFrame() after Game reads them.
  }

  endFrame(): void {
    this.keysJustPressed.clear();
    this.mouseLeftJustPressed = false;
  }

  private processPadMenuNavigation(pad: Gamepad, dt: number): void {
    // 1. Confirm / Cancel / Tab Switch edges
    const confirmBtn = this.settings.bindings.CONFIRM ?? 0;
    const cancelBtn = this.settings.bindings.CANCEL ?? 1;
    if (this.isPadButtonJustPressed(confirmBtn)) this.events.emit('input:menuNav', 'CONFIRM');
    if (this.isPadButtonJustPressed(cancelBtn)) this.events.emit('input:menuNav', 'CANCEL');
    if (this.isPadButtonJustPressed(4)) this.events.emit('input:menuNav', 'TAB_PREV'); // LB
    if (this.isPadButtonJustPressed(5)) this.events.emit('input:menuNav', 'TAB_NEXT'); // RB
    if (this.isPadButtonJustPressed(9)) this.events.emit('input:menuNav', 'CANCEL'); // Menu button toggles back in pause/settings

    // 2. D-Pad directional navigation with repeat
    let dpadDir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | null = null;
    if (this.currPadButtons[12]) dpadDir = 'UP';
    else if (this.currPadButtons[13]) dpadDir = 'DOWN';
    else if (this.currPadButtons[14]) dpadDir = 'LEFT';
    else if (this.currPadButtons[15]) dpadDir = 'RIGHT';

    if (dpadDir) {
      if (dpadDir !== this.prevDpadDir) {
        this.events.emit('input:menuNav', dpadDir);
        this.dpadRepeatTimer = 0.34;
      } else {
        this.dpadRepeatTimer -= dt;
        if (this.dpadRepeatTimer <= 0) {
          this.events.emit('input:menuNav', dpadDir);
          this.dpadRepeatTimer = 0.12;
        }
      }
    }
    this.prevDpadDir = dpadDir;

    // 3. Left Stick directional navigation with repeat
    const lx = pad.axes[0] ?? 0;
    const ly = pad.axes[1] ?? 0;
    let stickDir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | null = null;
    if (Math.abs(lx) > STICK_NAV_THRESHOLD || Math.abs(ly) > STICK_NAV_THRESHOLD) {
      if (Math.abs(ly) >= Math.abs(lx)) {
        stickDir = ly < 0 ? 'UP' : 'DOWN';
      } else {
        stickDir = lx < 0 ? 'LEFT' : 'RIGHT';
      }
    }

    if (stickDir) {
      if (stickDir !== this.prevStickDir) {
        this.events.emit('input:menuNav', stickDir);
        this.stickRepeatTimer = 0.36;
      } else {
        this.stickRepeatTimer -= dt;
        if (this.stickRepeatTimer <= 0) {
          this.events.emit('input:menuNav', stickDir);
          this.stickRepeatTimer = 0.13;
        }
      }
    }
    this.prevStickDir = stickDir;
  }

  private isPadButtonJustPressed(btnIdx: number): boolean {
    return Boolean(this.currPadButtons[btnIdx] && !this.prevPadButtons[btnIdx]);
  }

  private isPadButtonHeld(btnIdx: number): boolean {
    return Boolean(this.currPadButtons[btnIdx]);
  }

  private isKeyboardActionJustPressed(action: GameAction): boolean {
    switch (action) {
      case 'RELOAD':
        return this.keysJustPressed.has('KeyR');
      case 'DASH':
        return this.keysJustPressed.has('Space');
      case 'MELEE':
        return this.keysJustPressed.has('KeyV') || this.keysJustPressed.has('KeyF');
      case 'INTERACT':
        return this.keysJustPressed.has('KeyF');
      case 'PREV_WEAPON':
        return this.keysJustPressed.has('KeyQ');
      case 'NEXT_WEAPON':
      case 'SWITCH_WEAPON':
        return this.keysJustPressed.has('KeyE');
      case 'CAMERA_RECENTER':
        return this.keysJustPressed.has('KeyC');
      case 'TOGGLE_OBJECTIVES':
        return this.keysJustPressed.has('Tab');
      case 'PAUSE':
        return this.keysJustPressed.has('Escape');
      default:
        return false;
    }
  }

  wasActionPressed(action: GameAction): boolean {
    if (this.captureMode) return false;
    if (this.isKeyboardActionJustPressed(action)) return true;

    const btn = this.settings.bindings[action];
    if (typeof btn === 'number' && this.isPadButtonJustPressed(btn)) {
      return true;
    }
    return false;
  }

  isActionHeld(action: GameAction): boolean {
    if (this.captureMode) return false;
    if (action === 'SPRINT' && (this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight'))) {
      return true;
    }
    if (action === 'FIRE' && this.mouseLeftHeld) return true;
    if (action === 'AIM_FOCUS' && this.mouseRightHeld) return true;

    const btn = this.settings.bindings[action];
    if (typeof btn === 'number' && this.isPadButtonHeld(btn)) {
      return true;
    }
    return false;
  }

  wasDigitPressed(): string | null {
    const digits: Array<[string, string]> = [
      ['Digit1', 'pistol'],
      ['Digit2', 'smg'],
      ['Digit3', 'shotgun'],
      ['Digit4', 'rifle'],
      ['Digit5', 'sniper'],
    ];
    for (const [code, weaponId] of digits) {
      if (this.keysJustPressed.has(code)) return weaponId;
    }
    return null;
  }

  getGameplaySnapshot(): InputSnapshot {
    // 1. Keyboard movement
    let kbRight = 0;
    let kbForward = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) kbForward += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) kbForward -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kbRight += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kbRight -= 1;
    const kbLen = Math.hypot(kbRight, kbForward);
    if (kbLen > 0) {
      kbRight /= kbLen;
      kbForward /= kbLen;
    }

    // 2. Gamepad analog movement & aiming
    let padMoveX = 0;
    let padMoveY = 0;
    let padMoveMag = 0;
    let aimStickX = 0;
    let aimStickY = 0;
    let aimStickActive = false;
    let padCamRotate = 0;
    let padCamZoom = 0;

    const pad = this.getActiveGamepad();
    const aimFocusHeld = this.isActionHeld('AIM_FOCUS');

    if (pad) {
      const left = this.applyRadialDeadzone(
        pad.axes[0] ?? 0,
        -(pad.axes[1] ?? 0), // Invert Y so +Y is forward
        this.settings.leftDeadZone,
        this.settings.moveSensitivity,
      );
      padMoveX = left.x;
      padMoveY = left.y;
      padMoveMag = left.magnitude;

      const right = this.applyRadialDeadzone(
        pad.axes[2] ?? 0,
        -(pad.axes[3] ?? 0),
        this.settings.rightDeadZone,
        this.settings.aimSensitivity,
      );

      // Right stick camera rotation option vs twin-stick aiming
      if (aimFocusHeld && this.settings.rightStickCameraMode === 'lt_orbit') {
        if (Math.abs(right.x) > 0.08) {
          padCamRotate = -right.x * this.settings.cameraSensitivity;
        }
        // Still allow aiming if stick magnitude is strong
        if (right.magnitude > 0.15) {
          aimStickX = right.x;
          aimStickY = right.y;
          aimStickActive = true;
        }
      } else {
        if (right.magnitude > 0.02) {
          aimStickX = right.x;
          aimStickY = right.y;
          aimStickActive = true;
          if (this.settings.rightStickCameraMode === 'auto_follow') {
            padCamRotate = -right.x * 0.45 * this.settings.cameraSensitivity;
          }
        }
      }

      // D-Pad Left / Right rotate camera smoothly; D-Pad Up / Down zoom camera
      if (this.currPadButtons[14]) padCamRotate += 1.0 * this.settings.cameraSensitivity;
      if (this.currPadButtons[15] && this.settings.bindings.CAMERA_RECENTER !== 15) {
        padCamRotate -= 1.0 * this.settings.cameraSensitivity;
      }
      if (this.currPadButtons[12]) padCamZoom -= 1.0;
      if (this.currPadButtons[13]) padCamZoom += 1.0;
    }

    // Keyboard camera rotation
    let kbCamRotate = 0;
    if (this.keysDown.has('BracketLeft')) kbCamRotate -= 1;
    if (this.keysDown.has('BracketRight')) kbCamRotate += 1;

    const usePadMove = padMoveMag > 0.01 && kbLen === 0;
    const moveX = usePadMove ? padMoveX : kbRight;
    const moveY = usePadMove ? padMoveY : kbForward;
    const moveMagnitude = usePadMove ? padMoveMag : kbLen > 0 ? 1 : 0;

    const fireBtn = this.settings.bindings.FIRE ?? 7;
    const fireHeld = this.mouseLeftHeld || this.isPadButtonHeld(fireBtn);
    const fireJustPressed = this.mouseLeftJustPressed || this.isPadButtonJustPressed(fireBtn);

    return {
      deviceMode: this.deviceMode,
      moveX,
      moveY,
      moveMagnitude,
      aimStickX,
      aimStickY,
      aimStickActive,
      cameraRotateInput: padCamRotate + kbCamRotate,
      cameraZoomInput: padCamZoom,
      sprintHeld: this.isActionHeld('SPRINT'),
      aimFocusHeld,
      fireHeld,
      fireJustPressed,
    };
  }

  vibrate(weakMagnitude: number, strongMagnitude: number, durationMs: number): void {
    if (!this.settings.vibrationEnabled || this.settings.vibrationIntensity <= 0) return;
    if (this.deviceMode !== 'controller') return;

    const pad = this.getActiveGamepad();
    if (!pad) return;

    const actuator = (
      pad as Gamepad & {
        vibrationActuator?: {
          playEffect?: (
            type: string,
            params: {
              startDelay?: number;
              duration: number;
              weakMagnitude: number;
              strongMagnitude: number;
            },
          ) => Promise<string>;
        };
      }
    ).vibrationActuator;

    if (!actuator || typeof actuator.playEffect !== 'function') return;

    const intensity = this.settings.vibrationIntensity;
    const weak = Math.max(0, Math.min(1, weakMagnitude * intensity));
    const strong = Math.max(0, Math.min(1, strongMagnitude * intensity));
    if (weak <= 0.01 && strong <= 0.01) return;

    actuator
      .playEffect('dual-rumble', {
        startDelay: 0,
        duration: Math.max(25, Math.min(1000, Math.round(durationMs))),
        weakMagnitude: weak,
        strongMagnitude: strong,
      })
      .catch(() => {
        // Ignore browser/hardware rejection gracefully
      });
  }

  clearHeldState(): void {
    this.keysDown.clear();
    this.keysJustPressed.clear();
    this.mouseLeftHeld = false;
    this.mouseLeftJustPressed = false;
    this.mouseRightHeld = false;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.setDeviceMode('keyboard_mouse');
    if (!e.repeat) {
      this.keysJustPressed.add(e.code);
    }
    this.keysDown.add(e.code);

    if (this.menuActive) {
      if (e.code === 'ArrowUp') this.events.emit('input:menuNav', 'UP');
      else if (e.code === 'ArrowDown') this.events.emit('input:menuNav', 'DOWN');
      else if (e.code === 'ArrowLeft') this.events.emit('input:menuNav', 'LEFT');
      else if (e.code === 'ArrowRight') this.events.emit('input:menuNav', 'RIGHT');
      else if (e.code === 'Escape') this.events.emit('input:menuNav', 'CANCEL');
    } else if (e.code === 'Tab') {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent) => {
    const moved =
      Math.abs(e.clientX - this.pointerClientX) > 2 ||
      Math.abs(e.clientY - this.pointerClientY) > 2;
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;

    if (moved) {
      this.setDeviceMode('keyboard_mouse');
    }

    if (this.mouseRightHeld && !this.menuActive) {
      const dx = e.clientX - this.lastPointerX;
      this.mouseRotateDelta += -dx * 0.0075;
    }
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onCanvasPointerDown = (e: PointerEvent) => {
    this.setDeviceMode('keyboard_mouse');
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (e.button === 0) {
      this.mouseLeftHeld = true;
      this.mouseLeftJustPressed = true;
    } else if (e.button === 2) {
      this.mouseRightHeld = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 0) this.mouseLeftHeld = false;
    if (e.button === 2) this.mouseRightHeld = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.menuActive) {
      this.wheelZoomDelta += e.deltaY * 0.012;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onBlur = () => {
    this.clearHeldState();
  };

  private onGamepadConnected = (e: GamepadEvent) => {
    this.activeGamepadIndex = e.gamepad.index;
    this.refreshConnectedGamepads();
  };

  private onGamepadDisconnected = (e: GamepadEvent) => {
    if (this.activeGamepadIndex === e.gamepad.index) {
      this.handleDisconnectCleanup();
    } else {
      this.refreshConnectedGamepads();
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('gamepadconnected', this.onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    if (this.canvas) {
      this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
      this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    }
  }
}
