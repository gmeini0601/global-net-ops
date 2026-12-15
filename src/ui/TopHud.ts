import type { InteractionMode, NetworkStatus, SimulationSnapshot } from '../types';

export interface TopHudCallbacks {
  onInspectStarlinkBackup: () => void;
  onToggleFullscreen: () => void;
  onOpenSearch: () => void;
  onOpenTraceroute: () => void;
}

const STATUS_STYLES: Record<
  NetworkStatus,
  { bg: string; border: string; text: string; dot: string; pulse: boolean }
> = {
  NORMAL: {
    bg: 'bg-emerald-500/15',
    border: 'border-emerald-400/40',
    text: 'text-emerald-300',
    dot: 'bg-emerald-400',
    pulse: false,
  },
  UMLEITUNG: {
    bg: 'bg-amber-500/18',
    border: 'border-amber-400/50',
    text: 'text-amber-300',
    dot: 'bg-amber-400',
    pulse: true,
  },
  ÜBERLASTET: {
    bg: 'bg-rose-500/20',
    border: 'border-rose-500/60',
    text: 'text-rose-300',
    dot: 'bg-rose-500',
    pulse: true,
  },
  'STARLINK-BACKUP': {
    bg: 'bg-fuchsia-500/20',
    border: 'border-fuchsia-400/65',
    text: 'text-fuchsia-200',
    dot: 'bg-fuchsia-400',
    pulse: true,
  },
};

export class TopHud {
  private readonly host: HTMLElement;
  private readonly callbacks: TopHudCallbacks;
  private lastMode: InteractionMode = 'info';

  constructor(host: HTMLElement, callbacks: TopHudCallbacks) {
    this.host = host;
    this.callbacks = callbacks;
  }

  public render(
    snapshot: SimulationSnapshot,
    mode: InteractionMode,
    isFullscreen: boolean,
    zenHidden = false,
    tracerouteActive = false
  ): void {
    this.lastMode = mode;

    // Minimal floating restore pill when in iOS/Zen pure-globe fullscreen mode
    if (zenHidden) {
      this.host.innerHTML = `
        <div class="w-full px-3 pt-[max(10px,env(safe-area-inset-top))] flex justify-end">
          <button
            id="btn-fullscreen-toggle"
            type="button"
            aria-label="Vollbildansicht beenden"
            class="pointer-events-auto noc-glass-strong rounded-full px-3 py-1.5 text-[11px] font-mono-tech font-semibold text-cyan-200 hover:text-white flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            ${exitFullscreenIcon()}
            <span>Vollbild beenden</span>
          </button>
        </div>
      `;
      this.host
        .querySelector('#btn-fullscreen-toggle')
        ?.addEventListener('click', () => this.callbacks.onToggleFullscreen());
      return;
    }

    const st = STATUS_STYLES[snapshot.status];
    const catalogStr =
      snapshot.totalCatalogCables > 0 ? `${snapshot.totalCatalogCables}` : '730+';

    const hasStarlinkBackup = snapshot.starlinkBackups.length > 0;
    const showAlertStrip = snapshot.totalFailureCount > 0 || mode === 'cut';

    this.host.innerHTML = `
      <div class="w-full px-2.5 sm:px-4 pt-[max(10px,env(safe-area-inset-top))] flex flex-col items-center gap-1.5">
        <div class="pointer-events-auto noc-glass rounded-2xl px-2.5 py-2 w-full max-w-3xl flex items-center justify-between gap-1.5">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="relative flex h-2.5 w-2.5 shrink-0">
              <span class="absolute inline-flex h-full w-full rounded-full ${st.dot} ${
                st.pulse ? 'animate-ping opacity-75' : 'opacity-40'
              }"></span>
              <span class="relative inline-flex rounded-full h-2.5 w-2.5 ${st.dot}"></span>
            </span>
            <div class="min-w-0">
              <h1 class="text-[10.5px] font-bold tracking-[0.12em] text-cyan-200 truncate">
                GLOBAL NET-OPS
              </h1>
              <div class="font-mono-tech text-[9.5px] text-slate-400 flex items-center gap-1 leading-tight">
                <span>BB <strong class="text-slate-100">${snapshot.activeBackbones}/${snapshot.totalBackbones}</strong></span>
                <span class="text-slate-600">·</span>
                <span><strong class="text-cyan-300">${catalogStr}</strong></span>
                <span class="text-slate-600">·</span>
                <span class="${snapshot.totalFailureCount > 0 ? 'text-rose-400 font-semibold' : ''}">✕ ${snapshot.totalFailureCount}</span>
              </div>
            </div>
          </div>

          <div class="shrink-0 flex items-center gap-1">
            <span
              id="hud-status-badge"
              class="font-mono-tech text-[9px] font-semibold tracking-wide px-1.5 py-1 rounded-full border ${st.bg} ${st.border} ${st.text}"
            >
              ${snapshot.status === 'STARLINK-BACKUP' ? 'LEO-ISL' : snapshot.status}
            </span>
            <button
              id="btn-hud-search"
              type="button"
              title="Suche & Kamera"
              aria-label="NOC-Suche öffnen"
              class="w-7 h-7 rounded-lg border bg-slate-900/65 border-slate-700/60 text-slate-200 hover:text-white flex items-center justify-center text-xs active:scale-95 transition cursor-pointer"
            >🔎</button>
            <button
              id="btn-hud-traceroute"
              type="button"
              title="Live-Traceroute A→B"
              aria-label="Live-Traceroute öffnen"
              class="w-7 h-7 rounded-lg border flex items-center justify-center text-xs active:scale-95 transition cursor-pointer ${
                tracerouteActive
                  ? 'bg-cyan-500/25 border-cyan-400/70 text-cyan-100'
                  : 'bg-slate-900/65 border-slate-700/60 text-slate-200 hover:text-white'
              }"
            >📡</button>
            <button
              id="btn-fullscreen-toggle"
              type="button"
              title="${isFullscreen ? 'Vollbild beenden' : 'Vollbildansicht'}"
              aria-label="${isFullscreen ? 'Vollbild beenden' : 'Vollbildansicht'}"
              class="w-7 h-7 rounded-lg border flex items-center justify-center transition active:scale-95 cursor-pointer ${
                isFullscreen
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-900/65 border-slate-700/60 text-slate-300 hover:text-white'
              }"
            >
              ${isFullscreen ? exitFullscreenIcon() : enterFullscreenIcon()}
            </button>
          </div>
        </div>

        ${
          showAlertStrip
            ? `<div class="pointer-events-auto noc-glass rounded-xl px-3 py-1.5 w-full max-w-3xl flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
                ${
                  mode === 'cut'
                    ? `<span class="text-rose-300 font-medium flex items-center gap-1.5">
                         <span>⚓</span>
                         <span>Kappen-Modus aktiv — Seekabel, Land-Trasse oder IXP antippen</span>
                       </span>`
                    : `<span class="font-mono-tech text-slate-300">
                         Umgeleitet: <strong class="text-amber-300">${snapshot.reroutedTbps} Tbps</strong>
                         ${
                           snapshot.avgLatencyDeltaMs > 0
                             ? ` · Latenz <strong class="text-amber-200">+${snapshot.avgLatencyDeltaMs} ms</strong>`
                             : ''
                         }
                         ${
                           snapshot.droppedTbps > 0
                             ? ` · Engpass <strong class="text-rose-400">${snapshot.droppedTbps} Tbps</strong>`
                             : ''
                         }
                       </span>`
                }
                ${
                  hasStarlinkBackup
                    ? `<button
                         id="hud-starlink-inspect-btn"
                         type="button"
                         class="font-mono-tech text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-fuchsia-500/25 border border-fuchsia-400/55 text-fuchsia-100 hover:bg-fuchsia-500/35 active:scale-95 transition cursor-pointer"
                       >
                         ⚡ ${snapshot.starlinkBackups.length} ISL-Laser-Backup ansehen
                       </button>`
                    : ''
                }
              </div>`
            : ''
        }
      </div>
    `;

    this.host
      .querySelector<HTMLButtonElement>('#btn-hud-search')
      ?.addEventListener('click', () => this.callbacks.onOpenSearch());
    this.host
      .querySelector<HTMLButtonElement>('#btn-hud-traceroute')
      ?.addEventListener('click', () => this.callbacks.onOpenTraceroute());
    this.host
      .querySelector<HTMLButtonElement>('#btn-fullscreen-toggle')
      ?.addEventListener('click', () => this.callbacks.onToggleFullscreen());

    const islBtn = this.host.querySelector<HTMLButtonElement>('#hud-starlink-inspect-btn');
    if (islBtn) {
      islBtn.addEventListener('click', () => this.callbacks.onInspectStarlinkBackup());
    }
  }

  public getMode(): InteractionMode {
    return this.lastMode;
  }
}

function enterFullscreenIcon(): string {
  return `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
  </svg>`;
}

function exitFullscreenIcon(): string {
  return `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/>
  </svg>`;
}
