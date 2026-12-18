import * as THREE from 'three';
import { MapBlueprint } from '../maps/GeographicData';
import { CollisionSystem } from '../utils/CollisionSystem';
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

    // Extended surrounding urban ground plane so the world blends into fog with no floating edges
    const groundGeo = new THREE.PlaneGeometry(260, 260);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#181c24',
      roughness: 0.96,
      metalness: 0.04,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Subtle tactical grid markings on central plaza
    const plazaGeo = new THREE.PlaneGeometry(11.4, 11.4);
    plazaGeo.rotateX(-Math.PI / 2);
    const plazaMat = new THREE.MeshStandardMaterial({
      color: '#232834',
      roughness: 0.88,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.y = 0.03;
    plaza.receiveShadow = true;
    this.worldGroup.add(plaza);

    // Roads & sidewalks
    const roadsGroup = this.roadGen.generate(blueprint.roads);
    this.worldGroup.add(roadsGroup);

    // Buildings
    const { group: buildingsGroup, handles } = this.buildingGen.generate(
      blueprint.buildings,
      this.collision,
    );
    this.buildingHandles = handles;
    this.worldGroup.add(buildingsGroup);

    // Props
    const propsGroup = this.decorationGen.generate(blueprint.props, this.collision);
    this.worldGroup.add(propsGroup);

    // Outer perimeter containment wall/fence posts with hazard rails
    this.buildPerimeterFence(blueprint.worldHalfSize);
  }

  buildZombieTestFacility(): void {
    this.clear();
    this.currentBlueprint = null;
    this.collision.setWorldBounds(42);
    this.collision.clearStaticColliders();

    const groundGeo = new THREE.PlaneGeometry(220, 220);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({ color: '#11151c', roughness: 0.98, metalness: 0.02 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    const rooms = [
      { label: 'ROOM 01  /  WALKER', color: '#273b32', accent: '#86efac' },
      { label: 'ROOM 02  /  RUNNER', color: '#3a3225', accent: '#facc15' },
      { label: 'ROOM 03  /  BRUTE', color: '#293647', accent: '#93c5fd' },
      { label: 'ROOM 04  /  EXPLODER', color: '#472a1e', accent: '#fdba74' },
    ];
    const centers = [-25.5, -8.5, 8.5, 25.5];
    const roomWidth = 18;
    const halfWidth = roomWidth * 0.5;
    const doorwayHalfWidth = 2.65;
    const wallHeight = 3.35;
    const wallThickness = 0.42;
    const wallMat = new THREE.MeshStandardMaterial({ color: '#525b67', roughness: 0.72, metalness: 0.28 });

    const addWall = (x: number, z: number, width: number, depth: number, id: string): void => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, depth), wallMat);
      mesh.position.set(x, wallHeight * 0.5, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.worldGroup.add(mesh);
      this.collision.addStaticCollider({
        id,
        minX: x - width * 0.5,
        maxX: x + width * 0.5,
        minZ: z - depth * 0.5,
        maxZ: z + depth * 0.5,
        height: wallHeight,
        category: 'boundary',
      });
    };

    addWall(-halfWidth, 0, wallThickness, 68, 'test-west-wall');
    addWall(halfWidth, 0, wallThickness, 68, 'test-east-wall');
    addWall(0, -34, roomWidth, wallThickness, 'test-south-wall');
    addWall(0, 34, roomWidth, wallThickness, 'test-north-wall');

    [-17, 0, 17].forEach((z, index) => {
      const sideWidth = halfWidth - doorwayHalfWidth;
      addWall(-((halfWidth + doorwayHalfWidth) * 0.5), z, sideWidth, wallThickness, `test-divider-${index}-left`);
      addWall((halfWidth + doorwayHalfWidth) * 0.5, z, sideWidth, wallThickness, `test-divider-${index}-right`);
    });

    rooms.forEach((room, index) => {
      const z = centers[index];
      const floorGeo = new THREE.PlaneGeometry(roomWidth - 0.55, 16.45);
      floorGeo.rotateX(-Math.PI / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        color: room.color, roughness: 0.92, metalness: 0.04,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.set(0, 0.035, z);
      floor.receiveShadow = true;
      this.worldGroup.add(floor);

      const markerMat = new THREE.MeshStandardMaterial({
        color: room.accent, emissive: room.accent, emissiveIntensity: 0.12,
        metalness: 0.35, roughness: 0.55,
      });
      for (const x of [-halfWidth + 0.55, halfWidth - 0.55]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.55, 0.12), markerMat);
        post.position.set(x, 1.27, z - 8.05);
        this.worldGroup.add(post);
      }

      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const context = canvas.getContext('2d');
      if (context) {
        context.fillStyle = '#0b0f14';
        context.fillRect(0, 0, 512, 128);
        context.strokeStyle = room.accent;
        context.lineWidth = 6;
        context.strokeRect(4, 4, 504, 120);
        context.fillStyle = room.accent;
        context.font = '700 38px sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(room.label, 256, 66);
      }
      const signTexture = new THREE.CanvasTexture(canvas);
      signTexture.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(5.4, 1.35),
        new THREE.MeshBasicMaterial({ map: signTexture, toneMapped: false, side: THREE.DoubleSide }),
      );
      sign.position.set(0, 2.62, z - 8.18);
      this.worldGroup.add(sign);
    });
  }

  private buildPerimeterFence(halfSize: number): void {
    const fenceGroup = new THREE.Group();
    fenceGroup.name = 'Perimeter';

    const postMat = new THREE.MeshStandardMaterial({
      color: '#3f3f46',
      roughness: 0.7,
      metalness: 0.4,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.55,
      metalness: 0.35,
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
        // Project building center onto segment from player -> camera
        const bx = fp.centerX - playerX;
        const bz = fp.centerZ - playerZ;
        const t = THREE.MathUtils.clamp((bx * camDx + bz * camDz) / camLenSq, 0, 1);
        const closestX = playerX + camDx * t;
        const closestZ = playerZ + camDz * t;

        const pad = 2.6;
        if (
          t > 0.05 &&
          t < 0.92 &&
          Math.abs(closestX - fp.centerX) < fp.width * 0.5 + pad &&
          Math.abs(closestZ - fp.centerZ) < fp.depth * 0.5 + pad
        ) {
          targetOpacity = 0.28;
        }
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
    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
    }
    this.buildingHandles = [];
    this.currentBlueprint = null;
  }
}
