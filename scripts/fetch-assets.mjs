#!/usr/bin/env node
/**
 * GLOBAL NET-OPS — Local Asset Pipeline
 * Downloads and optimizes real open-data geodata (TeleGeography Submarine Cable Map,
 * Natural Earth 50m TopoJSON) and NASA Earth textures into public/data/ and public/textures/,
 * plus generates crisp PWA icons in public/icons/.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const TEX_DIR = path.join(ROOT, 'public', 'textures');
const ICON_DIR = path.join(ROOT, 'public', 'icons');

async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(TEX_DIR, { recursive: true });
  await fs.mkdir(ICON_DIR, { recursive: true });
}

async function fetchBuffer(urls, label) {
  let lastErr = null;
  for (const url of urls) {
    try {
      console.log(`[fetch] ${label} <- ${url}`);
      const res = await fetch(url, {
        headers: { 'User-Agent': 'GlobalNetOps-AssetFetcher/1.0' },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const ab = await res.arrayBuffer();
      const buf = Buffer.from(ab);
      console.log(`[ok]    ${label}: ${(buf.length / 1024).toFixed(1)} KB`);
      return buf;
    } catch (err) {
      console.warn(`[warn]  ${label} failed at ${url}: ${err.message}`);
      lastErr = err;
    }
  }
  throw new Error(`All sources failed for ${label}: ${lastErr?.message}`);
}

/**
 * Round coordinates to 3 decimals (~111m precision) to keep JSON super fast & compact
 * while preserving full fidelity of all 550-700+ subsea cables.
 */
function roundCoords(coords) {
  if (typeof coords[0] === 'number') {
    return [Math.round(coords[0] * 1000) / 1000, Math.round(coords[1] * 1000) / 1000];
  }
  return coords.map(roundCoords);
}

async function downloadGeodata() {
  // 1. TeleGeography Submarine Cable GeoJSON
  const cableGeoBuf = await fetchBuffer(
    [
      'https://www.submarinecablemap.com/api/v3/cable/cable-geo.json',
      'https://raw.githubusercontent.com/telegeography/www.submarinecablemap.com/master/web/public/api/v3/cable/cable-geo.json',
    ],
    'TeleGeography cable-geo.json'
  );
  const cableGeo = JSON.parse(cableGeoBuf.toString('utf8'));
  // Optimize coordinates precision & preserve all essential properties
  if (Array.isArray(cableGeo.features)) {
    cableGeo.features = cableGeo.features.map((f) => ({
      type: 'Feature',
      properties: {
        id: f.properties?.id ?? '',
        name: f.properties?.name ?? 'Unknown Cable',
        color: f.properties?.color ?? '#00f5ff',
        feature_id: f.properties?.feature_id ?? f.properties?.id ?? '',
      },
      geometry: f.geometry
        ? {
            type: f.geometry.type,
            coordinates: roundCoords(f.geometry.coordinates),
          }
        : null,
    }));
  }
  const cableOut = path.join(DATA_DIR, 'cable-geo.json');
  await fs.writeFile(cableOut, JSON.stringify(cableGeo));
  console.log(
    `[save]  cable-geo.json (${cableGeo.features?.length ?? 0} cables, ${(
      (await fs.stat(cableOut)).size /
      1024 /
      1024
    ).toFixed(2)} MB)`
  );

  // 2. TeleGeography Landing Points GeoJSON
  const lpBuf = await fetchBuffer(
    [
      'https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json',
      'https://raw.githubusercontent.com/telegeography/www.submarinecablemap.com/master/web/public/api/v3/landing-point/landing-point-geo.json',
    ],
    'TeleGeography landing-point-geo.json'
  );
  const lpGeo = JSON.parse(lpBuf.toString('utf8'));
  if (Array.isArray(lpGeo.features)) {
    lpGeo.features = lpGeo.features.map((f) => ({
      type: 'Feature',
      properties: {
        id: f.properties?.id ?? '',
        name: f.properties?.name ?? '',
      },
      geometry: f.geometry
        ? {
            type: f.geometry.type,
            coordinates: roundCoords(f.geometry.coordinates),
          }
        : null,
    }));
  }
  const lpOut = path.join(DATA_DIR, 'landing-point-geo.json');
  await fs.writeFile(lpOut, JSON.stringify(lpGeo));
  console.log(
    `[save]  landing-point-geo.json (${lpGeo.features?.length ?? 0} landing points, ${(
      (await fs.stat(lpOut)).size / 1024
    ).toFixed(1)} KB)`
  );

  // 3. Natural Earth 50m Countries / Coastlines TopoJSON
  const neBuf = await fetchBuffer(
    [
      'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json',
      'https://unpkg.com/world-atlas@2/countries-50m.json',
    ],
    'Natural Earth countries-50m.json'
  );
  const neOut = path.join(DATA_DIR, 'countries-50m.json');
  await fs.writeFile(neOut, neBuf);
  console.log(
    `[save]  countries-50m.json (${((await fs.stat(neOut)).size / 1024).toFixed(1)} KB)`
  );
}

async function downloadTextures() {
  // 1. NASA Black Marble Night Lights -> crisp 4096x2048 or native WebP
  const nightBuf = await fetchBuffer(
    [
      'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg',
      'https://unpkg.com/three-globe/example/img/earth-night.jpg',
    ],
    'NASA Earth Night (Black Marble)'
  );
  const nightOut = path.join(TEX_DIR, 'earth-night.webp');
  await sharp(nightBuf)
    .resize({ width: 2048, height: 1024, fit: 'fill' })
    .webp({ quality: 86 })
    .toFile(nightOut);
  console.log(`[save]  earth-night.webp (${((await fs.stat(nightOut)).size / 1024).toFixed(1)} KB)`);

  // 2. NASA Topography / Bump Map -> WebP
  const topoBuf = await fetchBuffer(
    [
      'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png',
      'https://unpkg.com/three-globe/example/img/earth-topology.png',
    ],
    'NASA Earth Topology Bump Map'
  );
  const topoOut = path.join(TEX_DIR, 'earth-topology.webp');
  await sharp(topoBuf)
    .resize({ width: 2048, height: 1024, fit: 'fill' })
    .webp({ quality: 84 })
    .toFile(topoOut);
  console.log(
    `[save]  earth-topology.webp (${((await fs.stat(topoOut)).size / 1024).toFixed(1)} KB)`
  );

  // 3. NASA Water / Specular Mask -> WebP
  const waterBuf = await fetchBuffer(
    [
      'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-water.png',
      'https://unpkg.com/three-globe/example/img/earth-water.png',
    ],
    'NASA Earth Ocean Specular Mask'
  );
  const waterOut = path.join(TEX_DIR, 'earth-water.webp');
  await sharp(waterBuf)
    .resize({ width: 2048, height: 1024, fit: 'fill' })
    .webp({ quality: 85 })
    .toFile(waterOut);
  console.log(`[save]  earth-water.webp (${((await fs.stat(waterOut)).size / 1024).toFixed(1)} KB)`);
}

async function generatePwaIcons() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#0b1d36"/>
      <stop offset="65%" stop-color="#040b18"/>
      <stop offset="100%" stop-color="#02050c"/>
    </radialGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#00f5ff" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#00f5ff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="205" fill="url(#glow)"/>
  <circle cx="256" cy="256" r="158" fill="none" stroke="#00f5ff" stroke-width="6" stroke-opacity="0.85"/>
  <ellipse cx="256" cy="256" rx="158" ry="62" fill="none" stroke="#00ff9d" stroke-width="4" stroke-opacity="0.65"/>
  <ellipse cx="256" cy="256" rx="76" ry="158" fill="none" stroke="#3b82f6" stroke-width="4" stroke-opacity="0.7"/>
  <path d="M112 204 Q256 122 400 204" fill="none" stroke="#ffb020" stroke-width="5" stroke-linecap="round"/>
  <path d="M126 320 Q256 380 392 288" fill="none" stroke="#ff00e5" stroke-width="5" stroke-linecap="round"/>
  <circle cx="170" cy="196" r="10" fill="#00f5ff"/>
  <circle cx="348" cy="194" r="10" fill="#ffb020"/>
  <circle cx="256" cy="256" r="12" fill="#00ff9d"/>
  <circle cx="328" cy="316" r="9" fill="#ff00e5"/>
</svg>`;

  await fs.writeFile(path.join(ICON_DIR, 'icon.svg'), svg);
  await sharp(Buffer.from(svg)).resize(192, 192).png().toFile(path.join(ICON_DIR, 'icon-192.png'));
  await sharp(Buffer.from(svg)).resize(512, 512).png().toFile(path.join(ICON_DIR, 'icon-512.png'));
  console.log('[save]  PWA icons (icon.svg, icon-192.png, icon-512.png)');
}

async function main() {
  console.log('=== GLOBAL NET-OPS Asset Fetcher ===');
  await ensureDirs();
  await Promise.all([downloadGeodata(), downloadTextures(), generatePwaIcons()]);
  console.log('=== All assets fetched and optimized successfully ===');
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
