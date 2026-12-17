import * as THREE from 'three';
import { RoadSegment } from '../maps/GeographicData';

export class RoadGenerator {
  generate(roads: RoadSegment[]): THREE.Group {
    const group = new THREE.Group();
    group.name = 'Roads';

    const mainAsphaltMat = new THREE.MeshStandardMaterial({
      color: '#1e222a',
      roughness: 0.92,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const secondaryAsphaltMat = new THREE.MeshStandardMaterial({
      color: '#252a34',
      roughness: 0.94,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.75,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const crosswalkMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.8,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    for (const seg of roads) {
      if (seg.points.length < 2) continue;
      for (let i = 0; i < seg.points.length - 1; i++) {
        const a = seg.points[i];
        const b = seg.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const length = Math.hypot(dx, dz);
        if (length < 0.1) continue;

        const angle = Math.atan2(dx, dz);
        const roadGeo = new THREE.PlaneGeometry(seg.width, length);
        roadGeo.rotateX(-Math.PI / 2);
        const mat = seg.category === 'main' ? mainAsphaltMat : secondaryAsphaltMat;
        const mesh = new THREE.Mesh(roadGeo, mat);
        mesh.position.set((a.x + b.x) * 0.5, 0.025, (a.z + b.z) * 0.5);
        mesh.rotation.y = angle;
        mesh.receiveShadow = true;
        group.add(mesh);

        // Dashed center markings on main roads
        if (seg.category === 'main') {
          const dashCount = Math.floor(length / 4.2);
          const dashGeo = new THREE.PlaneGeometry(0.22, 1.8);
          dashGeo.rotateX(-Math.PI / 2);
          for (let d = 0; d < dashCount; d++) {
            const t = (d + 0.5) / dashCount;
            const px = a.x + dx * t;
            const pz = a.z + dz * t;
            // Skip inside central intersection plaza
            if (Math.abs(px) < 6.5 && Math.abs(pz) < 6.5) continue;
            const dash = new THREE.Mesh(dashGeo, stripeMat);
            dash.position.set(px, 0.04, pz);
            dash.rotation.y = angle;
            dash.receiveShadow = true;
            group.add(dash);
          }
        }
      }
    }

    // Crosswalks around the Central Plaza intersection
    const stripeGeo = new THREE.PlaneGeometry(0.55, 2.2);
    stripeGeo.rotateX(-Math.PI / 2);
    const offsets = [-3.6, -2.1, -0.7, 0.7, 2.1, 3.6];
    for (const off of offsets) {
      // North & South crosswalks
      for (const zPos of [-6.8, 6.8]) {
        const s = new THREE.Mesh(stripeGeo, crosswalkMat);
        s.position.set(off, 0.042, zPos);
        s.receiveShadow = true;
        group.add(s);
      }
      // East & West crosswalks
      for (const xPos of [-6.8, 6.8]) {
        const s = new THREE.Mesh(stripeGeo, crosswalkMat);
        s.position.set(xPos, 0.042, off);
        s.rotation.y = Math.PI / 2;
        s.receiveShadow = true;
        group.add(s);
      }
    }

    // Raised concrete sidewalk slabs under the 4 urban block quadrants
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.88,
      metalness: 0.06,
    });
    const sidewalkGeo = new THREE.BoxGeometry(24.5, 0.14, 24.5);
    const quadrantCenters = [
      [-18.2, -18.2],
      [18.2, -18.2],
      [-18.2, 18.2],
      [18.2, 18.2],
    ];
    for (const [qx, qz] of quadrantCenters) {
      const slab = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      slab.position.set(qx, 0.07, qz);
      slab.receiveShadow = true;
      group.add(slab);
    }

    return group;
  }
}
