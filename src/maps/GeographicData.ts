export interface GeoLocation {
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export type RoadCategory = 'main' | 'secondary' | 'residential' | 'pedestrian';

export interface RoadSegment {
  id: string;
  category: RoadCategory;
  width: number;
  points: Array<{ x: number; z: number }>;
}

export type BuildingCategory =
  | 'residential'
  | 'apartment'
  | 'shop'
  | 'warehouse'
  | 'office'
  | 'industrial'
  | 'commercial';

export interface BuildingFootprint {
  id: string;
  category: BuildingCategory;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  height: number;
  floors: number;
  rotationY: number;
  roofStyle: 'flat' | 'parapet' | 'pitched' | 'industrial';
  primaryColor: string;
  trimColor: string;
  enterable: boolean;
}

export type PropType = 'car' | 'streetlight' | 'tree' | 'bench' | 'barrier' | 'crate';

export interface PropPlacement {
  id: string;
  type: PropType;
  x: number;
  z: number;
  rotationY: number;
  color?: string;
  scale?: number;
}

export interface SpawnZone {
  x: number;
  z: number;
  radius: number;
}

export interface MapBlueprint {
  id: string;
  name: string;
  source: 'procedural' | 'osm' | 'custom';
  worldHalfSize: number;
  playerSpawn: { x: number; z: number };
  roads: RoadSegment[];
  buildings: BuildingFootprint[];
  props: PropPlacement[];
  zombieSpawnZones: SpawnZone[];
}
