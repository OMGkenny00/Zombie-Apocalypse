import * as THREE from 'three';
import { PropPlacement } from '../maps/GeographicData';
import { CollisionSystem } from '../utils/CollisionSystem';

export class DecorationGenerator {
  generate(props: PropPlacement[], collision: CollisionSystem): THREE.Group {
    const root = new THREE.Group();
    root.name = 'Props';

    const metalMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.4,
      metalness: 0.75,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#18181b',
      roughness: 0.9,
      metalness: 0.05,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.12,
      metalness: 0.85,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.92,
      metalness: 0.04,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.6,
      metalness: 0.15,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.88,
      metalness: 0.05,
    });
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#573b26',
      roughness: 0.95,
      metalness: 0.02,
    });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#365314',
      roughness: 0.85,
      metalness: 0.02,
    });
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fbbf24',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });

    for (const prop of props) {
      if (prop.type === 'car') {
        const car = this.buildCar(prop.color || '#991b1b', tireMat, glassMat, metalMat);
        car.position.set(prop.x, 0, prop.z);
        car.rotation.y = prop.rotationY;
        root.add(car);

        // Axis-aligned bounding approximation for collision
        const cos = Math.abs(Math.cos(prop.rotationY));
        const sin = Math.abs(Math.sin(prop.rotationY));
        const halfW = 1.05 * cos + 2.15 * sin;
        const halfD = 1.05 * sin + 2.15 * cos;
        collision.addStaticCollider({
          id: prop.id,
          minX: prop.x - halfW,
          maxX: prop.x + halfW,
          minZ: prop.z - halfD,
          maxZ: prop.z + halfD,
          height: 1.45,
          category: 'prop',
        });
      } else if (prop.type === 'streetlight') {
        const lamp = this.buildStreetlight(metalMat, lampBulbMat);
        lamp.position.set(prop.x, 0.14, prop.z);
        lamp.rotation.y = prop.rotationY;
        root.add(lamp);

        collision.addStaticCollider({
          id: prop.id,
          minX: prop.x - 0.28,
          maxX: prop.x + 0.28,
          minZ: prop.z - 0.28,
          maxZ: prop.z + 0.28,
          height: 4.8,
          category: 'prop',
        });
      } else if (prop.type === 'tree') {
        const tree = this.buildTree(trunkMat, foliageMat, prop.scale ?? 1);
        tree.position.set(prop.x, 0.14, prop.z);
        tree.rotation.y = prop.rotationY;
        root.add(tree);

        collision.addStaticCollider({
          id: prop.id,
          minX: prop.x - 0.45,
          maxX: prop.x + 0.45,
          minZ: prop.z - 0.45,
          maxZ: prop.z + 0.45,
          height: 4.2,
          category: 'prop',
        });
      } else if (prop.type === 'barrier') {
        const barrier = this.buildBarrier(concreteMat, hazardMat);
        barrier.position.set(prop.x, 0, prop.z);
        barrier.rotation.y = prop.rotationY;
        root.add(barrier);

        const cos = Math.abs(Math.cos(prop.rotationY));
        const sin = Math.abs(Math.sin(prop.rotationY));
        const hw = 1.4 * cos + 0.45 * sin;
        const hd = 1.4 * sin + 0.45 * cos;
        collision.addStaticCollider({
          id: prop.id,
          minX: prop.x - hw,
          maxX: prop.x + hw,
          minZ: prop.z - hd,
          maxZ: prop.z + hd,
          height: 0.95,
          category: 'prop',
        });
      } else if (prop.type === 'crate') {
        const crate = this.buildCrate(woodMat, metalMat);
        crate.position.set(prop.x, 0, prop.z);
        crate.rotation.y = prop.rotationY;
        root.add(crate);

        collision.addStaticCollider({
          id: prop.id,
          minX: prop.x - 0.65,
          maxX: prop.x + 0.65,
          minZ: prop.z - 0.65,
          maxZ: prop.z + 0.65,
          height: 1.1,
          category: 'prop',
        });
      }
    }

    return root;
  }

  private buildCar(
    paintColor: string,
    tireMat: THREE.Material,
    glassMat: THREE.Material,
    metalMat: THREE.Material,
  ): THREE.Group {
    const g = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({
      color: paintColor,
      roughness: 0.35,
      metalness: 0.45,
    });

    // Chassis lower body
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 4.1), paintMat);
    chassis.position.y = 0.62;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    g.add(chassis);

    // Cabin upper block
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 2.05), paintMat);
    cabin.position.set(0, 1.24, -0.15);
    cabin.castShadow = true;
    g.add(cabin);

    // Windshields
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.48, 2.1), glassMat);
    windshield.position.set(0, 1.22, -0.15);
    g.add(windshield);

    // Bumpers
    const bumperGeo = new THREE.BoxGeometry(2.06, 0.24, 0.22);
    const frontBumper = new THREE.Mesh(bumperGeo, metalMat);
    frontBumper.position.set(0, 0.36, 2.06);
    g.add(frontBumper);
    const rearBumper = new THREE.Mesh(bumperGeo, metalMat);
    rearBumper.position.set(0, 0.36, -2.06);
    g.add(rearBumper);

    // 4 Blocky wheels
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelPositions: Array<[number, number, number]> = [
      [-0.96, 0.36, 1.25],
      [0.96, 0.36, 1.25],
      [-0.96, 0.36, -1.25],
      [0.96, 0.36, -1.25],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(wx, wy, wz);
      wheel.castShadow = true;
      g.add(wheel);
    }

    return g;
  }

  private buildStreetlight(metalMat: THREE.Material, bulbMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.45), metalMat);
    base.position.y = 0.15;
    g.add(base);

    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.6, 0.16), metalMat);
    pole.position.y = 2.4;
    pole.castShadow = true;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.15), metalMat);
    arm.position.set(0, 4.65, 0.5);
    g.add(arm);

    const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.52), bulbMat);
    lampHead.position.set(0, 4.54, 0.95);
    g.add(lampHead);

    return g;
  }

  private buildTree(trunkMat: THREE.Material, foliageMat: THREE.Material, scale: number): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.1, 0.55), trunkMat);
    trunk.position.y = 1.05;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const canopy1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.6, 2.3), foliageMat);
    canopy1.position.y = 2.6;
    canopy1.castShadow = true;
    g.add(canopy1);

    const canopy2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), foliageMat);
    canopy2.position.y = 3.7;
    canopy2.castShadow = true;
    g.add(canopy2);

    g.scale.setScalar(scale);
    return g;
  }

  private buildBarrier(concreteMat: THREE.Material, hazardMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.72), concreteMat);
    base.position.y = 0.225;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.5, 0.44), concreteMat);
    top.position.y = 0.68;
    top.castShadow = true;
    g.add(top);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.14, 0.46), hazardMat);
    stripe.position.y = 0.76;
    g.add(stripe);

    return g;
  }

  private buildCrate(woodMat: THREE.Material, metalMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), woodMat);
    body.position.y = 0.55;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 1.16), metalMat);
    frame.position.y = 0.98;
    g.add(frame);

    const frameLow = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 1.16), metalMat);
    frameLow.position.y = 0.12;
    g.add(frameLow);

    return g;
  }
}
