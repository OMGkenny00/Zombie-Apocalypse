export type InputDeviceMode = 'keyboard_mouse' | 'controller';

export type GameAction =
  | 'FIRE'
  | 'AIM_FOCUS'
  | 'RELOAD'
  | 'DASH'
  | 'MELEE'
  | 'INTERACT'
  | 'SWITCH_WEAPON'
  | 'PREV_WEAPON'
  | 'NEXT_WEAPON'
  | 'SPRINT'
  | 'CAMERA_RECENTER'
  | 'TOGGLE_OBJECTIVES'
  | 'PAUSE'
  | 'CONFIRM'
  | 'CANCEL';

export type XboxButtonCode =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15;

export const XBOX_BUTTON_LABELS: Record<number, string> = {
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: 'View',
  9: 'Menu',
  10: 'L3',
  11: 'R3',
  12: 'D-Pad Up',
  13: 'D-Pad Down',
  14: 'D-Pad Left',
  15: 'D-Pad Right',
};

export type ControllerBindings = Record<GameAction, number>;

export const DEFAULT_CONTROLLER_BINDINGS: ControllerBindings = {
  FIRE: 7, // RT
  AIM_FOCUS: 6, // LT
  INTERACT: 0, // A
  DASH: 1, // B
  RELOAD: 2, // X
  SWITCH_WEAPON: 3, // Y
  PREV_WEAPON: 4, // LB
  NEXT_WEAPON: 5, // RB
  SPRINT: 10, // L3
  MELEE: 11, // R3
  CAMERA_RECENTER: 15, // D-Pad Right (or LT+R3 shortcut; also remappable to R3!)
  TOGGLE_OBJECTIVES: 8, // View button
  PAUSE: 9, // Menu button
  CONFIRM: 0, // A (UI context)
  CANCEL: 1, // B (UI context)
};

export interface ControllerSettings {
  leftDeadZone: number;
  rightDeadZone: number;
  moveSensitivity: number;
  aimSensitivity: number;
  cameraSensitivity: number;
  aimAssistStrength: number; // 0..1
  rightStickCameraMode: 'lt_orbit' | 'auto_follow' | 'dpad_only';
  vibrationEnabled: boolean;
  vibrationIntensity: number; // 0..1
  bindings: ControllerBindings;
}

export const DEFAULT_CONTROLLER_SETTINGS: ControllerSettings = {
  leftDeadZone: 0.14,
  rightDeadZone: 0.16,
  moveSensitivity: 1.0,
  aimSensitivity: 1.0,
  cameraSensitivity: 1.0,
  aimAssistStrength: 0.55,
  rightStickCameraMode: 'lt_orbit',
  vibrationEnabled: true,
  vibrationIntensity: 0.8,
  bindings: { ...DEFAULT_CONTROLLER_BINDINGS },
};

export interface ConnectedControllerInfo {
  connected: boolean;
  index: number;
  id: string;
  name: string;
  mapping: string;
  vibrationSupported: boolean;
}

export type MenuNavEvent =
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'CONFIRM'
  | 'CANCEL'
  | 'TAB_PREV'
  | 'TAB_NEXT';

export interface InputSnapshot {
  deviceMode: InputDeviceMode;
  moveX: number; // -1..1 analogue
  moveY: number; // -1..1 analogue (forward positive)
  moveMagnitude: number; // 0..1
  aimStickX: number;
  aimStickY: number;
  aimStickActive: boolean;
  cameraRotateInput: number; // -1..1
  cameraZoomInput: number; // -1..1
  sprintHeld: boolean;
  aimFocusHeld: boolean;
  fireHeld: boolean;
  fireJustPressed: boolean;
}
