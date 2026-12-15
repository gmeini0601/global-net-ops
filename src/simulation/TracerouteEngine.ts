import { SUBSEA_BACKBONE_MAP } from '../data/backbones';
import { IXP_NODE_MAP } from '../data/ixpNodes';
import { TERRESTRIAL_CORRIDOR_MAP } from '../data/terrestrialCorridors';
import type {
  SimulationSnapshot,
  TracerouteHop,
  TracerouteResult,
} from '../types';
import { haversineKm } from '../utils/geo';
import { NetworkGraph, type GraphEdge } from './NetworkGraph';

export interface TraceroutePreset {
  id: string;
  label: string;
  fromNodeId: string;
  toNodeId: string;
  subtitle: string;
}

export const TRACEROUTE_PRESETS: TraceroutePreset[] = [
  {
    id: 'fra-tyo',
    label: 'Frankfurt → Tokio',
    fromNodeId: 'fra',
    toNodeId: 'tyo',
    subtitle: 'Europa–Asien (Rotes Meer / Eurasien)',
  },
  {
    id: 'ash-fra',
    label: 'Ashburn → Frankfurt',
    fromNodeId: 'ash',
    toNodeId: 'fra',
    subtitle: 'Transatlantik-Hauptachse',
  },
  {
    id: 'nyc-sin',
    label: 'New York → Singapur',
    fromNodeId: 'nyc',
    toNodeId: 'sin',
    subtitle: 'Halb-Globus Multi-Ozean',
  },
  {
    id: 'lon-syd',
    label: 'London → Sydney',
    fromNodeId: 'lon',
    toNodeId: 'syd',
    subtitle: 'Europa–Ozeanien Langstrecke',
  },
  {
    id: 'fra-sao',
    label: 'Frankfurt → São Paulo',
    fromNodeId: 'fra',
    toNodeId: 'sao',
    subtitle: 'Europa–Südamerika (EllaLink)',
  },
  {
    id: 'sjc-bom',
    label: 'Silicon Valley → Mumbai',
    fromNodeId: 'sjc',
    toNodeId: 'bom',
    subtitle: 'Pazifik + Indischer Ozean',
  },
];

/**
 * Real-time Hop-by-Hop A->B Traceroute Engine:
 * - Computes optimal latency route across Subsea Backbones & Terrestrial Corridors
 * - Compares live active route against healthy baseline route to compute exact ms delta
 * - Automatically falls back to Starlink LEO Optical Laser (ISL) if fiber path is severed
 *   or if Starlink is active and fiber detour suffers extreme congestion/detour.
 */
export class TracerouteEngine {
  private readonly graph: NetworkGraph;

  constructor(graph: NetworkGraph) {
    this.graph = graph;
  }

  public compute(
    fromNodeId: string,
    toNodeId: string,
    snapshot: SimulationSnapshot,
    starlinkEnabled: boolean
  ): TracerouteResult | null {
    const fromNode = IXP_NODE_MAP.get(fromNodeId);
    const toNode = IXP_NODE_MAP.get(toNodeId);
    if (!fromNode || !toNode || fromNodeId === toNodeId) return null;

    // 1. Healthy baseline path (no failures, nominal load) for exact Vorher/Nachher delta
    const baseline = this.dijkstra(fromNodeId, toNodeId, null);
    const baselineLatencyMs = baseline ? Math.round(baseline.totalLatencyMs) : 0;

    // 2. Live path respecting all failed edges, failed IXPs, and congestion queuing delay
    const live = this.dijkstra(fromNodeId, toNodeId, snapshot);

    // Determine if fiber route changed compared to baseline
    const baseIds = baseline?.edges.map((e) => e.id).join(',') ?? '';
    const liveIds = live?.edges.map((e) => e.id).join(',') ?? '';
    const fiberRerouted = Boolean(live && baseline && baseIds !== liveIds);

    // Check if fiber is unreachable OR severely degraded while Starlink LEO is enabled
    const severeFiberDetour =
      Boolean(live && baseline && live.totalLatencyMs > baseline.totalLatencyMs * 1.42);
    const startOrEndDown = snapshot.failedNodes.has(fromNodeId) || snapshot.failedNodes.has(toNodeId);

    if (!live || (starlinkEnabled && severeFiberDetour)) {
      if (starlinkEnabled) {
        return this.buildStarlinkFallbackRoute(
          fromNodeId,
          toNodeId,
          baselineLatencyMs,
          live ? Math.round(live.totalLatencyMs) : null,
          snapshot
        );
      }

      // Completely isolated with Starlink OFF
      return {
        fromNode,
        toNode,
        reachable: false,
        usedStarlinkFallback: false,
        rerouted: true,
        totalLatencyMs: 0,
        baselineLatencyMs,
        latencyDeltaMs: 0,
        totalDistanceKm: 0,
        hops: [],
        statusNote: startOrEndDown
          ? 'Start- oder Ziel-IXP ist offline — aktiviere Starlink LEO für direkte Satelliten-Notbrücke.'
          : 'Keine durchgängige Glasfaser-Route verfügbar — aktiviere Starlink LEO für optisches Laser-Backup!',
      };
    }

    // Build ordered hop-by-hop breakdown with exact directional waypoints
    const hops: TracerouteHop[] = [];
    let curNodeId = fromNodeId;
    let cumLatency = 0;
    let totalKm = 0;

    live.edges.forEach((edge, idx) => {
      const nextNodeId = this.graph.getOtherEnd(edge, curNodeId);
      const fromN = IXP_NODE_MAP.get(curNodeId);
      const toN = IXP_NODE_MAP.get(nextNodeId);
      const st = snapshot.edgeStates.get(edge.id);
      const util = st?.utilization ?? edge.baseLoadTbps / Math.max(1, edge.capacityTbps);

      // Add realistic queuing latency penalty if link is congested (> 80%)
      const congestionMs = util > 0.8 ? (util - 0.8) * 18 : 0;
      const hopLatency = edge.latencyMs + 0.8 + congestionMs; // +0.8ms router hop switching
      cumLatency += hopLatency;
      totalKm += edge.lengthKm;

      const rawWaypoints = this.getEdgeWaypoints(edge, curNodeId);

      hops.push({
        hopNumber: idx + 1,
        edgeId: edge.id,
        edgeName: edge.name,
        kind: edge.kind,
        fromNodeId: curNodeId,
        toNodeId: nextNodeId,
        fromLabel: fromN?.city ?? curNodeId,
        toLabel: toN?.city ?? nextNodeId,
        lengthKm: Math.round(edge.lengthKm),
        hopLatencyMs: Math.round(hopLatency * 10) / 10,
        cumulativeLatencyMs: Math.round(cumLatency),
        utilizationPct: Math.round(util * 100),
        waypoints: rawWaypoints,
      });

      curNodeId = nextNodeId;
    });

    const totalLatencyMs = Math.round(cumLatency);
    const latencyDeltaMs = baselineLatencyMs > 0 ? totalLatencyMs - baselineLatencyMs : 0;

    let statusNote = 'Direkte Optimalroute über Glasfaser (Normalbetrieb)';
    if (fiberRerouted && latencyDeltaMs > 0) {
      statusNote = `Störung umgangen! Automatische Ersatzroute aktiv (+${latencyDeltaMs} ms ggü. Normalroute)`;
    } else if (latencyDeltaMs >= 4) {
      statusNote = `Erhöhte Auslastung auf der Route (+${latencyDeltaMs} ms Warteschlangen-Latenz)`;
    }

    return {
      fromNode,
      toNode,
      reachable: true,
      usedStarlinkFallback: false,
      rerouted: fiberRerouted,
      totalLatencyMs,
      baselineLatencyMs,
      latencyDeltaMs,
      totalDistanceKm: Math.round(totalKm),
      hops,
      statusNote,
    };
  }

  private buildStarlinkFallbackRoute(
    fromNodeId: string,
    toNodeId: string,
    baselineLatencyMs: number,
    fiberDetourMs: number | null,
    snapshot: SimulationSnapshot
  ): TracerouteResult {
    const fromNode = IXP_NODE_MAP.get(fromNodeId)!;
    const toNode = IXP_NODE_MAP.get(toNodeId)!;
    const gwA = this.graph.findNearestGateway(fromNodeId, snapshot.failedNodes);
    const gwB = this.graph.findNearestGateway(toNodeId, snapshot.failedNodes, gwA.id);

    const distKm = haversineKm(fromNode.lat, fromNode.lon, toNode.lat, toNode.lon);
    const laserHops = Math.max(2, Math.min(9, Math.round(distKm / 1350)));
    // Vacuum speed of light (299.79 km/ms) + LEO uplink/downlink & optical switching overhead
    const laserTotalMs = Math.round(distKm / 299.79 + 6.5 + laserHops * 0.5);
    const deltaMs = baselineLatencyMs > 0 ? laserTotalMs - baselineLatencyMs : 0;

    const hop: TracerouteHop = {
      hopNumber: 1,
      edgeId: `tr-isl-${gwA.id}-${gwB.id}`,
      edgeName: `Starlink LEO Laser-Mesh (${laserHops} Sat-Relais)`,
      kind: 'starlink-isl',
      fromNodeId,
      toNodeId,
      fromLabel: `${fromNode.city} (${gwA.city})`,
      toLabel: `${toNode.city} (${gwB.city})`,
      lengthKm: Math.round(distKm),
      hopLatencyMs: laserTotalMs,
      cumulativeLatencyMs: laserTotalMs,
      utilizationPct: 100,
      waypoints: [
        [fromNode.lat, fromNode.lon],
        [gwA.lat, gwA.lon],
        [gwB.lat, gwB.lon],
        [toNode.lat, toNode.lon],
      ],
    };

    const vsDetour =
      fiberDetourMs && fiberDetourMs > laserTotalMs
        ? ` (${fiberDetourMs - laserTotalMs} ms schneller als Glasfaser-Umweg ${fiberDetourMs} ms, aber stark begrenzter Durchsatz!)`
        : ' (Notbetrieb über 550-km-LEO-Laser — extrem geringe Bandbreite ggü. Seekabel)';

    return {
      fromNode,
      toNode,
      reachable: true,
      usedStarlinkFallback: true,
      rerouted: true,
      totalLatencyMs: laserTotalMs,
      baselineLatencyMs,
      latencyDeltaMs: deltaMs,
      totalDistanceKm: Math.round(distKm),
      hops: [hop],
      statusNote: `🛰️ Starlink-Laser-Fallback aktiv${vsDetour}`,
    };
  }

  private getEdgeWaypoints(edge: GraphEdge, fromNodeId: string): [number, number][] {
    let pts: [number, number][] | undefined;
    if (edge.kind === 'subsea') {
      pts = SUBSEA_BACKBONE_MAP.get(edge.id)?.waypoints;
    } else {
      pts = TERRESTRIAL_CORRIDOR_MAP.get(edge.id)?.waypoints;
    }
    if (!pts || pts.length < 2) {
      const a = IXP_NODE_MAP.get(edge.from);
      const b = IXP_NODE_MAP.get(edge.to);
      pts = a && b ? [[a.lat, a.lon], [b.lat, b.lon]] : [];
    }
    const copy = pts.map(([lat, lon]) => [lat, lon] as [number, number]);
    if (edge.from !== fromNodeId) {
      copy.reverse();
    }
    return copy;
  }

  private dijkstra(
    startId: string,
    endId: string,
    snapshot: SimulationSnapshot | null
  ): { edges: GraphEdge[]; totalLatencyMs: number } | null {
    if (snapshot && (snapshot.failedNodes.has(startId) || snapshot.failedNodes.has(endId))) {
      return null;
    }

    const dist = new Map<string, number>();
    const prevEdge = new Map<string, GraphEdge>();
    const prevNode = new Map<string, string>();
    const visited = new Set<string>();

    dist.set(startId, 0);

    while (true) {
      let current: string | null = null;
      let best = Infinity;
      for (const [id, cost] of dist) {
        if (!visited.has(id) && cost < best) {
          best = cost;
          current = id;
        }
      }

      if (current === null || current === endId) break;
      visited.add(current);

      const neighbors = this.graph.adjacency.get(current) ?? [];
      for (const edge of neighbors) {
        const st = snapshot?.edgeStates.get(edge.id);
        if (st?.failed) continue;

        const next = this.graph.getOtherEnd(edge, current);
        if (visited.has(next)) continue;
        if (snapshot?.failedNodes.has(next)) continue;

        const util = st?.utilization ?? edge.baseLoadTbps / Math.max(1, edge.capacityTbps);
        const congestionMs = snapshot && util > 0.8 ? (util - 0.8) * 18 : 0;
        const hopCost = edge.latencyMs + 0.8 + congestionMs;
        const nextCost = best + hopCost;

        if (nextCost < (dist.get(next) ?? Infinity)) {
          dist.set(next, nextCost);
          prevEdge.set(next, edge);
          prevNode.set(next, current);
        }
      }
    }

    if (!prevEdge.has(endId)) return null;

    const edges: GraphEdge[] = [];
    let cur = endId;
    while (cur !== startId) {
      const e = prevEdge.get(cur);
      const p = prevNode.get(cur);
      if (!e || !p) break;
      edges.push(e);
      cur = p;
    }
    edges.reverse();

    return {
      edges,
      totalLatencyMs: dist.get(endId) ?? 0,
    };
  }
}
