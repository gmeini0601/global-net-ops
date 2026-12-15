import type { SimulationSnapshot } from '../types';

export type DisasterScenarioId =
  | 'red-sea'
  | 'atlantic'
  | 'pacific-ring'
  | 'malacca-singapore'
  | 'europe-flapd'
  | 'africa-ring'
  | 'south-america-isolation'
  | 'global-collapse';

export interface DisasterScenarioSpec {
  id: DisasterScenarioId;
  icon: string;
  title: string;
  severity: 'HOCH' | 'KRITISCH' | 'EXTREM';
  tone: 'rose' | 'amber' | 'fuchsia' | 'cyan';
  description: string;
  subseaIds: string[];
  terrestrialIds: string[];
  nodeIds: string[];
  camera: { lat: number; lon: number; distance: number };
  enableTerrestrial: boolean;
  enableStarlink: boolean;
  toastMessage: string;
}

export const DISASTER_SCENARIOS: DisasterScenarioSpec[] = [
  {
    id: 'red-sea',
    icon: '⚓',
    title: 'Rotes Meer / Suez Chokepoint-Ausfall',
    severity: 'KRITISCH',
    tone: 'rose',
    description:
      'Kappt SEA-ME-WE 6, 2Africa East, PEACE, IMEWE, IEX, BlueMed & AAE-1 → Umleitung über Eurasien-Landnetz, Kap & Starlink-Laser.',
    subseaIds: ['seamewe-6', '2africa-east', 'peace', 'imewe', 'iex', 'blue-raman', 'aae-1'],
    terrestrialIds: [],
    nodeIds: [],
    camera: { lat: 22.5, lon: 42.0, distance: 2.05 },
    enableTerrestrial: true,
    enableStarlink: true,
    toastMessage: '🚨 Rotes Meer gekappt! Umleitung über Eurasien-Landnetz, Kap & Starlink-Laser aktiv',
  },
  {
    id: 'atlantic',
    icon: '🌊',
    title: 'Transatlantik-Kaskadenstörung',
    severity: 'KRITISCH',
    tone: 'amber',
    description:
      'Kappt MAREA, Dunant, Grace Hopper & Amitié → Überlastung von Havfrue/Nuvem & parallele LEO-Laser-Brücken.',
    subseaIds: ['marea', 'dunant', 'grace-hopper', 'amitie'],
    terrestrialIds: [],
    nodeIds: [],
    camera: { lat: 43.5, lon: -38.0, distance: 2.15 },
    enableTerrestrial: false,
    enableStarlink: true,
    toastMessage: '🚨 Transatlantik-Kaskade aktiv! Ersatzrouten & knoten-disjunkte LEO-Laser laufen',
  },
  {
    id: 'pacific-ring',
    icon: '🌋',
    title: 'Pazifik-Feuerring (Taiwan–Japan Seebeben)',
    severity: 'KRITISCH',
    tone: 'rose',
    description:
      'Seebeben kappt FASTER, JUPITER, NCP, SJC2, Apricot & Echo → Traffic weicht über Bifrost, Süd-Pazifik & LEO-Laser aus.',
    subseaIds: ['faster', 'jupiter', 'ncp', 'sjc2', 'apricot', 'echo'],
    terrestrialIds: [],
    nodeIds: [],
    camera: { lat: 28.0, lon: 136.0, distance: 2.25 },
    enableTerrestrial: true,
    enableStarlink: true,
    toastMessage: '🌋 Seebeben im Pazifik-Feuerring! 6 Ostasien-Backbones ausgefallen',
  },
  {
    id: 'malacca-singapore',
    icon: '🔥',
    title: 'Straße von Malakka / Singapur-Blackout',
    severity: 'EXTREM',
    tone: 'rose',
    description:
      'Blockiert den wichtigsten Asien-Knoten (SEA-ME-WE 6, MIST, AAE-1, INDIGO-West, Bifrost, Echo, SJC2 & Apricot).',
    subseaIds: ['seamewe-6', 'mist', 'aae-1', 'indigo-west', 'bifrost', 'echo', 'sjc2', 'apricot'],
    terrestrialIds: [],
    nodeIds: [],
    camera: { lat: 4.5, lon: 103.5, distance: 2.2 },
    enableTerrestrial: true,
    enableStarlink: true,
    toastMessage: '🔥 Singapur / Malakka-Kollaps! 8 Asien-Pazifik-Seekabel unterbrochen',
  },
  {
    id: 'europe-flapd',
    icon: '⚡',
    title: 'Europa FLAP-D Super-Blackout (IXP-Ausfall)',
    severity: 'KRITISCH',
    tone: 'amber',
    description:
      'DE-CIX Frankfurt & AMS-IX Amsterdam komplett offline + Eurotunnel & Rhein-Korridor gekappt → Umleitung über Paris, London, Zürich & Wien.',
    subseaIds: [],
    terrestrialIds: ['eu-lon-par', 'eu-fra-ams'],
    nodeIds: ['fra', 'ams'],
    camera: { lat: 50.0, lon: 6.8, distance: 1.65 },
    enableTerrestrial: true,
    enableStarlink: true,
    toastMessage: '⚡ FLAP-D Blackout! DE-CIX & AMS-IX offline — Europa routet über Regional-IXPs um',
  },
  {
    id: 'africa-ring',
    icon: '🌍',
    title: 'Afrika-Ring-Ausfall (West- & Ostküste)',
    severity: 'HOCH',
    tone: 'amber',
    description:
      'Kappt 2Africa West/East, Equiano, WACS & EASSy → Notbetrieb über SAFE (Kap–Indien), SACS (Brasilien) & LEO-Laser.',
    subseaIds: ['2africa-west', '2africa-east', 'equiano', 'wacs', 'eassy'],
    terrestrialIds: [],
    nodeIds: [],
    camera: { lat: -4.0, lon: 18.0, distance: 2.5 },
    enableTerrestrial: true,
    enableStarlink: true,
    toastMessage: '🌍 Afrika-Küstenkabel gekappt! Traffic weicht über Kap–Indien, SACS & Starlink aus',
  },
  {
    id: 'south-america-isolation',
    icon: '🌀',
    title: 'Südamerika-Isolation (Atlantik & Pazifik)',
    severity: 'KRITISCH',
    tone: 'cyan',
    description:
      'Kappt Firmina, Monet, SAm-1, Curie & EllaLink → Südamerika verliert Nordamerika- & Europa-Anbindung, Notbrücke via SACS & LEO.',
    subseaIds: ['firmina', 'monet', 'sam-1', 'curie', 'ellalink'],
    terrestrialIds: [],
    nodeIds: [],
    camera: { lat: -8.0, lon: -54.0, distance: 2.5 },
    enableTerrestrial: true,
    enableStarlink: true,
    toastMessage: '🌀 Südamerika-Isolation! 5 transkontinentale Seekabel gekappt',
  },
  {
    id: 'global-collapse',
    icon: '☢️',
    title: 'Globaler Chokepoint-Kollaps (Extrem-Test)',
    severity: 'EXTREM',
    tone: 'fuchsia',
    description:
      'Simultane Großstörung an Suez, Transatlantik, Pazifik & DE-CIX Frankfurt → maximaler globaler Stresstest für alle Routen & Starlink-Laser.',
    subseaIds: [
      'seamewe-6',
      '2africa-east',
      'peace',
      'imewe',
      'iex',
      'marea',
      'dunant',
      'grace-hopper',
      'amitie',
      'bifrost',
      'echo',
      'mist',
    ],
    terrestrialIds: [],
    nodeIds: ['fra'],
    camera: { lat: 26.0, lon: 16.0, distance: 2.95 },
    enableTerrestrial: true,
    enableStarlink: true,
    toastMessage: '☢️ GLOBALER CHOKEPOINT-KOLLAPS! 12 Hauptkabel + DE-CIX ausgefallen',
  },
];

export const DISASTER_SCENARIO_MAP: Map<DisasterScenarioId, DisasterScenarioSpec> = new Map(
  DISASTER_SCENARIOS.map((s) => [s.id, s])
);

import { NetworkGraph } from './NetworkGraph';
import { RoutingEngine } from './RoutingEngine';

export type FailureChangeListener = (snapshot: SimulationSnapshot) => void;

/**
 * Manages interactive live outages across subsea cables, terrestrial fiber corridors,
 * catalog cables, and entire IXP datacenter nodes, triggering instant re-routing.
 */
export class FailureManager {
  public readonly graph: NetworkGraph;
  private readonly router: RoutingEngine;

  private failedSubseaIds = new Set<string>();
  private failedTerrestrialIds = new Set<string>();
  private failedNodeIds = new Set<string>();
  private cutCatalogCount = 0;
  private totalCatalogCables = 0;
  private starlinkEnabled = false;

  private listeners = new Set<FailureChangeListener>();
  private lastSnapshot: SimulationSnapshot;

  constructor() {
    this.graph = new NetworkGraph();
    this.router = new RoutingEngine(this.graph);
    this.lastSnapshot = this.recompute();
  }

  public get snapshot(): SimulationSnapshot {
    return this.lastSnapshot;
  }

  public subscribe(listener: FailureChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public setTotalCatalogCables(count: number): void {
    this.totalCatalogCables = count;
    this.emit();
  }

  public setCutCatalogCount(count: number): void {
    this.cutCatalogCount = count;
    this.emit();
  }

  public setStarlinkEnabled(enabled: boolean): void {
    if (this.starlinkEnabled === enabled) return;
    this.starlinkEnabled = enabled;
    this.emit();
  }

  public isSubseaFailed(id: string): boolean {
    return this.failedSubseaIds.has(id);
  }

  public isTerrestrialFailed(id: string): boolean {
    return this.failedTerrestrialIds.has(id);
  }

  public isNodeFailed(id: string): boolean {
    return this.failedNodeIds.has(id);
  }

  /** Toggles subsea backbone failure (returns true if now failed, false if repaired) */
  public toggleSubseaFailure(id: string): boolean {
    let failed: boolean;
    if (this.failedSubseaIds.has(id)) {
      this.failedSubseaIds.delete(id);
      failed = false;
    } else {
      this.failedSubseaIds.add(id);
      failed = true;
    }
    this.emit();
    return failed;
  }

  /** Toggles terrestrial corridor failure (returns true if now failed, false if repaired) */
  public toggleTerrestrialFailure(id: string): boolean {
    let failed: boolean;
    if (this.failedTerrestrialIds.has(id)) {
      this.failedTerrestrialIds.delete(id);
      failed = false;
    } else {
      this.failedTerrestrialIds.add(id);
      failed = true;
    }
    this.emit();
    return failed;
  }

  /** Toggles full IXP / CLS node outage (returns true if now failed, false if repaired) */
  public toggleNodeFailure(id: string): boolean {
    let failed: boolean;
    if (this.failedNodeIds.has(id)) {
      this.failedNodeIds.delete(id);
      failed = false;
    } else {
      this.failedNodeIds.add(id);
      failed = true;
    }
    this.emit();
    return failed;
  }

  /** Cleanly applies one of the 8 predefined global disaster scenarios */
  public triggerScenario(id: DisasterScenarioId): DisasterScenarioSpec | null {
    const spec = DISASTER_SCENARIO_MAP.get(id);
    if (!spec) return null;

    this.failedSubseaIds.clear();
    this.failedTerrestrialIds.clear();
    this.failedNodeIds.clear();
    this.cutCatalogCount = 0;

    for (const edgeId of spec.subseaIds) this.failedSubseaIds.add(edgeId);
    for (const corrId of spec.terrestrialIds) this.failedTerrestrialIds.add(corrId);
    for (const nodeId of spec.nodeIds) this.failedNodeIds.add(nodeId);

    this.emit();
    return spec;
  }

  public resetAll(): void {
    this.failedSubseaIds.clear();
    this.failedTerrestrialIds.clear();
    this.failedNodeIds.clear();
    this.cutCatalogCount = 0;
    this.emit();
  }

  private recompute(): SimulationSnapshot {
    return this.router.compute({
      failedSubseaIds: this.failedSubseaIds,
      failedTerrestrialIds: this.failedTerrestrialIds,
      failedNodeIds: this.failedNodeIds,
      cutCatalogCount: this.cutCatalogCount,
      totalCatalogCables: this.totalCatalogCables,
      starlinkEnabled: this.starlinkEnabled,
    });
  }

  private emit(): void {
    this.lastSnapshot = this.recompute();
    for (const listener of this.listeners) {
      listener(this.lastSnapshot);
    }
  }
}
