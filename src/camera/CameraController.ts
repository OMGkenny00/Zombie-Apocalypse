import * as THREE from 'three';
import { GameSettings } from '../core/GameState';

const _desiredPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

export class CameraController {
  private camera: THREE.PerspectiveCamera;
  private targetX = 0;
  private targetZ = 0;
  private currentX = 0;
  private currentZ = 0;

  private yaw = Math.PI * 0.25; // Classic Boxhead isometric diagonal angle (45 deg)
  private targetYaw = Math.PI * 0.25;
  private distance: number;
  private targetDistance: number;
  private pitchDeg: number;
  private smoothing: number;

  private shakeIntensity = 0;
  private menuOrbitAngle = 0;

  constructor(camera: THREE.PerspectiveCamera, settings: GameSettings) {
    this.camera = camera;
    this.distance = settings.cameraDistance;
    this.targetDistance = settings.cameraDistance;
    this.pitchDeg = settings.cameraAngleDeg;
    this.smoothing = settings.cameraSmoothing;
  }

  applySettings(settings: GameSettings): void {
    this.targetDistance = THREE.MathUtils.clamp(settings.cameraDistance, 12, 36);
    this.pitchDeg = THREE.MathUtils.clamp(settings.cameraAngleDeg, 35, 75);
    this.smoothing = settings.cameraSmoothing;
  }

  setTarget(x: number, z: number, immediate = false): void {
    this.targetX = x;
    this.targetZ = z;
    if (immediate) {
      this.currentX = x;
      this.currentZ = z;
    }
  }

  rotateBy(deltaRadians: number): void {
    this.targetYaw += deltaRadians;
  }

  zoomBy(delta: number): void {
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + delta, 12, 34);
  }

  recenter(defaultDistance = 21): void {
    // Snap targetYaw to nearest equivalent 45-degree Boxhead isometric angle to avoid long spin
    const base = Math.PI * 0.25;
    const diff = ((this.targetYaw - base + Math.PI) % (Math.PI * 2)) - Math.PI;
    const wrappedDiff = diff < -Math.PI ? diff + Math.PI * 2 : diff;
    this.targetYaw = this.targetYaw - wrappedDiff;
    this.targetDistance = THREE.MathUtils.clamp(defaultDistance, 12, 34);
  }

  addShake(amount: number, enabled: boolean): void {
    if (!enabled) return;
    this.shakeIntensity = Math.min(1.2, Math.max(this.shakeIntensity, amount));
  }

  getYaw(): number {
    return this.yaw;
  }

  updateMenuDiorama(dt: number): void {
    this.menuOrbitAngle += dt * 0.14;
    const radius = 26;
    const camX = Math.sin(this.menuOrbitAngle) * radius;
    const camZ = Math.cos(this.menuOrbitAngle) * radius;
    this.camera.position.set(camX, 17.5, camZ);
    this.camera.lookAt(0, 1.5, 0);
  }

  update(dt: number): void {
    const lambda = Math.max(4, this.smoothing);
    this.currentX = THREE.MathUtils.damp(this.currentX, this.targetX, lambda, dt);
    this.currentZ = THREE.MathUtils.damp(this.currentZ, this.targetZ, lambda, dt);
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 10, dt);
    this.distance = THREE.MathUtils.damp(this.distance, this.targetDistance, 10, dt);

    const pitchRad = THREE.MathUtils.degToRad(this.pitchDeg);
    const horizDist = Math.cos(pitchRad) * this.distance;
    const vertDist = Math.sin(pitchRad) * this.distance;

    _desiredPos.set(
      this.currentX + Math.sin(this.yaw) * horizDist,
      vertDist,
      this.currentZ + Math.cos(this.yaw) * horizDist,
    );

    if (this.shakeIntensity > 0.005) {
      _desiredPos.x += (Math.random() - 0.5) * this.shakeIntensity;
      _desiredPos.y += (Math.random() - 0.5) * this.shakeIntensity * 0.5;
      _desiredPos.z += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.copy(_desiredPos);
    _lookTarget.set(this.currentX, 0.9, this.currentZ);
    this.camera.lookAt(_lookTarget);
  }
}
