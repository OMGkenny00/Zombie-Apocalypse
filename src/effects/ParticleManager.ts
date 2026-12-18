import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scaleStart: number;
  scaleEnd: number;
  bloodDrop: boolean;
  active: boolean;
}

interface ExplosionRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
  active: boolean;
}

export class ParticleManager {
  private pool: Particle[] = [];
  private rings: ExplosionRing[] = [];
  private group = new THREE.Group();
  private muzzleLight: THREE.PointLight;
  private muzzleLightTimer = 0;

  private sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private sharedRingGeo = new THREE.RingGeometry(0.6, 1.0, 20);
  private bloodSplatGeo = new THREE.CircleGeometry(0.5, 32);
  private bloodSplats: THREE.Mesh[] = [];
  private bloodTextures: THREE.CanvasTexture[] = [];
  private readonly upVector = new THREE.Vector3(0, 1, 0);
  private readonly bloodDirection = new THREE.Vector3();
  private sharedBloodGeo = new THREE.SphereGeometry(0.5, 7, 5);

  constructor(private scene: THREE.Scene, maxParticles = 180) {
    this.group.name = 'Particles';
    this.scene.add(this.group);
    this.sharedRingGeo.rotateX(-Math.PI / 2);
    this.bloodSplatGeo.rotateX(-Math.PI / 2);
    this.bloodTextures = [
      this.createBloodTexture(17),
      this.createBloodTexture(41),
      this.createBloodTexture(83),
    ];

    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.sharedBoxGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        gravity: 0,
        scaleStart: 0.1,
        scaleEnd: 0.01,
        bloodDrop: false,
        active: false,
      });
    }

    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.sharedRingGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        life: 0,
        maxLife: 0.35,
        maxScale: 4,
        active: false,
      });
    }

    this.muzzleLight = new THREE.PointLight('#fbbf24', 0, 9, 2);
    this.scene.add(this.muzzleLight);
  }

  private createBloodTexture(seed: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) return new THREE.CanvasTexture(canvas);

    let state = seed >>> 0;
    const random = (): number => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0x100000000;
    };

    const cx = 64;
    const cy = 64;
    const gradient = context.createRadialGradient(cx, cy, 5, cx, cy, 61);
    gradient.addColorStop(0, 'rgba(48, 2, 8, 0.98)');
    gradient.addColorStop(0.34, 'rgba(91, 6, 15, 0.96)');
    gradient.addColorStop(0.7, 'rgba(126, 15, 24, 0.88)');
    gradient.addColorStop(1, 'rgba(65, 4, 10, 0.0)');

    context.save();
    context.fillStyle = gradient;
    context.beginPath();
    const points = 36;
    for (let i = 0; i < points; i++) {
      const angle = (i / points) * Math.PI * 2;
      const radius = 35 + random() * 25;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();

    for (let i = 0; i < 7; i++) {
      const angle = random() * Math.PI * 2;
      const radius = 23 + random() * 32;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      context.fillStyle = i % 2 === 0
        ? 'rgba(105, 7, 17, 0.72)'
        : 'rgba(65, 3, 9, 0.58)';
      context.beginPath();
      context.ellipse(x, y, 3 + random() * 8, 2 + random() * 6, angle, 0, Math.PI * 2);
      context.fill();
    }

    const pool = context.createRadialGradient(cx - 5, cy - 4, 2, cx, cy, 31);
    pool.addColorStop(0, 'rgba(36, 1, 5, 0.7)');
    pool.addColorStop(0.7, 'rgba(75, 3, 10, 0.38)');
    pool.addColorStop(1, 'rgba(75, 3, 10, 0)');
    context.fillStyle = pool;
    context.beginPath();
    context.ellipse(cx, cy, 31 + random() * 8, 19 + random() * 8, random() * Math.PI, 0, Math.PI * 2);
    context.fill();

    for (let i = 0; i < 11; i++) {
      const angle = random() * Math.PI * 2;
      const radius = 43 + random() * 19;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      context.fillStyle = 'rgba(76, 4, 11, 0.78)';
      context.beginPath();
      context.ellipse(x, y, 1.2 + random() * 2.6, 1 + random() * 2, angle, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: string | number,
    life: number,
    scaleStart: number,
    scaleEnd: number,
    gravity = 16,
    bloodDrop = false,
  ): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) {
        p.active = true;
        p.life = life;
        p.maxLife = life;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.gravity = gravity;
        p.scaleStart = scaleStart;
        p.scaleEnd = scaleEnd;
        p.bloodDrop = bloodDrop;

        p.mesh.geometry = bloodDrop ? this.sharedBloodGeo : this.sharedBoxGeo;
        p.mesh.position.set(x, y, z);
        if (bloodDrop) p.mesh.scale.set(scaleStart * 0.68, scaleStart * 1.35, scaleStart * 0.68);
        else p.mesh.scale.setScalar(scaleStart);
        p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.color.set(colorHex);
        mat.opacity = 1;
        p.mesh.visible = true;
        return;
      }
    }
  }

  spawnMuzzleFlash(x: number, y: number, z: number, dirX: number, dirZ: number, color: string): void {
    this.muzzleLight.position.set(x, y + 0.2, z);
    this.muzzleLight.color.set(color);
    this.muzzleLight.intensity = 4.2;
    this.muzzleLightTimer = 0.055;

    for (let i = 0; i < 6; i++) {
      const spread = 0.35;
      const spd = 6 + Math.random() * 6;
      this.spawnParticle(
        x,
        y,
        z,
        (dirX + (Math.random() - 0.5) * spread) * spd,
        (Math.random() - 0.3) * 2.5,
        (dirZ + (Math.random() - 0.5) * spread) * spd,
        i % 2 === 0 ? color : '#ffffff',
        0.09 + Math.random() * 0.06,
        0.16,
        0.02,
        0,
      );
    }
  }

  spawnBloodBurst(x: number, y: number, z: number, dirX: number, dirZ: number, count = 8, isHeadshot = false): void {
    const num = isHeadshot ? count * 2 : count;
    for (let i = 0; i < num; i++) {
      const spd = (isHeadshot ? 5.5 : 3.5) + Math.random() * 5;
      this.spawnParticle(
        x,
        y,
        z,
        dirX * spd * 0.55 + (Math.random() - 0.5) * spd,
        1.8 + Math.random() * (isHeadshot ? 5.5 : 3.5),
        dirZ * spd * 0.55 + (Math.random() - 0.5) * spd,
        i % 3 === 0 ? '#7f1d1d' : '#dc2626',
        0.28 + Math.random() * 0.25,
        isHeadshot ? 0.19 : 0.13,
        0.03,
        18,
        true,
      );
    }
  }

  private addBloodDecal(
    x: number,
    z: number,
    scaleX: number,
    scaleZ: number,
    rotation: number,
    opacity = 0.88,
  ): void {
    const texture = this.bloodTextures[Math.floor(Math.random() * this.bloodTextures.length)];
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      color: 0xffffff,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      toneMapped: false,
    });
    const splat = new THREE.Mesh(this.bloodSplatGeo, material);
    splat.position.set(x, 0.046 + Math.random() * 0.003, z);
    splat.rotation.y = rotation;
    splat.scale.set(scaleX, 1, scaleZ);
    splat.renderOrder = 2;
    this.group.add(splat);
    this.bloodSplats.push(splat);

    while (this.bloodSplats.length > 190) {
      const oldest = this.bloodSplats.shift()!;
      this.group.remove(oldest);
      (oldest.material as THREE.Material).dispose();
    }
  }

  spawnBloodSplat(x: number, z: number, scale = 1): void {
    const angle = Math.random() * Math.PI * 2;
    const mainScale = scale * (0.72 + Math.random() * 0.34);
    this.addBloodDecal(
      x + (Math.random() - 0.5) * scale * 0.16,
      z + (Math.random() - 0.5) * scale * 0.16,
      mainScale * (0.68 + Math.random() * 0.2),
      mainScale * (0.82 + Math.random() * 0.28),
      angle,
      0.86 + Math.random() * 0.1,
    );

    // Smaller satellite stains make impacts look less like a perfect stamp.
    const satelliteCount = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < satelliteCount; i++) {
      const offsetAngle = angle + (Math.random() - 0.5) * Math.PI * 1.6;
      const distance = scale * (0.22 + Math.random() * 0.42);
      const size = scale * (0.12 + Math.random() * 0.14);
      this.addBloodDecal(
        x + Math.cos(offsetAngle) * distance,
        z + Math.sin(offsetAngle) * distance,
        size * (0.7 + Math.random() * 0.5),
        size * (0.8 + Math.random() * 0.8),
        Math.random() * Math.PI * 2,
        0.62 + Math.random() * 0.2,
      );
    }
  }

  spawnBloodTrail(x: number, z: number, dirX: number, dirZ: number, intensity = 1): void {
    const angle = Math.atan2(dirX, dirZ);
    const sideX = -dirZ;
    const sideZ = dirX;
    const strength = THREE.MathUtils.clamp(intensity, 0.45, 1.2);

    // Broad smear just behind the crawler, followed by smaller broken pools and drops.
    this.addBloodDecal(
      x - dirX * 0.38,
      z - dirZ * 0.38,
      0.42 * strength,
      0.74 * strength,
      angle,
      0.84,
    );
    this.addBloodDecal(
      x - dirX * 0.72 + sideX * (Math.random() - 0.5) * 0.42,
      z - dirZ * 0.72 + sideZ * (Math.random() - 0.5) * 0.42,
      0.24 * strength,
      0.34 * strength,
      angle + (Math.random() - 0.5) * 0.5,
      0.74,
    );
    if (Math.random() < 0.86) {
      const offset = 0.9 + Math.random() * 0.42;
      this.addBloodDecal(
        x - dirX * offset + sideX * (Math.random() - 0.5) * 0.72,
        z - dirZ * offset + sideZ * (Math.random() - 0.5) * 0.72,
        0.07 + Math.random() * 0.07,
        0.09 + Math.random() * 0.1,
        Math.random() * Math.PI * 2,
        0.68,
      );
    }
  }

  clearBloodSplats(): void {
    for (const splat of this.bloodSplats) {
      this.group.remove(splat);
      (splat.material as THREE.Material).dispose();
    }
    this.bloodSplats.length = 0;
  }

  spawnWallSparks(x: number, y: number, z: number): void {
    for (let i = 0; i < 5; i++) {
      this.spawnParticle(
        x,
        y,
        z,
        (Math.random() - 0.5) * 6,
        1.5 + Math.random() * 3.5,
        (Math.random() - 0.5) * 6,
        i % 2 === 0 ? '#fde047' : '#94a3b8',
        0.18 + Math.random() * 0.12,
        0.1,
        0.01,
        14,
      );
    }
  }

  spawnDashDust(x: number, z: number): void {
    for (let i = 0; i < 6; i++) {
      this.spawnParticle(
        x + (Math.random() - 0.5) * 0.5,
        0.2,
        z + (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 2.4,
        0.8 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.4,
        '#94a3b8',
        0.28 + Math.random() * 0.12,
        0.22,
        0.04,
        -1.5,
      );
    }
  }

  spawnExplosion(x: number, y: number, z: number, radius: number): void {
    this.muzzleLight.position.set(x, y + 1.2, z);
    this.muzzleLight.color.set('#f97316');
    this.muzzleLight.intensity = 9.0;
    this.muzzleLightTimer = 0.18;

    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 9;
      const isSmoke = i > 15;
      this.spawnParticle(
        x,
        y + 0.3,
        z,
        Math.cos(ang) * spd,
        2.5 + Math.random() * 7.5,
        Math.sin(ang) * spd,
        isSmoke ? '#3f3f46' : i % 2 === 0 ? '#f97316' : '#facc15',
        isSmoke ? 0.6 : 0.35 + Math.random() * 0.2,
        isSmoke ? 0.42 : 0.32,
        isSmoke ? 0.08 : 0.04,
        isSmoke ? -2 : 12,
      );
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) {
        r.active = true;
        r.life = 0.34;
        r.maxLife = 0.34;
        r.maxScale = radius;
        r.mesh.position.set(x, 0.12, z);
        r.mesh.scale.setScalar(0.3);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
        r.mesh.visible = true;
        break;
      }
    }
  }

  update(dt: number): void {
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      if (this.muzzleLightTimer <= 0) {
        this.muzzleLight.intensity = 0;
      }
    }

    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;

      if (p.mesh.position.y < 0.05) {
        p.mesh.position.y = 0.05;
        p.vy *= -0.25;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }

      const t = 1 - p.life / p.maxLife;
      const s = THREE.MathUtils.lerp(p.scaleStart, p.scaleEnd, t);
      if (p.bloodDrop) {
        p.mesh.scale.set(s * 0.68, s * 1.35, s * 0.68);
        this.bloodDirection.set(p.vx, p.vy, p.vz);
        if (this.bloodDirection.lengthSq() > 0.05) {
          this.bloodDirection.normalize();
          p.mesh.quaternion.setFromUnitVectors(this.upVector, this.bloodDirection);
        }
      } else {
        p.mesh.scale.setScalar(s);
      }
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(0.4, r.maxScale, t));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
  }

  clear(): void {
    this.muzzleLight.intensity = 0;
    for (const p of this.pool) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    this.clearBloodSplats();
  }
}
