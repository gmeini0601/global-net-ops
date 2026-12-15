import * as THREE from 'three';
import { SUBSEA_BACKBONES } from '../data/backbones';
import { IXP_NODES } from '../data/ixpNodes';
import type { SimulationSnapshot, TracerouteResult } from '../types';
import { GLOBE_RADIUS, latLonToVec3 } from '../utils/geo';

interface LabelCandidate {
  id: string;
  text: string;
  subtext?: string;
  pos: THREE.Vector3;
  normal: THREE.Vector3;
  priority: number;
  variant: 'trace-a' | 'trace-b' | 'trace-hop' | 'alert' | 'tier1' | 'regional' | 'cable';
}

interface PlacedRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Curated top global Mega-Hubs shown cleanly at global zoom level */
const GLOBAL_TOP_HUB_IDS = new Set([
  'fra',
  'lon',
  'ash',
  'lax',
  'sao',
  'tyo',
  'sin',
  'bom',
  'dxb',
  'jnb',
  'syd',
]);

/**
 * Ultra-fast, collision-free Smart-LOD 3D Label Overlay:
 * - Zero WebGL text overhead: uses a pooled set of GPU-composited HTML pills (`transform: translate3d(...)`)
 * - Strictly culls back-hemisphere points and prevents any two labels from overlapping
 * - Priority order:
 *     1. Active Traceroute endpoints (A / B) & intermediate hops
 *     2. Currently failed IXP nodes & cut major backbones
 *     3. Global Top Mega-Hubs
 *     4. Zoom-LOD Regional IXPs, CLS landing stations & major subsea cable names (when zoomed in < 2.25)
 */
export class LabelOverlay {
  private readonly host: HTMLElement;
  private readonly pool: HTMLDivElement[] = [];
  private readonly maxLabels = 26;

  private readonly ixpCoords = new Map<string, { pos: THREE.Vector3; normal: THREE.Vector3 }>();
  private readonly backboneCoords = new Map<string, { pos: THREE.Vector3; normal: THREE.Vector3 }>();

  private enabled = true;
  private lastUpdateMs = 0;

  private readonly tmpProj = new THREE.Vector3();
  private readonly tmpCamDir = new THREE.Vector3();

  constructor(host: HTMLElement) {
    this.host = host;

    const rNode = GLOBE_RADIUS + 0.015;
    for (const n of IXP_NODES) {
      const pos = latLonToVec3(n.lat, n.lon, rNode);
      this.ixpCoords.set(n.id, { pos, normal: pos.clone().normalize() });
    }

    const rCable = GLOBE_RADIUS + 0.012;
    for (const bb of SUBSEA_BACKBONES) {
      const midWp = bb.waypoints[Math.floor(bb.waypoints.length / 2)];
      const pos = latLonToVec3(midWp[0], midWp[1], rCable);
      this.backboneCoords.set(bb.id, { pos, normal: pos.clone().normalize() });
    }

    // Pre-allocate lightweight DOM pool (zero DOM churn during 60 FPS animation!)
    for (let i = 0; i < this.maxLabels; i++) {
      const el = document.createElement('div');
      el.className = 'noc-label';
      el.style.display = 'none';
      this.host.appendChild(el);
      this.pool.push(el);
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      for (const el of this.pool) el.style.display = 'none';
    }
  }

  public update(
    camera: THREE.PerspectiveCamera,
    cameraDistance: number,
    viewportW: number,
    viewportH: number,
    snapshot: SimulationSnapshot,
    traceroute: TracerouteResult | null,
    terrestrialActive: boolean,
    hiddenForZen: boolean
  ): void {
    if (!this.enabled || hiddenForZen || viewportW < 100 || viewportH < 100) {
      for (const el of this.pool) {
        if (el.style.display !== 'none') el.style.display = 'none';
      }
      return;
    }

    // Throttle DOM projection smoothly to ~30 Hz (imperceptible lag, halves layout work on mobile)
    const now = performance.now();
    if (now - this.lastUpdateMs < 32) return;
    this.lastUpdateMs = now;

    this.tmpCamDir.copy(camera.position).normalize();
    const candidates: LabelCandidate[] = [];
    const seenIds = new Set<string>();

    // 1. Active Traceroute endpoints & hops (highest priority!)
    if (traceroute && traceroute.reachable) {
      const aGeo = this.ixpCoords.get(traceroute.fromNode.id);
      if (aGeo) {
        candidates.push({
          id: `tr-a-${traceroute.fromNode.id}`,
          text: `A · ${traceroute.fromNode.city}`,
          pos: aGeo.pos,
          normal: aGeo.normal,
          priority: 100,
          variant: 'trace-a',
        });
        seenIds.add(traceroute.fromNode.id);
      }

      const bGeo = this.ixpCoords.get(traceroute.toNode.id);
      if (bGeo) {
        candidates.push({
          id: `tr-b-${traceroute.toNode.id}`,
          text: `B · ${traceroute.toNode.city}`,
          subtext: `${traceroute.totalLatencyMs} ms`,
          pos: bGeo.pos,
          normal: bGeo.normal,
          priority: 99,
          variant: 'trace-b',
        });
        seenIds.add(traceroute.toNode.id);
      }

      for (let i = 0; i < traceroute.hops.length - 1; i++) {
        const hop = traceroute.hops[i];
        if (seenIds.has(hop.toNodeId)) continue;
        const g = this.ixpCoords.get(hop.toNodeId);
        if (!g) continue;
        candidates.push({
          id: `tr-h-${hop.toNodeId}`,
          text: `#${i + 1} ${hop.toLabel}`,
          subtext: `${hop.cumulativeLatencyMs} ms`,
          pos: g.pos,
          normal: g.normal,
          priority: 92 - i,
          variant: 'trace-hop',
        });
        seenIds.add(hop.toNodeId);
      }
    }

    // 2. Currently failed IXP nodes & cut subsea backbones
    for (const nodeId of snapshot.failedNodes) {
      if (seenIds.has(nodeId)) continue;
      const g = this.ixpCoords.get(nodeId);
      const node = IXP_NODES.find((n) => n.id === nodeId);
      if (!g || !node) continue;
      candidates.push({
        id: `fail-ixp-${nodeId}`,
        text: `✕ ${node.name}`,
        pos: g.pos,
        normal: g.normal,
        priority: 88,
        variant: 'alert',
      });
      seenIds.add(nodeId);
    }

    for (const bb of SUBSEA_BACKBONES) {
      const st = snapshot.edgeStates.get(bb.id);
      if (!st?.failed) continue;
      const g = this.backboneCoords.get(bb.id);
      if (!g) continue;
      candidates.push({
        id: `fail-bb-${bb.id}`,
        text: `⚓ ${bb.name}`,
        pos: g.pos,
        normal: g.normal,
        priority: 82,
        variant: 'alert',
      });
    }

    // 3. Global Top Mega-Hubs + Zoom-LOD Regional IXPs / CLS / Cable Names
    const zoomedIn = cameraDistance < 2.22;
    const deepZoom = cameraDistance < 1.82;

    for (const node of IXP_NODES) {
      if (seenIds.has(node.id)) continue;
      const isGlobalTop = GLOBAL_TOP_HUB_IDS.has(node.id);
      if (!isGlobalTop) {
        if (!zoomedIn) continue;
        if (node.tier === 'cls' && !deepZoom && !terrestrialActive) continue;
        if (node.tier === 'regional' && !terrestrialActive && !deepZoom) continue;
      }

      const g = this.ixpCoords.get(node.id);
      if (!g) continue;

      candidates.push({
        id: `ixp-${node.id}`,
        text: isGlobalTop ? node.city : node.name,
        pos: g.pos,
        normal: g.normal,
        priority: isGlobalTop ? 65 : node.tier === 'tier1' ? 58 : node.tier === 'regional' ? 42 : 34,
        variant: node.tier === 'tier1' ? 'tier1' : 'regional',
      });
      seenIds.add(node.id);
    }

    // Major subsea cable labels appear cleanly when zoomed in
    if (zoomedIn && !traceroute) {
      for (const bb of SUBSEA_BACKBONES) {
        if (snapshot.edgeStates.get(bb.id)?.failed) continue;
        const g = this.backboneCoords.get(bb.id);
        if (!g) continue;
        candidates.push({
          id: `bb-${bb.id}`,
          text: bb.name,
          pos: g.pos,
          normal: g.normal,
          priority: bb.tier === 'ultra' ? 48 : bb.tier === 'high' ? 40 : 30,
          variant: 'cable',
        });
      }
    }

    // Sort strictly by priority (highest first)
    candidates.sort((a, b) => b.priority - a.priority);

    // Safe margin so labels don't collide with HUD bars or side panels
    const isWide = viewportW >= 768 || (viewportW > viewportH && viewportW >= 580);
    const padLeft = isWide ? 248 : 14;
    const padRight = isWide ? 290 : 14;
    const padTop = isWide ? 18 : 96;
    const padBottom = isWide ? 18 : 112;

    const placed: PlacedRect[] = [];
    let usedPool = 0;

    for (const c of candidates) {
      if (usedPool >= this.maxLabels) break;

      // Cull back-facing hemisphere cleanly
      const facing = c.normal.dot(this.tmpCamDir);
      if (facing < 0.18) continue;

      this.tmpProj.copy(c.pos).project(camera);
      if (this.tmpProj.z > 1.0) continue;

      const sx = (this.tmpProj.x * 0.5 + 0.5) * viewportW;
      const sy = (-this.tmpProj.y * 0.5 + 0.5) * viewportH;

      if (sx < padLeft || sx > viewportW - padRight || sy < padTop || sy > viewportH - padBottom) {
        continue;
      }

      // Estimate label pixel dimensions for fast collision avoidance
      const charCount = c.text.length + (c.subtext ? c.subtext.length + 2 : 0);
      const estW = Math.min(180, Math.max(54, charCount * 6.4 + 18));
      const estH = 22;

      const rect: PlacedRect = {
        x0: sx - estW * 0.5 - 4,
        y0: sy - estH - 6,
        x1: sx + estW * 0.5 + 4,
        y1: sy + 4,
      };

      let collides = false;
      for (const r of placed) {
        if (rect.x0 < r.x1 && rect.x1 > r.x0 && rect.y0 < r.y1 && rect.y1 > r.y0) {
          collides = true;
          break;
        }
      }
      if (collides) continue;

      placed.push(rect);
      const el = this.pool[usedPool++];
      el.dataset.variant = c.variant;
      el.innerHTML = c.subtext
        ? `<span>${escapeHtml(c.text)}</span><span class="noc-label-sub">${escapeHtml(c.subtext)}</span>`
        : escapeHtml(c.text);
      el.style.display = 'inline-flex';
      el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy - 10)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = String(THREE.MathUtils.clamp((facing - 0.16) * 2.4, 0.35, 1));
    }

    for (let i = usedPool; i < this.maxLabels; i++) {
      if (this.pool[i].style.display !== 'none') {
        this.pool[i].style.display = 'none';
      }
    }
  }
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
