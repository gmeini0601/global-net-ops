import './styles/main.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { registerSW } from 'virtual:pwa-register';

import { SUBSEA_BACKBONES, SUBSEA_BACKBONE_MAP } from './data/backbones';
import { IXP_NODES, IXP_NODE_MAP } from './data/ixpNodes';
import { TERRESTRIAL_CORRIDORS, TERRESTRIAL_CORRIDOR_MAP } from './data/terrestrialCorridors';
import { StarlinkConstellationLayer } from './layers/StarlinkConstellationLayer';
import { SubseaCablesLayer } from './layers/SubseaCablesLayer';
import { TerrestrialNetworkLayer } from './layers/TerrestrialNetworkLayer';
import { TracerouteLayer } from './layers/TracerouteLayer';
import { createAtmosphereRig } from './scene/AtmosphereShader';
import { CameraRig } from './scene/CameraRig';
import { createCoastlinesLayer } from './scene/CoastlinesLayer';
import { createGlobeCore } from './scene/GlobeCore';
import { FailureManager, type DisasterScenarioId } from './simulation/FailureManager';
import { TracerouteEngine } from './simulation/TracerouteEngine';
import type {
  AppSettings,
  BackgroundCableMeta,
  CameraPreset,
  InspectableTarget,
  InteractionMode,
  IxpNode,
  RightPanelMode,
  SearchResultItem,
  StarlinkBackupLink,
  StarlinkPreset,
  SubseaBackbone,
  TerrestrialCorridor,
  TracerouteResult,
} from './types';
import { GLOBE_RADIUS, TIER_COLORS, tierLabel } from './utils/geo';
import { BottomDock } from './ui/BottomDock';
import { InspectorSheet } from './ui/InspectorSheet';
import { LabelOverlay } from './ui/LabelOverlay';
import { SettingsDrawer } from './ui/SettingsDrawer';
import { SideCockpit } from './ui/SideCockpit';
import { TopHud } from './ui/TopHud';

// Register PWA Service Worker silently for offline caching
try {
  registerSW({ immediate: true });
} catch {
  // Safe fallback in environments without SW support
}

class GlobalNetOpsApp {
  private readonly canvasHost: HTMLElement;
  private readonly toastHost: HTMLElement;
  private readonly topHudHost: HTMLElement;
  private readonly bottomDockHost: HTMLElement;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;

  private readonly globeCore = createGlobeCore();
  private readonly atmosphereRig = createAtmosphereRig();
  private readonly coastlinesLayer = createCoastlinesLayer();
  private readonly subseaLayer = new SubseaCablesLayer();
  private readonly terrestrialLayer = new TerrestrialNetworkLayer();
  private readonly starlinkLayer = new StarlinkConstellationLayer(6500);
  private readonly tracerouteLayer = new TracerouteLayer();

  private readonly failureManager = new FailureManager();
  private readonly tracerouteEngine: TracerouteEngine;

  private readonly cameraRig: CameraRig;
  private readonly labelOverlay: LabelOverlay;
  private readonly topHud: TopHud;
  private readonly bottomDock: BottomDock;
  private readonly inspector: InspectorSheet;
  private readonly sideCockpit: SideCockpit;
  private readonly settingsDrawer: SettingsDrawer;

  private mode: InteractionMode = 'info';
  private isFullscreen = false;
  private zenFullscreen = false;
  private rightMode: RightPanelMode = 'overview';
  private mobilePanelOpen = false;

  // Live Traceroute A -> B state
  private traceFromId = 'fra';
  private traceToId = 'tyo';
  private activeTraceroute: TracerouteResult | null = null;
  private globePickTarget: 'from' | 'to' | null = null;

  // Global NOC Search state
  private searchQuery = '';
  private searchResults: SearchResultItem[] = [];

  private settings: AppSettings = {
    showAllCables: true,
    showTerrestrial: false,
    showStarlink: false,
    showLabels: true,
    starlinkCount: 6500,
    bloomEnabled: true,
    highDpi: true,
    autoRotate: true,
  };

  private inspectedRef: {
    type: InspectableTarget['type'];
    id: string;
    catalogCable?: BackgroundCableMeta;
    backup?: StarlinkBackupLink;
  } | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly earthSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), GLOBE_RADIUS);
  private readonly clock = new THREE.Clock();
  private rafId = 0;

  constructor() {
    this.canvasHost = document.getElementById('globe-canvas-host')!;
    this.toastHost = document.getElementById('toast-host')!;
    this.topHudHost = document.getElementById('top-hud')!;
    this.bottomDockHost = document.getElementById('bottom-dock')!;

    this.tracerouteEngine = new TracerouteEngine(this.failureManager.graph);

    // 1. Three.js Scene & Renderer (instant frame-0 startup)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#030712');

    const w = this.canvasHost.clientWidth || window.innerWidth;
    const h = this.canvasHost.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 80);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.applyPixelRatio();
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.canvasHost.appendChild(this.renderer.domElement);

    // 2. Selective Post-Processing Bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.36, 0.62);
    this.composer.addPass(this.bloomPass);

    // 3. Assemble 3D Layers
    this.scene.add(this.atmosphereRig.group);
    this.scene.add(this.globeCore.mesh);
    this.scene.add(this.coastlinesLayer.group);
    this.scene.add(this.subseaLayer.group);
    this.scene.add(this.terrestrialLayer.group);
    this.scene.add(this.starlinkLayer.group);
    this.scene.add(this.tracerouteLayer.group);

    // 4. Touch-First Camera Rig & Smart-LOD Label Overlay
    this.cameraRig = new CameraRig({
      domElement: this.renderer.domElement,
      camera: this.camera,
      onTap: (x, y) => this.handleTap(x, y),
    });
    this.cameraRig.autoRotate = this.settings.autoRotate;

    this.labelOverlay = new LabelOverlay(document.getElementById('label-overlay')!);
    this.labelOverlay.setEnabled(this.settings.showLabels);

    // 5. Initialize Modular UI Components
    this.topHud = new TopHud(this.topHudHost, {
      onInspectStarlinkBackup: () => this.inspectFirstStarlinkBackup(),
      onToggleFullscreen: () => void this.toggleFullscreen(),
      onOpenSearch: () => this.openToolPanel('search'),
      onOpenTraceroute: () => this.openToolPanel('traceroute'),
    });

    this.inspector = new InspectorSheet(document.getElementById('inspector-sheet')!, {
      onClose: () => this.clearInspection(),
      onToggleCut: (target) => this.toggleCutFromInspector(target),
      onSetTraceNode: (which, nodeId) => this.setTraceEndpoint(which, nodeId),
    });

    this.bottomDock = new BottomDock(this.bottomDockHost, {
      onModeChange: (mode) => this.setMode(mode),
      onToggleAllCables: () => this.toggleAllCables(),
      onToggleTerrestrial: () => this.toggleTerrestrial(),
      onToggleStarlink: () => this.toggleStarlink(),
      onReset: () => this.resetSimulation(),
      onOpenSettings: () => this.settingsDrawer.setOpen(true, this.settings, this.isFullscreen),
      onCollapseChange: (collapsed) => this.inspector.setDockCollapsed(collapsed),
    });

    this.sideCockpit = new SideCockpit(
      document.getElementById('left-rail')!,
      document.getElementById('right-panel')!,
      document.getElementById('mobile-tool-sheet')!,
      {
        onModeChange: (mode) => this.setMode(mode),
        onToggleAllCables: () => this.toggleAllCables(),
        onToggleTerrestrial: () => this.toggleTerrestrial(),
        onToggleStarlink: () => this.toggleStarlink(),
        onReset: () => this.resetSimulation(),
        onToggleFullscreen: () => void this.toggleFullscreen(),
        onOpenSettings: () => this.settingsDrawer.setOpen(true, this.settings, this.isFullscreen),
        onSelectRightTab: (tab) => this.selectRightTab(tab),
        onCloseMobilePanel: () => {
          this.mobilePanelOpen = false;
          this.globePickTarget = null;
          this.refreshUI();
        },
        onToggleCut: (target) => this.toggleCutFromInspector(target),
        onSetTraceNode: (which, nodeId) => this.setTraceEndpoint(which, nodeId),
        onRunTracePreset: (fromId, toId) => this.runTraceroute(fromId, toId, true),
        onClearTrace: () => this.clearTraceroute(),
        onStartGlobePick: (which) => this.startGlobePick(which),
        onSearchQueryChange: (q) => this.handleSearchQuery(q),
        onSelectSearchResult: (item) => this.handleSelectSearchResult(item),
        onSelectCameraPreset: (preset) => this.flyToCameraPreset(preset),
        onInspectStarlinkBackup: () => this.inspectFirstStarlinkBackup(),
      }
    );

    this.settingsDrawer = new SettingsDrawer(document.getElementById('settings-drawer')!, {
      onClose: () => this.settingsDrawer.setOpen(false, this.settings, this.isFullscreen),
      onStarlinkPresetChange: (preset) => this.setStarlinkPreset(preset),
      onToggleBloom: () => this.toggleBloom(),
      onToggleHighDpi: () => this.toggleHighDpi(),
      onToggleAutoRotate: () => this.toggleAutoRotate(),
      onToggleLabels: () => this.toggleLabels(),
      onToggleFullscreen: () => void this.toggleFullscreen(),
      onTriggerScenario: (id) => this.runScenario(id),
      onResetAll: () => {
        this.resetSimulation();
        this.settingsDrawer.setOpen(false, this.settings, this.isFullscreen);
      },
    });

    // Initial search recommendations (top Mega-IXPs & Ultra cables)
    this.searchResults = this.computeSearchResults('');

    // 6. Wire FailureManager -> 3D Layers, Live Traceroute Re-Calculation & HUD
    this.failureManager.subscribe((snapshot) => {
      this.subseaLayer.syncSimulationState(snapshot.edgeStates);
      this.terrestrialLayer.syncSimulationState(snapshot.edgeStates, snapshot.failedNodes);
      this.starlinkLayer.syncBackupLinks(snapshot.starlinkBackups);
      if (this.activeTraceroute) {
        this.recomputeActiveTraceroute();
      }
      this.refreshUI();
    });

    // Initial HUD render immediately (zero stall!)
    this.refreshUI();

    // 7. Progressive Asynchronous Asset Loading (Coastlines 50m + 736 TeleGeography Cables)
    void this.coastlinesLayer.loadAsync();
    void this.subseaLayer.loadCatalogAsync((count) => {
      this.failureManager.setTotalCatalogCables(count);
      if (this.searchQuery) {
        this.searchResults = this.computeSearchResults(this.searchQuery);
        this.sideCockpit.updateSearchResultsOnly(this.searchResults);
      }
    });

    // 8. Responsive Resize & Fullscreen Change Handling
    const ro = new ResizeObserver(() => this.handleResize());
    ro.observe(this.canvasHost);
    window.addEventListener('resize', () => this.handleResize());

    const syncFs = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
      this.isFullscreen = Boolean(fsEl) || this.zenFullscreen;
      if (!fsEl && !this.zenFullscreen) {
        this.bottomDockHost.style.display = '';
        this.topHudHost.removeAttribute('data-zen');
      }
      this.settingsDrawer.render(this.settings, this.isFullscreen);
      this.refreshUI();
      this.handleResize();
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);

    // 9. Start 60-FPS Render Loop
    this.animate();
  }

  private applyPixelRatio(): void {
    const cap = this.settings.highDpi ? 2 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  private handleResize(): void {
    const w = this.canvasHost.clientWidth || window.innerWidth;
    const h = this.canvasHost.clientHeight || window.innerHeight;
    if (w === 0 || h === 0) return;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  private setMode(mode: InteractionMode): void {
    this.mode = mode;
    this.globePickTarget = null;
    this.refreshUI();
    if (mode === 'cut') {
      this.showToast('⚓ Kappen-Modus: Tippe auf Seekabel, Land-Trasse oder IXP-Knoten', 'danger');
    }
  }

  private openToolPanel(tab: 'traceroute' | 'search'): void {
    this.clearInspection();
    if (this.mobilePanelOpen && this.rightMode === tab) {
      this.mobilePanelOpen = false;
    } else {
      this.rightMode = tab;
      this.mobilePanelOpen = true;
    }
    this.refreshUI();
  }

  private selectRightTab(tab: RightPanelMode): void {
    this.rightMode = tab;
    this.globePickTarget = null;
    if (tab === 'overview') {
      this.clearInspection();
      return;
    }
    this.refreshUI();
  }

  private toggleAllCables(): void {
    this.settings.showAllCables = !this.settings.showAllCables;
    this.subseaLayer.setShowAllCables(this.settings.showAllCables);
    this.refreshUI();
  }

  private toggleTerrestrial(): void {
    this.settings.showTerrestrial = !this.settings.showTerrestrial;
    this.terrestrialLayer.setEnabled(this.settings.showTerrestrial);
    this.refreshUI();
    if (this.settings.showTerrestrial) {
      this.showToast('🟠 Land-Netz aktiv: Tier-1 IXPs sichtbar — hineinzoomen für Regional-Hubs & CLS', 'amber');
    }
  }

  private toggleStarlink(): void {
    this.settings.showStarlink = !this.settings.showStarlink;
    this.starlinkLayer.setEnabled(this.settings.showStarlink);
    this.failureManager.setStarlinkEnabled(this.settings.showStarlink);
    if (this.activeTraceroute) {
      this.recomputeActiveTraceroute();
    }
    this.refreshUI();
    if (this.settings.showStarlink) {
      this.showToast(
        `🛰️ Starlink aktiv: ${this.settings.starlinkCount.toLocaleString('de-DE')} LEO-Satelliten (GPU-Shader)`,
        'magenta'
      );
    }
  }

  private setStarlinkPreset(preset: StarlinkPreset): void {
    this.settings.starlinkCount = preset;
    this.starlinkLayer.setPreset(preset);
    if (!this.settings.showStarlink) {
      this.settings.showStarlink = true;
      this.starlinkLayer.setEnabled(true);
      this.failureManager.setStarlinkEnabled(true);
    }
    this.settingsDrawer.render(this.settings, this.isFullscreen);
    this.refreshUI();
    this.showToast(`🛰️ Starlink-Shells aktualisiert: ${preset.toLocaleString('de-DE')} Satelliten`, 'magenta');
  }

  private toggleBloom(): void {
    this.settings.bloomEnabled = !this.settings.bloomEnabled;
    this.settingsDrawer.render(this.settings, this.isFullscreen);
  }

  private toggleHighDpi(): void {
    this.settings.highDpi = !this.settings.highDpi;
    this.applyPixelRatio();
    this.handleResize();
    this.settingsDrawer.render(this.settings, this.isFullscreen);
  }

  private toggleAutoRotate(): void {
    this.settings.autoRotate = !this.settings.autoRotate;
    this.cameraRig.autoRotate = this.settings.autoRotate;
    this.settingsDrawer.render(this.settings, this.isFullscreen);
  }

  private toggleLabels(): void {
    this.settings.showLabels = !this.settings.showLabels;
    this.labelOverlay.setEnabled(this.settings.showLabels);
    this.settingsDrawer.render(this.settings, this.isFullscreen);
  }

  private resetSimulation(): void {
    this.subseaLayer.clearCatalogCuts();
    this.failureManager.resetAll();
    this.clearInspection();
    this.showToast('✅ Alle Leitungen & IXP-Knoten wiederhergestellt', 'ok');
  }

  // ==================== LIVE TRACEROUTE (A -> B) ====================
  private startGlobePick(which: 'from' | 'to'): void {
    this.globePickTarget = which;
    if (!this.settings.showTerrestrial) {
      this.settings.showTerrestrial = true;
      this.terrestrialLayer.setEnabled(true);
    }
    this.mobilePanelOpen = false;
    this.refreshUI();
    this.showToast(
      `🎯 Tippe einen IXP-Knoten auf dem Globus an für ${which === 'from' ? 'Start A' : 'Ziel B'}`,
      'ok'
    );
  }

  private setTraceEndpoint(which: 'from' | 'to', nodeId: string): void {
    if (which === 'from') {
      this.traceFromId = nodeId;
      if (this.traceToId === nodeId) {
        this.traceToId = nodeId === 'fra' ? 'tyo' : 'fra';
      }
    } else {
      this.traceToId = nodeId;
      if (this.traceFromId === nodeId) {
        this.traceFromId = nodeId === 'tyo' ? 'fra' : 'tyo';
      }
    }
    this.globePickTarget = null;
    this.rightMode = 'traceroute';
    this.mobilePanelOpen = true;
    this.clearInspection();
    this.runTraceroute(this.traceFromId, this.traceToId, true);
  }

  private runTraceroute(fromId: string, toId: string, flyCamera: boolean): void {
    this.traceFromId = fromId;
    this.traceToId = toId;
    this.rightMode = 'traceroute';
    this.recomputeActiveTraceroute();

    if (flyCamera && this.activeTraceroute) {
      const a = this.activeTraceroute.fromNode;
      const b = this.activeTraceroute.toNode;
      // Fly camera smoothly toward the midpoint of A and B
      const midLat = (a.lat + b.lat) * 0.5;
      let dLon = b.lon - a.lon;
      if (dLon > 180) dLon -= 360;
      if (dLon < -180) dLon += 360;
      let midLon = a.lon + dLon * 0.5;
      if (midLon > 180) midLon -= 360;
      if (midLon < -180) midLon += 360;
      this.cameraRig.flyTo(midLat, midLon, 2.55);
    }

    this.refreshUI();
  }

  private recomputeActiveTraceroute(): void {
    const res = this.tracerouteEngine.compute(
      this.traceFromId,
      this.traceToId,
      this.failureManager.snapshot,
      this.settings.showStarlink
    );
    this.activeTraceroute = res;
    this.tracerouteLayer.setRoute(res);
    const dim = Boolean(res && res.reachable);
    this.subseaLayer.setDimmed(dim);
    this.terrestrialLayer.setDimmed(dim);
  }

  private clearTraceroute(): void {
    this.activeTraceroute = null;
    this.globePickTarget = null;
    this.tracerouteLayer.setRoute(null);
    this.subseaLayer.setDimmed(false);
    this.terrestrialLayer.setDimmed(false);
    this.refreshUI();
  }

  // ==================== GLOBAL NOC SEARCH & CAMERA PRESETS ====================
  private handleSearchQuery(query: string): void {
    this.searchQuery = query;
    this.searchResults = this.computeSearchResults(query);
    this.sideCockpit.updateSearchResultsOnly(this.searchResults);
  }

  private computeSearchResults(rawQuery: string): SearchResultItem[] {
    const q = rawQuery.trim().toLowerCase();
    const out: SearchResultItem[] = [];

    if (!q) {
      // Curated quick hits when search box is empty
      for (const id of ['fra', 'lon', 'ash', 'tyo', 'sin', 'sao']) {
        const n = IXP_NODE_MAP.get(id);
        if (n) {
          out.push({
            kind: 'ixp',
            id: n.id,
            title: n.name,
            subtitle: `${n.city}, ${n.country} · ${n.peakTrafficTbps} Tbps Peak`,
            badge: 'IXP',
            color: '#FFB020',
            lat: n.lat,
            lon: n.lon,
          });
        }
      }
      for (const id of ['amitie', 'seamewe-6', '2africa-east', 'bifrost']) {
        const bb = SUBSEA_BACKBONE_MAP.get(id);
        if (bb) {
          const mid = bb.waypoints[Math.floor(bb.waypoints.length / 2)];
          out.push({
            kind: 'subsea-backbone',
            id: bb.id,
            title: bb.name,
            subtitle: `${bb.region} · ${bb.capacityTbps} Tbps`,
            badge: 'Backbone',
            color: TIER_COLORS[bb.tier],
            lat: mid[0],
            lon: mid[1],
          });
        }
      }
      return out;
    }

    // 1. Search 103 IXP & CLS nodes
    for (const n of IXP_NODES) {
      if (
        n.name.toLowerCase().includes(q) ||
        n.city.toLowerCase().includes(q) ||
        n.country.toLowerCase().includes(q) ||
        n.region.toLowerCase().includes(q)
      ) {
        out.push({
          kind: 'ixp',
          id: n.id,
          title: n.name,
          subtitle: `${n.city}, ${n.country}`,
          badge: n.tier === 'cls' ? 'CLS' : 'IXP',
          color: n.tier === 'cls' ? '#22d3ee' : '#FFB020',
          lat: n.lat,
          lon: n.lon,
        });
      }
    }

    // 2. Search 38 major subsea backbones
    for (const bb of SUBSEA_BACKBONES) {
      if (
        bb.name.toLowerCase().includes(q) ||
        bb.region.toLowerCase().includes(q) ||
        bb.owners.toLowerCase().includes(q) ||
        bb.landingPoints.some((lp) => lp.toLowerCase().includes(q))
      ) {
        const mid = bb.waypoints[Math.floor(bb.waypoints.length / 2)];
        out.push({
          kind: 'subsea-backbone',
          id: bb.id,
          title: bb.name,
          subtitle: `${bb.region} · ${bb.capacityTbps} Tbps`,
          badge: 'Seekabel',
          color: TIER_COLORS[bb.tier],
          lat: mid[0],
          lon: mid[1],
        });
      }
    }

    // 3. Search 54 terrestrial corridors
    for (const corr of TERRESTRIAL_CORRIDORS) {
      if (
        corr.name.toLowerCase().includes(q) ||
        corr.region.toLowerCase().includes(q) ||
        corr.operator.toLowerCase().includes(q)
      ) {
        const mid = corr.waypoints[Math.floor(corr.waypoints.length / 2)];
        out.push({
          kind: 'terrestrial',
          id: corr.id,
          title: corr.name,
          subtitle: `${corr.region} · ${corr.capacityTbps} Tbps`,
          badge: 'Land',
          color: '#FFB020',
          lat: mid[0],
          lon: mid[1],
        });
      }
    }

    // 4. Search all 736 TeleGeography catalog cables
    for (const cat of this.subseaLayer.getCatalogCables()) {
      if (cat.name.toLowerCase().includes(q) || cat.region.toLowerCase().includes(q)) {
        out.push({
          kind: 'subsea-catalog',
          id: cat.id,
          title: cat.name,
          subtitle: `${cat.region} · ~${cat.estimatedTbps} Tbps · ${cat.lengthKm.toLocaleString('de-DE')} km`,
          badge: 'Katalog',
          color: TIER_COLORS[cat.tier],
          lat: cat.midpoint.lat,
          lon: cat.midpoint.lon,
          catalogCable: cat,
        });
        if (out.length >= 24) break;
      }
    }

    return out.slice(0, 20);
  }

  private handleSelectSearchResult(item: SearchResultItem): void {
    this.mobilePanelOpen = false;
    this.cameraRig.flyTo(item.lat, item.lon, item.kind === 'ixp' ? 1.72 : 2.1);

    if (item.kind === 'ixp') {
      if (!this.settings.showTerrestrial) {
        this.settings.showTerrestrial = true;
        this.terrestrialLayer.setEnabled(true);
      }
      const node = IXP_NODE_MAP.get(item.id);
      if (node) {
        this.setSelectedVisuals(null, node.id, null);
        this.inspectedRef = { type: 'ixp', id: node.id };
        this.rightMode = 'inspector';
        this.refreshUI();
      }
    } else if (item.kind === 'subsea-backbone') {
      const bb = SUBSEA_BACKBONE_MAP.get(item.id);
      if (bb) {
        this.setSelectedVisuals(bb.id, null, null);
        this.inspectedRef = { type: 'subsea-backbone', id: bb.id };
        this.rightMode = 'inspector';
        this.refreshUI();
      }
    } else if (item.kind === 'terrestrial') {
      if (!this.settings.showTerrestrial) {
        this.settings.showTerrestrial = true;
        this.terrestrialLayer.setEnabled(true);
      }
      const corr = TERRESTRIAL_CORRIDOR_MAP.get(item.id);
      if (corr) {
        this.setSelectedVisuals(null, corr.id, null);
        this.inspectedRef = { type: 'terrestrial', id: corr.id };
        this.rightMode = 'inspector';
        this.refreshUI();
      }
    } else if (item.kind === 'subsea-catalog' && item.catalogCable) {
      if (!this.settings.showAllCables) {
        this.settings.showAllCables = true;
        this.subseaLayer.setShowAllCables(true);
      }
      this.setSelectedVisuals(null, null, null);
      this.inspectedRef = {
        type: 'subsea-catalog',
        id: item.catalogCable.id,
        catalogCable: item.catalogCable,
      };
      this.rightMode = 'inspector';
      this.refreshUI();
    }
  }

  private flyToCameraPreset(preset: CameraPreset): void {
    this.mobilePanelOpen = false;
    this.cameraRig.flyTo(preset.lat, preset.lon, preset.distance);
    this.refreshUI();
  }

  // ==================== FULLSCREEN & DISASTER SCENARIOS ====================
  private async toggleFullscreen(): Promise<void> {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    const nativeFsEl = document.fullscreenElement || doc.webkitFullscreenElement;

    if (nativeFsEl) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } catch {
        // Fallback below
      }
      this.zenFullscreen = false;
      this.isFullscreen = false;
      this.bottomDockHost.style.display = '';
      this.topHudHost.removeAttribute('data-zen');
      this.settingsDrawer.render(this.settings, this.isFullscreen);
      this.refreshUI();
      return;
    }

    if (this.zenFullscreen) {
      this.zenFullscreen = false;
      this.isFullscreen = false;
      this.bottomDockHost.style.display = '';
      this.topHudHost.removeAttribute('data-zen');
      this.settingsDrawer.render(this.settings, this.isFullscreen);
      this.refreshUI();
      return;
    }

    if (this.settingsDrawer.isOpen) {
      this.settingsDrawer.setOpen(false, this.settings, true);
    }

    const canNativeFs = Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
    if (canNativeFs) {
      try {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        }
        this.isFullscreen = true;
        this.refreshUI();
        return;
      } catch {
        // Fall through to Zen pure-globe fullscreen mode
      }
    }

    this.zenFullscreen = true;
    this.isFullscreen = true;
    this.mobilePanelOpen = false;
    this.clearInspection();
    this.bottomDockHost.style.display = 'none';
    this.topHudHost.setAttribute('data-zen', 'true');
    this.refreshUI();
    this.showToast('⛶ Kino-Vollbild aktiv (Tipp: Als App zum Startbildschirm für natives Vollbild)', 'ok');
  }

  private runScenario(id: DisasterScenarioId): void {
    this.settingsDrawer.setOpen(false, this.settings, this.isFullscreen);
    this.subseaLayer.clearCatalogCuts();
    this.clearInspection();

    const spec = this.failureManager.triggerScenario(id);
    if (!spec) return;

    if (spec.enableTerrestrial && !this.settings.showTerrestrial) {
      this.settings.showTerrestrial = true;
      this.terrestrialLayer.setEnabled(true);
    }
    if (spec.enableStarlink && !this.settings.showStarlink) {
      this.settings.showStarlink = true;
      this.starlinkLayer.setEnabled(true);
      this.failureManager.setStarlinkEnabled(true);
    }

    this.cameraRig.flyTo(spec.camera.lat, spec.camera.lon, spec.camera.distance);
    this.showToast(
      spec.toastMessage,
      spec.tone === 'fuchsia' ? 'magenta' : spec.tone === 'amber' ? 'amber' : 'danger'
    );
    this.refreshUI();
  }

  private inspectFirstStarlinkBackup(): void {
    const backups = this.failureManager.snapshot.starlinkBackups;
    if (backups.length === 0) return;
    const bk = backups[0];
    this.mobilePanelOpen = false;
    this.setSelectedVisuals(null, null, bk.id);
    this.inspectedRef = { type: 'starlink-backup', id: bk.id, backup: bk };
    this.rightMode = 'inspector';
    this.refreshUI();
  }

  private clearInspection(): void {
    this.inspectedRef = null;
    this.setSelectedVisuals(null, null, null);
    this.inspector.hide();
    if (this.rightMode === 'inspector') {
      this.rightMode = 'overview';
    }
    this.refreshUI();
  }

  private setSelectedVisuals(
    subseaId: string | null,
    terrestrialId: string | null,
    starlinkId: string | null
  ): void {
    this.subseaLayer.setSelectedId(subseaId);
    this.terrestrialLayer.setSelectedId(terrestrialId);
    this.starlinkLayer.setSelectedBackupId(starlinkId);
    const snap = this.failureManager.snapshot;
    this.subseaLayer.syncSimulationState(snap.edgeStates);
    this.terrestrialLayer.syncSimulationState(snap.edgeStates, snap.failedNodes);
  }

  // ==================== UNIFIED TAP RAYCASTING ====================
  private handleTap(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    const surfaceHit = new THREE.Vector3();
    const hitEarth = this.raycaster.ray.intersectSphere(this.earthSphere, surfaceHit);

    // Special mode: Picking Start A or Target B IXP directly on the 3D globe!
    if (this.globePickTarget && hitEarth) {
      const terrHit = this.terrestrialLayer.hitTest(surfaceHit, this.cameraRig.distance);
      if (terrHit?.kind === 'ixp' && terrHit.node) {
        this.setTraceEndpoint(this.globePickTarget, terrHit.node.id);
        return;
      }
      // Fallback: snap to nearest IXP within generous touch cone
      const nearest = this.findNearestIxpToPoint(surfaceHit, 0.12);
      if (nearest) {
        this.setTraceEndpoint(this.globePickTarget, nearest.id);
        return;
      }
      this.showToast('Kein IXP-Knoten getroffen — tippe auf einen orange/cyan Punkt', 'amber');
      return;
    }

    // 1. Check elevated Starlink Laser Backup Bridges first (orbit altitude 550 km)
    if (this.settings.showStarlink && this.mode === 'info') {
      const slHit = this.starlinkLayer.hitTestBackup(this.raycaster.ray, this.cameraRig.distance);
      if (slHit) {
        this.mobilePanelOpen = false;
        this.setSelectedVisuals(null, null, slHit.backup.id);
        this.inspectedRef = {
          type: 'starlink-backup',
          id: slHit.backup.id,
          backup: slHit.backup,
        };
        this.rightMode = 'inspector';
        this.refreshUI();
        return;
      }
    }

    if (!hitEarth) {
      this.clearInspection();
      return;
    }

    const camDist = this.cameraRig.distance;
    const terrHit = this.terrestrialLayer.hitTest(surfaceHit, camDist);
    const subHit = this.subseaLayer.hitTest(surfaceHit, camDist, this.settings.showAllCables);

    if (terrHit?.kind === 'ixp' && terrHit.node) {
      this.onEntityTapped('ixp', terrHit.node);
      return;
    }

    if (subHit?.kind === 'backbone' && subHit.backbone) {
      if (
        terrHit?.kind === 'corridor' &&
        terrHit.corridor &&
        terrHit.distance < subHit.distance * 0.72
      ) {
        this.onEntityTapped('terrestrial', terrHit.corridor);
      } else {
        this.onEntityTapped('subsea-backbone', subHit.backbone);
      }
      return;
    }

    if (terrHit?.kind === 'corridor' && terrHit.corridor) {
      this.onEntityTapped('terrestrial', terrHit.corridor);
      return;
    }

    if (subHit?.kind === 'catalog' && subHit.catalogCable) {
      this.onEntityTapped('subsea-catalog', subHit.catalogCable);
      return;
    }

    this.clearInspection();
  }

  private findNearestIxpToPoint(surfacePoint: THREE.Vector3, maxDist: number): IxpNode | null {
    let best: IxpNode | null = null;
    let bestD = maxDist;
    const tmp = new THREE.Vector3();
    for (const n of IXP_NODES) {
      const phi = ((90 - n.lat) * Math.PI) / 180;
      const theta = ((n.lon + 180) * Math.PI) / 180;
      tmp.set(
        -Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      );
      const d = tmp.distanceTo(surfacePoint);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  private onEntityTapped(
    kind: 'ixp' | 'subsea-backbone' | 'terrestrial' | 'subsea-catalog',
    entity: IxpNode | SubseaBackbone | TerrestrialCorridor | BackgroundCableMeta
  ): void {
    this.mobilePanelOpen = false;

    if (this.mode === 'cut') {
      if (kind === 'subsea-backbone') {
        const bb = entity as SubseaBackbone;
        const failed = this.failureManager.toggleSubseaFailure(bb.id);
        this.showToast(
          failed
            ? `⚓ Schiffsanker / Seebeben: ${bb.name} (${bb.capacityTbps} Tbps) gekappt!`
            : `🔧 Seekabel ${bb.name} repariert`,
          failed ? 'danger' : 'ok'
        );
        this.setSelectedVisuals(bb.id, null, null);
        this.inspectedRef = { type: 'subsea-backbone', id: bb.id };
        if (!this.activeTraceroute) this.rightMode = 'inspector';
      } else if (kind === 'terrestrial') {
        const corr = entity as TerrestrialCorridor;
        const failed = this.failureManager.toggleTerrestrialFailure(corr.id);
        this.showToast(
          failed
            ? `🚧 Baggerbiss: Land-Trasse ${corr.name} gekappt!`
            : `🔧 Land-Trasse ${corr.name} repariert`,
          failed ? 'danger' : 'ok'
        );
        this.setSelectedVisuals(null, corr.id, null);
        this.inspectedRef = { type: 'terrestrial', id: corr.id };
        if (!this.activeTraceroute) this.rightMode = 'inspector';
      } else if (kind === 'ixp') {
        const node = entity as IxpNode;
        const failed = this.failureManager.toggleNodeFailure(node.id);
        this.showToast(
          failed
            ? `🏢 Rechenzentrums-Ausfall: ${node.name} komplett offline!`
            : `🔧 Knoten ${node.name} wieder online`,
          failed ? 'danger' : 'ok'
        );
        this.setSelectedVisuals(null, node.id, null);
        this.inspectedRef = { type: 'ixp', id: node.id };
        if (!this.activeTraceroute) this.rightMode = 'inspector';
      } else if (kind === 'subsea-catalog') {
        const cat = entity as BackgroundCableMeta;
        const failed = this.subseaLayer.toggleCatalogCableCut(cat);
        this.failureManager.setCutCatalogCount(this.subseaLayer.cutCatalogCount);
        this.showToast(
          failed
            ? `⚓ Seekabel ${cat.name} (TeleGeography) gekappt!`
            : `🔧 Seekabel ${cat.name} repariert`,
          failed ? 'danger' : 'ok'
        );
        this.inspectedRef = { type: 'subsea-catalog', id: cat.id, catalogCable: cat };
        if (!this.activeTraceroute) this.rightMode = 'inspector';
      }
      this.refreshUI();
      return;
    }

    // Info inspection mode
    if (kind === 'subsea-backbone') {
      const bb = entity as SubseaBackbone;
      this.setSelectedVisuals(bb.id, null, null);
      this.inspectedRef = { type: 'subsea-backbone', id: bb.id };
    } else if (kind === 'terrestrial') {
      const corr = entity as TerrestrialCorridor;
      this.setSelectedVisuals(null, corr.id, null);
      this.inspectedRef = { type: 'terrestrial', id: corr.id };
    } else if (kind === 'ixp') {
      const node = entity as IxpNode;
      this.setSelectedVisuals(null, node.id, null);
      this.inspectedRef = { type: 'ixp', id: node.id };
    } else if (kind === 'subsea-catalog') {
      const cat = entity as BackgroundCableMeta;
      this.setSelectedVisuals(null, null, null);
      this.inspectedRef = { type: 'subsea-catalog', id: cat.id, catalogCable: cat };
    }
    this.rightMode = 'inspector';
    this.refreshUI();
  }

  private toggleCutFromInspector(target: InspectableTarget): void {
    if (target.type === 'subsea-backbone') {
      const bb = SUBSEA_BACKBONE_MAP.get(target.id);
      if (!bb) return;
      const failed = this.failureManager.toggleSubseaFailure(bb.id);
      this.showToast(
        failed ? `⚓ ${bb.name} gekappt — Echtzeit-Umleitung aktiv!` : `🔧 ${bb.name} repariert`,
        failed ? 'danger' : 'ok'
      );
    } else if (target.type === 'terrestrial') {
      const corr = TERRESTRIAL_CORRIDOR_MAP.get(target.id);
      if (!corr) return;
      const failed = this.failureManager.toggleTerrestrialFailure(corr.id);
      this.showToast(
        failed ? `🚧 Baggerbiss: ${corr.name} gekappt!` : `🔧 ${corr.name} repariert`,
        failed ? 'danger' : 'ok'
      );
    } else if (target.type === 'ixp') {
      const node = IXP_NODE_MAP.get(target.id);
      if (!node) return;
      const failed = this.failureManager.toggleNodeFailure(node.id);
      this.showToast(
        failed ? `🏢 ${node.name} offline!` : `🔧 ${node.name} wieder online`,
        failed ? 'danger' : 'ok'
      );
    } else if (target.type === 'subsea-catalog' && this.inspectedRef?.catalogCable) {
      const cat = this.inspectedRef.catalogCable;
      const failed = this.subseaLayer.toggleCatalogCableCut(cat);
      this.failureManager.setCutCatalogCount(this.subseaLayer.cutCatalogCount);
      this.showToast(
        failed ? `⚓ ${cat.name} gekappt!` : `🔧 ${cat.name} repariert`,
        failed ? 'danger' : 'ok'
      );
    }
  }

  private resolveCurrentTarget(): InspectableTarget | null {
    if (!this.inspectedRef) return null;
    if (this.inspectedRef.type === 'subsea-backbone') {
      const bb = SUBSEA_BACKBONE_MAP.get(this.inspectedRef.id);
      return bb ? this.buildBackboneTarget(bb) : null;
    }
    if (this.inspectedRef.type === 'terrestrial') {
      const corr = TERRESTRIAL_CORRIDOR_MAP.get(this.inspectedRef.id);
      return corr ? this.buildTerrestrialTarget(corr) : null;
    }
    if (this.inspectedRef.type === 'ixp') {
      const node = IXP_NODE_MAP.get(this.inspectedRef.id);
      return node ? this.buildIxpTarget(node) : null;
    }
    if (this.inspectedRef.type === 'subsea-catalog' && this.inspectedRef.catalogCable) {
      return this.buildCatalogTarget(this.inspectedRef.catalogCable);
    }
    if (this.inspectedRef.type === 'starlink-backup') {
      const updated = this.failureManager.snapshot.starlinkBackups.find(
        (b) => b.id === this.inspectedRef?.id
      );
      return updated ? this.buildStarlinkTarget(updated) : null;
    }
    return null;
  }

  private buildBackboneTarget(bb: SubseaBackbone): InspectableTarget {
    const snap = this.failureManager.snapshot;
    const st = snap.edgeStates.get(bb.id);
    const failed = st?.failed ?? false;
    const utilPct = Math.round((st?.utilization ?? bb.baseLoadTbps / bb.capacityTbps) * 100);
    const loadTbps = Math.round(st?.currentLoadTbps ?? bb.baseLoadTbps);

    let statusText = 'AKTIV';
    let statusColor = '#00FF9D';
    if (failed) {
      statusText = 'GEKAPPT';
      statusColor = '#FF2A4B';
    } else if (st?.alertLevel === 2) {
      statusText = 'ÜBERLASTET';
      statusColor = '#FF2A4B';
    } else if (st?.alertLevel === 1) {
      statusText = 'UMLEITUNG';
      statusColor = '#FACC15';
    }

    return {
      type: 'subsea-backbone',
      id: bb.id,
      title: bb.name,
      subtitle: `Haupt-Seekabel · ${bb.region}`,
      tierLabel: tierLabel(bb.tier),
      tierColor: TIER_COLORS[bb.tier],
      statusText,
      statusColor,
      canCut: true,
      isFailed: failed,
      metrics: [
        { label: 'Kapazität', value: `${bb.capacityTbps} Tbps`, accent: TIER_COLORS[bb.tier] },
        { label: 'Länge', value: `${bb.lengthKm.toLocaleString('de-DE')} km` },
        { label: 'Auslastung', value: failed ? '0 %' : `${utilPct} %`, accent: statusColor },
      ],
      details: [
        { label: 'Aktueller Durchsatz', value: failed ? '0 Tbps (Unterbrochen)' : `${loadTbps} Tbps` },
        { label: 'Landepunkte', value: bb.landingPoints.join(' ↔ ') },
        { label: 'Inbetriebnahme (RFS)', value: `${bb.rfsYear}` },
        { label: 'Konsortium / Betreiber', value: bb.owners },
      ],
      callout: failed
        ? {
            title: 'Kabelbruch aktiv (Schiffsanker / Seebeben)',
            body:
              snap.starlinkBackups.length > 0
                ? 'Traffic wird live über Ersatz-Seekabel, terrestrische Backbones & Starlink-Laser-ISL umgeleitet.'
                : 'Traffic wird automatisch über verbleibende See- und Land-Korridore umgeleitet.',
            tone: 'danger',
          }
        : st && st.reroutedFlows > 0
          ? {
              title: `Aktive Ersatzroute (${st.reroutedFlows} umgeleitete Ströme)`,
              body: `Diese Leitung trägt aktuell +${Math.round(
                st.currentLoadTbps - bb.baseLoadTbps
              )} Tbps zusätzlichen Ausweich-Traffic.`,
              tone: st.alertLevel === 2 ? 'danger' : 'warn',
            }
          : undefined,
    };
  }

  private buildCatalogTarget(cat: BackgroundCableMeta): InspectableTarget {
    const failed = this.subseaLayer.isCatalogCut(cat.id);
    return {
      type: 'subsea-catalog',
      id: cat.id,
      title: cat.name,
      subtitle: `TeleGeography Seekabel · ${cat.region}`,
      tierLabel: tierLabel(cat.tier),
      tierColor: TIER_COLORS[cat.tier],
      statusText: failed ? 'GEKAPPT' : 'IN BETRIEB',
      statusColor: failed ? '#FF2A4B' : '#00FF9D',
      canCut: true,
      isFailed: failed,
      metrics: [
        { label: 'Gesch. Kapazität', value: `~${cat.estimatedTbps} Tbps`, accent: TIER_COLORS[cat.tier] },
        { label: 'Länge', value: `${cat.lengthKm.toLocaleString('de-DE')} km` },
        { label: 'Segmente', value: `${cat.segmentCount}` },
      ],
      details: [
        { label: 'Datenquelle', value: 'TeleGeography Submarine Cable Map' },
        { label: 'Mittelpunkt (GPS)', value: `${cat.midpoint.lat.toFixed(2)}°, ${cat.midpoint.lon.toFixed(2)}°` },
        { label: 'Neon-Klasse', value: tierLabel(cat.tier) },
      ],
    };
  }

  private buildTerrestrialTarget(corr: TerrestrialCorridor): InspectableTarget {
    const st = this.failureManager.snapshot.edgeStates.get(corr.id);
    const failed = st?.failed ?? false;
    const utilPct = Math.round((st?.utilization ?? corr.baseLoadTbps / corr.capacityTbps) * 100);

    let statusText = 'AKTIV';
    let statusColor = '#FFB020';
    if (failed) {
      statusText = 'BAGGERBISS';
      statusColor = '#FF2A4B';
    } else if (st?.alertLevel === 2) {
      statusText = 'ÜBERLASTET';
      statusColor = '#FF2A4B';
    } else if (st?.alertLevel === 1) {
      statusText = 'UMLEITUNG';
      statusColor = '#FACC15';
    }

    const typeLabel =
      corr.corridorType === 'transcontinental'
        ? 'Transkontinental-Korridor'
        : corr.corridorType === 'cls-backhaul'
          ? 'CLS-Zubringer (Backhaul)'
          : 'Nationaler / Regionaler Backbone';

    return {
      type: 'terrestrial',
      id: corr.id,
      title: corr.name,
      subtitle: `Terrestrische Glasfaser · ${corr.region}`,
      tierLabel: tierLabel('terrestrial'),
      tierColor: TIER_COLORS.terrestrial,
      statusText,
      statusColor,
      canCut: true,
      isFailed: failed,
      metrics: [
        { label: 'Kapazität', value: `${corr.capacityTbps} Tbps`, accent: '#FFB020' },
        { label: 'Trassenlänge', value: `${corr.lengthKm.toLocaleString('de-DE')} km` },
        { label: 'Auslastung', value: failed ? '0 %' : `${utilPct} %`, accent: statusColor },
      ],
      details: [
        { label: 'Typ', value: typeLabel },
        { label: 'Betreiber', value: corr.operator },
        {
          label: 'Durchsatz',
          value: failed ? '0 Tbps (Unterbrochen)' : `${Math.round(st?.currentLoadTbps ?? corr.baseLoadTbps)} Tbps`,
        },
      ],
    };
  }

  private buildIxpTarget(node: IxpNode): InspectableTarget {
    const failed = this.failureManager.isNodeFailed(node.id);
    const tierName =
      node.tier === 'tier1'
        ? 'Tier-1 Mega-IXP'
        : node.tier === 'regional'
          ? 'Regionaler IXP-Hub'
          : 'Cable Landing Station (CLS)';

    const incident = this.failureManager.graph.adjacency.get(node.id) ?? [];
    const activeLinks = incident.filter(
      (e) => !this.failureManager.snapshot.edgeStates.get(e.id)?.failed
    ).length;

    return {
      type: 'ixp',
      id: node.id,
      nodeId: node.id,
      title: node.name,
      subtitle: `${node.city}, ${node.country} · ${tierName}`,
      tierLabel: tierName.toUpperCase(),
      tierColor: node.tier === 'cls' ? '#22d3ee' : '#FFB020',
      statusText: failed ? 'OFFLINE' : 'ONLINE',
      statusColor: failed ? '#FF2A4B' : '#00FF9D',
      canCut: true,
      isFailed: failed,
      metrics: [
        { label: 'Peak-Traffic', value: `${node.peakTrafficTbps.toFixed(1)} Tbps`, accent: '#FFB020' },
        { label: 'AS-Netze', value: `${node.connectedAsns.toLocaleString('de-DE')}` },
        { label: 'Aktive Links', value: `${activeLinks}/${incident.length}`, accent: failed ? '#FF2A4B' : '#00F5FF' },
      ],
      details: [
        { label: 'Betreiber', value: node.operator },
        { label: 'Region', value: node.region },
        { label: 'GPS-Position', value: `${node.lat.toFixed(3)}°, ${node.lon.toFixed(3)}°` },
      ],
      callout: failed
        ? {
            title: 'Rechenzentrums- / Knoten-Ausfall aktiv',
            body: `Alle ${incident.length} angeschlossenen See- und Landleitungen an diesem Knoten wurden automatisch umgeroutet.`,
            tone: 'danger',
          }
        : undefined,
    };
  }

  private buildStarlinkTarget(bk: StarlinkBackupLink): InspectableTarget {
    const fasterMs = bk.fiberDetourLatencyMs - bk.laserLatencyMs;
    const latencyVerdict =
      fasterMs > 0
        ? `Laser im Vakuum ist ${fasterMs} ms SCHNELLER als der Glasfaser-Umweg!`
        : `Ähnliche Latenz wie Glasfaser-Umweg (${bk.laserLatencyMs} ms vs. ${bk.fiberDetourLatencyMs} ms).`;

    return {
      type: 'starlink-backup',
      id: bk.id,
      title: 'Starlink Optisches Laser-Backup (ISL)',
      subtitle: `${bk.fromGateway.city} ↔ ${bk.toGateway.city}`,
      tierLabel: 'LEO 550 KM LASER-BRÜCKE',
      tierColor: '#FF00E5',
      statusText: `SÄTTIGUNG ${bk.saturationPct} %`,
      statusColor: bk.saturationPct >= 90 ? '#FF2A4B' : '#FF00E5',
      canCut: false,
      isFailed: false,
      metrics: [
        { label: 'Laser-Latenz', value: `${bk.laserLatencyMs} ms`, accent: '#00FF9D' },
        { label: 'Faser-Umweg', value: `${bk.fiberDetourLatencyMs} ms`, accent: '#FACC15' },
        { label: 'ISL-Kapazität', value: `${bk.servedTbps} Tbps`, accent: '#FF00E5' },
      ],
      details: [
        { label: 'Uplink Gateway', value: bk.fromGateway.name },
        { label: 'Downlink Gateway', value: bk.toGateway.name },
        { label: 'Laser-Routing', value: 'Dynamisches Live-Satelliten-Tracking (Auto-Handover)' },
        { label: 'Orbitale Laser-Hops', value: `${bk.hopCount + 1} bewegte LEO-Relais (530–570 km)` },
        { label: 'Ausfall-Bedarf vs. ISL', value: `${bk.demandTbps} Tbps Bedarf → ${bk.servedTbps} Tbps bedient` },
      ],
      callout: {
        title: 'Physikalischer Realitäts-Faktor (Latenz vs. Bandbreite)',
        body: `${latencyVerdict} Aber: Ein Seekabel trägt 100–400 Tbps — der Starlink-Gateway-Cluster schafft nur ${bk.servedTbps} Tbps (${bk.saturationPct} % ausgelastet / massiver Kapazitäts-Engpass).`,
        tone: 'magenta',
      },
    };
  }

  private refreshUI(): void {
    const snap = this.failureManager.snapshot;
    const inspectedTarget = this.resolveCurrentTarget();
    if (!inspectedTarget && this.inspectedRef) {
      this.inspectedRef = null;
    }

    // Portrait Mobile HUD & Dock & Inspector
    this.topHud.render(
      snap,
      this.mode,
      this.isFullscreen,
      this.zenFullscreen,
      Boolean(this.activeTraceroute)
    );
    this.bottomDock.render(this.mode, this.settings, snap.totalFailureCount);
    this.inspector.render(this.mobilePanelOpen ? null : inspectedTarget);

    // Landscape / Tablet / Desktop Left & Right Cockpit + Mobile Traceroute/Search Sheet
    this.sideCockpit.render({
      snapshot: snap,
      mode: this.mode,
      settings: this.settings,
      isFullscreen: this.isFullscreen,
      zenFullscreen: this.zenFullscreen,
      rightMode: this.rightMode,
      mobilePanelOpen: this.mobilePanelOpen,
      inspectedTarget,
      traceroute: this.activeTraceroute,
      traceFromId: this.traceFromId,
      traceToId: this.traceToId,
      globePickTarget: this.globePickTarget,
      searchQuery: this.searchQuery,
      searchResults: this.searchResults,
    });
  }

  private showToast(message: string, tone: 'ok' | 'danger' | 'amber' | 'magenta'): void {
    const toneCls =
      tone === 'danger'
        ? 'border-rose-500/60 text-rose-100 bg-rose-950/85'
        : tone === 'amber'
          ? 'border-amber-400/55 text-amber-100 bg-amber-950/85'
          : tone === 'magenta'
            ? 'border-fuchsia-400/60 text-fuchsia-100 bg-fuchsia-950/85'
            : 'border-emerald-400/55 text-emerald-100 bg-emerald-950/85';

    const el = document.createElement('div');
    el.className = `animate-toast noc-glass rounded-xl border px-3.5 py-2 text-xs font-medium text-center shadow-xl ${toneCls}`;
    el.textContent = message;

    while (this.toastHost.children.length >= 2) {
      this.toastHost.firstElementChild?.remove();
    }
    this.toastHost.appendChild(el);
    window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      window.setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = this.clock.getDelta();
    const elapsed = this.clock.elapsedTime;

    this.cameraRig.update(dt);
    const camDist = this.cameraRig.distance;

    this.globeCore.update(elapsed, dt);
    this.atmosphereRig.update(elapsed, this.camera.position);
    this.coastlinesLayer.update(dt);
    this.subseaLayer.update(elapsed, dt);
    this.terrestrialLayer.update(elapsed, dt, camDist);
    this.starlinkLayer.update(elapsed, dt, camDist);
    this.tracerouteLayer.update(elapsed);

    if (this.settings.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Update Smart-LOD 3D screen-projected labels (throttled cleanly to ~30 Hz)
    this.labelOverlay.update(
      this.camera,
      camDist,
      this.canvasHost.clientWidth || window.innerWidth,
      this.canvasHost.clientHeight || window.innerHeight,
      this.failureManager.snapshot,
      this.activeTraceroute,
      this.settings.showTerrestrial,
      this.zenFullscreen
    );
  };
}

// Boot immediately
new GlobalNetOpsApp();
