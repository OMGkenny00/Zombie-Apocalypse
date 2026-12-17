export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  category: 'building' | 'prop' | 'boundary';
}

export class SpatialGrid<T extends { x: number; z: number }> {
  private cellSize: number;
  private cells = new Map<number, T[]>();

  constructor(cellSize = 4) {
    this.cellSize = cellSize;
  }

  private hash(cx: number, cz: number): number {
    // Cantor-like integer key safe for +/- 5000 cells
    return ((cx + 4096) << 14) | (cz + 4096);
  }

  clear(): void {
    this.cells.clear();
  }

  insert(item: T): void {
    const cx = Math.floor(item.x / this.cellSize);
    const cz = Math.floor(item.z / this.cellSize);
    const key = this.hash(cx, cz);
    let bucket = this.cells.get(key);
    if (!bucket) {
      bucket = [];
      this.cells.set(key, bucket);
    }
    bucket.push(item);
  }

  queryRadius(x: number, z: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCz = Math.floor((z - radius) / this.cellSize);
    const maxCz = Math.floor((z + radius) / this.cellSize);
    const rSq = radius * radius;

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.cells.get(this.hash(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          const dx = item.x - x;
          const dz = item.z - z;
          if (dx * dx + dz * dz <= rSq) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }
}

export class CollisionSystem {
  private staticColliders: BoxCollider[] = [];
  private worldHalfSize = 44;

  setWorldBounds(halfSize: number): void {
    this.worldHalfSize = halfSize;
  }

  getWorldHalfSize(): number {
    return this.worldHalfSize;
  }

  clearStaticColliders(): void {
    this.staticColliders = [];
  }

  addStaticCollider(collider: BoxCollider): void {
    this.staticColliders.push(collider);
  }

  getStaticColliders(): readonly BoxCollider[] {
    return this.staticColliders;
  }

  /**
   * Resolves a 2D circle (x, z, radius) against all static AABBs and world bounds,
   * returning corrected coordinates with smooth wall sliding.
   */
  resolveCircleMovement(x: number, z: number, radius: number): { x: number; z: number; hitWall: boolean } {
    let px = Math.max(-this.worldHalfSize + radius, Math.min(this.worldHalfSize - radius, x));
    let pz = Math.max(-this.worldHalfSize + radius, Math.min(this.worldHalfSize - radius, z));
    let hitWall = px !== x || pz !== z;

    for (let i = 0; i < this.staticColliders.length; i++) {
      const box = this.staticColliders[i];
      const closestX = Math.max(box.minX, Math.min(px, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pz, box.maxZ));

      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        hitWall = true;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          px += (dx / dist) * overlap;
          pz += (dz / dist) * overlap;
        } else {
          // Center inside AABB: push out along shallowest axis
          const leftPen = px - box.minX;
          const rightPen = box.maxX - px;
          const topPen = pz - box.minZ;
          const bottomPen = box.maxZ - pz;
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) px = box.minX - radius;
          else if (minPen === rightPen) px = box.maxX + radius;
          else if (minPen === topPen) pz = box.minZ - radius;
          else pz = box.maxZ + radius;
        }
      }
    }

    return { x: px, z: pz, hitWall };
  }

  /**
   * Checks if a 2D point collides with any static AABB (used for fast projectile/spawn validation).
   */
  pointInStaticCollider(x: number, z: number, padding = 0): BoxCollider | null {
    for (let i = 0; i < this.staticColliders.length; i++) {
      const b = this.staticColliders[i];
      if (
        x >= b.minX - padding &&
        x <= b.maxX + padding &&
        z >= b.minZ - padding &&
        z <= b.maxZ + padding
      ) {
        return b;
      }
    }
    return null;
  }

  /**
   * Segment vs static AABBs in XZ plane (for projectile wall impacts). Returns hit fraction [0..1] or null.
   */
  segmentHitStatic(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    bulletHeight = 1.0,
  ): { t: number; x: number; z: number } | null {
    let bestT = 1.0001;
    const dx = x1 - x0;
    const dz = z1 - z0;

    for (let i = 0; i < this.staticColliders.length; i++) {
      const b = this.staticColliders[i];
      if (b.height < bulletHeight * 0.45) continue;

      let tMin = 0;
      let tMax = 1;

      if (Math.abs(dx) < 1e-8) {
        if (x0 < b.minX || x0 > b.maxX) continue;
      } else {
        const invDx = 1 / dx;
        let t1 = (b.minX - x0) * invDx;
        let t2 = (b.maxX - x0) * invDx;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (Math.abs(dz) < 1e-8) {
        if (z0 < b.minZ || z0 > b.maxZ) continue;
      } else {
        const invDz = 1 / dz;
        let t1 = (b.minZ - z0) * invDz;
        let t2 = (b.maxZ - z0) * invDz;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (tMin >= 0 && tMin < bestT) {
        bestT = tMin;
      }
    }

    if (bestT <= 1.0) {
      return {
        t: bestT,
        x: x0 + dx * bestT,
        z: z0 + dz * bestT,
      };
    }
    return null;
  }
}
