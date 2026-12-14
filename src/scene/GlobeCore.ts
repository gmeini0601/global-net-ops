import * as THREE from 'three';
import { GLOBE_RADIUS } from '../utils/geo';

export interface GlobeCoreHandle {
  mesh: THREE.Mesh;
  update(elapsedSec: number, dt: number): void;
  dispose(): void;
}

/**
 * High-realism NOC Night Globe with custom GLSL shader:
 * - Instant zero-stall startup (renders immediately before textures decode)
 * - NASA Black Marble city lights in warm amber-gold
 * - NASA Topography finite-difference mountain relief shading
 * - Deep ocean bathymetry with subtle specular sheen via NASA water mask
 * - Anti-aliased procedural 15° Lat/Lon coordinate graticule
 */
export function createGlobeCore(): GlobeCoreHandle {
  const geometry = new THREE.SphereGeometry(GLOBE_RADIUS, 96, 64);

  // 1x1 dark fallback texture so shader is valid on frame 0
  const emptyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  emptyTex.needsUpdate = true;

  const uniforms = {
    uNightMap: { value: emptyTex as THREE.Texture },
    uTopoMap: { value: emptyTex as THREE.Texture },
    uWaterMap: { value: emptyTex as THREE.Texture },
    uNightFade: { value: 0.0 },
    uTopoFade: { value: 0.0 },
    uWaterFade: { value: 0.0 },
    uLightDir: { value: new THREE.Vector3(0.65, 0.42, 0.62).normalize() },
    uRimLightDir: { value: new THREE.Vector3(-0.7, 0.25, -0.65).normalize() },
    uTime: { value: 0.0 },
  };

  let targetNight = 0;
  let targetTopo = 0;
  let targetWater = 0;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vObjectPos;

      void main() {
        vUv = uv;
        vObjectPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNightMap;
      uniform sampler2D uTopoMap;
      uniform sampler2D uWaterMap;
      uniform float uNightFade;
      uniform float uTopoFade;
      uniform float uWaterFade;
      uniform vec3 uLightDir;
      uniform vec3 uRimLightDir;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vObjectPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Sample masks & maps
        float waterSample = texture2D(uWaterMap, vUv).r;
        // In earth-water.png, bright (~1) = water, dark (~0) = land
        float isOcean = mix(0.65, smoothstep(0.32, 0.68, waterSample), uWaterFade);
        float isLand = 1.0 - isOcean;

        // Topography relief via finite difference gradient
        float hC = texture2D(uTopoMap, vUv).r;
        float hR = texture2D(uTopoMap, vUv + vec2(0.0011, 0.0)).r;
        float hU = texture2D(uTopoMap, vUv + vec2(0.0, 0.0022)).r;
        float dX = (hR - hC) * 4.2 * uTopoFade;
        float dY = (hU - hC) * 4.2 * uTopoFade;

        // Tangent basis on sphere
        vec3 upRef = abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 T = normalize(cross(upRef, N));
        vec3 B = cross(N, T);
        vec3 bumpedN = normalize(N - (T * dX + B * dY) * (0.28 + 0.72 * isLand));

        // Base NOC ocean & landmass tones
        vec3 oceanDeep = vec3(0.012, 0.032, 0.072);
        vec3 oceanShelf = vec3(0.020, 0.062, 0.125);
        float shelfMask = smoothstep(0.02, 0.25, hC) * uTopoFade;
        vec3 oceanCol = mix(oceanDeep, oceanShelf, shelfMask * 0.65);

        vec3 landLow = vec3(0.030, 0.056, 0.098);
        vec3 landPeak = vec3(0.075, 0.118, 0.185);
        vec3 landCol = mix(landLow, landPeak, smoothstep(0.12, 0.78, hC) * uTopoFade);

        vec3 baseCol = mix(landCol, oceanCol, isOcean);

        // Subtle NOC studio lighting + topographic relief contrast
        float diffMain = max(dot(bumpedN, uLightDir), 0.0);
        float diffRim = max(dot(bumpedN, uRimLightDir), 0.0);
        float reliefLight = 0.62 + 0.42 * diffMain + 0.24 * diffRim;
        vec3 col = baseCol * reliefLight;

        // Subtle specular ocean glint
        vec3 H1 = normalize(uLightDir + V);
        vec3 H2 = normalize(uRimLightDir + V);
        float spec1 = pow(max(dot(N, H1), 0.0), 42.0);
        float spec2 = pow(max(dot(N, H2), 0.0), 32.0);
        col += vec3(0.08, 0.24, 0.42) * (spec1 * 0.48 + spec2 * 0.22) * isOcean;

        // NASA Black Marble city lights (warm amber/gold grading)
        vec3 nightRaw = texture2D(uNightMap, vUv).rgb * uNightFade;
        float cityLum = dot(nightRaw, vec3(0.299, 0.587, 0.114));
        float cityBoost = pow(clamp(cityLum * 1.35, 0.0, 1.0), 1.25);
        vec3 cityTint = mix(vec3(0.95, 0.52, 0.16), vec3(1.0, 0.84, 0.48), smoothstep(0.25, 0.85, cityLum));
        // Keep city lights crisp on land and prevent ocean noise bleed
        float cityMask = mix(0.25, 1.0, isLand);
        col += cityTint * cityBoost * 1.18 * cityMask;

        // Crisp procedural 15° Lat/Lon coordinate graticule
        float lonDeg = (vUv.x * 360.0) - 180.0;
        float latDeg = (vUv.y * 180.0) - 90.0;
        float lonStep = abs(fract((lonDeg + 7.5) / 15.0) - 0.5) * 15.0;
        float latStep = abs(fract((latDeg + 7.5) / 15.0) - 0.5) * 15.0;
        float lonFw = max(fwidth(lonDeg), 0.04);
        float latFw = max(fwidth(latDeg), 0.04);
        float gridLon = 1.0 - smoothstep(0.0, lonFw * 1.15, lonStep);
        float gridLat = 1.0 - smoothstep(0.0, latFw * 1.15, latStep);
        float polarFade = smoothstep(84.0, 74.0, abs(latDeg));
        float grid = max(gridLon * polarFade, gridLat);

        float majorEq = 1.0 - smoothstep(0.0, latFw * 1.6, abs(latDeg));
        float majorPm = (1.0 - smoothstep(0.0, lonFw * 1.6, abs(lonDeg))) * polarFade;
        float majorGrid = max(majorEq, majorPm);

        col += vec3(0.04, 0.20, 0.32) * grid * 0.22;
        col += vec3(0.0, 0.48, 0.65) * majorGrid * 0.20;

        // Subtle atmospheric limb scatter on Earth edge
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.2);
        col += vec3(0.02, 0.32, 0.56) * fresnel * 0.45;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'NocEarthGlobe';
  mesh.renderOrder = 0;

  // Asynchronous non-blocking texture loader with hard fallback
  const loader = new THREE.TextureLoader();
  const loadedTextures: THREE.Texture[] = [];

  const loadTex = (url: string, onReady: (tex: THREE.Texture) => void) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = 4;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        loadedTextures.push(tex);
        onReady(tex);
      },
      undefined,
      (err) => {
        console.warn(`[GlobeCore] Texture fallback active for ${url}:`, err);
      }
    );
  };

  loadTex('/textures/earth-night.webp', (tex) => {
    uniforms.uNightMap.value = tex;
    targetNight = 1.0;
  });
  loadTex('/textures/earth-topology.webp', (tex) => {
    uniforms.uTopoMap.value = tex;
    targetTopo = 1.0;
  });
  loadTex('/textures/earth-water.webp', (tex) => {
    uniforms.uWaterMap.value = tex;
    targetWater = 1.0;
  });

  return {
    mesh,
    update(elapsedSec: number, dt: number) {
      uniforms.uTime.value = elapsedSec;
      const k = 1 - Math.exp(-5.0 * Math.min(dt, 0.05));
      if (uniforms.uNightFade.value < targetNight) {
        uniforms.uNightFade.value = THREE.MathUtils.lerp(uniforms.uNightFade.value, targetNight, k);
      }
      if (uniforms.uTopoFade.value < targetTopo) {
        uniforms.uTopoFade.value = THREE.MathUtils.lerp(uniforms.uTopoFade.value, targetTopo, k);
      }
      if (uniforms.uWaterFade.value < targetWater) {
        uniforms.uWaterFade.value = THREE.MathUtils.lerp(uniforms.uWaterFade.value, targetWater, k);
      }
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      emptyTex.dispose();
      loadedTextures.forEach((t) => t.dispose());
    },
  };
}
