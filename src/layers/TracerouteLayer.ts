import * as THREE from 'three';
import type { TracerouteResult } from '../types';
import {
  EARTH_RADIUS_KM,
  GLOBE_RADIUS,
  latLonToVec3,
  slerpUnit,
  subdivideLatLonPath,
} from '../utils/geo';
import { buildBatchedRibbonGeometry, type RibbonCurveInput } from './TrafficFlowShader';

/**
 * 3D Spotlight Traceroute Layer:
 * - Renders the active A -> B route elevated cleanly above standard cables (r = R + 0.0115)
 *   or elevated at 550 km LEO altitude when running over Starlink Optical Laser Backup
 * - Custom GLSL Comet Packet Shader fires blazing white-gold / cyan data bursts strictly
 *   in travel direction from Start A -> Hop 1 -> ... -> Target B
 * - Renders distinct Start (Emerald A), Hop (Gold), and Target (Cyan B) beacon points
 */
export class TracerouteLayer {
  public readonly group = new THREE.Group();

  private ribbonMesh: THREE.Mesh | null = null;
  private ribbonMat: THREE.ShaderMaterial | null = null;
  private beaconPoints: THREE.Points | null = null;
  private beaconMat: THREE.ShaderMaterial | null = null;

  private activeResult: TracerouteResult | null = null;

  constructor() {
    this.group.name = 'TracerouteSpotlightLayer';
  }

  public get isActive(): boolean {
    return this.activeResult !== null;
  }

  public setRoute(result: TracerouteResult | null): void {
    this.activeResult = result;
    this.clearVisuals();

    if (!result || !result.reachable || result.hops.length === 0) {
      return;
    }

    const fiberR = GLOBE_RADIUS + 0.0115;
    const leoR = GLOBE_RADIUS + 550 / EARTH_RADIUS_KM;

    // Concatenate all hop paths into one continuous A -> B curve so the packet burst glides seamlessly!
    const allPoints: THREE.Vector3[] = [];
    const cumLens: number[] = [];
    let totalLen = 0;

    const beaconVerts: number[] = [];
    const beaconTypes: number[] = []; // 0 = start A (emerald), 1 = intermediate hop (gold), 2 = target B (cyan)

    const pushBeacon = (pt: THREE.Vector3, kind: number) => {
      beaconVerts.push(pt.x, pt.y, pt.z);
      beaconTypes.push(kind);
    };

    const startPt = latLonToVec3(result.fromNode.lat, result.fromNode.lon, fiberR + 0.002);
    pushBeacon(startPt, 0);

    for (let hIdx = 0; hIdx < result.hops.length; hIdx++) {
      const hop = result.hops[hIdx];
      let hopPts: THREE.Vector3[] = [];

      if (hop.kind === 'starlink-isl') {
        // Elevated multi-hop LEO 550 km optical laser arc
        const aUnit = latLonToVec3(result.fromNode.lat, result.fromNode.lon, 1.0);
        const bUnit = latLonToVec3(result.toNode.lat, result.toNode.lon, 1.0);
        const steps = 48;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const unit = slerpUnit(aUnit, bUnit, t);
          // Smooth climb from ground gateway up to 550 km LEO orbit and back down
          const altBlend = Math.sin(t * Math.PI);
          const climb = Math.min(1, altBlend * 4.2);
          const r = THREE.MathUtils.lerp(fiberR, leoR, climb);
          hopPts.push(unit.multiplyScalar(r));
        }
      } else {
        const sub = subdivideLatLonPath(hop.waypoints, fiberR, 1.0);
        hopPts = sub.points;
      }

      if (hopPts.length < 2) continue;

      const startOffset = allPoints.length === 0 ? 0 : 1;
      for (let i = startOffset; i < hopPts.length; i++) {
        const pt = hopPts[i];
        if (allPoints.length > 0) {
          totalLen += pt.distanceTo(allPoints[allPoints.length - 1]);
        }
        allPoints.push(pt);
        cumLens.push(totalLen);
      }

      const endHopPt = hopPts[hopPts.length - 1];
      if (hIdx < result.hops.length - 1) {
        pushBeacon(endHopPt, 1);
      } else {
        pushBeacon(endHopPt, 2);
      }
    }

    if (allPoints.length < 2) return;

    const invTotal = totalLen > 1e-6 ? 1 / totalLen : 1;
    const cumulativeNorm = cumLens.map((d) => d * invTotal);

    const ribbonInput: RibbonCurveInput = {
      edgeIndex: 0,
      points: allPoints,
      cumulativeNorm,
      width: 0.0165,
      arcLenRad: Math.max(0.2, totalLen),
    };

    const geo = buildBatchedRibbonGeometry([ribbonInput]);

    const baseColor = result.usedStarlinkFallback
      ? new THREE.Color('#FF00E5')
      : result.rerouted
        ? new THREE.Color('#FACC15')
        : new THREE.Color('#00F5FF');

    const cometColor = new THREE.Color('#FFFFFF');

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uBaseColor: { value: baseColor },
        uCometColor: { value: cometColor },
      },
      vertexShader: /* glsl */ `
        attribute float aAcross;
        attribute float aProgress;
        attribute float aArcLen;
        varying float vAcross;
        varying float vProgress;
        varying float vArcLen;
        void main() {
          vAcross = aAcross;
          vProgress = aProgress;
          vArcLen = aArcLen;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uBaseColor;
        uniform vec3 uCometColor;
        varying float vAcross;
        varying float vProgress;
        varying float vArcLen;

        void main() {
          float distAcross = abs(vAcross);
          float core = exp(-distAcross * distAcross * 9.0);
          float halo = exp(-distAcross * distAcross * 2.0) * 0.72;

          // Primary A -> B travelling packet probe (clear, unmistakable directional comet)
          float headPos = fract(uTime * 0.42);
          float dProbe = fract(headPos - vProgress);
          // Sharp bright leading head (dProbe near 0) with long smooth luminous tail
          float probe = smoothstep(0.24, 0.0, dProbe) * smoothstep(0.0, 0.012, dProbe);

          // Secondary rapid micro-pulses behind the main probe
          float micro = pow(fract(vArcLen * 7.5 - uTime * 0.95), 5.0) * 0.65;

          float boost = max(probe * 1.6, micro);
          vec3 col = mix(uBaseColor, uCometColor, clamp(boost * 0.85, 0.0, 0.96));

          vec3 rgb = uBaseColor * halo * (0.65 + boost * 0.9)
                   + col * core * (0.95 + boost * 1.65);

          float alpha = clamp((core + halo * 0.8) * (0.72 + boost * 0.5), 0.0, 1.0);
          gl_FragColor = vec4(rgb, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'TracerouteActiveRibbon';
    mesh.renderOrder = 18;
    mesh.frustumCulled = false;

    this.ribbonMesh = mesh;
    this.ribbonMat = mat;
    this.group.add(mesh);

    // Build glowing A / Hop / B beacon points
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(beaconVerts, 3));
    bGeo.setAttribute('aKind', new THREE.Float32BufferAttribute(beaconTypes, 1));

    const bMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aKind;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vKind;
        void main() {
          vKind = aKind;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float isEndpoint = (aKind < 0.5 || aKind > 1.5) ? 1.0 : 0.0;
          float pulse = 1.0 + isEndpoint * 0.18 * sin(uTime * 4.5 + aKind * 1.5);
          float baseSz = isEndpoint > 0.5 ? 20.0 : 10.5;
          gl_PointSize = clamp(baseSz * pulse * uPixelRatio * (2.3 / max(0.75, -mv.z)), 6.0, 38.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vKind;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          vec3 colStart = vec3(0.0, 1.0, 0.62);  // Start A: Neon Emerald
          vec3 colHop   = vec3(1.0, 0.80, 0.12); // Intermediate Hop: Gold
          vec3 colEnd   = vec3(0.0, 0.96, 1.0);  // Target B: Neon Cyan

          vec3 base = vKind < 0.5 ? colStart : (vKind > 1.5 ? colEnd : colHop);
          float core = smoothstep(0.22, 0.05, d);
          float ring = smoothstep(0.45, 0.36, d) * smoothstep(0.26, 0.33, d);
          float halo = smoothstep(0.5, 0.08, d) * 0.55;

          vec3 col = mix(base, vec3(1.0), core * 0.9);
          gl_FragColor = vec4(col, clamp(core + ring + halo, 0.0, 1.0));
        }
      `,
    });

    const bPts = new THREE.Points(bGeo, bMat);
    bPts.name = 'TracerouteBeacons';
    bPts.renderOrder = 19;
    bPts.frustumCulled = false;

    this.beaconPoints = bPts;
    this.beaconMat = bMat;
    this.group.add(bPts);
  }

  public update(elapsedSec: number): void {
    if (this.ribbonMat) {
      this.ribbonMat.uniforms.uTime.value = elapsedSec;
    }
    if (this.beaconMat) {
      this.beaconMat.uniforms.uTime.value = elapsedSec;
      this.beaconMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    }
  }

  private clearVisuals(): void {
    if (this.ribbonMesh) {
      this.group.remove(this.ribbonMesh);
      this.ribbonMesh.geometry.dispose();
      this.ribbonMat?.dispose();
      this.ribbonMesh = null;
      this.ribbonMat = null;
    }
    if (this.beaconPoints) {
      this.group.remove(this.beaconPoints);
      this.beaconPoints.geometry.dispose();
      this.beaconMat?.dispose();
      this.beaconPoints = null;
      this.beaconMat = null;
    }
  }

  public dispose(): void {
    this.clearVisuals();
  }
}
