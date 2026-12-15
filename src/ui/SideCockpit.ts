import { IXP_NODES } from '../data/ixpNodes';
import { TRACEROUTE_PRESETS } from '../simulation/TracerouteEngine';
import type {
  AppSettings,
  CameraPreset,
  InspectableTarget,
  InteractionMode,
  NetworkStatus,
  RightPanelMode,
  SearchResultItem,
  SimulationSnapshot,
  TracerouteResult,
} from '../types';

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'global', label: 'Global', icon: '🌍', lat: 24, lon: 14, distance: 2.75 },
  { id: 'europe', label: 'Europa / FLAP-D', icon: '🇪🇺', lat: 50.0, lon: 7.5, distance: 1.58 },
  { id: 'red-sea', label: 'Rotes Meer', icon: '⚓', lat: 22.5, lon: 42.0, distance: 1.95 },
  { id: 'atlantic', label: 'Nordatlantik', icon: '🌊', lat: 43.0, lon: -38.0, distance: 2.15 },
  { id: 'malacca', label: 'Singapur / Malakka', icon: '🔥', lat: 4.5, lon: 103.5, distance: 1.98 },
  { id: 'pacific', label: 'Pazifik / Japan', icon: '🌋', lat: 29.0, lon: 140.0, distance: 2.25 },
];

export interface SideCockpitCallbacks {
  onModeChange: (mode: InteractionMode) => void;
  onToggleAllCables: () => void;
  onToggleTerrestrial: () => void;
  onToggleStarlink: () => void;
  onReset: () => void;
  onToggleFullscreen: () => void;
  onOpenSettings: () => void;
  onSelectRightTab: (tab: RightPanelMode) => void;
  onCloseMobilePanel: () => void;
  onToggleCut: (target: InspectableTarget) => void;
  onSetTraceNode: (which: 'from' | 'to', nodeId: string) => void;
  onRunTracePreset: (fromId: string, toId: string) => void;
  onClearTrace: () => void;
  onStartGlobePick: (which: 'from' | 'to') => void;
  onSearchQueryChange: (query: string) => void;
  onSelectSearchResult: (item: SearchResultItem) => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onInspectStarlinkBackup: () => void;
}

export interface CockpitRenderState {
  snapshot: SimulationSnapshot;
  mode: InteractionMode;
  settings: AppSettings;
  isFullscreen: boolean;
  zenFullscreen: boolean;
  rightMode: RightPanelMode;
  mobilePanelOpen: boolean;
  inspectedTarget: InspectableTarget | null;
  traceroute: TracerouteResult | null;
  traceFromId: string;
  traceToId: string;
  globePickTarget: 'from' | 'to' | null;
  searchQuery: string;
  searchResults: SearchResultItem[];
}

const STATUS_BADGE: Record<NetworkStatus, string> = {
  NORMAL: 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300',
  UMLEITUNG: 'bg-amber-500/18 border-amber-400/50 text-amber-300',
  ÜBERLASTET: 'bg-rose-500/20 border-rose-500/60 text-rose-300',
  'STARLINK-BACKUP': 'bg-fuchsia-500/20 border-fuchsia-400/65 text-fuchsia-200',
};

/**
 * Adaptive NOC Cockpit UI:
 * - On Landscape / Tablet / Desktop: Renders a collapsible Left Control Rail & Right Info/Traceroute/Search Panel
 *   cleanly flanking the 3D globe (leaving pole-to-pole center completely unobstructed!)
 * - On Portrait Mobile: Renders the compact Traceroute / Search sheet cleanly above the BottomDock when opened.
 */
export class SideCockpit {
  private readonly leftHost: HTMLElement;
  private readonly rightHost: HTMLElement;
  private readonly mobileToolHost: HTMLElement;
  private readonly callbacks: SideCockpitCallbacks;

  private leftCollapsed = false;
  private rightCollapsed = false;
  private sortedNodes = [...IXP_NODES].sort((a, b) => {
    const order = { tier1: 0, regional: 1, cls: 2 };
    if (order[a.tier] !== order[b.tier]) return order[a.tier] - order[b.tier];
    return a.city.localeCompare(b.city, 'de');
  });

  constructor(
    leftHost: HTMLElement,
    rightHost: HTMLElement,
    mobileToolHost: HTMLElement,
    callbacks: SideCockpitCallbacks
  ) {
    this.leftHost = leftHost;
    this.rightHost = rightHost;
    this.mobileToolHost = mobileToolHost;
    this.callbacks = callbacks;
  }

  public render(state: CockpitRenderState): void {
    if (state.zenFullscreen) {
      this.leftHost.innerHTML = '';
      this.rightHost.innerHTML = '';
      this.mobileToolHost.innerHTML = '';
      return;
    }

    this.renderLeftRail(state);
    this.renderRightPanel(state);
    this.renderMobileToolSheet(state);
  }

  /** Updates only the search results list without destroying the focused search <input> */
  public updateSearchResultsOnly(results: SearchResultItem[]): void {
    const html = this.buildSearchResultsHtml(results);
    document.querySelectorAll<HTMLElement>('[data-search-results-list]').forEach((container) => {
      container.innerHTML = html;
      this.bindSearchResultClicks(container, results);
    });
  }

  private renderLeftRail(state: CockpitRenderState): void {
    const { snapshot, mode, settings, isFullscreen, rightMode } = state;
    const starlinkLabel =
      settings.starlinkCount === 2500
        ? 'Starlink 2.5K'
        : settings.starlinkCount === 9000
          ? 'Starlink 9K'
          : 'Starlink 6.5K';
    const catalogStr = snapshot.totalCatalogCables > 0 ? `${snapshot.totalCatalogCables}` : '730+';

    if (this.leftCollapsed) {
      this.leftHost.innerHTML = `
        <button
          id="left-rail-expand"
          type="button"
          title="Steuerung einblenden"
          class="pointer-events-auto noc-glass-strong rounded-r-2xl px-2.5 py-3 text-cyan-200 hover:text-white flex flex-col items-center gap-1 cursor-pointer active:scale-95 transition"
        >
          <span class="text-xs">▶</span>
          <span class="font-mono-tech text-[9px] [writing-mode:vertical-rl] tracking-widest uppercase">NOC</span>
        </button>
      `;
      this.leftHost.querySelector('#left-rail-expand')?.addEventListener('click', () => {
        this.leftCollapsed = false;
        this.render(state);
      });
      return;
    }

    this.leftHost.innerHTML = `
      <div class="pointer-events-auto noc-glass-strong rounded-2xl w-[224px] max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden">
        <!-- Brand & Status -->
        <div class="px-3 py-2.5 border-b border-slate-700/50 space-y-2">
          <div class="flex items-center justify-between gap-1.5">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full bg-cyan-400 shrink-0 shadow-[0_0_8px_#00f5ff]"></span>
              <span class="text-[11px] font-bold tracking-[0.14em] text-cyan-200 truncate">GLOBAL NET-OPS</span>
            </div>
            <button
              id="left-rail-collapse"
              type="button"
              title="Leiste einklappen"
              class="w-6 h-6 rounded-lg bg-slate-800/75 hover:bg-slate-700 text-slate-300 text-[10px] flex items-center justify-center cursor-pointer"
            >◀</button>
          </div>
          <div class="flex items-center justify-between gap-1.5">
            <span class="font-mono-tech text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_BADGE[snapshot.status]}">
              ${snapshot.status}
            </span>
            <span class="font-mono-tech text-[10px] text-slate-400">
              Ausfälle <strong class="${snapshot.totalFailureCount > 0 ? 'text-rose-400' : 'text-slate-200'}">${snapshot.totalFailureCount}</strong>
            </span>
          </div>
          <div class="font-mono-tech text-[10px] text-slate-400 flex items-center justify-between">
            <span>BB <strong class="text-slate-100">${snapshot.activeBackbones}/${snapshot.totalBackbones}</strong></span>
            <span>Kabel <strong class="text-cyan-300">${catalogStr}</strong></span>
          </div>
        </div>

        <div class="p-2.5 space-y-2.5 noc-scroll text-xs">
          <!-- Mode -->
          <div class="space-y-1">
            <div class="font-mono-tech text-[9px] uppercase tracking-widest text-slate-400 px-1">Werkzeug-Modus</div>
            <div class="grid grid-cols-2 gap-1.5">
              <button id="rail-mode-info" type="button" class="rail-btn" data-active="${mode === 'info'}">
                <span>🔍</span><span>Info</span>
              </button>
              <button id="rail-mode-cut" type="button" class="rail-btn" data-variant="danger" data-active="${mode === 'cut'}">
                <span>⚓</span><span>Kappen</span>
              </button>
            </div>
          </div>

          <!-- Layers -->
          <div class="space-y-1">
            <div class="font-mono-tech text-[9px] uppercase tracking-widest text-slate-400 px-1">3D-Netzwerk-Ebenen</div>
            <button id="rail-all-cables" type="button" class="rail-btn w-full justify-between" data-active="${settings.showAllCables}">
              <span class="flex items-center gap-2"><span>🌐</span><span>Alle Seekabel</span></span>
              <span class="font-mono-tech text-[9px] opacity-80">${settings.showAllCables ? 'AN' : 'AUS'}</span>
            </button>
            <button id="rail-terrestrial" type="button" class="rail-btn w-full justify-between" data-variant="amber" data-active="${settings.showTerrestrial}">
              <span class="flex items-center gap-2"><span>🟠</span><span>Land-Netz & IXP</span></span>
              <span class="font-mono-tech text-[9px] opacity-80">${settings.showTerrestrial ? 'AN' : 'AUS'}</span>
            </button>
            <button id="rail-starlink" type="button" class="rail-btn w-full justify-between" data-variant="magenta" data-active="${settings.showStarlink}">
              <span class="flex items-center gap-2"><span>🛰️</span><span>${starlinkLabel}</span></span>
              <span class="font-mono-tech text-[9px] opacity-80">${settings.showStarlink ? 'AN' : 'AUS'}</span>
            </button>
          </div>

          <!-- v2 NOC Tools -->
          <div class="space-y-1">
            <div class="font-mono-tech text-[9px] uppercase tracking-widest text-slate-400 px-1">Analyse & Navigation</div>
            <button id="rail-traceroute" type="button" class="rail-btn w-full justify-between" data-active="${rightMode === 'traceroute' || Boolean(state.traceroute)}">
              <span class="flex items-center gap-2"><span>📡</span><span>Live-Traceroute</span></span>
              <span class="font-mono-tech text-[9px] opacity-80">${state.traceroute ? 'AKTIV' : 'A→B'}</span>
            </button>
            <button id="rail-search" type="button" class="rail-btn w-full justify-between" data-active="${rightMode === 'search'}">
              <span class="flex items-center gap-2"><span>🔎</span><span>Suche & Kamera</span></span>
              <span class="font-mono-tech text-[9px] opacity-80">800+</span>
            </button>
          </div>

          <!-- Actions -->
          <div class="pt-1 border-t border-slate-800/80 space-y-1.5">
            <button
              id="rail-reset"
              type="button"
              class="rail-btn w-full justify-center ${snapshot.totalFailureCount > 0 ? '!border-rose-500/55 !bg-rose-500/18 !text-rose-100' : ''}"
            >
              <span>↺</span><span>Störungen zurücksetzen</span>
            </button>
            <div class="grid grid-cols-2 gap-1.5">
              <button id="rail-fullscreen" type="button" class="rail-btn justify-center" data-active="${isFullscreen}">
                <span>⛶</span><span>${isFullscreen ? 'Exit' : 'Vollbild'}</span>
              </button>
              <button id="rail-settings" type="button" class="rail-btn justify-center">
                <span>⚙️</span><span>Setup</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.leftHost.querySelector('#left-rail-collapse')?.addEventListener('click', () => {
      this.leftCollapsed = true;
      this.render(state);
    });
    this.leftHost.querySelector('#rail-mode-info')?.addEventListener('click', () =>
      this.callbacks.onModeChange('info')
    );
    this.leftHost.querySelector('#rail-mode-cut')?.addEventListener('click', () =>
      this.callbacks.onModeChange('cut')
    );
    this.leftHost.querySelector('#rail-all-cables')?.addEventListener('click', () =>
      this.callbacks.onToggleAllCables()
    );
    this.leftHost.querySelector('#rail-terrestrial')?.addEventListener('click', () =>
      this.callbacks.onToggleTerrestrial()
    );
    this.leftHost.querySelector('#rail-starlink')?.addEventListener('click', () =>
      this.callbacks.onToggleStarlink()
    );
    this.leftHost.querySelector('#rail-traceroute')?.addEventListener('click', () => {
      this.rightCollapsed = false;
      this.callbacks.onSelectRightTab('traceroute');
    });
    this.leftHost.querySelector('#rail-search')?.addEventListener('click', () => {
      this.rightCollapsed = false;
      this.callbacks.onSelectRightTab('search');
    });
    this.leftHost.querySelector('#rail-reset')?.addEventListener('click', () =>
      this.callbacks.onReset()
    );
    this.leftHost.querySelector('#rail-fullscreen')?.addEventListener('click', () =>
      this.callbacks.onToggleFullscreen()
    );
    this.leftHost.querySelector('#rail-settings')?.addEventListener('click', () =>
      this.callbacks.onOpenSettings()
    );
  }

  private renderRightPanel(state: CockpitRenderState): void {
    const { rightMode } = state;

    if (this.rightCollapsed) {
      this.rightHost.innerHTML = `
        <button
          id="right-panel-expand"
          type="button"
          title="Info-Panel einblenden"
          class="pointer-events-auto noc-glass-strong rounded-l-2xl px-2.5 py-3 text-cyan-200 hover:text-white flex flex-col items-center gap-1 cursor-pointer active:scale-95 transition"
        >
          <span class="text-xs">◀</span>
          <span class="font-mono-tech text-[9px] [writing-mode:vertical-rl] tracking-widest uppercase">INFO</span>
        </button>
      `;
      this.rightHost.querySelector('#right-panel-expand')?.addEventListener('click', () => {
        this.rightCollapsed = false;
        this.render(state);
      });
      return;
    }

    const activeTab = rightMode === 'inspector' ? 'overview' : rightMode;

    const bodyHtml =
      rightMode === 'traceroute'
        ? this.buildTracerouteHtml(state)
        : rightMode === 'search'
          ? this.buildSearchPanelHtml(state)
          : state.inspectedTarget
            ? this.buildInspectorBodyHtml(state.inspectedTarget)
            : this.buildOverviewHtml(state);

    this.rightHost.innerHTML = `
      <div class="pointer-events-auto noc-glass-strong rounded-2xl w-[284px] lg:w-[308px] max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden">
        <div class="px-2.5 py-2 border-b border-slate-700/50 flex items-center justify-between gap-1.5">
          <div class="grid grid-cols-3 gap-1 flex-1">
            <button data-rtab="overview" type="button" class="rtab-btn" data-active="${activeTab === 'overview'}">
              Info
            </button>
            <button data-rtab="traceroute" type="button" class="rtab-btn" data-active="${activeTab === 'traceroute'}">
              📡 Trace
            </button>
            <button data-rtab="search" type="button" class="rtab-btn" data-active="${activeTab === 'search'}">
              🔎 Suche
            </button>
          </div>
          <button
            id="right-panel-collapse"
            type="button"
            title="Panel einklappen"
            class="w-6 h-6 rounded-lg bg-slate-800/75 hover:bg-slate-700 text-slate-300 text-[10px] flex items-center justify-center cursor-pointer shrink-0"
          >▶</button>
        </div>

        <div class="p-3 space-y-3 noc-scroll text-xs">
          ${bodyHtml}
        </div>
      </div>
    `;

    this.rightHost.querySelector('#right-panel-collapse')?.addEventListener('click', () => {
      this.rightCollapsed = true;
      this.render(state);
    });

    this.rightHost.querySelectorAll<HTMLButtonElement>('[data-rtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.rtab as RightPanelMode;
        this.callbacks.onSelectRightTab(tab);
      });
    });

    this.bindPanelBodyEvents(this.rightHost, state);
  }

  /** On portrait mobile, renders Traceroute or Search cleanly in a compact bottom sheet */
  private renderMobileToolSheet(state: CockpitRenderState): void {
    if (!state.mobilePanelOpen || (state.rightMode !== 'traceroute' && state.rightMode !== 'search')) {
      this.mobileToolHost.innerHTML = '';
      return;
    }

    const title = state.rightMode === 'traceroute' ? '📡 Live-Traceroute (A → B)' : '🔎 NOC-Suche & Kamera';
    const bodyHtml =
      state.rightMode === 'traceroute'
        ? this.buildTracerouteHtml(state)
        : this.buildSearchPanelHtml(state);

    this.mobileToolHost.innerHTML = `
      <div class="w-full px-2.5 mb-[calc(98px+env(safe-area-inset-bottom))] flex justify-center">
        <div class="pointer-events-auto noc-glass-strong rounded-2xl w-full max-w-lg overflow-hidden">
          <div class="px-3.5 py-2 border-b border-slate-700/60 flex items-center justify-between">
            <h2 class="text-xs font-bold tracking-wide text-cyan-200">${title}</h2>
            <button
              id="mobile-tool-close"
              type="button"
              aria-label="Schließen"
              class="w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs flex items-center justify-center cursor-pointer"
            >✕</button>
          </div>
          <div class="p-3 space-y-3 max-h-[42dvh] noc-scroll text-xs">
            ${bodyHtml}
          </div>
        </div>
      </div>
    `;

    this.mobileToolHost.querySelector('#mobile-tool-close')?.addEventListener('click', () => {
      this.callbacks.onCloseMobilePanel();
    });

    this.bindPanelBodyEvents(this.mobileToolHost, state);
  }

  private buildOverviewHtml(state: CockpitRenderState): string {
    const { snapshot, mode } = state;
    return `
      <div class="space-y-3">
        ${
          mode === 'cut'
            ? `<div class="rounded-xl bg-rose-500/15 border border-rose-500/50 px-3 py-2 text-rose-100">
                 <div class="font-semibold">⚓ Kappen-Modus aktiv</div>
                 <div class="text-[11px] opacity-90 mt-0.5">Klicke direkt auf ein Seekabel, eine Land-Trasse oder einen IXP-Knoten auf dem Globus, um einen Ausfall zu simulieren.</div>
               </div>`
            : `<div class="rounded-xl bg-slate-900/70 border border-slate-800 px-3 py-2 text-slate-300 text-[11px]">
                 Klicke auf ein beliebiges <strong class="text-cyan-300">Seekabel</strong>, eine <strong class="text-amber-300">Land-Trasse</strong> oder einen <strong class="text-amber-200">IXP-Knoten</strong> für Live-Telemetrie.
               </div>`
        }

        <div class="grid grid-cols-2 gap-2">
          <div class="rounded-xl bg-slate-900/70 border border-slate-800 p-2.5">
            <div class="text-[9px] uppercase tracking-wider text-slate-400">Umgeleitet</div>
            <div class="font-mono-tech text-sm font-bold text-amber-300 mt-0.5">${snapshot.reroutedTbps} Tbps</div>
          </div>
          <div class="rounded-xl bg-slate-900/70 border border-slate-800 p-2.5">
            <div class="text-[9px] uppercase tracking-wider text-slate-400">Latenz-Delta</div>
            <div class="font-mono-tech text-sm font-bold ${snapshot.avgLatencyDeltaMs > 0 ? 'text-amber-200' : 'text-emerald-300'} mt-0.5">
              ${snapshot.avgLatencyDeltaMs > 0 ? `+${snapshot.avgLatencyDeltaMs} ms` : '0 ms'}
            </div>
          </div>
        </div>

        ${
          snapshot.starlinkBackups.length > 0
            ? `<button
                 data-action="inspect-starlink"
                 type="button"
                 class="w-full text-left rounded-xl bg-fuchsia-500/16 hover:bg-fuchsia-500/24 border border-fuchsia-400/55 px-3 py-2 transition cursor-pointer"
               >
                 <div class="font-mono-tech text-[11px] font-bold text-fuchsia-200">
                   ⚡ ${snapshot.starlinkBackups.length} aktive Starlink Laser-Brücken
                 </div>
                 <div class="text-[10px] text-fuchsia-100/80 mt-0.5">
                   Anklicken für Latenz- vs. Kapazitäts-Analyse (ISL)
                 </div>
               </button>`
            : ''
        }

        ${
          snapshot.rerouteSummary.length > 0
            ? `<div class="space-y-1">
                 <div class="font-mono-tech text-[9px] uppercase tracking-widest text-amber-300">Aktive Umleitungen</div>
                 <div class="space-y-1">
                   ${snapshot.rerouteSummary
                     .slice(0, 5)
                     .map(
                       (line) =>
                         `<div class="rounded-lg bg-slate-900/60 border border-slate-800/80 px-2.5 py-1.5 text-[10px] text-slate-300 font-mono-tech">${escapeHtml(
                           line
                         )}</div>`
                     )
                     .join('')}
                 </div>
               </div>`
            : ''
        }

        <div class="space-y-1.5">
          <div class="font-mono-tech text-[9px] uppercase tracking-widest text-cyan-300">Schnell-Kamera</div>
          <div class="grid grid-cols-2 gap-1.5">
            ${CAMERA_PRESETS.map(
              (p) => `
              <button
                data-cam-preset="${p.id}"
                type="button"
                class="px-2 py-1.5 rounded-xl bg-slate-900/70 hover:bg-slate-800 border border-slate-800 text-[10.5px] text-slate-200 text-left flex items-center gap-1.5 cursor-pointer transition"
              >
                <span>${p.icon}</span><span class="truncate">${p.label}</span>
              </button>`
            ).join('')}
          </div>
        </div>
      </div>
    `;
  }

  private buildInspectorBodyHtml(target: InspectableTarget): string {
    const calloutCls =
      target.callout?.tone === 'magenta'
        ? 'bg-fuchsia-500/14 border-fuchsia-400/45 text-fuchsia-100'
        : target.callout?.tone === 'danger'
          ? 'bg-rose-500/15 border-rose-400/50 text-rose-100'
          : target.callout?.tone === 'warn'
            ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
            : 'bg-cyan-500/12 border-cyan-400/40 text-cyan-100';

    return `
      <div class="space-y-2.5">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${target.tierColor}; box-shadow:0 0 8px ${target.tierColor}"></span>
            <h3 class="text-sm font-bold text-slate-50 leading-tight">${escapeHtml(target.title)}</h3>
          </div>
          <div class="flex items-center justify-between gap-2 mt-1">
            <span class="text-[10.5px] text-slate-400 truncate">${escapeHtml(target.subtitle)}</span>
            <span
              class="font-mono-tech text-[9.5px] font-semibold px-2 py-0.5 rounded-full border shrink-0"
              style="color:${target.statusColor}; border-color:${target.statusColor}66; background:${target.statusColor}1c"
            >${escapeHtml(target.statusText)}</span>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
          ${target.metrics
            .map(
              (m) => `
            <div class="rounded-xl bg-slate-900/70 border border-slate-800 px-2 py-1.5">
              <div class="text-[8.5px] uppercase tracking-wider text-slate-400">${escapeHtml(m.label)}</div>
              <div class="font-mono-tech text-xs font-bold mt-0.5" style="color:${m.accent ?? '#f8fafc'}">${escapeHtml(m.value)}</div>
            </div>`
            )
            .join('')}
        </div>

        ${
          target.callout
            ? `<div class="rounded-xl border px-2.5 py-2 text-[11px] leading-snug ${calloutCls}">
                 <div class="font-semibold mb-0.5">${escapeHtml(target.callout.title)}</div>
                 <div class="opacity-90">${escapeHtml(target.callout.body)}</div>
               </div>`
            : ''
        }

        <div class="space-y-1 text-[11px]">
          ${target.details
            .map(
              (d) => `
            <div class="flex items-start justify-between gap-2 py-0.5 border-b border-slate-800/60 last:border-0">
              <span class="text-slate-400 shrink-0">${escapeHtml(d.label)}</span>
              <span class="text-slate-200 text-right font-medium">${escapeHtml(d.value)}</span>
            </div>`
            )
            .join('')}
        </div>

        ${
          target.nodeId
            ? `<div class="grid grid-cols-2 gap-1.5 pt-1">
                 <button data-trace-as-from="${target.nodeId}" type="button" class="px-2 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 text-emerald-200 text-[10.5px] font-semibold cursor-pointer">
                   📡 Als Start A
                 </button>
                 <button data-trace-as-to="${target.nodeId}" type="button" class="px-2 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 text-[10.5px] font-semibold cursor-pointer">
                   🎯 Als Ziel B
                 </button>
               </div>`
            : ''
        }

        ${
          target.canCut
            ? `<button
                 data-action="cut-inspected"
                 type="button"
                 class="w-full py-2 rounded-xl text-xs font-semibold transition active:scale-95 cursor-pointer ${
                   target.isFailed
                     ? 'bg-emerald-500/20 border border-emerald-400/55 text-emerald-200 hover:bg-emerald-500/30'
                     : 'bg-rose-500/20 border border-rose-500/55 text-rose-200 hover:bg-rose-500/30'
                 }"
               >
                 ${target.isFailed ? '🔧 Störung reparieren' : '⚓ Leitung / Knoten kappen'}
               </button>`
            : ''
        }
      </div>
    `;
  }

  private buildTracerouteHtml(state: CockpitRenderState): string {
    const { traceroute, traceFromId, traceToId, globePickTarget } = state;

    const optionsHtml = (selectedId: string) =>
      this.sortedNodes
        .map(
          (n) =>
            `<option value="${n.id}" ${n.id === selectedId ? 'selected' : ''}>${escapeHtml(
              n.city
            )} — ${escapeHtml(n.name)}</option>`
        )
        .join('');

    const deltaBadge =
      traceroute && traceroute.reachable
        ? traceroute.latencyDeltaMs > 0
          ? `<span class="text-rose-300">+${traceroute.latencyDeltaMs} ms</span>`
          : traceroute.latencyDeltaMs < 0
            ? `<span class="text-emerald-300">${traceroute.latencyDeltaMs} ms</span>`
            : `<span class="text-emerald-300">Optimal</span>`
        : '';

    return `
      <div class="space-y-2.5">
        <!-- Start A & Target B Selectors + Globe Pick -->
        <div class="space-y-1.5">
          <div class="flex items-center gap-1.5">
            <span class="w-5 h-5 rounded-md bg-emerald-500/25 border border-emerald-400/55 text-emerald-200 font-mono-tech text-[10px] font-bold flex items-center justify-center shrink-0">A</span>
            <select data-trace-select="from" class="flex-1 min-w-0 bg-slate-900/90 border border-slate-700/80 rounded-lg px-2 py-1.5 text-[11px] text-slate-100 outline-none focus:border-cyan-400">
              ${optionsHtml(traceFromId)}
            </select>
            <button
              data-globe-pick="from"
              type="button"
              title="Start A direkt auf dem Globus antippen"
              class="px-2 py-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer shrink-0 ${
                globePickTarget === 'from'
                  ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }"
            >🎯</button>
          </div>

          <div class="flex items-center gap-1.5">
            <span class="w-5 h-5 rounded-md bg-cyan-500/25 border border-cyan-400/55 text-cyan-200 font-mono-tech text-[10px] font-bold flex items-center justify-center shrink-0">B</span>
            <select data-trace-select="to" class="flex-1 min-w-0 bg-slate-900/90 border border-slate-700/80 rounded-lg px-2 py-1.5 text-[11px] text-slate-100 outline-none focus:border-cyan-400">
              ${optionsHtml(traceToId)}
            </select>
            <button
              data-globe-pick="to"
              type="button"
              title="Ziel B direkt auf dem Globus antippen"
              class="px-2 py-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer shrink-0 ${
                globePickTarget === 'to'
                  ? 'bg-cyan-500/30 border-cyan-400 text-cyan-100'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }"
            >🎯</button>
          </div>

          ${
            globePickTarget
              ? `<div class="rounded-lg bg-cyan-500/15 border border-cyan-400/50 px-2.5 py-1 text-[10.5px] text-cyan-100">
                   Tippe jetzt auf einen beliebigen IXP-Knoten auf dem 3D-Globus für <strong>${
                     globePickTarget === 'from' ? 'Start A' : 'Ziel B'
                   }</strong>.
                 </div>`
              : ''
          }
        </div>

        <!-- 6 Quick Presets -->
        <div class="space-y-1">
          <div class="font-mono-tech text-[9px] uppercase tracking-widest text-slate-400">Schnell-Routen</div>
          <div class="grid grid-cols-2 gap-1">
            ${TRACEROUTE_PRESETS.map(
              (p) => `
              <button
                data-trace-preset-from="${p.fromNodeId}"
                data-trace-preset-to="${p.toNodeId}"
                type="button"
                class="px-2 py-1.5 rounded-lg border text-left text-[10px] font-medium transition cursor-pointer ${
                  traceroute &&
                  traceroute.fromNode.id === p.fromNodeId &&
                  traceroute.toNode.id === p.toNodeId
                    ? 'bg-cyan-500/20 border-cyan-400/65 text-cyan-100'
                    : 'bg-slate-900/65 border-slate-800 text-slate-300 hover:border-slate-600'
                }"
              >
                <div class="truncate font-semibold">${p.label}</div>
              </button>`
            ).join('')}
          </div>
        </div>

        <!-- Active Traceroute Result -->
        ${
          traceroute
            ? `<div class="space-y-2 pt-1 border-t border-slate-800">
                 <div class="flex items-center justify-between gap-2">
                   <span class="font-mono-tech text-[10px] font-bold text-cyan-200 uppercase">
                     Aktive Route (${traceroute.hops.length} Hops)
                   </span>
                   <button
                     data-action="clear-trace"
                     type="button"
                     class="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                   >✕ Beenden</button>
                 </div>

                 ${
                   traceroute.reachable
                     ? `<div class="grid grid-cols-3 gap-1.5">
                          <div class="rounded-xl bg-slate-900/75 border border-slate-800 px-2 py-1.5">
                            <div class="text-[8.5px] uppercase text-slate-400">Latenz</div>
                            <div class="font-mono-tech text-xs font-bold text-cyan-300">${traceroute.totalLatencyMs} ms</div>
                          </div>
                          <div class="rounded-xl bg-slate-900/75 border border-slate-800 px-2 py-1.5">
                            <div class="text-[8.5px] uppercase text-slate-400">Delta</div>
                            <div class="font-mono-tech text-xs font-bold">${deltaBadge}</div>
                          </div>
                          <div class="rounded-xl bg-slate-900/75 border border-slate-800 px-2 py-1.5">
                            <div class="text-[8.5px] uppercase text-slate-400">Distanz</div>
                            <div class="font-mono-tech text-xs font-bold text-slate-100">${traceroute.totalDistanceKm.toLocaleString('de-DE')} km</div>
                          </div>
                        </div>`
                     : ''
                 }

                 <div class="rounded-xl border px-2.5 py-1.5 text-[10.5px] leading-snug ${
                   !traceroute.reachable
                     ? 'bg-rose-500/15 border-rose-500/50 text-rose-100'
                     : traceroute.usedStarlinkFallback
                       ? 'bg-fuchsia-500/16 border-fuchsia-400/50 text-fuchsia-100'
                       : traceroute.rerouted
                         ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                         : 'bg-emerald-500/12 border-emerald-400/40 text-emerald-100'
                 }">
                   ${escapeHtml(traceroute.statusNote)}
                 </div>

                 ${
                   traceroute.hops.length > 0
                     ? `<div class="space-y-1">
                          ${traceroute.hops
                            .map((h) => {
                              const kindBadge =
                                h.kind === 'starlink-isl'
                                  ? '<span class="text-fuchsia-300">🛰️ LEO</span>'
                                  : h.kind === 'subsea'
                                    ? '<span class="text-cyan-300">🌊 See</span>'
                                    : '<span class="text-amber-300">🟠 Land</span>';
                              return `
                              <div class="rounded-lg bg-slate-900/70 border border-slate-800/80 px-2 py-1.5 flex items-center justify-between gap-2 text-[10px]">
                                <div class="min-w-0">
                                  <div class="font-semibold text-slate-100 truncate">
                                    <span class="font-mono-tech text-slate-400 mr-1">#${h.hopNumber}</span>${escapeHtml(h.edgeName)}
                                  </div>
                                  <div class="text-[9.5px] text-slate-400 truncate">
                                    ${kindBadge} · ${escapeHtml(h.fromLabel)} → ${escapeHtml(h.toLabel)}
                                  </div>
                                </div>
                                <div class="text-right font-mono-tech shrink-0">
                                  <div class="text-cyan-300 font-bold">${h.cumulativeLatencyMs} ms</div>
                                  <div class="text-[9px] text-slate-400">+${h.hopLatencyMs} ms</div>
                                </div>
                              </div>`;
                            })
                            .join('')}
                        </div>`
                     : ''
                 }
               </div>`
            : `<div class="rounded-xl bg-slate-900/60 border border-slate-800 px-3 py-2 text-[10.5px] text-slate-400">
                 Wähle eine Schnell-Route oder Start A & Ziel B — danach kannst du im <strong>Kappen-Modus</strong> Kabel unterwegs durchtrennen und die Live-Umleitung verfolgen!
               </div>`
        }
      </div>
    `;
  }

  private buildSearchPanelHtml(state: CockpitRenderState): string {
    return `
      <div class="space-y-2.5">
        <div class="relative">
          <input
            data-noc-search-input
            type="search"
            value="${escapeHtml(state.searchQuery)}"
            placeholder="Suche Kabel, Stadt, IXP (z. B. MAREA, Frankfurt, Suez)..."
            class="w-full bg-slate-900/90 border border-slate-700/80 focus:border-cyan-400 rounded-xl pl-3 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
          />
        </div>

        <div data-search-results-list class="space-y-1">
          ${this.buildSearchResultsHtml(state.searchResults)}
        </div>

        <div class="pt-1.5 border-t border-slate-800 space-y-1.5">
          <div class="font-mono-tech text-[9px] uppercase tracking-widest text-cyan-300">Kamera-Schnellansichten</div>
          <div class="grid grid-cols-2 gap-1.5">
            ${CAMERA_PRESETS.map(
              (p) => `
              <button
                data-cam-preset="${p.id}"
                type="button"
                class="px-2 py-1.5 rounded-xl bg-slate-900/70 hover:bg-slate-800 border border-slate-800 text-[10.5px] text-slate-200 text-left flex items-center gap-1.5 cursor-pointer transition"
              >
                <span>${p.icon}</span><span class="truncate">${p.label}</span>
              </button>`
            ).join('')}
          </div>
        </div>
      </div>
    `;
  }

  private buildSearchResultsHtml(results: SearchResultItem[]): string {
    if (results.length === 0) {
      return `<div class="text-[11px] text-slate-400 px-1 py-2">Keine Treffer — probiere z. B. „Frankfurt“, „2Africa“, „MAREA“ oder „Tokio“.</div>`;
    }
    return results
      .slice(0, 12)
      .map(
        (item, idx) => `
        <button
          data-search-idx="${idx}"
          type="button"
          class="w-full text-left px-2.5 py-2 rounded-xl bg-slate-900/70 hover:bg-slate-800/90 border border-slate-800/90 flex items-center justify-between gap-2 cursor-pointer transition"
        >
          <div class="min-w-0 flex items-center gap-2">
            <span class="w-2 h-2 rounded-full shrink-0" style="background:${item.color}; box-shadow:0 0 6px ${item.color}"></span>
            <div class="min-w-0">
              <div class="font-semibold text-slate-100 text-[11px] truncate">${escapeHtml(item.title)}</div>
              <div class="text-[9.5px] text-slate-400 truncate">${escapeHtml(item.subtitle)}</div>
            </div>
          </div>
          <span class="font-mono-tech text-[9px] px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300 shrink-0">${escapeHtml(item.badge)}</span>
        </button>`
      )
      .join('');
  }

  private bindSearchResultClicks(container: HTMLElement, results: SearchResultItem[]): void {
    container.querySelectorAll<HTMLButtonElement>('[data-search-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.searchIdx);
        const item = results[idx];
        if (item) this.callbacks.onSelectSearchResult(item);
      });
    });
  }

  private bindPanelBodyEvents(root: HTMLElement, state: CockpitRenderState): void {
    root.querySelector('[data-action="inspect-starlink"]')?.addEventListener('click', () => {
      this.callbacks.onInspectStarlinkBackup();
    });

    root.querySelector('[data-action="cut-inspected"]')?.addEventListener('click', () => {
      if (state.inspectedTarget) this.callbacks.onToggleCut(state.inspectedTarget);
    });

    root.querySelector('[data-action="clear-trace"]')?.addEventListener('click', () => {
      this.callbacks.onClearTrace();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-trace-as-from]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.traceAsFrom!;
        this.callbacks.onSetTraceNode('from', id);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-trace-as-to]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.traceAsTo!;
        this.callbacks.onSetTraceNode('to', id);
      });
    });

    root.querySelectorAll<HTMLSelectElement>('[data-trace-select]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const which = sel.dataset.traceSelect as 'from' | 'to';
        this.callbacks.onSetTraceNode(which, sel.value);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-globe-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const which = btn.dataset.globePick as 'from' | 'to';
        this.callbacks.onStartGlobePick(which);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-trace-preset-from]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fromId = btn.dataset.tracePresetFrom!;
        const toId = btn.dataset.tracePresetTo!;
        this.callbacks.onRunTracePreset(fromId, toId);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-cam-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = CAMERA_PRESETS.find((p) => p.id === btn.dataset.camPreset);
        if (preset) this.callbacks.onSelectCameraPreset(preset);
      });
    });

    const searchInput = root.querySelector<HTMLInputElement>('[data-noc-search-input]');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        this.callbacks.onSearchQueryChange(searchInput.value);
      });
    }

    const listEl = root.querySelector<HTMLElement>('[data-search-results-list]');
    if (listEl) {
      this.bindSearchResultClicks(listEl, state.searchResults);
    }
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
