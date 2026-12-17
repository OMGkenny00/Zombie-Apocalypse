import * as THREE from 'three';
import { BuildingFootprint } from '../maps/GeographicData';
import { CollisionSystem } from '../utils/CollisionSystem';

export interface BuildingMeshHandle {
  footprint: BuildingFootprint;
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  currentOpacity: number;
}

export class BuildingGenerator {
  generate(
    footprints: BuildingFootprint[],
    collision: CollisionSystem,
  ): { group: THREE.Group; handles: BuildingMeshHandle[] } {
    const root = new THREE.Group();
    root.name = 'Buildings';
    const handles: BuildingMeshHandle[] = [];

    for (const fp of footprints) {
      const bGroup = new THREE.Group();
      bGroup.position.set(fp.centerX, 0, fp.centerZ);
      bGroup.rotation.y = fp.rotationY;

      const materials: THREE.MeshStandardMaterial[] = [];

      const wallMat = new THREE.MeshStandardMaterial({
        color: fp.primaryColor,
        roughness: 0.85,
        metalness: 0.08,
        transparent: true,
        opacity: 1,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: fp.trimColor,
        roughness: 0.65,
        metalness: 0.28,
        transparent: true,
        opacity: 1,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.18,
        metalness: 0.85,
        emissive: '#334155',
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 1,
      });
      const litWindowMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        roughness: 0.3,
        metalness: 0.2,
        emissive: '#f59e0b',
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 1,
      });
      materials.push(wallMat, trimMat, glassMat, litWindowMat);

      // 1. Stone/Concrete plinth base
      const plinthH = 0.55;
      const plinthGeo = new THREE.BoxGeometry(fp.width + 0.25, plinthH, fp.depth + 0.25);
      const plinth = new THREE.Mesh(plinthGeo, trimMat);
      plinth.position.y = plinthH * 0.5;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      bGroup.add(plinth);

      // 2. Main structural body
      const bodyGeo = new THREE.BoxGeometry(fp.width, fp.height, fp.depth);
      const body = new THREE.Mesh(bodyGeo, wallMat);
      body.position.y = fp.height * 0.5 + 0.1;
      body.castShadow = true;
      body.receiveShadow = true;
      bGroup.add(body);

      // 3. Floor divider ledges & window strips per floor
      const floorHeight = fp.height / Math.max(1, fp.floors);
      for (let f = 0; f < fp.floors; f++) {
        const yFloor = 0.2 + f * floorHeight;

        // Horizontal cornice ledge between floors
        if (f > 0) {
          const ledgeGeo = new THREE.BoxGeometry(fp.width + 0.16, 0.18, fp.depth + 0.16);
          const ledge = new THREE.Mesh(ledgeGeo, trimMat);
          ledge.position.y = yFloor;
          ledge.castShadow = true;
          bGroup.add(ledge);
        }

        // Window panes on front/back and left/right facades
        const winY = yFloor + floorHeight * 0.55;
        const colsX = Math.max(2, Math.floor(fp.width / 2.3));
        const colsZ = Math.max(2, Math.floor(fp.depth / 2.3));
        const winGeo = new THREE.BoxGeometry(1.05, 1.15, 0.12);

        for (let c = 0; c < colsX; c++) {
          const wx = -fp.width * 0.5 + ((c + 0.5) / colsX) * fp.width;
          const isLit = (c + f) % 5 === 0;
          const mat = isLit ? litWindowMat : glassMat;
          for (const side of [-1, 1]) {
            const win = new THREE.Mesh(winGeo, mat);
            win.position.set(wx, winY, side * (fp.depth * 0.5 + 0.02));
            bGroup.add(win);
          }
        }

        const winSideGeo = new THREE.BoxGeometry(0.12, 1.15, 1.05);
        for (let c = 0; c < colsZ; c++) {
          const wz = -fp.depth * 0.5 + ((c + 0.5) / colsZ) * fp.depth;
          const isLit = (c + f + 2) % 6 === 0;
          const mat = isLit ? litWindowMat : glassMat;
          for (const side of [-1, 1]) {
            const win = new THREE.Mesh(winSideGeo, mat);
            win.position.set(side * (fp.width * 0.5 + 0.02), winY, wz);
            bGroup.add(win);
          }
        }
      }

      // 4. Entrance doorway facing nearest avenue (toward 0,0)
      const doorFaceZ = fp.centerZ > 0 ? -fp.depth * 0.5 - 0.04 : fp.depth * 0.5 + 0.04;
      const doorGeo = new THREE.BoxGeometry(1.6, 2.2, 0.15);
      const door = new THREE.Mesh(doorGeo, trimMat);
      door.position.set(0, 1.1, doorFaceZ);
      bGroup.add(door);

      const awningGeo = new THREE.BoxGeometry(2.4, 0.18, 0.85);
      const awning = new THREE.Mesh(awningGeo, trimMat);
      awning.position.set(0, 2.3, doorFaceZ + (fp.centerZ > 0 ? -0.35 : 0.35));
      bGroup.add(awning);

      // 5. Roof architecture (parapet + HVAC unit)
      const roofY = fp.height + 0.1;
      const roofCapGeo = new THREE.BoxGeometry(fp.width + 0.28, 0.32, fp.depth + 0.28);
      const roofCap = new THREE.Mesh(roofCapGeo, trimMat);
      roofCap.position.y = roofY + 0.16;
      roofCap.castShadow = true;
      roofCap.receiveShadow = true;
      bGroup.add(roofCap);

      // Rooftop HVAC block
      const hvacGeo = new THREE.BoxGeometry(
        Math.min(2.4, fp.width * 0.3),
        0.95,
        Math.min(2.0, fp.depth * 0.28),
      );
      const hvac = new THREE.Mesh(hvacGeo, trimMat);
      hvac.position.set(fp.width * 0.18, roofY + 0.78, -fp.depth * 0.14);
      hvac.castShadow = true;
      bGroup.add(hvac);

      root.add(bGroup);
      handles.push({
        footprint: fp,
        group: bGroup,
        materials,
        currentOpacity: 1,
      });

      // Register solid AABB collider
      collision.addStaticCollider({
        id: fp.id,
        minX: fp.centerX - fp.width * 0.5,
        maxX: fp.centerX + fp.width * 0.5,
        minZ: fp.centerZ - fp.depth * 0.5,
        maxZ: fp.centerZ + fp.depth * 0.5,
        height: fp.height,
        category: 'building',
      });
    }

    return { group: root, handles };
  }
}
