import {
  BuildingCategory,
  BuildingFootprint,
  GeoLocation,
  MapBlueprint,
  PropPlacement,
  RoadSegment,
  SpawnZone,
} from './GeographicData';

export interface IMapDataProvider {
  readonly providerName: string;
  generateBlueprint(location: GeoLocation, seed?: number): Promise<MapBlueprint>;
}

/**
 * Deterministic pseudo-random generator for reproducible procedural city districts.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BUILDING_PALETTES: Record<BuildingCategory, { body: string[]; trim: string[] }> = {
  residential: {
    body: ['#7c6f64', '#8b735b', '#6d5959', '#948979'],
    trim: ['#3f3f46', '#27272a'],
  },
  apartment: {
    body: ['#64748b', '#71717a', '#57534e', '#78716c'],
    trim: ['#334155', '#27272a'],
  },
  shop: {
    body: ['#9a6b52', '#4d6b7a', '#6b7a5e', '#8c5e58'],
    trim: ['#1e293b', '#451a03'],
  },
  warehouse: {
    body: ['#475569', '#52525b', '#44403c'],
    trim: ['#9a3412', '#334155'],
  },
  office: {
    body: ['#3f4c5c', '#4b5563', '#52606d'],
    trim: ['#1e293b', '#0f172a'],
  },
  industrial: {
    body: ['#57534e', '#4b5563', '#5c4d42'],
    trim: ['#b45309', '#292524'],
  },
  commercial: {
    body: ['#6b7280', '#78716c', '#5b6770'],
    trim: ['#18181b', '#334155'],
  },
};

export class ProceduralMapProvider implements IMapDataProvider {
  readonly providerName = 'Procedural Urban Fallback Provider';

  async generateBlueprint(location: GeoLocation, seed = 4207): Promise<MapBlueprint> {
    const rng = mulberry32(seed);
    const worldHalfSize = 44;

    // 4-block urban intersection grid centered on a wide Central Plaza (player spawn at 0,0)
    const roads: RoadSegment[] = [
      // Main N-S avenue
      {
        id: 'road-ns-center',
        category: 'main',
        width: 11,
        points: [
          { x: 0, z: -worldHalfSize },
          { x: 0, z: worldHalfSize },
        ],
      },
      // Main E-W avenue
      {
        id: 'road-ew-center',
        category: 'main',
        width: 11,
        points: [
          { x: -worldHalfSize, z: 0 },
          { x: worldHalfSize, z: 0 },
        ],
      },
      // Outer ring perimeter avenues
      {
        id: 'road-ns-west',
        category: 'secondary',
        width: 8,
        points: [
          { x: -34, z: -worldHalfSize },
          { x: -34, z: worldHalfSize },
        ],
      },
      {
        id: 'road-ns-east',
        category: 'secondary',
        width: 8,
        points: [
          { x: 34, z: -worldHalfSize },
          { x: 34, z: worldHalfSize },
        ],
      },
      {
        id: 'road-ew-north',
        category: 'secondary',
        width: 8,
        points: [
          { x: -worldHalfSize, z: -34 },
          { x: worldHalfSize, z: -34 },
        ],
      },
      {
        id: 'road-ew-south',
        category: 'secondary',
        width: 8,
        points: [
          { x: -worldHalfSize, z: 34 },
          { x: worldHalfSize, z: 34 },
        ],
      },
    ];

    const buildings: BuildingFootprint[] = [];
    const props: PropPlacement[] = [];
    const categories: BuildingCategory[] = [
      'apartment',
      'shop',
      'office',
      'warehouse',
      'commercial',
      'residential',
    ];

    // Four urban quadrants between [-30..-6] and [6..30]
    const quadrants = [
      { cx: -19, cz: -19, label: 'nw' },
      { cx: 19, cz: -19, label: 'ne' },
      { cx: -19, cz: 19, label: 'sw' },
      { cx: 19, cz: 19, label: 'se' },
    ];

    quadrants.forEach((quad, qIdx) => {
      // Split each city block into 2-3 varied buildings with walkable alleys between them
      const subOffsets =
        qIdx % 2 === 0
          ? [
              { dx: -4.2, dz: -4.2, w: 8.5, d: 8.5 },
              { dx: 5.0, dz: -4.0, w: 7.5, d: 8.0 },
              { dx: -0.5, dz: 5.2, w: 15.0, d: 7.2 },
            ]
          : [
              { dx: -4.5, dz: 0.0, w: 7.8, d: 16.0 },
              { dx: 4.8, dz: -4.4, w: 8.0, d: 7.8 },
              { dx: 4.8, dz: 4.6, w: 8.0, d: 7.8 },
            ];

      subOffsets.forEach((sub, bIdx) => {
        const cat = categories[(qIdx * 3 + bIdx + Math.floor(rng() * 3)) % categories.length];
        const floors = cat === 'office' || cat === 'apartment' ? 2 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 2);
        const height = floors * 3.1 + rng() * 0.8;
        const palette = BUILDING_PALETTES[cat];
        const primaryColor = palette.body[Math.floor(rng() * palette.body.length)];
        const trimColor = palette.trim[Math.floor(rng() * palette.trim.length)];

        buildings.push({
          id: `bldg-${quad.label}-${bIdx}`,
          category: cat,
          centerX: quad.cx + sub.dx,
          centerZ: quad.cz + sub.dz,
          width: sub.w - rng() * 0.6,
          depth: sub.d - rng() * 0.6,
          height,
          floors,
          rotationY: 0,
          roofStyle: cat === 'warehouse' ? 'industrial' : rng() > 0.4 ? 'parapet' : 'flat',
          primaryColor,
          trimColor,
          enterable: false,
        });
      });

      // Corner streetlamps & trees around each block sidewalk
      const corners = [
        { x: quad.cx - 12.2, z: quad.cz - 12.2 },
        { x: quad.cx + 12.2, z: quad.cz - 12.2 },
        { x: quad.cx - 12.2, z: quad.cz + 12.2 },
        { x: quad.cx + 12.2, z: quad.cz + 12.2 },
      ];
      corners.forEach((c, idx) => {
        if (idx % 2 === 0) {
          props.push({
            id: `lamp-${quad.label}-${idx}`,
            type: 'streetlight',
            x: c.x,
            z: c.z,
            rotationY: Math.atan2(-c.x, -c.z),
          });
        } else {
          props.push({
            id: `tree-${quad.label}-${idx}`,
            type: 'tree',
            x: c.x,
            z: c.z,
            rotationY: rng() * Math.PI * 2,
            scale: 0.9 + rng() * 0.35,
          });
        }
      });
    });

    // Abandoned parked vehicles & tactical concrete barriers along avenues (providing cover & kiting geometry)
    const carSpecs: Array<{ x: number; z: number; rot: number; color: string }> = [
      { x: -3.2, z: -16, rot: 0.08, color: '#991b1b' },
      { x: 3.4, z: 18, rot: Math.PI - 0.12, color: '#1d4ed8' },
      { x: -17, z: 3.3, rot: Math.PI / 2 + 0.06, color: '#d97706' },
      { x: 18, z: -3.4, rot: -Math.PI / 2 - 0.05, color: '#3f3f46' },
      { x: -31, z: -11, rot: 0.25, color: '#065f46' },
      { x: 31, z: 13, rot: -0.15, color: '#78350f' },
    ];
    carSpecs.forEach((car, i) => {
      props.push({
        id: `car-${i}`,
        type: 'car',
        x: car.x,
        z: car.z,
        rotationY: car.rot,
        color: car.color,
      });
    });

    const barrierSpecs: Array<{ x: number; z: number; rot: number }> = [
      { x: -8.5, z: -8.5, rot: Math.PI / 4 },
      { x: 8.5, z: 8.5, rot: Math.PI / 4 },
      { x: -8.5, z: 8.5, rot: -Math.PI / 4 },
      { x: 8.5, z: -8.5, rot: -Math.PI / 4 },
    ];
    barrierSpecs.forEach((b, i) => {
      props.push({
        id: `barrier-${i}`,
        type: 'barrier',
        x: b.x,
        z: b.z,
        rotationY: b.rot,
      });
    });

    // Crates near alleys
    const crateSpots = [
      { x: -13.5, z: -27 },
      { x: 14.5, z: -27 },
      { x: -27, z: 14 },
      { x: 27, z: -14 },
    ];
    crateSpots.forEach((c, i) => {
      props.push({
        id: `crate-${i}`,
        type: 'crate',
        x: c.x,
        z: c.z,
        rotationY: rng() * Math.PI,
      });
    });

    // 8 perimeter street zombie spawn zones around the city avenues
    const zombieSpawnZones: SpawnZone[] = [
      { x: 0, z: -38, radius: 4 },
      { x: 0, z: 38, radius: 4 },
      { x: -38, z: 0, radius: 4 },
      { x: 38, z: 0, radius: 4 },
      { x: -35, z: -35, radius: 4 },
      { x: 35, z: -35, radius: 4 },
      { x: -35, z: 35, radius: 4 },
      { x: 35, z: 35, radius: 4 },
    ];

    return {
      id: `proc-${seed}`,
      name: location.name || 'Sector 01 — Downtown Grid',
      source: 'procedural',
      worldHalfSize,
      playerSpawn: { x: 0, z: 0 },
      roads,
      buildings,
      props,
      zombieSpawnZones,
    };
  }
}
