import { GeoLocation } from './GeographicData';

/**
 * Converts latitude/longitude coordinates into local game-world XZ meters
 * relative to a selected geographical origin using an equirectangular projection.
 * Ready for Phase 5 OpenStreetMap / Overpass integration.
 */
export class CoordinateConverter {
  private originLat: number;
  private originLon: number;
  private metersPerDegLat = 111320;
  private metersPerDegLon: number;

  constructor(origin: Pick<GeoLocation, 'latitude' | 'longitude'>) {
    this.originLat = origin.latitude;
    this.originLon = origin.longitude;
    this.metersPerDegLon = 111320 * Math.cos((origin.latitude * Math.PI) / 180);
  }

  latLonToWorld(lat: number, lon: number): { x: number; z: number } {
    const x = (lon - this.originLon) * this.metersPerDegLon;
    const z = -(lat - this.originLat) * this.metersPerDegLat;
    return { x, z };
  }

  worldToLatLon(x: number, z: number): { latitude: number; longitude: number } {
    const longitude = this.originLon + x / this.metersPerDegLon;
    const latitude = this.originLat - z / this.metersPerDegLat;
    return { latitude, longitude };
  }
}
