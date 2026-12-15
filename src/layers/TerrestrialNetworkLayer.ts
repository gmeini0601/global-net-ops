import * as THREE from 'three';
import { IXP_NODES } from '../data/ixpNodes';
import { TERRESTRIAL_CORRIDORS } from '../data/terrestrialCorridors';
import type { EdgeRuntimeState, IxpNode, TerrestrialCorridor } from '../types';
import { GLOBE_RADIUS, TIER_COLORS, latLonToVec3, subdivideLatLonPath } from '../utils/geo';
import {
  buildBatchedRibbonGeometry,
  createBatchedTrafficMaterial,
  type BatchedTrafficMaterialHandle,
  type RibbonCurveInput,
} from './TrafficFlowShader';

interface CorridorSpatialRecord {
  corridor: TerrestrialCorridor;
  edgeIndex: number;
  points: THREE.Vector3[];
  midpoint: THREE.Vector3;
}

interface NodeSpatialRecord {
  node: IxpNode;
  position: THREE.Vector3;
  pointIndex: number;
}

export interface TerrestrialHitResult {
  kind: 'ixp' | 'corridor';
  node?: IxpNode;
  corridor?: TerrestrialCorridor;
  distance: number;
}

/**
 * Switchable Terrestrial Fiber & IXP Network Layer:
 * - Warm Neon-Amber / Gold-Orange (#FFB020 / #FF6B00) ribbons in 1 batched draw call
 * - 103 real global GPS nodes (Tier-1 Mega-IXPs always visible when layer active;
 *   Regional Hubs & Cable Landing Stations smoothly fade in via Smart Zoom LOD)
 * - Interactive tap inspection & cut/outage simulation for both land corridors & IXP nodes
 */
export class TerrestrialNetworkLayer {
  public readonly group = new THREE.Group();
  private readonly fractureGroup = new THREE.Group();

  private readonly corridorRecords: CorridorSpatialRecord[] = [];
  private readonly nodeRecords: NodeSpatialRecord[] = [];
  private readonly trafficMat: BatchedTrafficMaterialHandle;
  private readonly nodesPointsMat: THREE.ShaderMaterial;
  private readonly nodeStatusAttr: THREE.BufferAttribute;
  private readonly nodeSelectedAttr: THREE.BufferAttribute;

  private fractureMarkers = new Map<string, THREE.Group>();
  private selectedId: string | null = null;
  private enabled = false;
  private dimmed = false;
  private dimFactor = 1.0;
  private fade = 0;
  private zoomLodFade = 0;
  private disposables: { dispose(): void }[] = [];

  constructor() {
    this.group.name = 'TerrestrialNetworkLayer';
    this.group.visible = false;
    this.fractureGroup.name = 'TerrestrialOutageMarkers';
    this.group.add(this.fractureGroup);

    const maxEdges = Math.max(64, TERRESTRIAL_CORRIDORS.length);
    this.trafficMat = createBatchedTrafficMaterial(maxEdges, 0);
    this.disposables.push(this.trafficMat.material);

    this.buildCorridors();

    const { pointsMesh, material, statusAttr, selectedAttr } = this.buildNodes();
    this.nodesPointsMat = material;
    this.nodeStatusAttr = statusAttr;
    this.nodeSelectedAttr = selectedAttr;
    this.group.add(pointsMesh);
  }

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.group.visible = true;
  }

  public setDimmed(dimmed: boolean): void {
    this.dimmed = dimmed;
  }

  public setSelectedId(id: string | null): void {
    this.selectedId = id;
    for (const rec of this.nodeRecords) {
      this.nodeSelectedAttr.setX(rec.pointIndex, rec.node.id === id ? 1.0 : 0.0);
    }
    this.nodeSelectedAttr.needsUpdate = true;
  }

  private buildCorridors(): void {
    const ribbonInputs: RibbonCurveInput[] = [];
    const radius = GLOBE_RADIUS + 0.0056;

    TERRESTRIAL_CORRIDORS.forEach((corr, idx) => {
      const sub = subdivideLatLonPath(corr.waypoints, radius, 1.2);
      const mid = sub.points[Math.floor(sub.points.length / 2)]?.clone() ?? new THREE.Vector3(radius, 0, 0);

      this.corridorRecords.push({
        corridor: corr,
        edgeIndex: idx,
        points: sub.points,
        midpoint: mid,
      });

      const width =
        corr.corridorType === 'transcontinental'
          ? 0.0085
          : corr.corridorType === 'backbone'
            ? 0.0074
            : 0.0058;

      ribbonInputs.push({
        edgeIndex: idx,
        points: sub.points,
        cumulativeNorm: sub.cumulativeNorm,
        width,
        arcLenRad: Math.max(0.05, sub.totalKm / 6371),
      });

      const color =
        corr.corridorType === 'cls-backhaul' ? TIER_COLORS.terrestrialHot : TIER_COLORS.terrestrial;
      const load = corr.baseLoadTbps / Math.max(1, corr.capacityTbps);
      this.trafficMat.setEdge(idx, color, load, 0, 0.22, false);
    });

    const geo = buildBatchedRibbonGeometry(ribbonInputs);
    const mesh = new THREE.Mesh(geo, this.trafficMat.material);
    mesh.name = 'TerrestrialCorridorsBatched';
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.disposables.push(geo);
  }

  private buildNodes(): {
    pointsMesh: THREE.Points;
    material: THREE.ShaderMaterial;
    statusAttr: THREE.BufferAttribute;
    selectedAttr: THREE.BufferAttribute;
  } {
    const count = IXP_NODES.length;
    const positions = new Float32Array(count * 3);
    const tierCodes = new Float32Array(count); // 0 = tier1, 1 = regional, 2 = cls
    const sizes = new Float32Array(count);
    const status = new Float32Array(count); // 0 = ok, 1 = failed
    const selected = new Float32Array(count);

    const radius = GLOBE_RADIUS + 0.0095;

    IXP_NODES.forEach((node, idx) => {
      const pos = latLonToVec3(node.lat, node.lon, radius);
      positions[idx * 3] = pos.x;
      positions[idx * 3 + 1] = pos.y;
      positions[idx * 3 + 2] = pos.z;

      tierCodes[idx] = node.tier === 'tier1' ? 0 : node.tier === 'regional' ? 1 : 2;
      sizes[idx] = node.tier === 'tier1' ? 14.0 : node.tier === 'regional' ? 9.5 : 8.0;
      status[idx] = 0;
      selected[idx] = 0;

      this.nodeRecords.push({
        node,
        position: pos,
        pointIndex: idx,
      });
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aTier', new THREE.BufferAttribute(tierCodes, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    const statusAttr = new THREE.BufferAttribute(status, 1);
    const selectedAttr = new THREE.BufferAttribute(selected, 1);
    geo.setAttribute('aStatus', statusAttr);
    geo.setAttribute('aSelected', selectedAttr);

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      uniforms: {
        uTime: { value: 0 },
        uLayerFade: { value: 0 },
        uLodFade: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aTier;
        attribute float aSize;
        attribute float aStatus;
        attribute float aSelected;

        uniform float uTime;
        uniform float uLayerFade;
        uniform float uLodFade;
        uniform float uPixelRatio;

        varying float vTier;
        varying float vStatus;
        varying float vSelected;
        varying float vAlpha;

        void main() {
          vTier = aTier;
          vStatus = aStatus;
          vSelected = aSelected;

          // Tier-1 Mega-IXPs always visible when layer enabled; Regional & CLS fade in smoothly with zoom
          float lod = aTier < 0.5 ? 1.0 : uLodFade;
          // Always show failed or selected nodes regardless of zoom LOD
          if (aStatus > 0.5 || aSelected > 0.5) lod = 1.0;

          vAlpha = lod * uLayerFade;

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float pulse = 1.0 + (aStatus > 0.5 ? 0.25 * sin(uTime * 7.0) : 0.08 * sin(uTime * 2.5 + aTier));
          float boost = 1.0 + aSelected * 0.45 + aStatus * 0.3;
          float ptSize = aSize * uPixelRatio * pulse * boost * (2.35 / max(0.8, -mvPosition.z));
          gl_PointSize = vAlpha > 0.01 ? clamp(ptSize, 3.0, 34.0) : 0.0;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vTier;
        varying float vStatus;
        varying float vSelected;
        varying float vAlpha;

        void main() {
          if (vAlpha < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          vec3 colTier1 = vec3(1.0, 0.72, 0.14);   // Bright Neon-Amber #FFB020
          vec3 colReg   = vec3(1.0, 0.48, 0.08);   // Warm Gold-Orange #FF6B00
          vec3 colCls   = vec3(0.18, 0.92, 0.85);  // Cyan-Teal CLS connector
          vec3 colFail  = vec3(1.0, 0.16, 0.29);   // Alarm Red #FF2A4B

          vec3 baseCol = vTier < 0.5 ? colTier1 : (vTier < 1.5 ? colReg : colCls);
          if (vStatus > 0.5) baseCol = colFail;

          // Crisp NOC ring + glowing center dot
          float core = smoothstep(0.22, 0.06, d);
          float ring = smoothstep(0.42, 0.34, d) * smoothstep(0.24, 0.31, d);
          float halo = smoothstep(0.5, 0.08, d) * 0.45;

          vec3 col = mix(baseCol, vec3(1.0), core * 0.85 + vSelected * 0.25);
          float alpha = clamp((core + ring * 0.95 + halo) * vAlpha, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const pointsMesh = new THREE.Points(geo, material);
    pointsMesh.name = 'IxpAndClsNodes';
    pointsMesh.renderOrder = 9;
    pointsMesh.frustumCulled = false;
    this.disposables.push(geo, material);

    return { pointsMesh, material, statusAttr, selectedAttr };
  }

  public syncSimulationState(
    edgeStates: Map<string, EdgeRuntimeState>,
    failedNodes: Set<string>
  ): void {
    // Update terrestrial corridor ribbons
    for (const rec of this.corridorRecords) {
      const corr = rec.corridor;
      const st = edgeStates.get(corr.id);
      const load = st ? st.utilization : corr.baseLoadTbps / Math.max(1, corr.capacityTbps);
      const alert = st ? st.alertLevel : 0;
      const baseColor =
        corr.corridorType === 'cls-backhaul' ? TIER_COLORS.terrestrialHot : TIER_COLORS.terrestrial;
      const isSelected = this.selectedId === corr.id;

      this.trafficMat.setEdge(rec.edgeIndex, baseColor, load, alert, 0.23, isSelected);

      const markerKey = `corr:${corr.id}`;
      if (st?.failed) {
        if (!this.fractureMarkers.has(markerKey)) {
          this.addOutageMarker(markerKey, rec.midpoint);
        }
      } else {
        this.removeOutageMarker(markerKey);
      }
    }

    // Update IXP node failure statuses
    for (const rec of this.nodeRecords) {
      const failed = failedNodes.has(rec.node.id);
      this.nodeStatusAttr.setX(rec.pointIndex, failed ? 1.0 : 0.0);
      const markerKey = `ixp:${rec.node.id}`;
      if (failed) {
        if (!this.fractureMarkers.has(markerKey)) {
          this.addOutageMarker(markerKey, rec.position);
        }
      } else {
        this.removeOutageMarker(markerKey);
      }
    }
    this.nodeStatusAttr.needsUpdate = true;
  }

  private addOutageMarker(key: string, pos: THREE.Vector3): void {
    const marker = new THREE.Group();
    const normal = pos.clone().normalize();
    marker.position.copy(normal).multiplyScalar(GLOBE_RADIUS + 0.015);
    marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

    const ringGeo = new THREE.RingGeometry(0.011, 0.017, 20);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#FF2A4B',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.renderOrder = 15;

    const pulseGeo = new THREE.RingGeometry(0.017, 0.022, 20);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: '#FF6B00',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const pulse = new THREE.Mesh(pulseGeo, pulseMat);
    pulse.name = 'pulseRing';
    pulse.renderOrder = 14;

    marker.add(ring, pulse);
    this.fractureGroup.add(marker);
    this.fractureMarkers.set(key, marker);
  }

  private removeOutageMarker(key: string): void {
    const existing = this.fractureMarkers.get(key);
    if (!existing) return;
    this.fractureGroup.remove(existing);
    existing.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    this.fractureMarkers.delete(key);
  }

  /**
   * Touch-friendly hit testing for IXP nodes (prioritized) and terrestrial fiber corridors.
   */
  public hitTest(
    surfacePoint: THREE.Vector3,
    cameraDistance: number
  ): TerrestrialHitResult | null {
    if (!this.enabled) return null;

    const altitude = Math.max(0.24, cameraDistance - GLOBE_RADIUS);
    const nodeThreshold = 0.036 * altitude + 0.014;
    const corridorThreshold = 0.024 * altitude + 0.010;

    // 1. Check visible IXP / CLS nodes first
    let bestNode: IxpNode | null = null;
    let bestNodeDist = nodeThreshold;
    const regionalVisible = this.zoomLodFade > 0.25;

    for (const rec of this.nodeRecords) {
      if (rec.node.tier !== 'tier1' && !regionalVisible) continue;
      const d = rec.position.distanceTo(surfacePoint);
      if (d < bestNodeDist) {
        bestNodeDist = d;
        bestNode = rec.node;
      }
    }

    if (bestNode) {
      return { kind: 'ixp', node: bestNode, distance: bestNodeDist };
    }

    // 2. Check terrestrial fiber corridors
    let bestCorr: TerrestrialCorridor | null = null;
    let bestCorrDist = corridorThreshold;

    for (const rec of this.corridorRecords) {
      const pts = rec.points;
      for (let i = 0; i < pts.length; i += 2) {
        const d = pts[i].distanceTo(surfacePoint);
        if (d < bestCorrDist) {
          bestCorrDist = d;
          bestCorr = rec.corridor;
        }
      }
    }

    if (bestCorr) {
      return { kind: 'corridor', corridor: bestCorr, distance: bestCorrDist };
    }

    return null;
  }

  public update(elapsedSec: number, dt: number, cameraDistance: number): void {
    const targetFade = this.enabled ? 1 : 0;
    this.fade = THREE.MathUtils.lerp(this.fade, targetFade, 1 - Math.exp(-8 * Math.min(dt, 0.05)));

    if (!this.enabled && this.fade < 0.01) {
      this.group.visible = false;
      return;
    }

    // Smart Zoom LOD: smoothly reveal Regional IXPs & CLS landing points below distance 2.25
    const targetLod = THREE.MathUtils.clamp((2.28 - cameraDistance) / 0.55, 0, 1);
    this.zoomLodFade = THREE.MathUtils.lerp(
      this.zoomLodFade,
      targetLod,
      1 - Math.exp(-7 * Math.min(dt, 0.05))
    );

    const targetDim = this.dimmed ? 0.32 : 1.0;
    this.dimFactor = THREE.MathUtils.lerp(
      this.dimFactor,
      targetDim,
      1 - Math.exp(-7 * Math.min(dt, 0.05))
    );

    this.trafficMat.setOpacity(this.fade * 0.92 * this.dimFactor);
    this.trafficMat.update(elapsedSec);

    this.nodesPointsMat.uniforms.uTime.value = elapsedSec;
    this.nodesPointsMat.uniforms.uLayerFade.value = this.fade;
    this.nodesPointsMat.uniforms.uLodFade.value = this.zoomLodFade;
    this.nodesPointsMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);

    for (const marker of this.fractureMarkers.values()) {
      const pulse = marker.getObjectByName('pulseRing') as THREE.Mesh | undefined;
      if (pulse) {
        const phase = (elapsedSec * 1.7) % 1;
        const scale = 1.0 + phase * 1.85;
        pulse.scale.set(scale, scale, 1);
        (pulse.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.72;
      }
    }
  }

  public dispose(): void {
    for (const key of Array.from(this.fractureMarkers.keys())) {
      this.removeOutageMarker(key);
    }
    this.disposables.forEach((d) => d.dispose());
  }
}
