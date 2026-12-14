import type {
  EdgeRuntimeState,
  NetworkStatus,
  SimulationSnapshot,
  StarlinkBackupLink,
} from '../types';
import { haversineKm } from '../utils/geo';
import { NetworkGraph, type GraphEdge } from './NetworkGraph';

export interface RoutingInput {
  failedSubseaIds: Set<string>;
  failedTerrestrialIds: Set<string>;
  failedNodeIds: Set<string>;
  cutCatalogCount: number;
  totalCatalogCables: number;
  starlinkEnabled: boolean;
}

interface DisplacedFlow {
  sourceName: string;
  fromNodeId: string;
  toNodeId: string;
  demandTbps: number;
  originalLatencyMs: number;
}

interface DijkstraPath {
  edges: GraphEdge[];
  totalLatencyMs: number;
  minSpareTbps: number;
}

/**
 * Real-time Weighted Multi-Path Dijkstra Routing Engine.
 * - Computes dynamic traffic spillover across remaining subsea & terrestrial fiber routes
 * - Shifts stressed routes from original Neon -> Warning Yellow -> Alarm Red
 * - Activates Starlink LEO Optical Laser Backup (ISL) when fiber detours saturate or isolate,
 *   accurately modeling the vacuum laser latency advantage vs severe capacity bottleneck.
 */
export class RoutingEngine {
  private readonly graph: NetworkGraph;

  constructor(graph: NetworkGraph) {
    this.graph = graph;
  }

  public compute(input: RoutingInput): SimulationSnapshot {
    const failedEdges = new Set<string>([
      ...input.failedSubseaIds,
      ...input.failedTerrestrialIds,
    ]);
    const failedNodes = new Set<string>(input.failedNodeIds);

    // Initialize runtime edge state map
    const edgeStates = new Map<string, EdgeRuntimeState>();
    for (const edge of this.graph.edges.values()) {
      const nodeDown = failedNodes.has(edge.from) || failedNodes.has(edge.to);
      const isFailed = failedEdges.has(edge.id) || nodeDown;
      edgeStates.set(edge.id, {
        id: edge.id,
        kind: edge.kind,
        capacityTbps: edge.capacityTbps,
        baseLoadTbps: edge.baseLoadTbps,
        currentLoadTbps: isFailed ? 0 : edge.baseLoadTbps,
        utilization: isFailed ? 0 : edge.baseLoadTbps / Math.max(1, edge.capacityTbps),
        failed: isFailed,
        alertLevel: isFailed ? 3 : 0,
        reroutedFlows: 0,
      });
    }

    // Collect displaced traffic flows from directly cut edges
    const displacedFlows: DisplacedFlow[] = [];
    for (const edgeId of failedEdges) {
      const edge = this.graph.edges.get(edgeId);
      if (!edge) continue;
      if (!failedNodes.has(edge.from) && !failedNodes.has(edge.to)) {
        displacedFlows.push({
          sourceName: edge.name,
          fromNodeId: edge.from,
          toNodeId: edge.to,
          demandTbps: edge.baseLoadTbps,
          originalLatencyMs: edge.latencyMs,
        });
      }
    }

    // Collect displaced transit flows across failed IXP/CLS nodes (pair operational neighbors)
    for (const nodeId of failedNodes) {
      const node = this.graph.nodes.get(nodeId);
      const neighbors = this.graph.getOperationalNeighbors(nodeId, failedNodes, failedEdges);
      for (let i = 0; i < neighbors.length - 1; i += 2) {
        const a = neighbors[i];
        const b = neighbors[i + 1];
        displacedFlows.push({
          sourceName: `IXP-Ausfall ${node?.name ?? nodeId}`,
          fromNodeId: a,
          toNodeId: b,
          demandTbps: Math.max(45, (node?.peakTrafficTbps ?? 8) * 6.5),
          originalLatencyMs: 12,
        });
      }
      if (neighbors.length === 1) {
        // Isolated leaf neighbor -> try routing to Frankfurt or Ashburn
        const fallbackTarget = neighbors[0] === 'fra' ? 'ash' : 'fra';
        if (!failedNodes.has(fallbackTarget)) {
          displacedFlows.push({
            sourceName: `IXP-Ausfall ${node?.name ?? nodeId}`,
            fromNodeId: neighbors[0],
            toNodeId: fallbackTarget,
            demandTbps: Math.max(35, (node?.peakTrafficTbps ?? 6) * 5),
            originalLatencyMs: 25,
          });
        }
      }
    }

    let reroutedTbps = 0;
    let droppedTbps = 0;
    let latencyDeltaWeighted = 0;
    let latencyWeightSum = 0;

    const starlinkBackups: StarlinkBackupLink[] = [];
    const backupPairMap = new Map<string, StarlinkBackupLink>();
    const rerouteSummary: string[] = [];

    // Route each displaced flow using Weighted Multi-Path Dijkstra (up to 3 diverse routes)
    for (const flow of displacedFlows) {
      let remaining = flow.demandTbps;
      let bestDetourLatency = flow.originalLatencyMs * 2.2;
      let fiberServedForFlow = 0;
      const usedEdgePenalty = new Set<string>();

      for (let attempt = 0; attempt < 3 && remaining > 1.5; attempt++) {
        const path = this.findWeightedPath(
          flow.fromNodeId,
          flow.toNodeId,
          edgeStates,
          failedNodes,
          usedEdgePenalty
        );

        if (!path || path.edges.length === 0) break;

        if (attempt === 0) {
          bestDetourLatency = path.totalLatencyMs;
        }

        // Determine how much traffic this alternate path can absorb before severe overload (up to 128% peak)
        let maxAbsorb = Infinity;
        for (const e of path.edges) {
          const st = edgeStates.get(e.id)!;
          const headroom = Math.max(0, st.capacityTbps * 1.28 - st.currentLoadTbps);
          if (headroom < maxAbsorb) maxAbsorb = headroom;
        }

        // Split load realistically across diverse paths if first path would overload
        const chunk =
          attempt < 2 && path.minSpareTbps > 8
            ? Math.min(remaining, Math.max(remaining * 0.68, path.minSpareTbps))
            : Math.min(remaining, maxAbsorb);

        const actualPush = Math.min(remaining, Math.max(0, Math.min(chunk, maxAbsorb)));
        if (actualPush < 1.0) {
          // Path is already at hard ceiling -> penalize bottleneck edge and try another path
          for (const e of path.edges) usedEdgePenalty.add(e.id);
          continue;
        }

        for (const e of path.edges) {
          const st = edgeStates.get(e.id)!;
          st.currentLoadTbps += actualPush;
          st.utilization = st.currentLoadTbps / Math.max(1, st.capacityTbps);
          st.reroutedFlows += 1;
          usedEdgePenalty.add(e.id);
        }

        remaining -= actualPush;
        fiberServedForFlow += actualPush;
        reroutedTbps += actualPush;

        const deltaMs = Math.max(0, path.totalLatencyMs - flow.originalLatencyMs);
        latencyDeltaWeighted += deltaMs * actualPush;
        latencyWeightSum += actualPush;
      }

      if (fiberServedForFlow > 0) {
        rerouteSummary.push(
          `${flow.sourceName}: ${Math.round(fiberServedForFlow)} Tbps via Ersatz-Glasfaser (+${Math.round(
            Math.max(0, bestDetourLatency - flow.originalLatencyMs)
          )} ms)`
        );
      }

      // If fiber routes are overloaded, isolated, or significantly detoured AND Starlink is enabled,
      // dynamically spin up an active Optical Laser (ISL) Backup Bridge!
      const severeCongestion = remaining > 1.5;
      const majorDetour = bestDetourLatency > flow.originalLatencyMs * 1.48 && flow.demandTbps >= 35;

      if (input.starlinkEnabled && (severeCongestion || majorDetour)) {
        const gwA = this.graph.findNearestGateway(flow.fromNodeId, failedNodes);
        const gwB = this.graph.findNearestGateway(flow.toNodeId, failedNodes, gwA.id);
        const pairKey = [gwA.id, gwB.id].sort().join('--');

        const orbitalDemand = severeCongestion ? remaining : Math.min(remaining + 18, flow.demandTbps * 0.25);
        const distKm = haversineKm(gwA.lat, gwA.lon, gwB.lat, gwB.lon);
        // Physics: Speed of light in vacuum (299.79 km/ms) is ~47% faster than silica glass (~202 km/ms)!
        // Add ~5.5 ms for LEO 550 km Uplink + Downlink + optical switch overhead
        const hops = Math.max(2, Math.min(10, Math.round(distKm / 1250)));
        const laserLatencyMs = Math.round(distKm / 299.79 + 5.5 + hops * 0.45);
        const fiberDetourLatencyMs = Math.round(Math.max(bestDetourLatency, distKm / 170));
        // Real Starlink capacity bottleneck: Gateway + ISL laser cluster carries only ~1.6–2.4 Tbps vs 100–400 Tbps subsea!
        const islCapTbps = Number(((gwA.capacityTbps + gwB.capacityTbps) * 0.65).toFixed(1));

        const existing = backupPairMap.get(pairKey);
        if (existing) {
          existing.demandTbps = Number((existing.demandTbps + orbitalDemand).toFixed(1));
          existing.servedTbps = Math.min(islCapTbps, existing.demandTbps);
          existing.saturationPct = Math.min(100, Math.round((existing.demandTbps / islCapTbps) * 100));
        } else {
          const served = Math.min(islCapTbps, orbitalDemand);
          const link: StarlinkBackupLink = {
            id: `isl-${pairKey}`,
            fromGateway: gwA,
            toGateway: gwB,
            demandTbps: Number(orbitalDemand.toFixed(1)),
            servedTbps: Number(served.toFixed(1)),
            saturationPct: Math.min(100, Math.round((orbitalDemand / islCapTbps) * 100)),
            laserLatencyMs,
            fiberDetourLatencyMs,
            hopCount: hops,
            causeLabel: flow.sourceName,
          };
          backupPairMap.set(pairKey, link);
          starlinkBackups.push(link);
        }

        const absorbedByStarlink = Math.min(remaining, islCapTbps);
        remaining = Math.max(0, remaining - absorbedByStarlink);
        reroutedTbps += absorbedByStarlink;
      }

      if (remaining > 0.5) {
        droppedTbps += remaining;
      }
    }

    // Finalize alert levels on all edges:
    // 0 = Normal, 1 = Warning Yellow (rerouted & elevated >= 76% or +15% load jump), 2 = Alarm Red (>= 96%)
    let anyOverload = false;
    let anyReroute = false;

    for (const st of edgeStates.values()) {
      if (st.failed) {
        st.alertLevel = 3;
        continue;
      }
      const baseUtil = st.baseLoadTbps / Math.max(1, st.capacityTbps);
      const loadJump = st.utilization - baseUtil;

      if (st.utilization >= 0.96) {
        st.alertLevel = 2;
        anyOverload = true;
        anyReroute = true;
      } else if (st.reroutedFlows > 0 && (st.utilization >= 0.72 || loadJump >= 0.12)) {
        st.alertLevel = 1;
        anyReroute = true;
      } else {
        st.alertLevel = 0;
      }
    }

    const totalBackbones = Array.from(this.graph.edges.values()).filter((e) => e.kind === 'subsea').length;
    const activeBackbones = Array.from(edgeStates.values()).filter(
      (s) => s.kind === 'subsea' && !s.failed
    ).length;

    const totalFailureCount =
      input.failedSubseaIds.size +
      input.failedTerrestrialIds.size +
      input.failedNodeIds.size +
      input.cutCatalogCount;

    let status: NetworkStatus = 'NORMAL';
    if (starlinkBackups.length > 0) {
      status = 'STARLINK-BACKUP';
    } else if (anyOverload || droppedTbps > 2) {
      status = 'ÜBERLASTET';
    } else if (anyReroute || totalFailureCount > 0) {
      status = 'UMLEITUNG';
    }

    return {
      status,
      activeBackbones,
      totalBackbones,
      totalCatalogCables: input.totalCatalogCables,
      cutSubseaCount: input.failedSubseaIds.size + input.cutCatalogCount,
      cutTerrestrialCount: input.failedTerrestrialIds.size,
      failedIxpCount: input.failedNodeIds.size,
      totalFailureCount,
      reroutedTbps: Math.round(reroutedTbps),
      droppedTbps: Math.round(droppedTbps),
      avgLatencyDeltaMs: latencyWeightSum > 0 ? Math.round(latencyDeltaWeighted / latencyWeightSum) : 0,
      edgeStates,
      failedNodes,
      starlinkBackups,
      rerouteSummary,
    };
  }

  private findWeightedPath(
    startId: string,
    endId: string,
    edgeStates: Map<string, EdgeRuntimeState>,
    failedNodes: Set<string>,
    penalizedEdges: Set<string>
  ): DijkstraPath | null {
    if (startId === endId) return null;
    if (failedNodes.has(startId) || failedNodes.has(endId)) return null;

    const dist = new Map<string, number>();
    const prevEdge = new Map<string, GraphEdge>();
    const prevNode = new Map<string, string>();
    const visited = new Set<string>();

    dist.set(startId, 0);

    // Simple priority scan (graph has ~103 nodes -> <0.15ms per Dijkstra run!)
    while (true) {
      let current: string | null = null;
      let bestCost = Infinity;
      for (const [nodeId, cost] of dist) {
        if (!visited.has(nodeId) && cost < bestCost) {
          bestCost = cost;
          current = nodeId;
        }
      }

      if (current === null) break;
      if (current === endId) break;
      visited.add(current);

      const neighbors = this.graph.adjacency.get(current) ?? [];
      for (const edge of neighbors) {
        const st = edgeStates.get(edge.id);
        if (!st || st.failed) continue;
        // Hard cap so completely saturated links force alternate paths / Starlink failover
        if (st.utilization >= 1.26) continue;

        const next = this.graph.getOtherEnd(edge, current);
        if (visited.has(next) || failedNodes.has(next)) continue;

        // Weighted cost: latency + congestion penalty + diversity penalty for multi-path splitting
        const utilPenalty = 1 + 2.6 * st.utilization * st.utilization;
        const diversityPenalty = penalizedEdges.has(edge.id) ? 3.2 : 1.0;
        const edgeCost = edge.latencyMs * utilPenalty * diversityPenalty;
        const nextCost = bestCost + edgeCost;

        if (nextCost < (dist.get(next) ?? Infinity)) {
          dist.set(next, nextCost);
          prevEdge.set(next, edge);
          prevNode.set(next, current);
        }
      }
    }

    if (!prevEdge.has(endId)) return null;

    const pathEdges: GraphEdge[] = [];
    let cur = endId;
    let totalLatencyMs = 0;
    let minSpareTbps = Infinity;

    while (cur !== startId) {
      const e = prevEdge.get(cur);
      const p = prevNode.get(cur);
      if (!e || !p) break;
      pathEdges.push(e);
      totalLatencyMs += e.latencyMs;
      const st = edgeStates.get(e.id)!;
      const spare = Math.max(0, st.capacityTbps * 0.96 - st.currentLoadTbps);
      if (spare < minSpareTbps) minSpareTbps = spare;
      cur = p;
    }

    pathEdges.reverse();
    return {
      edges: pathEdges,
      totalLatencyMs,
      minSpareTbps: Number.isFinite(minSpareTbps) ? minSpareTbps : 0,
    };
  }
}
