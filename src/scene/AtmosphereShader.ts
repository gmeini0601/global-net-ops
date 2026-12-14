import * as THREE from 'three';
import { GLOBE_RADIUS } from '../utils/geo';

export interface AtmosphereRig {
  group: THREE.Group;
  update(elapsedSec: number, cameraPos: THREE.Vector3): void;
  dispose(): void;
}

/**
 * Multi-layered physical Fresnel atmosphere halo + deep-space 3D starfield.
 * Outer BackSide scattering dome + inner FrontSide horizon limb glow.
 */
export function createAtmosphereRig(): AtmosphereRig {
  const group = new THREE.Group();
  group.name = 'AtmosphereAndStars';

  // 1. Outer atmospheric Fresnel scattering halo (BackSide)
  const outerGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.16, 64, 48);
  const outerMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.75, 0.35, 0.55).normalize() },
      uInnerColor: { value: new THREE.Color('#00d8ff') },
      uOuterColor: { value: new THREE.Color('#083b8c') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uInnerColor;
      uniform vec3 uOuterColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // On BackSide, dot(-normal, viewDir) is small near horizon and larger toward center
        float ndv = clamp(dot(-vWorldNormal, viewDir), 0.0, 1.0);
        float halo = pow(1.0 - ndv, 3.6);
        float limb = pow(1.0 - ndv, 7.0);
        float sunSide = 0.72 + 0.28 * clamp(dot(vWorldNormal, uSunDir) * 0.5 + 0.5, 0.0, 1.0);

        vec3 col = mix(uOuterColor, uInnerColor, limb * 0.85 + 0.15);
        float alpha = halo * 0.55 * sunSide + limb * 0.35;
        gl_FragColor = vec4(col * 1.15, clamp(alpha, 0.0, 0.72));
      }
    `,
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.renderOrder = 1;
  group.add(outerMesh);

  // 2. Subtle inner Fresnel rim on Earth horizon (FrontSide)
  const innerGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.009, 64, 48);
  const innerMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRimColor: { value: new THREE.Color('#00e5ff') },
      uDeepColor: { value: new THREE.Color('#0b4fa8') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRimColor;
      uniform vec3 uDeepColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(dot(vWorldNormal, viewDir), 0.0, 1.0), 4.2);
        vec3 col = mix(uDeepColor, uRimColor, fresnel);
        gl_FragColor = vec4(col, fresnel * 0.42);
      }
    `,
  });
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.renderOrder = 2;
  group.add(innerMesh);

  // 3. Deep-space 3D starfield (1 single Points draw call)
  const starCount = 2400;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const sizes = new Float32Array(starCount);
  const phases = new Float32Array(starCount);

  let seed = 42191;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const palette = [
    new THREE.Color('#d8ecff'),
    new THREE.Color('#b6d6ff'),
    new THREE.Color('#ffffff'),
    new THREE.Color('#ffe7c2'),
    new THREE.Color('#a5f3fc'),
  ];

  for (let i = 0; i < starCount; i++) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 18 + rand() * 24;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const col = palette[Math.floor(rand() * palette.length)];
    const brightness = 0.35 + rand() * 0.65;
    colors[i * 3] = col.r * brightness;
    colors[i * 3 + 1] = col.g * brightness;
    colors[i * 3 + 2] = col.b * brightness;

    sizes[i] = 1.0 + Math.pow(rand(), 3.2) * 3.2;
    phases[i] = rand() * Math.PI * 2;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 color;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        vTwinkle = 0.72 + 0.28 * sin(uTime * 1.1 + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (18.0 / -mvPosition.z), 1.0, 4.5);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(vColor, soft * soft * 0.75 * vTwinkle);
      }
    `,
  });

  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  group.add(stars);

  return {
    group,
    update(elapsedSec: number) {
      starMat.uniforms.uTime.value = elapsedSec;
      starMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    },
    dispose() {
      outerGeo.dispose();
      outerMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}
