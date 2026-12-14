import * as THREE from 'three';
import { mesh as topoMesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { GLOBE_RADIUS, subdivideGeoJsonLine } from '../utils/geo';

export interface CoastlinesLayerHandle {
  group: THREE.Group;
  loadAsync(): Promise<void>;
  update(dt: number): void;
  dispose(): void;
}

/**
 * Natural Earth 50m Vector Coastlines & Subtle Borders.
 * Batched into 2 single LineSegments draw calls elevated strictly to r = R + 0.002
 * with spherical Slerp subdivision so Mediterranean, Red Sea, Japan, Indonesia, UK,
 * and Scandinavia stay razor-sharp even at maximum zoom.
 */
export function createCoastlinesLayer(): CoastlinesLayerHandle {
  const group = new THREE.Group();
  group.name = 'VectorCoastlines50m';

  let coastMat: THREE.LineBasicMaterial | null = null;
  let borderMat: THREE.LineBasicMaterial | null = null;
  const disposables: { dispose(): void }[] = [];
  let targetFade = 0;
  let currentFade = 0;

  async function loadAsync(): Promise<void> {
    try {
      const res = await fetch('/data/countries-50m.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const topology = (await res.json()) as Topology<{
        countries: GeometryCollection;
        land: GeometryCollection;
      }>;

      // 1. Exterior 50m coastlines at r = R + 0.002
      const landMultiLine = topoMesh(topology, topology.objects.land);
      const coastVerts: number[] = [];
      for (const line of landMultiLine.coordinates) {
        const sub = subdivideGeoJsonLine(line, GLOBE_RADIUS + 0.002, 1.4);
        for (let i = 0; i < sub.vertices.length; i++) {
          coastVerts.push(sub.vertices[i]);
        }
      }

      const coastGeo = new THREE.BufferGeometry();
      coastGeo.setAttribute('position', new THREE.Float32BufferAttribute(coastVerts, 3));
      coastMat = new THREE.LineBasicMaterial({
        color: new THREE.Color('#22d3ee'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const coastLines = new THREE.LineSegments(coastGeo, coastMat);
      coastLines.renderOrder = 3;
      group.add(coastLines);
      disposables.push(coastGeo, coastMat);

      // 2. Subtle interior country borders at r = R + 0.0018
      const borderMultiLine = topoMesh(
        topology,
        topology.objects.countries,
        (a, b) => a !== b
      );
      const borderVerts: number[] = [];
      for (const line of borderMultiLine.coordinates) {
        const sub = subdivideGeoJsonLine(line, GLOBE_RADIUS + 0.0018, 1.8);
        for (let i = 0; i < sub.vertices.length; i++) {
          borderVerts.push(sub.vertices[i]);
        }
      }

      const borderGeo = new THREE.BufferGeometry();
      borderGeo.setAttribute('position', new THREE.Float32BufferAttribute(borderVerts, 3));
      borderMat = new THREE.LineBasicMaterial({
        color: new THREE.Color('#38bdf8'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const borderLines = new THREE.LineSegments(borderGeo, borderMat);
      borderLines.renderOrder = 2;
      group.add(borderLines);
      disposables.push(borderGeo, borderMat);

      targetFade = 1;
    } catch (err) {
      console.warn('[CoastlinesLayer] Failed to load 50m coastlines (continuing gracefully):', err);
    }
  }

  return {
    group,
    loadAsync,
    update(dt: number) {
      if (currentFade < targetFade) {
        currentFade = Math.min(1, currentFade + dt * 2.8);
        if (coastMat) coastMat.opacity = currentFade * 0.62;
        if (borderMat) borderMat.opacity = currentFade * 0.16;
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
