import * as THREE from 'three';
import { MapBlueprint } from '../maps/GeographicData';
import { CollisionSystem } from '../utils/CollisionSystem';
import { TEST_GRID, TEST_ROOMS } from '../data/TestRoster';
import { BuildingGenerator, BuildingMeshHandle } from './BuildingGenerator';
import { DecorationGenerator } from './DecorationGenerator';
import { RoadGenerator } from './RoadGenerator';

export class WorldManager {
  readonly worldGroup = new THREE.Group();
  private roadGen = new RoadGenerator();
  private buildingGen = new BuildingGenerator();
  private decorationGen = new DecorationGenerator();
  private buildingHandles: BuildingMeshHandle[] = [];
  private currentBlueprint: MapBlueprint | null = null;

  constructor(private scene: THREE.Scene, private collision: CollisionSystem) {
    this.worldGroup.name = 'WorldRoot';
    this.scene.add(this.worldGroup);
  }

  buildFromBlueprint(blueprint: MapBlueprint): void {
    this.clear();
    this.currentBlueprint = blueprint;
    this.collision.setWorldBounds(blueprint.worldHalfSize);
    this.collision.clearStaticColliders();

    const groundGeo = new THREE.PlaneGeometry(260, 260);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#181c24', roughness: 0.96, metalness: 0.04,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    const plazaGeo = new THREE.PlaneGeometry(11.4, 11.4);
    plazaGeo.rotateX(-Math.PI / 2);
    const plazaMat = new THREE.MeshStandardMaterial({
      color: '#232834', roughness: 0.88, metalness: 0.08,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.y = 0.03;
    plaza.receiveShadow = true;
    this.worldGroup.add(plaza);

    const roadsGroup = this.roadGen.generate(blueprint.roads);
    this.worldGroup.add(roadsGroup);

    const { group: buildingsGroup, handles } = this.buildingGen.generate(
      blueprint.buildings, this.collision,
    );
    this.buildingHandles = handles;
    this.worldGroup.add(buildingsGroup);

    const propsGroup = this.decorationGen.generate(blueprint.props, this.collision);
    this.worldGroup.add(propsGroup);
    this.buildPerimeterFence(blueprint.worldHalfSize);
  }

  buildZombieTestFacility(): void {
    this.clear();
    this.currentBlueprint = null;
    this.collision.setWorldBounds(TEST_GRID.worldHalfSize);
    this.collision.clearStaticColliders();

    const totalWidth = TEST_GRID.columns * TEST_GRID.roomWidth;
    const totalDepth = TEST_GRID.rows * TEST_GRID.roomDepth;
    const halfWidth = totalWidth * 0.5;
    const halfDepth = totalDepth * 0.5;
    const doorwayWidth = TEST_GRID.doorwayWidth;
    const wallHeight = 4.2;
    const wallThickness = 0.42;

    const groundGeo = new THREE.PlaneGeometry(totalWidth + 24, totalDepth + 24);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#11151c', roughness: 0.98, metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    const wallMat = new THREE.MeshStandardMaterial({
      color: '#525b67', roughness: 0.72, metalness: 0.28,
    });
    let wallSerial = 0;
    const addWall = (x: number, z: number, width: number, depth: number): void => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, depth), wallMat);
      mesh.position.set(x, wallHeight * 0.5, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.worldGroup.add(mesh);
      this.collision.addStaticCollider({
        id: `test-grid-wall-${wallSerial++}`,
        minX: x - width * 0.5,
        maxX: x + width * 0.5,
        minZ: z - depth * 0.5,
        maxZ: z + depth * 0.5,
        height: wallHeight,
        category: 'boundary',
      });
    };

    // Outer containment walls.
    addWall(-halfWidth, 0, wallThickness, totalDepth);
    addWall(halfWidth, 0, wallThickness, totalDepth);
    addWall(0, -halfDepth, totalWidth, wallThickness);
    addWall(0, halfDepth, totalWidth, wallThickness);

    const verticalSegment = (TEST_GRID.roomDepth - doorwayWidth) * 0.5;
    for (let column = 1; column < TEST_GRID.columns; column++) {
      const x = -halfWidth + column * TEST_GRID.roomWidth;
      for (let row = 0; row < TEST_GRID.rows; row++) {
        const centerZ = (row - (TEST_GRID.rows - 1) / 2) * TEST_GRID.roomDepth;
        const offset = doorwayWidth * 0.5 + verticalSegment * 0.5;
        addWall(x, centerZ - offset, wallThickness, verticalSegment);
        addWall(x, centerZ + offset, wallThickness, verticalSegment);
      }
    }

    const horizontalSegment = (TEST_GRID.roomWidth - doorwayWidth) * 0.5;
    for (let row = 1; row < TEST_GRID.rows; row++) {
      const z = -halfDepth + row * TEST_GRID.roomDepth;
      for (let column = 0; column < TEST_GRID.columns; column++) {
        const centerX = (column - (TEST_GRID.columns - 1) / 2) * TEST_GRID.roomWidth;
        const offset = doorwayWidth * 0.5 + horizontalSegment * 0.5;
        addWall(centerX - offset, z, horizontalSegment, wallThickness);
        addWall(centerX + offset, z, horizontalSegment, wallThickness);
      }
    }

    const categoryStyle: Record<string, { floor: string; accent: string }> = {
      basic: { floor: '#273b32', accent: '#86efac' },
      special: { floor: '#332b43', accent: '#c4b5fd' },
      heavy: { floor: '#293647', accent: '#93c5fd' },
      environmental: { floor: '#403324', accent: '#facc15' },
      boss: { floor: '#48262e', accent: '#fb7185' },
    };

    for (let index = 0; index < TEST_ROOMS.length; index++) {
      const room = TEST_ROOMS[index];
      const style = categoryStyle[room.category] ?? categoryStyle.special;
      const floorGeo = new THREE.PlaneGeometry(TEST_GRID.roomWidth - 0.48, TEST_GRID.roomDepth - 0.48);
      floorGeo.rotateX(-Math.PI / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        color: style.floor, roughness: 0.92, metalness: 0.04,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.set(room.centerX, 0.035, room.centerZ);
      floor.receiveShadow = true;
      this.worldGroup.add(floor);

      const markerMat = new THREE.MeshStandardMaterial({
        color: style.accent, emissive: style.accent, emissiveIntensity: 0.12,
        metalness: 0.35, roughness: 0.55,
      });
      for (const xSign of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), markerMat);
        post.position.set(
          room.centerX + xSign * (TEST_GRID.roomWidth * 0.5 - 0.55),
          1.3,
          room.centerZ - TEST_GRID.roomDepth * 0.5 + 0.72,
        );
        this.worldGroup.add(post);
      }

      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const context = canvas.getContext('2d');
      if (context) {
        context.fillStyle = '#0b0f14';
        context.fillRect(0, 0, 512, 128);
        context.strokeStyle = style.accent;
        context.lineWidth = 6;
        context.strokeRect(4, 4, 504, 120);
        context.fillStyle = style.accent;
        context.font = '700 30px sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        const label = `${String(index + 1).padStart(2, '0')}  /  ${room.label.toUpperCase()}`;
        context.fillText(label.length > 26 ? `${label.slice(0, 23)}…` : label, 256, 66);
      }
      const signTexture = new THREE.CanvasTexture(canvas);
      signTexture.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(6.0, 1.5),
        new THREE.MeshBasicMaterial({ map: signTexture, toneMapped: false, side: THREE.DoubleSide }),
      );
      sign.position.set(room.centerX, 3.15, room.centerZ - TEST_GRID.roomDepth * 0.5 + 0.3);
      this.worldGroup.add(sign);
    }
  }

  private buildPerimeterFence(halfSize: number): void {
    const fenceGroup = new THREE.Group();
    fenceGroup.name = 'Perimeter';

    const postMat = new THREE.MeshStandardMaterial({
      color: '#3f3f46', roughness: 0.7, metalness: 0.4,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: '#b45309', roughness: 0.55, metalness: 0.35,
    });

    const postGeo = new THREE.BoxGeometry(0.38, 1.4, 0.38);
    const step = 6;
    const positions: Array<[number, number]> = [];
    for (let v = -halfSize; v <= halfSize; v += step) {
      positions.push([v, -halfSize], [v, halfSize], [-halfSize, v], [halfSize, v]);
    }

    const posts = new THREE.InstancedMesh(postGeo, postMat, positions.length);
    const dummy = new THREE.Object3D();
    positions.forEach(([px, pz], idx) => {
      dummy.position.set(px, 0.7, pz);
      dummy.updateMatrix();
      posts.setMatrixAt(idx, dummy.matrix);
    });
    posts.instanceMatrix.needsUpdate = true;
    posts.computeBoundingSphere();
    fenceGroup.add(posts);

    const railLen = halfSize * 2;
    const railHGeo = new THREE.BoxGeometry(railLen, 0.14, 0.14);
    const railVGeo = new THREE.BoxGeometry(0.14, 0.14, railLen);

    for (const side of [-1, 1]) {
      const nRail = new THREE.Mesh(railHGeo, railMat);
      nRail.position.set(0, 1.05, side * halfSize);
      fenceGroup.add(nRail);

      const eRail = new THREE.Mesh(railVGeo, railMat);
      eRail.position.set(side * halfSize, 1.05, 0);
      fenceGroup.add(eRail);
    }

    this.worldGroup.add(fenceGroup);
  }

  /**
   * Smoothly fades buildings that occlude the line-of-sight between the camera and the player.
   */
  updateBuildingOcclusion(
    cameraPos: THREE.Vector3,
    playerX: number,
    playerZ: number,
    enabled: boolean,
    dt: number,
  ): void {
    const camDx = cameraPos.x - playerX;
    const camDz = cameraPos.z - playerZ;
    const camLenSq = camDx * camDx + camDz * camDz;

    for (let i = 0; i < this.buildingHandles.length; i++) {
      const handle = this.buildingHandles[i];
      let targetOpacity = 1.0;

      if (enabled && camLenSq > 1e-4) {
        const fp = handle.footprint;
        const bx = fp.centerX - playerX;
        const bz = fp.centerZ - playerZ;
        const t = THREE.MathUtils.clamp((bx * camDx + bz * camDz) / camLenSq, 0, 1);
        const closestX = playerX + camDx * t;
        const closestZ = playerZ + camDz * t;
        const pad = 2.6;
        if (
          t > 0.05 && t < 0.92 &&
          Math.abs(closestX - fp.centerX) < fp.width * 0.5 + pad &&
          Math.abs(closestZ - fp.centerZ) < fp.depth * 0.5 + pad
        ) targetOpacity = 0.28;
      }

      if (Math.abs(handle.currentOpacity - targetOpacity) > 0.01) {
        handle.currentOpacity = THREE.MathUtils.damp(handle.currentOpacity, targetOpacity, 10, dt);
        for (const mat of handle.materials) {
          mat.opacity = handle.currentOpacity;
          mat.depthWrite = handle.currentOpacity > 0.85;
        }
      }
    }
  }

  getBlueprint(): MapBlueprint | null {
    return this.currentBlueprint;
  }

  clear(): void {
    this.buildingHandles = [];
    this.worldGroup.clear();
  }
}
