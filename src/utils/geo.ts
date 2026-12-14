import * as THREE from 'three';

export const GLOBE_RADIUS = 1.0;
export const EARTH_RADIUS_KM = 6371;
export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

/**
 * Exact equirectangular spherical mapping matching Three.js SphereGeometry UV layout:
 * lon = 0° (Prime Meridian) -> +X, lon = +90°E -> -Z, lon = -90°W -> +Z, lat = +90°N -> +Y.
 */
export function latLonToVec3(lat: number, lon: number, radius = GLOBE_RADIUS, out?: THREE.Vector3): THREE.Vector3 {
  const phi = (90 - lat) * DEG2RAD;
  const theta = (lon + 180) * DEG2RAD;
  const sinPhi = Math.sin(phi);
  const x = -radius * sinPhi * Math.cos(theta);
  const y = radius * Math.cos(phi);
  const z = radius * sinPhi * Math.sin(theta);
  if (out) return out.set(x, y, z);
  return new THREE.Vector3(x, y, z);
}

/**
 * Inverse mapping from 3D world point on/near sphere to geographic [lat, lon] degrees.
 */
export function vec3ToLatLon(v: THREE.Vector3): { lat: number; lon: number } {
  const r = v.length();
  if (r < 1e-6) return { lat: 0, lon: 0 };
  const lat = 90 - Math.acos(THREE.MathUtils.clamp(v.y / r, -1, 1)) * RAD2DEG;
  const theta = Math.atan2(v.z, -v.x);
  let lon = theta * RAD2DEG - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat, lon };
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat * 0.5) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon * 0.5) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Slerp between two unit vectors a and b by parameter t in [0, 1].
 */
export function slerpUnit(a: THREE.Vector3, b: THREE.Vector3, t: number, out = new THREE.Vector3()): THREE.Vector3 {
  const dot = THREE.MathUtils.clamp(a.dot(b), -1, 1);
  if (dot > 0.999995) {
    return out.copy(a).lerp(b, t).normalize();
  }
  if (dot < -0.999995) {
    // Near-antipodal fallback: pick an orthogonal axis
    const axis = Math.abs(a.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    axis.cross(a).normalize();
    return out.copy(a).applyAxisAngle(axis, Math.PI * t).normalize();
  }
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);
  const wA = Math.sin((1 - t) * omega) / sinOmega;
  const wB = Math.sin(t * omega) / sinOmega;
  return out.set(
    a.x * wA + b.x * wB,
    a.y * wA + b.y * wB,
    a.z * wA + b.z * wB
  );
}

/**
 * Great-circle Slerp subdivision guaranteeing every segment spans at most `maxStepDeg` (default 1.2°)
 * and remains strictly elevated at `radius` so NO cable ever clips below the globe surface!
 * Accepts waypoints in [lat, lon] order.
 */
export function subdivideLatLonPath(
  waypoints: [number, number][],
  radius: number,
  maxStepDeg = 1.2
): { points: THREE.Vector3[]; cumulativeNorm: number[]; totalKm: number } {
  if (waypoints.length === 0) {
    return { points: [], cumulativeNorm: [], totalKm: 0 };
  }

  const unitPts = waypoints.map(([lat, lon]) => latLonToVec3(lat, lon, 1.0));
  const points: THREE.Vector3[] = [];
  const cumRad: number[] = [];
  let totalRad = 0;

  points.push(unitPts[0].clone().multiplyScalar(radius));
  cumRad.push(0);

  const tmp = new THREE.Vector3();
  for (let i = 0; i < unitPts.length - 1; i++) {
    const a = unitPts[i];
    const b = unitPts[i + 1];
    const dot = THREE.MathUtils.clamp(a.dot(b), -1, 1);
    const omega = Math.acos(dot);
    if (omega < 1e-6) continue;
    const deg = omega * RAD2DEG;
    const steps = Math.max(1, Math.ceil(deg / maxStepDeg));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      slerpUnit(a, b, t, tmp);
      points.push(tmp.clone().multiplyScalar(radius));
      totalRad += omega / steps;
      cumRad.push(totalRad);
    }
  }

  const invTotal = totalRad > 1e-6 ? 1 / totalRad : 1;
  const cumulativeNorm = cumRad.map((d) => d * invTotal);
  return {
    points,
    cumulativeNorm,
    totalKm: totalRad * EARTH_RADIUS_KM,
  };
}

/**
 * Great-circle Slerp subdivision for GeoJSON [lon, lat] arrays.
 * Returns flat Float32Array of line segment pairs (x0,y0,z0, x1,y1,z1, ...) for batched LineSegments.
 */
export function subdivideGeoJsonLine(
  coords: number[][],
  radius: number,
  maxStepDeg = 1.2
): { vertices: number[]; totalKm: number; sampledHitPoints: number[] } {
  const vertices: number[] = [];
  const sampledHitPoints: number[] = [];
  let totalRad = 0;

  if (coords.length < 2) {
    return { vertices, totalKm: 0, sampledHitPoints };
  }

  const prev = new THREE.Vector3();
  const next = new THREE.Vector3();
  const cur = new THREE.Vector3();
  const prevPt = new THREE.Vector3();

  latLonToVec3(coords[0][1], coords[0][0], 1.0, prev);
  prevPt.copy(prev).multiplyScalar(radius);
  sampledHitPoints.push(prevPt.x, prevPt.y, prevPt.z);

  let hitAccum = 0;

  for (let i = 1; i < coords.length; i++) {
    const lon = coords[i][0];
    const lat = coords[i][1];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    latLonToVec3(lat, lon, 1.0, next);
    const dot = THREE.MathUtils.clamp(prev.dot(next), -1, 1);
    const omega = Math.acos(dot);
    if (omega < 1e-6) {
      prev.copy(next);
      continue;
    }

    const deg = omega * RAD2DEG;
    // Skip clearly broken antimeridian jumps > 90 deg only if GeoJSON artifact, otherwise slerp smoothly
    const steps = Math.max(1, Math.ceil(deg / maxStepDeg));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      slerpUnit(prev, next, t, cur);
      cur.multiplyScalar(radius);
      vertices.push(prevPt.x, prevPt.y, prevPt.z, cur.x, cur.y, cur.z);
      prevPt.copy(cur);

      hitAccum += omega / steps;
      if (hitAccum >= 0.045) {
        sampledHitPoints.push(cur.x, cur.y, cur.z);
        hitAccum = 0;
      }
    }
    totalRad += omega;
    prev.copy(next);
  }

  // Always include final point in hit points
  sampledHitPoints.push(prevPt.x, prevPt.y, prevPt.z);

  return {
    vertices,
    totalKm: totalRad * EARTH_RADIUS_KM,
    sampledHitPoints,
  };
}

export const TIER_COLORS: Record<string, string> = {
  ultra: '#00F5FF',
  high: '#00FF9D',
  medium: '#3B82F6',
  regional: '#A855F7',
  terrestrial: '#FFB020',
  terrestrialHot: '#FF6B00',
  starlink: '#FF00E5',
  warning: '#FACC15',
  critical: '#FF2A4B',
};

export function tierFromTbps(tbps: number): 'ultra' | 'high' | 'medium' | 'regional' {
  if (tbps >= 250) return 'ultra';
  if (tbps >= 150) return 'high';
  if (tbps >= 80) return 'medium';
  return 'regional';
}

export function tierLabel(tier: string): string {
  switch (tier) {
    case 'ultra':
      return 'ULTRA (≥ 250 Tbps)';
    case 'high':
      return 'HIGH (150–249 Tbps)';
    case 'medium':
      return 'MEDIUM (80–149 Tbps)';
    case 'regional':
      return 'REGIONAL (< 80 Tbps)';
    case 'terrestrial':
      return 'TERRESTRISCH (IXP / BACKHAUL)';
    case 'starlink':
      return 'STARLINK LEO LASER-ISL';
    default:
      return tier.toUpperCase();
  }
}
