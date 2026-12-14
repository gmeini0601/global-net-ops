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
  buildBatchedRibbonGeometry,
  createBatchedTrafficMaterial,
  type BatchedTrafficMaterialHandle,
  type RibbonCurveInput,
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
 * Total = 6,500 active satellites!
 */
const STARLINK_SHELLS: OrbitalShellSpec[] = [
  { name: 'Shell 1 (53.0°)', altitudeKm: 550, inclinationDeg: 53.0, planes: 72, satsPerPlane: 22, baseCount: 1584 },
  { name: 'Shell 2 (53.2°)', altitudeKm: 540, inclinationDeg: 53.2, planes: 72, satsPerPlane: 22, baseCount: 1584 },
  { name: 'Shell 3 (43.0°)', altitudeKm: 530, inclinationDeg: 43.0, planes: 60, satsPerPlane: 30, baseCount: 1800 },
  { name: 'Shell 4 (70.0°)', altitudeKm: 570, inclinationDeg: 70.0, planes: 36, satsPerPlane: 20, baseCount: 720 },
  { name: 'Shell 5 (Polar 97.6°)', altitudeKm: 560, inclinationDeg: 97.6, planes: 29, satsPerPlane: 28, baseCount: 812 },
];

export interface StarlinkHitResult {
  backup: StarlinkBackupLink;
  distance: number;
}

/**
 * Massive GPU-Simulated Starlink LEO Megaconstellation:
 * - 2,500 / 6,500 / 9,000 satellites simulated at 0% CPU overhead in ONE GLSL Vertex Shader draw call
 * - Zoom-activated gossamer Optical Laser Mesh (ISL) lattice between orbital neighbors in 1 GPU draw call
 * - Dynamic active Neon-Magenta (#FF00E5) Multi-Hop Laser Backup bridges during subsea/land outages
 *   (Uplink beam from nearest Starlink Gateway -> satellite-to-satellite laser hops -> Downlink beam)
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

  private backupTrafficMat: BatchedTrafficMaterialHandle | null = null;
  private backupRibbonMesh: THREE.Mesh | null = null;
  private backupRelayPoints: THREE.Points | null = null;
  private activeBackups: StarlinkBackupLink[] = [];
  private backupSpatialPoints: { backup: StarlinkBackupLink; points: THREE.Vector3[] }[] = [];

  private enabled = false;
  private preset: StarlinkPreset = 6500;
  private fade = 0;
  private selectedBackupId: string | null = null;
  private gatewayMat: THREE.ShaderMaterial;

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

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.group.visible = true;
  }

  public setPreset(preset: StarlinkPreset): void {
    if (this.preset === preset && this.satPoints) return;
    this.preset = preset;
    this.rebuildConstellation(preset);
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
          0.62,
          b.id === this.selectedBackupId
        );
      });
    }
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
          // Diamond-like telemetry ground station beacon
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
   * as pure static orbital attributes driven 100% by GPU Vertex Shaders (0% CPU loop).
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

    // Collect orbital parameters for every satellite
    const orbitArr: number[] = []; // (radius, incRad, raanRad, meanAnom0)
    const motionArr: number[] = []; // (angVel, shellNorm, brightness)
    const dummyPos: number[] = [];

    // Also build intra-plane & cross-plane neighbor laser link pairs (purely orbital params!)
    const meshOrbitArr: number[] = [];
    const meshMotionArr: number[] = [];
    const meshDummyPos: number[] = [];

    let totalSats = 0;

    STARLINK_SHELLS.forEach((shell, shellIdx) => {
      const shellCount = Math.max(60, Math.round(shell.baseCount * scaleRatio));
      const planes = Math.max(12, Math.round(shell.planes * Math.sqrt(scaleRatio)));
      const perPlane = Math.max(8, Math.round(shellCount / planes));

      // Visually accurate LEO altitude (530–570 km = ~8.3%–9.0% of Earth radius)
      const radius = GLOBE_RADIUS + shell.altitudeKm / EARTH_RADIUS_KM;
      const incRad = shell.inclinationDeg * DEG2RAD;
      // Realistic orbital speed accelerated nicely for NOC visualization (~95 min orbit compressed)
      const angVel = 0.095 + (570 - shell.altitudeKm) * 0.00025;

      // Store per-plane params to build clean ISL neighbor pairs on Shell 1 & Shell 2
      const buildMeshForShell = shellIdx < 2;

      for (let p = 0; p < planes; p++) {
        const raan = (p / planes) * Math.PI * 2 + shellIdx * 0.37;
        // Walker-Delta phase offset between adjacent planes
        const phaseShift = ((p * 7) / (planes * perPlane)) * Math.PI * 2;

        for (let s = 0; s < perPlane; s++) {
          const m0 = (s / perPlane) * Math.PI * 2 + phaseShift;
          const bright = 0.65 + ((p * 13 + s * 7) % 10) * 0.035;

          orbitArr.push(radius, incRad, raan, m0);
          motionArr.push(angVel, shellIdx / 4, bright);
          dummyPos.push(0, 0, 0);
          totalSats++;

          if (buildMeshForShell && s % 2 === 0 && p % 2 === 0) {
            // Link 1: intra-plane forward neighbor
            const mNext = (((s + 1) % perPlane) / perPlane) * Math.PI * 2 + phaseShift;
            meshOrbitArr.push(radius, incRad, raan, m0, radius, incRad, raan, mNext);
            meshMotionArr.push(angVel, shellIdx / 4, 1.0, angVel, shellIdx / 4, 1.0);
            meshDummyPos.push(0, 0, 0, 0, 0, 0);

            // Link 2: adjacent-plane cross-link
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
        uTime: { value: 0 },
        uFade: { value: this.fade },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aOrbit;   // (radius, inc, raan0, meanAnom0)
        attribute vec3 aMotion;  // (angVel, shellNorm, brightness)

        uniform float uTime;
        uniform float uFade;
        uniform float uPixelRatio;

        varying float vShell;
        varying float vBright;
        varying float vFade;

        void main() {
          float radius = aOrbit.x;
          float inc = aOrbit.y;
          float raan = aOrbit.z - uTime * 0.0045;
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
          // Cool silver-white with subtle light-magenta orbital tint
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

    // 2. Single GPU Draw Call for Zoom-Activated Gossamer Optical Laser Mesh (ISL)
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
        uTime: { value: 0 },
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
          float raan = aOrbit.z - uTime * 0.0045;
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

          // Only show gossamer laser mesh clearly on the camera-facing hemisphere when zoomed in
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
   * Dynamically renders active Neon-Magenta (#FF00E5) Multi-Hop Orbital Laser Backup Bridges
   * whenever subsea or terrestrial failures trigger Starlink fallback routing:
   * 1) Ground Gateway A -> LEO Uplink beam
   * 2) Multi-Hop Satellite-to-Satellite ISL path at 550 km altitude
   * 3) LEO Downlink beam -> Ground Gateway B
   */
  public syncBackupLinks(backups: StarlinkBackupLink[]): void {
    this.activeBackups = backups;
    this.clearBackupVisuals();

    if (backups.length === 0) return;

    const maxLinks = Math.max(12, backups.length);
    this.backupTrafficMat = createBatchedTrafficMaterial(maxLinks, 1.0);

    const ribbonInputs: RibbonCurveInput[] = [];
    const relayVerts: number[] = [];
    const orbitR = GLOBE_RADIUS + 550 / EARTH_RADIUS_KM;
    const groundR = GLOBE_RADIUS + 0.008;

    backups.forEach((bk, idx) => {
      const aUnit = latLonToVec3(bk.fromGateway.lat, bk.fromGateway.lon, 1.0);
      const bUnit = latLonToVec3(bk.toGateway.lat, bk.toGateway.lon, 1.0);

      const groundA = aUnit.clone().multiplyScalar(groundR);
      const groundB = bUnit.clone().multiplyScalar(groundR);

      // Compute multi-hop LEO satellite relay nodes along the great circle
      const hops = Math.max(2, bk.hopCount);
      const pathPts: THREE.Vector3[] = [groundA];
      const spatialPts: THREE.Vector3[] = [groundA];

      // Slight lateral orbital wave so multi-hop laser segments visibly zig-zag sat-to-sat
      const normalAxis = new THREE.Vector3().crossVectors(aUnit, bUnit);
      if (normalAxis.lengthSq() < 1e-6) normalAxis.set(0, 1, 0);
      normalAxis.normalize();

      const relaySats: THREE.Vector3[] = [];
      for (let h = 0; h <= hops; h++) {
        const t = 0.06 + (h / hops) * 0.88;
        const unit = slerpUnit(aUnit, bUnit, t);
        // Subtle alternating orbital plane offset (~0.012 rad) for authentic multi-hop ISL geometry
        const lateral = (h % 2 === 0 ? 1 : -1) * 0.011;
        unit.addScaledVector(normalAxis, lateral).normalize();
        const satPos = unit.multiplyScalar(orbitR + (h % 2) * 0.004);
        relaySats.push(satPos);
        relayVerts.push(satPos.x, satPos.y, satPos.z);
      }

      // Build finely sampled straight-beam segments: Uplink -> Sat0 -> Sat1 -> ... -> SatN -> Downlink
      const allNodes = [groundA, ...relaySats, groundB];
      const cumDist: number[] = [0];
      let totalLen = 0;

      for (let s = 0; s < allNodes.length - 1; s++) {
        const p0 = allNodes[s];
        const p1 = allNodes[s + 1];
        const subSteps = 6;
        for (let k = 1; k <= subSteps; k++) {
          const pt = new THREE.Vector3().lerpVectors(p0, p1, k / subSteps);
          totalLen += pt.distanceTo(pathPts[pathPts.length - 1]);
          pathPts.push(pt);
          cumDist.push(totalLen);
        }
        spatialPts.push(p1);
      }

      const inv = totalLen > 1e-6 ? 1 / totalLen : 1;
      const cumulativeNorm = cumDist.map((d) => d * inv);

      ribbonInputs.push({
        edgeIndex: idx,
        points: pathPts,
        cumulativeNorm,
        width: 0.0115,
        arcLenRad: Math.max(0.25, totalLen),
      });

      this.backupSpatialPoints.push({ backup: bk, points: pathPts });
      this.backupTrafficMat!.setEdge(
        idx,
        '#FF00E5',
        1.25,
        0,
        0.65,
        bk.id === this.selectedBackupId
      );
    });

    const geo = buildBatchedRibbonGeometry(ribbonInputs);
    const mesh = new THREE.Mesh(geo, this.backupTrafficMat.material);
    mesh.name = 'StarlinkActiveLaserBridges';
    mesh.renderOrder = 12;
    mesh.frustumCulled = false;
    this.backupRibbonMesh = mesh;
    this.backupGroup.add(mesh);

    // Bright magenta relay satellite nodes along active ISL path
    if (relayVerts.length > 0) {
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(relayVerts, 3));
      const rMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          uniform float uPixelRatio;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(12.0 * uPixelRatio * (2.2 / max(0.7, -mv.z)), 5.0, 22.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;
            float core = smoothstep(0.26, 0.04, d);
            float halo = smoothstep(0.5, 0.1, d) * 0.7;
            vec3 col = mix(vec3(1.0, 0.0, 0.90), vec3(1.0, 1.0, 1.0), core);
            gl_FragColor = vec4(col, clamp(core + halo, 0.0, 1.0));
          }
        `,
      });
      const rPts = new THREE.Points(rGeo, rMat);
      rPts.name = 'StarlinkActiveRelaySats';
      rPts.renderOrder = 13;
      this.backupRelayPoints = rPts;
      this.backupGroup.add(rPts);
    }
  }

  private clearBackupVisuals(): void {
    this.backupSpatialPoints = [];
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
    if (!this.enabled || this.backupSpatialPoints.length === 0) return null;
    const altitude = Math.max(0.24, cameraDistance - GLOBE_RADIUS);
    const threshold = 0.032 * altitude + 0.015;

    let best: StarlinkBackupLink | null = null;
    let bestDist = threshold;

    for (const entry of this.backupSpatialPoints) {
      for (let i = 0; i < entry.points.length; i += 2) {
        const pt = entry.points[i];
        // Ignore backside points behind Earth
        if (pt.dot(ray.origin) < 0) continue;
        const d = ray.distanceToPoint(pt);
        if (d < bestDist) {
          bestDist = d;
          best = entry.backup;
        }
      }
    }

    return best ? { backup: best, distance: bestDist } : null;
  }

  public update(elapsedSec: number, dt: number, cameraDistance: number): void {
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
      // Smoothly reveal gossamer laser mesh when zoomed in (< 2.30)
      const zoomMesh = THREE.MathUtils.clamp((2.32 - cameraDistance) / 0.65, 0, 1);
      this.meshMat.uniforms.uZoomMesh.value = zoomMesh;
    }

    this.gatewayMat.uniforms.uFade.value = this.fade;
    this.gatewayMat.uniforms.uPixelRatio.value = pr;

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
