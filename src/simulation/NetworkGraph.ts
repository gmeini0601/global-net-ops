import { SUBSEA_BACKBONES } from '../data/backbones';
import { IXP_NODES, IXP_NODE_MAP } from '../data/ixpNodes';
import { STARLINK_GATEWAYS } from '../data/starlinkGateways';
import { TERRESTRIAL_CORRIDORS } from '../data/terrestrialCorridors';
import type { IxpNode, StarlinkGateway } from '../types';
import { haversineKm } from '../utils/geo';

export interface GraphEdge {
  id: string;
  name: string;
  kind: 'subsea' | 'terrestrial';
  from: string;
  to: string;
  capacityTbps: number;
  baseLoadTbps: number;
  lengthKm: number;
  /** Physical optical fiber propagation latency in ms (~c / 1.47 ≈ 204 km/ms) */
  latencyMs: number;
  region: string;
}

/**
 * Unified weighted global topology graph uniting:
 * - 103 real IXPs & Cable Landing Stations
 * - 38 major submarine backbones
 * - 54 real terrestrial fiber & CLS backhaul corridors
 * - Nearest Starlink Ground Gateway lookup for orbital ISL failover
 */
export class NetworkGraph {
  public readonly nodes: Map<string, IxpNode> = IXP_NODE_MAP;
  public readonly edges: Map<string, GraphEdge> = new Map();
  public readonly adjacency: Map<string, GraphEdge[]> = new Map();

  constructor() {
    for (const node of IXP_NODES) {
      this.adjacency.set(node.id, []);
    }

    for (const bb of SUBSEA_BACKBONES) {
      const edge: GraphEdge = {
        id: bb.id,
        name: bb.name,
        kind: 'subsea',
        from: bb.fromNodeId,
        to: bb.toNodeId,
        capacityTbps: bb.capacityTbps,
        baseLoadTbps: bb.baseLoadTbps,
        lengthKm: bb.lengthKm,
        latencyMs: Math.max(2, bb.lengthKm / 202),
        region: bb.region,
      };
      this.addEdge(edge);
    }

    for (const corr of TERRESTRIAL_CORRIDORS) {
      const edge: GraphEdge = {
        id: corr.id,
        name: corr.name,
        kind: 'terrestrial',
        from: corr.fromNodeId,
        to: corr.toNodeId,
        capacityTbps: corr.capacityTbps,
        baseLoadTbps: corr.baseLoadTbps,
        lengthKm: corr.lengthKm,
        latencyMs: Math.max(1.2, corr.lengthKm / 195),
        region: corr.region,
      };
      this.addEdge(edge);
    }
  }

  private addEdge(edge: GraphEdge): void {
    this.edges.set(edge.id, edge);
    if (!this.adjacency.has(edge.from)) this.adjacency.set(edge.from, []);
    if (!this.adjacency.has(edge.to)) this.adjacency.set(edge.to, []);
    this.adjacency.get(edge.from)!.push(edge);
    this.adjacency.get(edge.to)!.push(edge);
  }

  public getOtherEnd(edge: GraphEdge, nodeId: string): string {
    return edge.from === nodeId ? edge.to : edge.from;
  }

  /**
   * Finds the geographically nearest operational Starlink Ground Station Gateway
   * to a given IXP/CLS node (excluding gateways linked to a failed IXP if possible).
   */
  public findNearestGateway(
    nodeId: string,
    failedNodes: Set<string>,
    excludeGatewayId?: string
  ): StarlinkGateway {
    const node = this.nodes.get(nodeId);
    if (!node) return STARLINK_GATEWAYS[0];

    let best = STARLINK_GATEWAYS[0];
    let bestDist = Infinity;

    for (const gw of STARLINK_GATEWAYS) {
      if (gw.id === excludeGatewayId) continue;
      const dist = haversineKm(node.lat, node.lon, gw.lat, gw.lon);
      // Slight penalty if its directly attached IXP is failed, but gateway dish can still operate independently
      const effectiveDist = failedNodes.has(gw.linkedNodeId) ? dist + 350 : dist;
      if (effectiveDist < bestDist) {
        bestDist = effectiveDist;
        best = gw;
      }
    }
    return best;
  }

  /**
   * Finds a healthy neighbor node to represent traffic around a failed IXP node.
   */
  public getOperationalNeighbors(nodeId: string, failedNodes: Set<string>, failedEdges: Set<string>): string[] {
    const list = this.adjacency.get(nodeId) ?? [];
    const neighbors: string[] = [];
    for (const e of list) {
      if (failedEdges.has(e.id)) continue;
      const other = this.getOtherEnd(e, nodeId);
      if (!failedNodes.has(other) && !neighbors.includes(other)) {
        neighbors.push(other);
      }
    }
    return neighbors;
  }
}
