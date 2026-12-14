import type { SimulationSnapshot } from '../types';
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

  /** Triggers iconic Red Sea chokepoint scenario (cuts SEA-ME-WE 6, 2Africa East, PEACE, IMEWE, IEX, BlueMed) */
  public triggerRedSeaScenario(): void {
    const redSeaCables = ['seamewe-6', '2africa-east', 'peace', 'imewe', 'iex', 'blue-raman', 'aae-1'];
    for (const id of redSeaCables) {
      this.failedSubseaIds.add(id);
    }
    this.emit();
  }

  /** Triggers Trans-Atlantic disruption scenario (cuts MAREA, Dunant, Grace Hopper, Amitié) */
  public triggerTransAtlanticScenario(): void {
    const atlantic = ['marea', 'dunant', 'grace-hopper', 'amitie'];
    for (const id of atlantic) {
      this.failedSubseaIds.add(id);
    }
    this.emit();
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
