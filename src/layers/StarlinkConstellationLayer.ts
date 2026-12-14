import * as THREE from 'three';
import { STARLINK_GATEWAYS } from '../data/starlinkGateways';
import type { StarlinkBackupLink, StarlinkPreset } from '../types';
import {
  DEG2RAD,
  EARTH_RADIUS_KM,
  GLOBE_RADIUS,
  latLonToVec3,
  slerpUnit,
} from '../utils/geo';
import {
  createBatchedTrafficMaterial,
  type BatchedTrafficMaterialHandle,
} from './TrafficFlowShader';

interface OrbitalShellSpec {
  name: string;
  altitudeKm: number;
  inclinationDeg: number;
  planes: number;
  satsPerPlane: number;
  baseCount: number;
}

/**
 * Real Starlink LEO Orbital Shells (Standard = 6,500 satellites):
 * - Shell 1: 1,584 sats @ 550 km, 53.0° (72 planes × 22)
 * - Shell 2: 1,584 sats @ 540 km, 53.2° (72 planes × 22)
 * - Shell 3: 1,800 sats @ 530 km, 43.0° (60 planes × 30)
 * - Shell 4:   720 sats @ 570 km, 70.0° (36 planes × 20)
 * - Shell 5:   812 sats @ 560 km, 97.6° (Polar coverage, 29 planes × 28)
 */
const STARLINK_SHELLS: OrbitalShellSpec[] = [
  { name: 'Shell 1 (53.0°)', altitudeKm: 550, inclinationDeg: 53.0, planes: 72, satsPerPlane: 22, baseCount: 1584 },
  { name: 'Shell 2 (53.2°)', altitudeKm: 540, inclinationDeg: 53.2, planes: 72, satsPerPlane: 22, baseCount: 1584 },
  { name: 'Shell 3 (43.0°)', altitudeKm: 530, inclinationDeg: 43.0, planes: 60, satsPerPlane: 30, baseCount: 1800 },
  { name: 'Shell 4 (70.0°)', altitudeKm: 570, inclinationDeg: 70.0, planes: 36, satsPerPlane: 20, baseCount: 720 },
  { name: 'Shell 5 (Polar 97.6°)', altitudeKm: 560, inclinationDeg: 97.6, planes: 29, satsPerPlane: 28, baseCount: 812 },
];

/**
 * Shared orbital precession rate used identically in GLSL Vertex Shader and CPU satellite tracker.
 * Real LEO speed (~95 min orbit = 0.001095 rad/s) accelerated gently (~5.5x) to ~0.006 rad/s
 * so satellites glide calmly and realistically across continents while optical ISL handovers
 * are clearly observable without visual chaos.
 */
const NODAL_PRECESSION_RATE = 0.00032;
const BASE_ORBITAL_ANG_VEL = 0.0060;
const ALTITUDE_VEL_GRADIENT = 0.000018;

const SUBSTEPS_PER_HOP = 6;
const RIBBON_HALF_WIDTH = 0.0056;
const HANDOVER_INTERVAL_SEC = 0.22;

interface ActiveBackupTracker {
  backup: StarlinkBackupLink;
  edgeIndex: number;
  groundA: THREE.Vector3;
  groundB: THREE.Vector3;
  /** Great-circle unit anchor directions along the corridor where relay satellites are acquired */
  hopAnchors: THREE.Vector3[];
  /** Currently locked real satellite indices into satOrbits (one per hop) */
  lockedSatIndices: number[];
  /** Smooth visual handover interpolation state per hop (make-before-break transition) */
  prevPositions: THREE.Vector3[];
  handoverBlend: number[]; // 0..1 (1 = fully locked on new sat)
  /** Live world points of the entire beam path for hit-testing */
  livePathPoints: THREE.Vector3[];
  /** Starting vertex offset inside the dynamic ribbon geometry */
  vertOffset: number;
  /** Number of polyline samples along this backup link */
  sampleCount: number;
  /** Starting relay point offset in the relay Points geometry */
  relayOffset: number;
}

export interface StarlinkHitResult {
  backup: StarlinkBackupLink;
  distance: number;
}

/**
 * Massive GPU-Simulated Starlink LEO Megaconstellation with Realistic Dynamic Satellite Tracking:
 * - 2,500 / 6,500 / 9,000 satellites simulated at 0% CPU overhead in ONE GLSL Vertex Shader draw call
 * - Calm, realistic orbital motion (~5.5x real-time instead of hectic buzzing)
 * - Active Neon-Magenta (#FF00E5) Multi-Hop Optical Laser Backup dynamically locks onto REAL moving
 *   satellites in the constellation, flexing in real time as they fly along inclined orbital planes
 *   and executing smooth hysteresis handovers to approaching satellites when one exits the corridor.
 */
export class StarlinkConstellationLayer {
  public readonly group = new THREE.Group();
  private readonly constellationGroup = new THREE.Group();
  private readonly backupGroup = new THREE.Group();
  private readonly gatewayGroup = new THREE.Group();

  private satPoints: THREE.Points | null = null;
  private satMat: THREE.ShaderMaterial | null = null;
  private meshLines: THREE.LineSegments | null = null;
  private meshMat: THREE.ShaderMaterial | null = null;

  /** CPU mirror of the exact orbital parameters uploaded to GPU (stride 5: radius, inc, raan0, m0, angVel) */
  private satOrbitalData = new Float32Array(0);
  private totalSatCount = 0;

  private backupTrafficMat: BatchedTrafficMaterialHandle | null = null;
  private backupRibbonMesh: THREE.Mesh | null = null;
  private backupRelayPoints: THREE.Points | null = null;
  private backupTrackers: ActiveBackupTracker[] = [];
  private activeBackups: StarlinkBackupLink[] = [];

  private enabled = false;
  private preset: StarlinkPreset = 6500;
  private fade = 0;
  private selectedBackupId: string | null = null;
  private lastElapsedSec = 0;
  private lastHandoverCheckSec = -10;
  private totalHandovers = 0;
  private gatewayMat: THREE.ShaderMaterial;

  // Scratch vectors to avoid per-frame GC allocations
  private readonly tmpSatPos = new THREE.Vector3();
  private readonly tmpTangent = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpLeft = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpLerp = new THREE.Vector3();

  constructor(initialPreset: StarlinkPreset = 6500) {
    this.preset = initialPreset;
    this.group.name = 'StarlinkConstellationLayer';
    this.group.visible = false;
    this.group.add(this.constellationGroup);
    this.group.add(this.gatewayGroup);
    this.group.add(this.backupGroup);

    this.gatewayMat = this.buildGatewayMarkers();
    this.rebuildConstellation(initialPreset);
  }

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public get satelliteCount(): StarlinkPreset {
    return this.preset;
  }

  public get handoverCount(): number {
    return this.totalHandovers;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.group.visible = true;
  }

  public setPreset(preset: StarlinkPreset): void {
    if (this.preset === preset && this.satPoints) return;
    this.preset = preset;
    this.rebuildConstellation(preset);
    if (this.activeBackups.length > 0) {
      this.syncBackupLinks(this.activeBackups);
    }
  }

  public setSelectedBackupId(id: string | null): void {
    this.selectedBackupId = id;
    if (this.backupTrafficMat) {
      this.activeBackups.forEach((b, idx) => {
        this.backupTrafficMat!.setEdge(
          idx,
          '#FF00E5',
          1.15,
          0,
          0.52,
          b.id === this.selectedBackupId
        );
      });
    }
  }

  /**
   * Evaluates the EXACT 3D position of satellite `satIdx` at `elapsedSec`,
   * matching the GLSL Vertex Shader bit-for-bit so laser beams lock dead-center onto moving satellites.
   */
  private evalSatellitePos(satIdx: number, elapsedSec: number, out: THREE.Vector3): THREE.Vector3 {
    const base = satIdx * 5;
    const radius = this.satOrbitalData[base];
    const inc = this.satOrbitalData[base + 1];
    const raan = this.satOrbitalData[base + 2] - elapsedSec * NODAL_PRECESSION_RATE;
    const u = this.satOrbitalData[base + 3] + elapsedSec * this.satOrbitalData[base + 4];

    const cu = Math.cos(u);
    const su = Math.sin(u);
    const ci = Math.cos(inc);
    const si = Math.sin(inc);
    const cr = Math.cos(raan);
    const sr = Math.sin(raan);

    return out.set(
      (cu * cr - su * ci * sr) * radius,
      su * si * radius,
      (cu * sr + su * ci * cr) * radius
    );
  }

  /**
   * Finds the real satellite currently closest to unit direction `anchorUnit` (excluding already-used satellites
   * in the same hop chain). Uses a fast dot-product scan over the orbital parameters.
   */
  private findBestSatelliteForAnchor(
    anchorUnit: THREE.Vector3,
    elapsedSec: number,
    usedInChain: Set<number>
  ): { satIdx: number; dot: number } {
    let bestIdx = 0;
    let bestDot = -2;

    const ax = anchorUnit.x;
    const ay = anchorUnit.y;
    const az = anchorUnit.z;
    const data = this.satOrbitalData;
    const count = this.totalSatCount;

    // Step 1 checks every satellite for optimal nearest acquisition
    for (let i = 0; i < count; i++) {
      if (usedInChain.has(i)) continue;
      const base = i * 5;
      const inc = data[base + 1];
      const raan = data[base + 2] - elapsedSec * NODAL_PRECESSION_RATE;
      const u = data[base + 3] + elapsedSec * data[base + 4];

      const su = Math.sin(u);
      const si = Math.sin(inc);
      const dy = su * si;
      // Quick latitude rejection before full trig
      if (Math.abs(dy - ay) > 0.28) continue;

      const cu = Math.cos(u);
      const ci = Math.cos(inc);
      const cr = Math.cos(raan);
      const sr = Math.sin(raan);

      const dx = cu * cr - su * ci * sr;
      const dz = cu * sr + su * ci * cr;
      const dot = dx * ax + dy * ay + dz * az;

      if (dot > bestDot) {
        bestDot = dot;
        bestIdx = i;
      }
    }

    // Fallback without latitude culling if corridor is near extreme poles in Eco preset
    if (bestDot < 0.5) {
      for (let i = 0; i < count; i++) {
        if (usedInChain.has(i)) continue;
        const base = i * 5;
        const inc = data[base + 1];
        const raan = data[base + 2] - elapsedSec * NODAL_PRECESSION_RATE;
        const u = data[base + 3] + elapsedSec * data[base + 4];
        const cu = Math.cos(u);
        const su = Math.sin(u);
        const ci = Math.cos(inc);
        const si = Math.sin(inc);
        const cr = Math.cos(raan);
        const sr = Math.sin(raan);
        const dx = cu * cr - su * ci * sr;
        const dy = su * si;
        const dz = cu * sr + su * ci * cr;
        const dot = dx * ax + dy * ay + dz * az;
        if (dot > bestDot) {
          bestDot = dot;
          bestIdx = i;
        }
      }
    }

    return { satIdx: bestIdx, dot: bestDot };
  }

  private buildGatewayMarkers(): THREE.ShaderMaterial {
    const count = STARLINK_GATEWAYS.length;
    const positions = new Float32Array(count * 3);
    const radius = GLOBE_RADIUS + 0.008;

    STARLINK_GATEWAYS.forEach((gw, i) => {
      const p = latLonToVec3(gw.lat, gw.lon, radius);
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uFade: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        uniform float uFade;
        uniform float uPixelRatio;
        varying float vFade;
        void main() {
          vFade = uFade;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uFade > 0.01 ? clamp(7.5 * uPixelRatio * (2.2 / max(0.8, -mv.z)), 2.5, 16.0) : 0.0;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vFade;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float diamond = abs(uv.x) + abs(uv.y);
          float ring = smoothstep(0.45, 0.32, diamond) * smoothstep(0.16, 0.25, diamond);
          float core = smoothstep(0.20, 0.05, d);
          vec3 col = mix(vec3(1.0, 0.0, 0.90), vec3(1.0, 0.85, 1.0), core);
          gl_FragColor = vec4(col, (ring * 0.85 + core) * vFade * 0.82);
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.name = 'StarlinkGroundGateways';
    pts.renderOrder = 8;
    this.gatewayGroup.add(pts);
    return mat;
  }

  /**
   * Builds ALL N satellites (2,500 / 6,500 / 9,000) + zoom-activated optical ISL mesh lattice
   * as static orbital attributes driven by GPU Vertex Shaders (0% CPU loop for constellation).
   */
  private rebuildConstellation(targetCount: StarlinkPreset): void {
    if (this.satPoints) {
      this.constellationGroup.remove(this.satPoints);
      this.satPoints.geometry.dispose();
      this.satMat?.dispose();
    }
    if (this.meshLines) {
      this.constellationGroup.remove(this.meshLines);
      this.meshLines.geometry.dispose();
      this.meshMat?.dispose();
    }

    const scaleRatio = targetCount / 6500;

    const orbitArr: number[] = [];
    const motionArr: number[] = [];
    const dummyPos: number[] = [];
    const cpuOrbitalArr: number[] = [];

    const meshOrbitArr: number[] = [];
    const meshMotionArr: number[] = [];
    const meshDummyPos: number[] = [];

    let totalSats = 0;

    STARLINK_SHELLS.forEach((shell, shellIdx) => {
      const shellCount = Math.max(60, Math.round(shell.baseCount * scaleRatio));
      const planes = Math.max(12, Math.round(shell.planes * Math.sqrt(scaleRatio)));
      const perPlane = Math.max(8, Math.round(shellCount / planes));

      const radius = GLOBE_RADIUS + shell.altitudeKm / EARTH_RADIUS_KM;
      const incRad = shell.inclinationDeg * DEG2RAD;
      const angVel = BASE_ORBITAL_ANG_VEL + (570 - shell.altitudeKm) * ALTITUDE_VEL_GRADIENT;

      const buildMeshForShell = shellIdx < 2;

      for (let p = 0; p < planes; p++) {
        const raan = (p / planes) * Math.PI * 2 + shellIdx * 0.37;
        const phaseShift = ((p * 7) / (planes * perPlane)) * Math.PI * 2;

        for (let s = 0; s < perPlane; s++) {
          const m0 = (s / perPlane) * Math.PI * 2 + phaseShift;
          const bright = 0.65 + ((p * 13 + s * 7) % 10) * 0.035;

          orbitArr.push(radius, incRad, raan, m0);
          motionArr.push(angVel, shellIdx / 4, bright);
          dummyPos.push(0, 0, 0);
          cpuOrbitalArr.push(radius, incRad, raan, m0, angVel);
          totalSats++;

          if (buildMeshForShell && s % 2 === 0 && p % 2 === 0) {
            const mNext = (((s + 1) % perPlane) / perPlane) * Math.PI * 2 + phaseShift;
            meshOrbitArr.push(radius, incRad, raan, m0, radius, incRad, raan, mNext);
            meshMotionArr.push(angVel, shellIdx / 4, 1.0, angVel, shellIdx / 4, 1.0);
            meshDummyPos.push(0, 0, 0, 0, 0, 0);

            const nextP = (p + 1) % planes;
            const raanNext = (nextP / planes) * Math.PI * 2 + shellIdx * 0.37;
            const phaseNext = ((nextP * 7) / (planes * perPlane)) * Math.PI * 2;
            const mCross = (s / perPlane) * Math.PI * 2 + phaseNext;
            meshOrbitArr.push(radius, incRad, raan, m0, radius, incRad, raanNext, mCross);
            meshMotionArr.push(angVel, shellIdx / 4, 0.75, angVel, shellIdx / 4, 0.75);
            meshDummyPos.push(0, 0, 0, 0, 0, 0);
          }
        }
      }
    });

    this.satOrbitalData = new Float32Array(cpuOrbitalArr);
    this.totalSatCount = totalSats;

    // 1. Single GPU Draw Call for all 2,500 / 6,500 / 9,000 Starlink Satellites
    const satGeo = new THREE.BufferGeometry();
    satGeo.setAttribute('position', new THREE.Float32BufferAttribute(dummyPos, 3));
    satGeo.setAttribute('aOrbit', new THREE.Float32BufferAttribute(orbitArr, 4));
    satGeo.setAttribute('aMotion', new THREE.Float32BufferAttribute(motionArr, 3));
    satGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), GLOBE_RADIUS * 1.25);

    const satMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: this.lastElapsedSec },
        uFade: { value: this.fade },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aOrbit;
        attribute vec3 aMotion;

        uniform float uTime;
        uniform float uFade;
        uniform float uPixelRatio;

        varying float vShell;
        varying float vBright;
        varying float vFade;

        void main() {
          float radius = aOrbit.x;
          float inc = aOrbit.y;
          float raan = aOrbit.z - uTime * ${NODAL_PRECESSION_RATE.toFixed(6)};
          float u = aOrbit.w + uTime * aMotion.x;

          float cu = cos(u);
          float su = sin(u);
          float ci = cos(inc);
          float si = sin(inc);
          float cr = cos(raan);
          float sr = sin(raan);

          vec3 dir = vec3(
            cu * cr - (su * ci) * sr,
            su * si,
            cu * sr + (su * ci) * cr
          );
          vec3 worldPos = dir * radius;

          vShell = aMotion.y;
          vBright = aMotion.z;
          vFade = uFade;

          vec4 mv = modelViewMatrix * vec4(worldPos, 1.0);
          float distScale = 2.6 / max(0.65, -mv.z);
          gl_PointSize = uFade > 0.01 ? clamp(2.15 * uPixelRatio * distScale, 1.35, 5.2) : 0.0;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vShell;
        varying float vBright;
        varying float vFade;

        void main() {
          if (vFade < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float sharp = smoothstep(0.5, 0.08, d);
          vec3 coolSilver = vec3(0.86, 0.94, 1.0);
          vec3 lightMagenta = vec3(1.0, 0.62, 0.96);
          vec3 col = mix(coolSilver, lightMagenta, vShell * 0.45 + 0.12);

          float alpha = sharp * sharp * vBright * vFade * 0.88;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const satPoints = new THREE.Points(satGeo, satMat);
    satPoints.name = `StarlinkSatellites_${totalSats}`;
    satPoints.renderOrder = 10;
    satPoints.frustumCulled = false;

    this.satPoints = satPoints;
    this.satMat = satMat;
    this.constellationGroup.add(satPoints);

    // 2. Single GPU Draw Call for Zoom-Activated Optical Laser Mesh (ISL)
    const meshGeo = new THREE.BufferGeometry();
    meshGeo.setAttribute('position', new THREE.Float32BufferAttribute(meshDummyPos, 3));
    meshGeo.setAttribute('aOrbit', new THREE.Float32BufferAttribute(meshOrbitArr, 4));
    meshGeo.setAttribute('aMotion', new THREE.Float32BufferAttribute(meshMotionArr, 3));
    meshGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), GLOBE_RADIUS * 1.25);

    const meshMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: this.lastElapsedSec },
        uFade: { value: 0 },
        uZoomMesh: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aOrbit;
        attribute vec3 aMotion;
        uniform float uTime;
        uniform float uFade;
        uniform float uZoomMesh;
        varying float vAlpha;

        void main() {
          float radius = aOrbit.x;
          float inc = aOrbit.y;
          float raan = aOrbit.z - uTime * ${NODAL_PRECESSION_RATE.toFixed(6)};
          float u = aOrbit.w + uTime * aMotion.x;

          float cu = cos(u);
          float su = sin(u);
          float ci = cos(inc);
          float si = sin(inc);
          float cr = cos(raan);
          float sr = sin(raan);

          vec3 dir = vec3(
            cu * cr - (su * ci) * sr,
            su * si,
            cu * sr + (su * ci) * cr
          );
          vec3 worldPos = dir * radius;

          vec3 camDir = normalize(cameraPosition);
          float facing = smoothstep(0.25, 0.72, dot(dir, camDir));
          vAlpha = facing * uZoomMesh * uFade * aMotion.z * 0.24;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.006) discard;
          gl_FragColor = vec4(vec3(0.86, 0.45, 1.0), vAlpha);
        }
      `,
    });

    const meshLines = new THREE.LineSegments(meshGeo, meshMat);
    meshLines.name = 'StarlinkOpticalMeshISL';
    meshLines.renderOrder = 9;
    meshLines.frustumCulled = false;

    this.meshLines = meshLines;
    this.meshMat = meshMat;
    this.constellationGroup.add(meshLines);
  }

  /**
   * Initializes pre-allocated dynamic BufferGeometries for active Neon-Magenta Laser Backup Bridges.
   * Each hop locks onto REAL moving satellites in the constellation and updates dynamically every frame!
   */
  public syncBackupLinks(backups: StarlinkBackupLink[]): void {
    this.activeBackups = backups;
    this.clearBackupVisuals();
    this.totalHandovers = 0;

    if (backups.length === 0) return;

    const maxLinks = Math.max(12, backups.length);
    this.backupTrafficMat = createBatchedTrafficMaterial(maxLinks, 1.0);

    const groundR = GLOBE_RADIUS + 0.008;
    let totalRibbonVerts = 0;
    let totalRibbonIndices = 0;
    let totalRelayCount = 0;

    // 1. Acquire globally node-disjoint real satellites across ALL active backup corridors
    // so parallel bridges never collide on the same bottleneck satellite!
    const globalUsedSats = new Set<number>();

    backups.forEach((bk, idx) => {
      const aUnit = latLonToVec3(bk.fromGateway.lat, bk.fromGateway.lon, 1.0);
      const bUnit = latLonToVec3(bk.toGateway.lat, bk.toGateway.lon, 1.0);
      const groundA = aUnit.clone().multiplyScalar(groundR);
      const groundB = bUnit.clone().multiplyScalar(groundR);

      // Compute perpendicular corridor normal so multiple parallel bridges separate into distinct orbital lanes
      const corridorNormal = new THREE.Vector3().crossVectors(aUnit, bUnit);
      if (corridorNormal.lengthSq() < 1e-6) corridorNormal.set(0, 1, 0);
      corridorNormal.normalize();
      const laneOffsetSign = backups.length > 1 ? (idx % 2 === 0 ? 1 : -1) * Math.ceil((idx + 1) / 2) : 0;
      const laneOffsetRad = backups.length > 1 ? laneOffsetSign * 0.026 : 0;

      const relayCount = Math.max(3, bk.hopCount + 1);
      const hopAnchors: THREE.Vector3[] = [];
      const lockedSatIndices: number[] = [];
      const prevPositions: THREE.Vector3[] = [];
      const handoverBlend: number[] = [];

      for (let h = 0; h < relayCount; h++) {
        const t = 0.08 + (h / Math.max(1, relayCount - 1)) * 0.84;
        const anchor = slerpUnit(aUnit, bUnit, t);
        if (laneOffsetRad !== 0) {
          // Taper lane offset smoothly near the uplink/downlink gateways
          const taper = Math.sin(t * Math.PI);
          anchor.addScaledVector(corridorNormal, laneOffsetRad * taper).normalize();
        }
        hopAnchors.push(anchor);

        const match = this.findBestSatelliteForAnchor(anchor, this.lastElapsedSec, globalUsedSats);
        globalUsedSats.add(match.satIdx);
        lockedSatIndices.push(match.satIdx);
        prevPositions.push(this.evalSatellitePos(match.satIdx, this.lastElapsedSec, new THREE.Vector3()));
        handoverBlend.push(1.0);
      }

      // Segment count = Uplink (1) + ISL hops (relayCount - 1) + Downlink (1) = relayCount + 1
      const segmentCount = relayCount + 1;
      const sampleCount = segmentCount * SUBSTEPS_PER_HOP + 1;
      const livePathPoints: THREE.Vector3[] = Array.from({ length: sampleCount }, () => new THREE.Vector3());

      this.backupTrackers.push({
        backup: bk,
        edgeIndex: idx,
        groundA,
        groundB,
        hopAnchors,
        lockedSatIndices,
        prevPositions,
        handoverBlend,
        livePathPoints,
        vertOffset: totalRibbonVerts,
        sampleCount,
        relayOffset: totalRelayCount,
      });

      totalRibbonVerts += sampleCount * 2;
      totalRibbonIndices += (sampleCount - 1) * 6;
      totalRelayCount += relayCount;

      this.backupTrafficMat!.setEdge(
        idx,
        '#FF00E5',
        1.2,
        0,
        0.52,
        bk.id === this.selectedBackupId
      );
    });

    // 2. Pre-allocate dynamic batched ribbon geometry (zero GC during 60-FPS orbital tracking!)
    const positions = new Float32Array(totalRibbonVerts * 3);
    const across = new Float32Array(totalRibbonVerts);
    const progress = new Float32Array(totalRibbonVerts);
    const arcLen = new Float32Array(totalRibbonVerts);
    const edgeIndex = new Float32Array(totalRibbonVerts);
    const indices = new Uint32Array(totalRibbonIndices);

    let iOff = 0;
    for (const tr of this.backupTrackers) {
      const baseV = tr.vertOffset;
      for (let i = 0; i < tr.sampleCount; i++) {
        const vL = baseV + i * 2;
        const vR = vL + 1;
        across[vL] = -1.0;
        across[vR] = 1.0;
        edgeIndex[vL] = tr.edgeIndex;
        edgeIndex[vR] = tr.edgeIndex;

        if (i < tr.sampleCount - 1) {
          indices[iOff++] = vL;
          indices[iOff++] = vR;
          indices[iOff++] = vL + 2;
          indices[iOff++] = vR;
          indices[iOff++] = vR + 2;
          indices[iOff++] = vL + 2;
        }
      }
    }

    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const progAttr = new THREE.BufferAttribute(progress, 1);
    progAttr.setUsage(THREE.DynamicDrawUsage);
    const arcAttr = new THREE.BufferAttribute(arcLen, 1);
    arcAttr.setUsage(THREE.DynamicDrawUsage);

    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', posAttr);
    ribbonGeo.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
    ribbonGeo.setAttribute('aProgress', progAttr);
    ribbonGeo.setAttribute('aArcLen', arcAttr);
    ribbonGeo.setAttribute('aEdgeIndex', new THREE.BufferAttribute(edgeIndex, 1));
    ribbonGeo.setIndex(new THREE.BufferAttribute(indices, 1));
    ribbonGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), GLOBE_RADIUS * 1.4);

    const mesh = new THREE.Mesh(ribbonGeo, this.backupTrafficMat.material);
    mesh.name = 'StarlinkDynamicLaserBridges';
    mesh.renderOrder = 12;
    mesh.frustumCulled = false;
    this.backupRibbonMesh = mesh;
    this.backupGroup.add(mesh);

    // 3. Pre-allocate dynamic glowing relay highlight points (tracks the real locked satellites!)
    const relayPos = new Float32Array(totalRelayCount * 3);
    const relayHandoverFlash = new Float32Array(totalRelayCount);
    const relayPosAttr = new THREE.BufferAttribute(relayPos, 3);
    relayPosAttr.setUsage(THREE.DynamicDrawUsage);
    const relayFlashAttr = new THREE.BufferAttribute(relayHandoverFlash, 1);
    relayFlashAttr.setUsage(THREE.DynamicDrawUsage);

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', relayPosAttr);
    rGeo.setAttribute('aFlash', relayFlashAttr);
    rGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), GLOBE_RADIUS * 1.4);

    const rMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aFlash;
        uniform float uPixelRatio;
        varying float vFlash;
        void main() {
          vFlash = aFlash;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float boost = 1.0 + aFlash * 0.55;
          gl_PointSize = clamp(12.5 * boost * uPixelRatio * (2.2 / max(0.7, -mv.z)), 5.0, 26.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vFlash;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float core = smoothstep(0.24, 0.04, d);
          float ring = smoothstep(0.46, 0.36, d) * smoothstep(0.24, 0.32, d);
          float halo = smoothstep(0.5, 0.1, d) * 0.65;
          // Flash bright cyan-white briefly during satellite-to-satellite handover!
          vec3 magenta = vec3(1.0, 0.0, 0.90);
          vec3 handoverCyan = vec3(0.2, 0.98, 1.0);
          vec3 baseCol = mix(magenta, handoverCyan, vFlash * 0.75);
          vec3 col = mix(baseCol, vec3(1.0), core * 0.9);
          gl_FragColor = vec4(col, clamp(core + ring * (0.55 + vFlash * 0.45) + halo, 0.0, 1.0));
        }
      `,
    });

    const rPts = new THREE.Points(rGeo, rMat);
    rPts.name = 'StarlinkDynamicRelaySats';
    rPts.renderOrder = 13;
    rPts.frustumCulled = false;
    this.backupRelayPoints = rPts;
    this.backupGroup.add(rPts);

    // Immediately populate frame 0 vertex positions
    this.updateDynamicBackupGeometry(this.lastElapsedSec, 0.016);
  }

  /**
   * Per-frame 60-FPS dynamic orbital tracking & hysteresis handover engine:
   * - Evaluates the live 3D orbital position of every locked real Starlink satellite
   * - Periodically checks if a locked satellite has drifted out of its corridor slot; if a closer
   *   real satellite enters the slot (with hysteresis to prevent flicker), executes a smooth handover!
   * - Rewrites the dynamic laser ribbon & relay marker buffers in-place with zero allocations.
   */
  private updateDynamicBackupGeometry(elapsedSec: number, dt: number): void {
    if (!this.backupRibbonMesh || !this.backupRelayPoints || this.backupTrackers.length === 0) {
      return;
    }

    const doHandoverCheck = elapsedSec - this.lastHandoverCheckSec >= HANDOVER_INTERVAL_SEC;
    if (doHandoverCheck) {
      this.lastHandoverCheckSec = elapsedSec;
    }

    const posAttr = this.backupRibbonMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const progAttr = this.backupRibbonMesh.geometry.getAttribute('aProgress') as THREE.BufferAttribute;
    const arcAttr = this.backupRibbonMesh.geometry.getAttribute('aArcLen') as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const progArr = progAttr.array as Float32Array;
    const arcArr = arcAttr.array as Float32Array;

    const relayPosAttr = this.backupRelayPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const relayFlashAttr = this.backupRelayPoints.geometry.getAttribute('aFlash') as THREE.BufferAttribute;
    const relayPosArr = relayPosAttr.array as Float32Array;
    const relayFlashArr = relayFlashAttr.array as Float32Array;

    // Global exclusion set so no two backup bridges ever handover onto the same satellite
    const globalUsedSats = new Set<number>();
    for (const tr of this.backupTrackers) {
      for (const satId of tr.lockedSatIndices) {
        globalUsedSats.add(satId);
      }
    }

    for (const tr of this.backupTrackers) {
      const relayCount = tr.hopAnchors.length;

      // Build ordered waypoint list: [GroundA, Sat_0, Sat_1, ..., Sat_N, GroundB]
      const nodes: THREE.Vector3[] = [tr.groundA];

      for (let h = 0; h < relayCount; h++) {
        const curSatIdx = tr.lockedSatIndices[h];
        this.evalSatellitePos(curSatIdx, elapsedSec, this.tmpSatPos);

        // Check hysteresis handover when locked satellite drifts too far from corridor anchor
        if (doHandoverCheck && tr.handoverBlend[h] >= 0.99) {
          const anchor = tr.hopAnchors[h];
          const curLen = this.tmpSatPos.length();
          const curDot =
            (this.tmpSatPos.x * anchor.x +
              this.tmpSatPos.y * anchor.y +
              this.tmpSatPos.z * anchor.z) /
            Math.max(1e-5, curLen);

          // cos(8.5°) ≈ 0.9890: once current satellite drifts beyond ~950 km from corridor slot,
          // acquire the closest available node-disjoint incoming satellite!
          if (curDot < 0.989) {
            globalUsedSats.delete(curSatIdx);
            const candidate = this.findBestSatelliteForAnchor(anchor, elapsedSec, globalUsedSats);
            if (candidate.satIdx !== curSatIdx && candidate.dot > curDot + 0.0045) {
              tr.prevPositions[h].copy(this.tmpSatPos);
              tr.lockedSatIndices[h] = candidate.satIdx;
              tr.handoverBlend[h] = 0.0;
              this.totalHandovers++;
              globalUsedSats.add(candidate.satIdx);
              this.evalSatellitePos(candidate.satIdx, elapsedSec, this.tmpSatPos);
            } else {
              globalUsedSats.add(curSatIdx);
            }
          }
        }

        // Smooth 0.35s make-before-break laser beam re-lock animation during handover
        if (tr.handoverBlend[h] < 1.0) {
          tr.handoverBlend[h] = Math.min(1.0, tr.handoverBlend[h] + dt * 3.0);
          const ease = tr.handoverBlend[h] * tr.handoverBlend[h] * (3 - 2 * tr.handoverBlend[h]);
          this.tmpLerp.lerpVectors(tr.prevPositions[h], this.tmpSatPos, ease);
          nodes.push(this.tmpLerp.clone());
        } else {
          nodes.push(this.tmpSatPos.clone());
        }

        // Update glowing relay satellite highlight node + handover flash ring
        const rIdx = tr.relayOffset + h;
        const activeNode = nodes[nodes.length - 1];
        relayPosArr[rIdx * 3] = activeNode.x;
        relayPosArr[rIdx * 3 + 1] = activeNode.y;
        relayPosArr[rIdx * 3 + 2] = activeNode.z;
        relayFlashArr[rIdx] = 1.0 - tr.handoverBlend[h];
      }

      nodes.push(tr.groundB);

      // Sample live beam polyline along straight optical laser segments (Uplink -> ISL hops -> Downlink)
      let pIdx = 0;
      let totalLen = 0;
      const cumLens = new Float32Array(tr.sampleCount);

      tr.livePathPoints[0].copy(nodes[0]);
      cumLens[0] = 0;
      pIdx = 1;

      for (let seg = 0; seg < nodes.length - 1; seg++) {
        const p0 = nodes[seg];
        const p1 = nodes[seg + 1];
        for (let k = 1; k <= SUBSTEPS_PER_HOP; k++) {
          const t = k / SUBSTEPS_PER_HOP;
          const pt = tr.livePathPoints[pIdx];
          pt.lerpVectors(p0, p1, t);
          totalLen += pt.distanceTo(tr.livePathPoints[pIdx - 1]);
          cumLens[pIdx] = totalLen;
          pIdx++;
        }
      }

      const invTotal = totalLen > 1e-6 ? 1 / totalLen : 1;

      // Update surface-oriented ribbon strip vertices in-place
      for (let i = 0; i < tr.sampleCount; i++) {
        const p = tr.livePathPoints[i];
        if (i === 0) {
          this.tmpTangent.subVectors(tr.livePathPoints[1], tr.livePathPoints[0]);
        } else if (i === tr.sampleCount - 1) {
          this.tmpTangent.subVectors(tr.livePathPoints[i], tr.livePathPoints[i - 1]);
        } else {
          this.tmpTangent.subVectors(tr.livePathPoints[i + 1], tr.livePathPoints[i - 1]);
        }
        if (this.tmpTangent.lengthSq() < 1e-12) this.tmpTangent.set(1, 0, 0);
        this.tmpTangent.normalize();

        this.tmpNormal.copy(p).normalize();
        this.tmpSide.crossVectors(this.tmpTangent, this.tmpNormal);
        if (this.tmpSide.lengthSq() < 1e-10) {
          this.tmpSide.set(0, 1, 0).cross(this.tmpNormal);
        }
        this.tmpSide.normalize().multiplyScalar(RIBBON_HALF_WIDTH);

        this.tmpLeft.copy(p).add(this.tmpSide);
        this.tmpRight.copy(p).sub(this.tmpSide);

        const vL = tr.vertOffset + i * 2;
        const vR = vL + 1;
        const prog = cumLens[i] * invTotal;
        const dist = cumLens[i];

        posArr[vL * 3] = this.tmpLeft.x;
        posArr[vL * 3 + 1] = this.tmpLeft.y;
        posArr[vL * 3 + 2] = this.tmpLeft.z;
        progArr[vL] = prog;
        arcArr[vL] = dist;

        posArr[vR * 3] = this.tmpRight.x;
        posArr[vR * 3 + 1] = this.tmpRight.y;
        posArr[vR * 3 + 2] = this.tmpRight.z;
        progArr[vR] = prog;
        arcArr[vR] = dist;
      }
    }

    posAttr.needsUpdate = true;
    progAttr.needsUpdate = true;
    arcAttr.needsUpdate = true;
    relayPosAttr.needsUpdate = true;
    relayFlashAttr.needsUpdate = true;
  }

  private clearBackupVisuals(): void {
    this.backupTrackers = [];
    if (this.backupRibbonMesh) {
      this.backupGroup.remove(this.backupRibbonMesh);
      this.backupRibbonMesh.geometry.dispose();
      this.backupRibbonMesh = null;
    }
    if (this.backupTrafficMat) {
      this.backupTrafficMat.material.dispose();
      this.backupTrafficMat = null;
    }
    if (this.backupRelayPoints) {
      this.backupGroup.remove(this.backupRelayPoints);
      this.backupRelayPoints.geometry.dispose();
      (this.backupRelayPoints.material as THREE.Material).dispose();
      this.backupRelayPoints = null;
    }
  }

  public hitTestBackup(ray: THREE.Ray, cameraDistance: number): StarlinkHitResult | null {
    if (!this.enabled || this.backupTrackers.length === 0) return null;
    const altitude = Math.max(0.24, cameraDistance - GLOBE_RADIUS);
    const threshold = 0.032 * altitude + 0.015;

    let best: StarlinkBackupLink | null = null;
    let bestDist = threshold;

    for (const tr of this.backupTrackers) {
      for (let i = 0; i < tr.livePathPoints.length; i += 2) {
        const pt = tr.livePathPoints[i];
        if (pt.dot(ray.origin) < 0) continue;
        const d = ray.distanceToPoint(pt);
        if (d < bestDist) {
          bestDist = d;
          best = tr.backup;
        }
      }
    }

    return best ? { backup: best, distance: bestDist } : null;
  }

  public update(elapsedSec: number, dt: number, cameraDistance: number): void {
    this.lastElapsedSec = elapsedSec;

    const targetFade = this.enabled ? 1 : 0;
    this.fade = THREE.MathUtils.lerp(this.fade, targetFade, 1 - Math.exp(-7 * Math.min(dt, 0.05)));

    if (!this.enabled && this.fade < 0.01) {
      this.group.visible = false;
      return;
    }

    const pr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.satMat) {
      this.satMat.uniforms.uTime.value = elapsedSec;
      this.satMat.uniforms.uFade.value = this.fade;
      this.satMat.uniforms.uPixelRatio.value = pr;
    }

    if (this.meshMat) {
      this.meshMat.uniforms.uTime.value = elapsedSec;
      this.meshMat.uniforms.uFade.value = this.fade;
      const zoomMesh = THREE.MathUtils.clamp((2.32 - cameraDistance) / 0.65, 0, 1);
      this.meshMat.uniforms.uZoomMesh.value = zoomMesh;
    }

    this.gatewayMat.uniforms.uFade.value = this.fade;
    this.gatewayMat.uniforms.uPixelRatio.value = pr;

    if (this.backupTrackers.length > 0) {
      this.updateDynamicBackupGeometry(elapsedSec, Math.min(dt, 0.05));
    }

    if (this.backupTrafficMat) {
      this.backupTrafficMat.setOpacity(this.fade);
      this.backupTrafficMat.update(elapsedSec);
    }
    if (this.backupRelayPoints) {
      const m = this.backupRelayPoints.material as THREE.ShaderMaterial;
      m.uniforms.uPixelRatio.value = pr;
    }
  }

  public dispose(): void {
    this.clearBackupVisuals();
    if (this.satPoints) {
      this.satPoints.geometry.dispose();
      this.satMat?.dispose();
    }
    if (this.meshLines) {
      this.meshLines.geometry.dispose();
      this.meshMat?.dispose();
    }
    this.gatewayGroup.traverse((obj) => {
      if (obj instanceof THREE.Points) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
  }
}
