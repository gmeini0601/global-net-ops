import * as THREE from 'three';
import { SUBSEA_BACKBONES } from '../data/backbones';
import type {
  BackgroundCableMeta,
  CapacityTier,
  EdgeRuntimeState,
  SubseaBackbone,
} from '../types';
import {
  GLOBE_RADIUS,
  TIER_COLORS,
  subdivideGeoJsonLine,
  subdivideLatLonPath,
  vec3ToLatLon,
} from '../utils/geo';
import {
  buildBatchedRibbonGeometry,
  createBatchedTrafficMaterial,
  createCatalogFlowMaterial,
  type BatchedTrafficMaterialHandle,
  type RibbonCurveInput,
} from './TrafficFlowShader';

interface BackboneSpatialRecord {
  backbone: SubseaBackbone;
  edgeIndex: number;
  points: THREE.Vector3[];
  midpoint: THREE.Vector3;
}

interface CutMarkerVisual {
  edgeId: string;
  mesh: THREE.Group;
}

export interface SubseaHitResult {
  kind: 'backbone' | 'catalog';
  backbone?: SubseaBackbone;
  catalogCable?: BackgroundCableMeta;
  distance: number;
}

const TIER_WIDTHS: Record<CapacityTier, number> = {
  ultra: 0.0115,
  high: 0.0088,
  medium: 0.0068,
  regional: 0.0052,
};

/**
 * Complete Subsea Cables Layer:
 * - 38 interactive major backbones at r = R + 0.007 in ONE batched ribbon draw call
 *   with 4 neon capacity tiers and live load-reactive directional light streaks
 * - All 736 real TeleGeography submarine cables loaded asynchronously at r = R + 0.004
 *   with Slerp <= 1.2° in 4 batched tier draw calls + tap hit-testing
 * - Pulsing red fracture markers on cut cables
 */
export class SubseaCablesLayer {
  public readonly group = new THREE.Group();
  private readonly catalogGroup = new THREE.Group();
  private readonly fractureGroup = new THREE.Group();

  private readonly backboneRecords: BackboneSpatialRecord[] = [];
  private readonly backboneIndexById = new Map<string, number>();
  private readonly trafficMat: BatchedTrafficMaterialHandle;
  private readonly catalogMaterials: THREE.ShaderMaterial[] = [];

  private catalogCables: BackgroundCableMeta[] = [];
  private cutCatalogIds = new Set<string>();
  private catalogCutHighlightLines = new Map<string, THREE.LineSegments>();
  private fractureMarkers = new Map<string, CutMarkerVisual>();

  private selectedId: string | null = null;
  private showAllCables = true;
  private dimmed = false;
  private dimFactor = 1.0;
  private catalogFade = 0;
  private catalogLoaded = false;
  private disposables: { dispose(): void }[] = [];

  constructor() {
    this.group.name = 'SubseaCablesLayer';
    this.catalogGroup.name = 'TeleGeographyCatalog736';
    this.fractureGroup.name = 'SubseaFractureMarkers';
    this.group.add(this.catalogGroup);
    this.group.add(this.fractureGroup);

    const maxEdges = Math.max(48, SUBSEA_BACKBONES.length);
    this.trafficMat = createBatchedTrafficMaterial(maxEdges, 1.0);
    this.disposables.push(this.trafficMat.material);

    this.buildMajorBackbones();
  }

  public get catalogCount(): number {
    return this.catalogCables.length;
  }

  public getCatalogCables(): BackgroundCableMeta[] {
    return this.catalogCables;
  }

  public setDimmed(dimmed: boolean): void {
    this.dimmed = dimmed;
  }

  public get cutCatalogCount(): number {
    return this.cutCatalogIds.size;
  }

  public isCatalogCut(id: string): boolean {
    return this.cutCatalogIds.has(id);
  }

  public setShowAllCables(show: boolean): void {
    this.showAllCables = show;
    this.catalogGroup.visible = show;
  }

  public setSelectedId(id: string | null): void {
    this.selectedId = id;
  }

  public toggleCatalogCableCut(cable: BackgroundCableMeta): boolean {
    if (this.cutCatalogIds.has(cable.id)) {
      this.cutCatalogIds.delete(cable.id);
      this.removeFractureMarker(`cat:${cable.id}`);
      const line = this.catalogCutHighlightLines.get(cable.id);
      if (line) {
        this.fractureGroup.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
        this.catalogCutHighlightLines.delete(cable.id);
      }
      return false;
    }

    this.cutCatalogIds.add(cable.id);
    // Add pulsing fracture marker at cable midpoint
    const midIdx = Math.floor(cable.hitPoints.length / 6) * 3;
    const pos = new THREE.Vector3(
      cable.hitPoints[midIdx] ?? 0,
      cable.hitPoints[midIdx + 1] ?? 0,
      cable.hitPoints[midIdx + 2] ?? 0
    );
    if (pos.lengthSq() > 0.1) {
      this.addFractureMarker(`cat:${cable.id}`, pos);
    }

    // Add dashed red overlay along its hit points
    const verts: number[] = [];
    for (let i = 0; i < cable.hitPoints.length - 3; i += 3) {
      if (Math.floor(i / 3) % 2 === 0) {
        verts.push(
          cable.hitPoints[i] * 1.001,
          cable.hitPoints[i + 1] * 1.001,
          cable.hitPoints[i + 2] * 1.001,
          cable.hitPoints[i + 3] * 1.001,
          cable.hitPoints[i + 4] * 1.001,
          cable.hitPoints[i + 5] * 1.001
        );
      }
    }
    if (verts.length >= 6) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: '#FF2A4B',
        transparent: true,
        opacity: 0.9,
      });
      const seg = new THREE.LineSegments(geo, mat);
      seg.renderOrder = 8;
      this.fractureGroup.add(seg);
      this.catalogCutHighlightLines.set(cable.id, seg);
    }
    return true;
  }

  public clearCatalogCuts(): void {
    for (const id of Array.from(this.cutCatalogIds)) {
      this.removeFractureMarker(`cat:${id}`);
      const line = this.catalogCutHighlightLines.get(id);
      if (line) {
        this.fractureGroup.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
    }
    this.catalogCutHighlightLines.clear();
    this.cutCatalogIds.clear();
  }

  private buildMajorBackbones(): void {
    const ribbonInputs: RibbonCurveInput[] = [];
    const radius = GLOBE_RADIUS + 0.007;

    SUBSEA_BACKBONES.forEach((bb, idx) => {
      const sub = subdivideLatLonPath(bb.waypoints, radius, 1.2);
      const midPoint = sub.points[Math.floor(sub.points.length / 2)]?.clone() ?? new THREE.Vector3(radius, 0, 0);

      this.backboneRecords.push({
        backbone: bb,
        edgeIndex: idx,
        points: sub.points,
        midpoint: midPoint,
      });
      this.backboneIndexById.set(bb.id, idx);

      ribbonInputs.push({
        edgeIndex: idx,
        points: sub.points,
        cumulativeNorm: sub.cumulativeNorm,
        width: TIER_WIDTHS[bb.tier],
        arcLenRad: Math.max(0.08, sub.totalKm / 6371),
      });

      const baseUtil = bb.baseLoadTbps / Math.max(1, bb.capacityTbps);
      const baseSpeed = bb.tier === 'ultra' ? 0.28 : bb.tier === 'high' ? 0.24 : bb.tier === 'medium' ? 0.20 : 0.17;
      this.trafficMat.setEdge(idx, TIER_COLORS[bb.tier], baseUtil, 0, baseSpeed, false);
    });

    const batchedGeo = buildBatchedRibbonGeometry(ribbonInputs);
    const mesh = new THREE.Mesh(batchedGeo, this.trafficMat.material);
    mesh.name = 'MajorSubseaBackbonesBatched';
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.disposables.push(batchedGeo);
  }

  /**
   * Asynchronously loads all 736 real TeleGeography submarine cables from local public/data/cable-geo.json,
   * subdivides every segment via Slerp (<= 1.2° at r = R + 0.004), classifies into 4 realistic neon tiers,
   * and batches into 4 GPU draw calls.
   */
  public async loadCatalogAsync(onLoaded?: (count: number) => void): Promise<void> {
    try {
      const res = await fetch('/data/cable-geo.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const geojson = (await res.json()) as {
        features: Array<{
          properties: { id?: string; name?: string; feature_id?: string };
          geometry: {
            type: 'MultiLineString' | 'LineString';
            coordinates: number[][][] | number[][];
          } | null;
        }>;
      };

      const tierVerts: Record<CapacityTier, number[]> = {
        ultra: [],
        high: [],
        medium: [],
        regional: [],
      };
      const tierFlow: Record<CapacityTier, number[]> = {
        ultra: [],
        high: [],
        medium: [],
        regional: [],
      };

      const radius = GLOBE_RADIUS + 0.004;
      const metas: BackgroundCableMeta[] = [];

      for (const feat of geojson.features ?? []) {
        if (!feat.geometry) continue;
        const rawLines: number[][][] =
          feat.geometry.type === 'MultiLineString'
            ? (feat.geometry.coordinates as number[][][])
            : [feat.geometry.coordinates as number[][]];

        const id = feat.properties?.id || feat.properties?.feature_id || `tg-${metas.length}`;
        const name = feat.properties?.name || 'Subsea Cable';

        let totalKm = 0;
        const cableVerts: number[] = [];
        const cableHits: number[] = [];

        for (const line of rawLines) {
          if (!Array.isArray(line) || line.length < 2) continue;
          const sub = subdivideGeoJsonLine(line, radius, 1.2);
          totalKm += sub.totalKm;
          for (let i = 0; i < sub.vertices.length; i++) cableVerts.push(sub.vertices[i]);
          for (let i = 0; i < sub.sampledHitPoints.length; i++) cableHits.push(sub.sampledHitPoints[i]);
        }

        if (cableVerts.length < 6) continue;

        // Classify realistically into the 4 neon capacity classes based on length, region & name cues
        const { tier, estimatedTbps, region } = classifyCatalogCable(name, totalKm, cableHits);

        const targetV = tierVerts[tier];
        const targetF = tierFlow[tier];
        let accumFlow = 0;
        for (let i = 0; i < cableVerts.length; i += 6) {
          const x0 = cableVerts[i];
          const y0 = cableVerts[i + 1];
          const z0 = cableVerts[i + 2];
          const x1 = cableVerts[i + 3];
          const y1 = cableVerts[i + 4];
          const z1 = cableVerts[i + 5];
          const segLen = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
          targetV.push(x0, y0, z0, x1, y1, z1);
          targetF.push(accumFlow, accumFlow + segLen);
          accumFlow += segLen;
        }

        const midIdx = Math.floor(cableHits.length / 6) * 3;
        const midVec = new THREE.Vector3(
          cableHits[midIdx] ?? radius,
          cableHits[midIdx + 1] ?? 0,
          cableHits[midIdx + 2] ?? 0
        );

        metas.push({
          id,
          name,
          tier,
          estimatedTbps,
          lengthKm: Math.round(totalKm),
          region,
          segmentCount: rawLines.length,
          midpoint: vec3ToLatLon(midVec),
          hitPoints: new Float32Array(cableHits),
        });
      }

      const tiers: { tier: CapacityTier; speed: number; opacity: number }[] = [
        { tier: 'ultra', speed: 0.22, opacity: 0.56 },
        { tier: 'high', speed: 0.19, opacity: 0.48 },
        { tier: 'medium', speed: 0.16, opacity: 0.42 },
        { tier: 'regional', speed: 0.13, opacity: 0.36 },
      ];

      for (const cfg of tiers) {
        const verts = tierVerts[cfg.tier];
        if (verts.length === 0) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.setAttribute('aFlowCoord', new THREE.Float32BufferAttribute(tierFlow[cfg.tier], 1));

        const mat = createCatalogFlowMaterial(TIER_COLORS[cfg.tier], cfg.speed, 0);
        mat.userData.targetOpacity = cfg.opacity;
        const segs = new THREE.LineSegments(geo, mat);
        segs.name = `CatalogTier_${cfg.tier}`;
        segs.renderOrder = 4;
        segs.frustumCulled = false;

        this.catalogGroup.add(segs);
        this.catalogMaterials.push(mat);
        this.disposables.push(geo, mat);
      }

      this.catalogCables = metas;
      this.catalogLoaded = true;
      this.catalogGroup.visible = this.showAllCables;
      onLoaded?.(metas.length);
    } catch (err) {
      console.warn('[SubseaCablesLayer] Catalog load fallback (major backbones still active):', err);
    }
  }

  /**
   * Syncs live simulation edge loads, rerouting yellow/red alerts, and cut fracture markers.
   */
  public syncSimulationState(edgeStates: Map<string, EdgeRuntimeState>): void {
    for (const rec of this.backboneRecords) {
      const bb = rec.backbone;
      const st = edgeStates.get(bb.id);
      const load = st ? st.utilization : bb.baseLoadTbps / Math.max(1, bb.capacityTbps);
      const alert = st ? st.alertLevel : 0;
      const baseSpeed =
        bb.tier === 'ultra' ? 0.28 : bb.tier === 'high' ? 0.24 : bb.tier === 'medium' ? 0.2 : 0.17;
      const isSelected = this.selectedId === bb.id;

      this.trafficMat.setEdge(
        rec.edgeIndex,
        TIER_COLORS[bb.tier],
        load,
        alert,
        baseSpeed,
        isSelected
      );

      if (st?.failed) {
        if (!this.fractureMarkers.has(bb.id)) {
          this.addFractureMarker(bb.id, rec.midpoint);
        }
      } else {
        this.removeFractureMarker(bb.id);
      }
    }
  }

  private addFractureMarker(edgeId: string, position: THREE.Vector3): void {
    const marker = new THREE.Group();
    const normal = position.clone().normalize();
    marker.position.copy(normal).multiplyScalar(GLOBE_RADIUS + 0.014);
    marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

    const ringGeo = new THREE.RingGeometry(0.012, 0.019, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#FF2A4B',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.renderOrder = 15;

    const pulseGeo = new THREE.RingGeometry(0.019, 0.024, 24);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: '#FF2A4B',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const pulse = new THREE.Mesh(pulseGeo, pulseMat);
    pulse.name = 'pulseRing';
    pulse.renderOrder = 14;

    const coreGeo = new THREE.CircleGeometry(0.007, 16);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.renderOrder = 16;

    marker.add(ring, pulse, core);
    this.fractureGroup.add(marker);
    this.fractureMarkers.set(edgeId, { edgeId, mesh: marker });
  }

  private removeFractureMarker(edgeId: string): void {
    const existing = this.fractureMarkers.get(edgeId);
    if (!existing) return;
    this.fractureGroup.remove(existing.mesh);
    existing.mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    this.fractureMarkers.delete(edgeId);
  }

  /**
   * Generous touch-friendly ray-to-polyline hit test on the visible front hemisphere of the globe.
   * Prioritizes major interactive backbones, then falls back to any of the 736 TeleGeography cables.
   */
  public hitTest(
    surfacePoint: THREE.Vector3,
    cameraDistance: number,
    includeCatalog: boolean
  ): SubseaHitResult | null {
    // Generous finger tolerance scaled by camera altitude
    const altitude = Math.max(0.24, cameraDistance - GLOBE_RADIUS);
    const backboneThreshold = 0.028 * altitude + 0.012;
    const catalogThreshold = 0.022 * altitude + 0.009;

    let bestBackbone: SubseaBackbone | null = null;
    let bestBbDist = backboneThreshold;

    for (const rec of this.backboneRecords) {
      const pts = rec.points;
      for (let i = 0; i < pts.length; i += 2) {
        const d = pts[i].distanceTo(surfacePoint);
        if (d < bestBbDist) {
          bestBbDist = d;
          bestBackbone = rec.backbone;
        }
      }
    }

    if (bestBackbone) {
      return { kind: 'backbone', backbone: bestBackbone, distance: bestBbDist };
    }

    if (!includeCatalog || !this.showAllCables) return null;

    let bestCatalog: BackgroundCableMeta | null = null;
    let bestCatDist = catalogThreshold;
    const px = surfacePoint.x;
    const py = surfacePoint.y;
    const pz = surfacePoint.z;

    for (const cable of this.catalogCables) {
      const arr = cable.hitPoints;
      for (let i = 0; i < arr.length; i += 3) {
        const dx = arr[i] - px;
        const dy = arr[i + 1] - py;
        const dz = arr[i + 2] - pz;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestCatDist * bestCatDist) {
          bestCatDist = Math.sqrt(dSq);
          bestCatalog = cable;
        }
      }
    }

    if (bestCatalog) {
      return { kind: 'catalog', catalogCable: bestCatalog, distance: bestCatDist };
    }

    return null;
  }

  public update(elapsedSec: number, dt: number): void {
    const targetDim = this.dimmed ? 0.28 : 1.0;
    this.dimFactor = THREE.MathUtils.lerp(
      this.dimFactor,
      targetDim,
      1 - Math.exp(-7 * Math.min(dt, 0.05))
    );
    this.trafficMat.setOpacity(this.dimFactor);
    this.trafficMat.update(elapsedSec);

    if (this.catalogLoaded && this.catalogFade < 1) {
      this.catalogFade = Math.min(1, this.catalogFade + dt * 2.2);
    }

    for (const mat of this.catalogMaterials) {
      mat.uniforms.uTime.value = elapsedSec;
      const target = (mat.userData.targetOpacity as number) ?? 0.42;
      mat.uniforms.uOpacity.value = target * this.catalogFade * (this.dimmed ? 0.25 : 1.0);
    }

    // Animate fracture marker rings
    for (const marker of this.fractureMarkers.values()) {
      const pulse = marker.mesh.getObjectByName('pulseRing') as THREE.Mesh | undefined;
      if (pulse) {
        const phase = (elapsedSec * 1.6) % 1;
        const scale = 1.0 + phase * 1.9;
        pulse.scale.set(scale, scale, 1);
        (pulse.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.75;
      }
    }
  }

  public dispose(): void {
    this.clearCatalogCuts();
    for (const id of Array.from(this.fractureMarkers.keys())) {
      this.removeFractureMarker(id);
    }
    this.disposables.forEach((d) => d.dispose());
  }
}

function classifyCatalogCable(
  name: string,
  lengthKm: number,
  hitPoints: number[]
): { tier: CapacityTier; estimatedTbps: number; region: string } {
  const lower = name.toLowerCase();
  // Deterministic hash for realistic spread within tier
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const jitter = (hash % 100) / 100;

  // Estimate region from midpoint lat/lon
  const midIdx = Math.floor(hitPoints.length / 6) * 3;
  const mid = vec3ToLatLon(
    new THREE.Vector3(hitPoints[midIdx] ?? 1, hitPoints[midIdx + 1] ?? 0, hitPoints[midIdx + 2] ?? 0)
  );
  let region = 'Global';
  if (mid.lon > -80 && mid.lon < -10 && mid.lat > 15) region = 'Nordatlantik';
  else if (mid.lon > -60 && mid.lon < 15 && mid.lat <= 15) region = 'Südatlantik';
  else if (mid.lon >= -10 && mid.lon < 45 && mid.lat > 30) region = 'Europa / Mittelmeer';
  else if (mid.lon >= 30 && mid.lon < 105 && mid.lat > -35 && mid.lat <= 32) region = 'Indischer Ozean / Rotes Meer';
  else if (mid.lon >= 105 || mid.lon < -120) region = 'Pazifik / Ostasien';
  else if (mid.lon >= -120 && mid.lon <= -60) region = 'Amerika';

  // Realistic tier assignment based on modern hyperscaler / transoceanic length & naming cues
  const isUltraName =
    /2africa|amitie|amitié|dunant|grace hopper|firmina|bifrost|echo|nuvem|apricot|marea|blue|raman|waterworth|humboldt|tonga-?fiji|capella|tamarind|ankara/.test(
      lower
    );
  const isHighName =
    /sea-me-we|peace|equiano|jupiter|sjc2|mist|iex|havfrue|celtix|ellalink|indigo|plcn|topaz|curie|monet|malbec|faster|ncp|africa-1|medusa/.test(
      lower
    );

  if (isUltraName || (lengthKm > 9500 && jitter > 0.55)) {
    return { tier: 'ultra', estimatedTbps: Math.round(250 + jitter * 160), region };
  }
  if (isHighName || (lengthKm > 4800 && jitter > 0.35)) {
    return { tier: 'high', estimatedTbps: Math.round(150 + jitter * 95), region };
  }
  if (lengthKm > 1400 || jitter > 0.58) {
    return { tier: 'medium', estimatedTbps: Math.round(80 + jitter * 68), region };
  }
  return { tier: 'regional', estimatedTbps: Math.round(18 + jitter * 58), region };
}
