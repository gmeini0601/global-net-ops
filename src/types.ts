export type CapacityTier = 'ultra' | 'high' | 'medium' | 'regional';

export type InteractionMode = 'info' | 'cut';

export type NetworkStatus = 'NORMAL' | 'UMLEITUNG' | 'ÜBERLASTET' | 'STARLINK-BACKUP';

export type StarlinkPreset = 2500 | 6500 | 9000;

export type RightPanelMode = 'overview' | 'inspector' | 'traceroute' | 'search';

export interface LatLon {
  lat: number;
  lon: number;
}

export interface SubseaBackbone {
  id: string;
  name: string;
  capacityTbps: number;
  tier: CapacityTier;
  lengthKm: number;
  rfsYear: number;
  owners: string;
  fromNodeId: string;
  toNodeId: string;
  landingPoints: string[];
  region: string;
  /** Ordered [lat, lon] waypoints along the real ocean route */
  waypoints: [number, number][];
  /** Baseline traffic load in Tbps */
  baseLoadTbps: number;
}

export interface BackgroundCableMeta {
  id: string;
  name: string;
  tier: CapacityTier;
  estimatedTbps: number;
  lengthKm: number;
  region: string;
  segmentCount: number;
  midpoint: LatLon;
  /** Sampled 3D points for raycasting hit-testing */
  hitPoints: Float32Array;
}

export type IxpTier = 'tier1' | 'regional' | 'cls';

export interface IxpNode {
  id: string;
  name: string;
  city: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
  tier: IxpTier;
  peakTrafficTbps: number;
  connectedAsns: number;
  operator: string;
}

export interface TerrestrialCorridor {
  id: string;
  name: string;
  fromNodeId: string;
  toNodeId: string;
  capacityTbps: number;
  lengthKm: number;
  corridorType: 'backbone' | 'transcontinental' | 'cls-backhaul';
  operator: string;
  region: string;
  /** Ordered [lat, lon] waypoints along real land fiber corridors */
  waypoints: [number, number][];
  baseLoadTbps: number;
}

export interface StarlinkGateway {
  id: string;
  name: string;
  city: string;
  region: string;
  lat: number;
  lon: number;
  linkedNodeId: string;
  capacityTbps: number;
}

export interface EdgeRuntimeState {
  id: string;
  kind: 'subsea' | 'terrestrial';
  capacityTbps: number;
  baseLoadTbps: number;
  currentLoadTbps: number;
  utilization: number; // 0..2+
  failed: boolean;
  /** 0 = normal, 1 = elevated/rerouted (yellow), 2 = overloaded (red), 3 = failed */
  alertLevel: 0 | 1 | 2 | 3;
  reroutedFlows: number;
}

export interface StarlinkBackupLink {
  id: string;
  fromGateway: StarlinkGateway;
  toGateway: StarlinkGateway;
  demandTbps: number;
  servedTbps: number;
  saturationPct: number;
  laserLatencyMs: number;
  fiberDetourLatencyMs: number;
  hopCount: number;
  causeLabel: string;
}

export interface SimulationSnapshot {
  status: NetworkStatus;
  activeBackbones: number;
  totalBackbones: number;
  totalCatalogCables: number;
  cutSubseaCount: number;
  cutTerrestrialCount: number;
  failedIxpCount: number;
  totalFailureCount: number;
  reroutedTbps: number;
  droppedTbps: number;
  avgLatencyDeltaMs: number;
  edgeStates: Map<string, EdgeRuntimeState>;
  failedNodes: Set<string>;
  starlinkBackups: StarlinkBackupLink[];
  rerouteSummary: string[];
}

export interface TracerouteHop {
  hopNumber: number;
  edgeId: string;
  edgeName: string;
  kind: 'subsea' | 'terrestrial' | 'starlink-isl';
  fromNodeId: string;
  toNodeId: string;
  fromLabel: string;
  toLabel: string;
  lengthKm: number;
  hopLatencyMs: number;
  cumulativeLatencyMs: number;
  utilizationPct: number;
  /** Ordered [lat, lon] points along this hop in travel direction (from -> to) */
  waypoints: [number, number][];
}

export interface TracerouteResult {
  fromNode: IxpNode;
  toNode: IxpNode;
  reachable: boolean;
  usedStarlinkFallback: boolean;
  rerouted: boolean;
  totalLatencyMs: number;
  baselineLatencyMs: number;
  latencyDeltaMs: number;
  totalDistanceKm: number;
  hops: TracerouteHop[];
  statusNote: string;
}

export interface SearchResultItem {
  kind: 'ixp' | 'subsea-backbone' | 'terrestrial' | 'subsea-catalog';
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  color: string;
  lat: number;
  lon: number;
  /** Available when kind === 'subsea-catalog' */
  catalogCable?: BackgroundCableMeta;
}

export interface CameraPreset {
  id: string;
  label: string;
  icon: string;
  lat: number;
  lon: number;
  distance: number;
}

export interface InspectableTarget {
  type: 'subsea-backbone' | 'subsea-catalog' | 'terrestrial' | 'ixp' | 'starlink-backup';
  id: string;
  title: string;
  subtitle: string;
  tierLabel?: string;
  tierColor: string;
  statusText: string;
  statusColor: string;
  canCut: boolean;
  isFailed: boolean;
  /** Node ID if this target can be used directly as Traceroute A/B endpoint */
  nodeId?: string;
  metrics: { label: string; value: string; accent?: string }[];
  details: { label: string; value: string }[];
  callout?: { title: string; body: string; tone: 'info' | 'warn' | 'magenta' | 'danger' };
}

export interface AppSettings {
  showAllCables: boolean;
  showTerrestrial: boolean;
  showStarlink: boolean;
  showLabels: boolean;
  starlinkCount: StarlinkPreset;
  bloomEnabled: boolean;
  highDpi: boolean;
  autoRotate: boolean;
}
