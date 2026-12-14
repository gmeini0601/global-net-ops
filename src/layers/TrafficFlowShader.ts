import * as THREE from 'three';

export interface RibbonCurveInput {
  edgeIndex: number;
  points: THREE.Vector3[];
  cumulativeNorm: number[];
  width: number;
  arcLenRad: number;
}

/**
 * Builds a single batched surface-aligned glowing ribbon BufferGeometry for N curves.
 * Each vertex carries:
 * - position (elevated strictly on sphere radius)
 * - aAcross (-1..+1 across ribbon width for crisp bright core + soft neon halo)
 * - aProgress (0..1 normalized along curve)
 * - aArcLen (physical arc length along curve in radians for uniform streak & dash spacing)
 * - aEdgeIndex (index into shader uniform arrays)
 */
export function buildBatchedRibbonGeometry(curves: RibbonCurveInput[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const c of curves) {
    if (c.points.length < 2) continue;
    totalVerts += c.points.length * 2;
    totalIndices += (c.points.length - 1) * 6;
  }

  const positions = new Float32Array(totalVerts * 3);
  const across = new Float32Array(totalVerts);
  const progress = new Float32Array(totalVerts);
  const arcLen = new Float32Array(totalVerts);
  const edgeIndex = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const side = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  for (const c of curves) {
    const pts = c.points;
    const n = pts.length;
    if (n < 2) continue;
    const baseVert = vOffset;
    const halfW = c.width * 0.5;

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (i === 0) {
        tangent.subVectors(pts[1], pts[0]);
      } else if (i === n - 1) {
        tangent.subVectors(pts[n - 1], pts[n - 2]);
      } else {
        tangent.subVectors(pts[i + 1], pts[i - 1]);
      }
      if (tangent.lengthSq() < 1e-12) tangent.set(1, 0, 0);
      tangent.normalize();

      normal.copy(p).normalize();
      side.crossVectors(tangent, normal);
      if (side.lengthSq() < 1e-10) {
        side.set(0, 1, 0).cross(normal);
      }
      side.normalize().multiplyScalar(halfW);

      tmpA.copy(p).add(side);
      tmpB.copy(p).sub(side);

      const prog = c.cumulativeNorm[i] ?? i / (n - 1);
      const dist = prog * c.arcLenRad;

      // Left vertex
      positions[vOffset * 3] = tmpA.x;
      positions[vOffset * 3 + 1] = tmpA.y;
      positions[vOffset * 3 + 2] = tmpA.z;
      across[vOffset] = -1.0;
      progress[vOffset] = prog;
      arcLen[vOffset] = dist;
      edgeIndex[vOffset] = c.edgeIndex;
      vOffset++;

      // Right vertex
      positions[vOffset * 3] = tmpB.x;
      positions[vOffset * 3 + 1] = tmpB.y;
      positions[vOffset * 3 + 2] = tmpB.z;
      across[vOffset] = 1.0;
      progress[vOffset] = prog;
      arcLen[vOffset] = dist;
      edgeIndex[vOffset] = c.edgeIndex;
      vOffset++;

      if (i < n - 1) {
        const v0 = baseVert + i * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        indices[iOffset++] = v0;
        indices[iOffset++] = v1;
        indices[iOffset++] = v2;
        indices[iOffset++] = v1;
        indices[iOffset++] = v3;
        indices[iOffset++] = v2;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
  geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
  geo.setAttribute('aArcLen', new THREE.BufferAttribute(arcLen, 1));
  geo.setAttribute('aEdgeIndex', new THREE.BufferAttribute(edgeIndex, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

export interface BatchedTrafficMaterialHandle {
  material: THREE.ShaderMaterial;
  setEdge(
    index: number,
    colorHex: string,
    load01: number,
    alertLevel: number,
    speed: number,
    selected: boolean
  ): void;
  setOpacity(opacity: number): void;
  update(elapsedSec: number): void;
}

/**
 * Custom GLSL directional comet-streak traffic shader for up to `maxEdges` routes in ONE draw call.
 * - Normal: crisp tier neon base + bright directional light streaks with smooth fading tails
 * - Alert 1 (Rerouted): shifts to Warning Yellow (#FACC15) with denser faster pulses
 * - Alert 2 (Overloaded): Alarm Red (#FF2A4B) with high-frequency emergency pulsing
 * - Alert 3 (Cut/Failed): de-energized dashed dark-red fracture line
 */
export function createBatchedTrafficMaterial(
  maxEdges: number,
  initialOpacity = 1.0
): BatchedTrafficMaterialHandle {
  const colors: THREE.Color[] = [];
  const states: THREE.Vector4[] = [];
  for (let i = 0; i < maxEdges; i++) {
    colors.push(new THREE.Color('#00F5FF'));
    // x = load (0..1.5), y = alertLevel (0..3), z = flowSpeed, w = selected (0 or 1)
    states.push(new THREE.Vector4(0.5, 0.0, 0.25, 0.0));
  }

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: initialOpacity },
      uColors: { value: colors },
      uStates: { value: states },
    },
    vertexShader: /* glsl */ `
      attribute float aAcross;
      attribute float aProgress;
      attribute float aArcLen;
      attribute float aEdgeIndex;

      varying float vAcross;
      varying float vProgress;
      varying float vArcLen;
      varying float vEdgeIndex;

      void main() {
        vAcross = aAcross;
        vProgress = aProgress;
        vArcLen = aArcLen;
        vEdgeIndex = aEdgeIndex;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      #define MAX_EDGES ${maxEdges}
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColors[MAX_EDGES];
      uniform vec4 uStates[MAX_EDGES];

      varying float vAcross;
      varying float vProgress;
      varying float vArcLen;
      varying float vEdgeIndex;

      void main() {
        int idx = int(clamp(floor(vEdgeIndex + 0.5), 0.0, float(MAX_EDGES - 1)));
        vec3 baseColor = uColors[idx];
        vec4 st = uStates[idx];
        float load = st.x;
        float alert = st.y;
        float speed = st.z;
        float selected = st.w;

        float distAcross = abs(vAcross);
        // Gaussian cross-section: razor bright core + soft outer neon glow
        float core = exp(-distAcross * distAcross * 10.5);
        float halo = exp(-distAcross * distAcross * 2.4) * 0.55;

        // Failed / Cut cable state -> de-energized dashed red line
        if (alert > 2.5) {
          float dash = step(0.42, fract(vArcLen * 32.0));
          float dimPulse = 0.45 + 0.25 * sin(uTime * 5.0);
          vec3 cutCol = vec3(1.0, 0.14, 0.25);
          float alpha = dash * (core * 0.72 + halo * 0.25) * dimPulse * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(cutCol, alpha);
          return;
        }

        // Color transitions by alert state
        vec3 warnCol = vec3(0.98, 0.80, 0.08);   // #FACC15
        vec3 critCol = vec3(1.0, 0.16, 0.29);    // #FF2A4B
        vec3 col = baseColor;
        if (alert > 1.5) {
          col = critCol;
        } else if (alert > 0.5) {
          col = mix(baseColor, warnCol, 0.88);
        }

        // Directional comet light streaks (head sharp, trailing tail smooth)
        float density = mix(5.5, 13.5, clamp(load, 0.0, 1.4));
        float flowSpeed = speed * (0.7 + load * 0.95) * (alert > 1.5 ? 1.55 : (alert > 0.5 ? 1.25 : 1.0));

        // Primary forward stream
        float phase1 = fract(vArcLen * density - uTime * flowSpeed);
        float streak1 = pow(phase1, 4.5) * smoothstep(1.0, 0.92, phase1);

        // Secondary reverse stream (full-duplex fiber!)
        float phase2 = fract(vArcLen * (density * 0.72) + uTime * (flowSpeed * 0.78) + 0.37);
        float streak2 = pow(phase2, 6.0) * smoothstep(1.0, 0.93, phase2) * 0.65;

        float streak = max(streak1, streak2);

        // Emergency heartbeat when overloaded
        float overloadBeat = alert > 1.5 ? (0.78 + 0.32 * sin(uTime * 8.5)) : 1.0;

        // Selection highlight boost
        float selBoost = 1.0 + selected * 0.65;

        vec3 hotCore = mix(col, vec3(1.0, 1.0, 1.0), clamp(streak * 0.75 + selected * 0.25, 0.0, 0.92));
        float baseIntensity = (0.42 + load * 0.28) * overloadBeat * selBoost;
        float pulseIntensity = streak * (0.95 + load * 0.55) * selBoost;

        vec3 finalRgb = col * (halo * (baseIntensity + pulseIntensity * 0.7))
                      + hotCore * (core * (baseIntensity * 0.85 + pulseIntensity * 1.35));

        float alpha = clamp((core * 0.9 + halo * 0.75) * (0.58 + streak * 0.65) * selBoost * uOpacity, 0.0, 1.0);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(finalRgb, alpha);
      }
    `,
  });

  return {
    material,
    setEdge(index, colorHex, load01, alertLevel, speed, selected) {
      if (index < 0 || index >= maxEdges) return;
      colors[index].set(colorHex);
      states[index].set(load01, alertLevel, speed, selected ? 1.0 : 0.0);
    },
    setOpacity(opacity) {
      material.uniforms.uOpacity.value = opacity;
    },
    update(elapsedSec) {
      material.uniforms.uTime.value = elapsedSec;
    },
  };
}

/**
 * Lightweight animated GLSL LineSegments shader for the 736 TeleGeography catalog cables
 * (4 batched draw calls total: Ultra, High, Medium, Regional).
 */
export function createCatalogFlowMaterial(
  colorHex: string,
  speed: number,
  baseOpacity: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSpeed: { value: speed },
      uOpacity: { value: baseOpacity },
    },
    vertexShader: /* glsl */ `
      attribute float aFlowCoord;
      varying float vFlowCoord;
      void main() {
        vFlowCoord = aFlowCoord;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uSpeed;
      uniform float uOpacity;
      varying float vFlowCoord;
      void main() {
        float phase = fract(vFlowCoord * 6.0 - uTime * uSpeed);
        float pulse = pow(phase, 6.0) * smoothstep(1.0, 0.92, phase);
        vec3 col = mix(uColor, vec3(1.0), pulse * 0.55);
        float alpha = uOpacity * (0.52 + pulse * 0.75);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}
