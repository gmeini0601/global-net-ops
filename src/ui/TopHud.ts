import type { InteractionMode, NetworkStatus, SimulationSnapshot } from '../types';

export interface TopHudCallbacks {
  onInspectStarlinkBackup: () => void;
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

  public render(snapshot: SimulationSnapshot, mode: InteractionMode): void {
    this.lastMode = mode;
    const st = STATUS_STYLES[snapshot.status];
    const catalogStr =
      snapshot.totalCatalogCables > 0 ? `${snapshot.totalCatalogCables}` : '730+';

    const hasStarlinkBackup = snapshot.starlinkBackups.length > 0;
    const showAlertStrip = snapshot.totalFailureCount > 0 || mode === 'cut';

    this.host.innerHTML = `
      <div class="w-full px-2.5 sm:px-4 pt-[max(10px,env(safe-area-inset-top))] flex flex-col items-center gap-1.5">
        <div class="pointer-events-auto noc-glass rounded-2xl px-3 py-2 w-full max-w-3xl flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="relative flex h-2.5 w-2.5 shrink-0">
              <span class="absolute inline-flex h-full w-full rounded-full ${st.dot} ${
                st.pulse ? 'animate-ping opacity-75' : 'opacity-40'
              }"></span>
              <span class="relative inline-flex rounded-full h-2.5 w-2.5 ${st.dot}"></span>
            </span>
            <div class="min-w-0">
              <h1 class="text-[11px] sm:text-xs font-bold tracking-[0.14em] text-cyan-200 truncate">
                GLOBAL NET-OPS
              </h1>
              <div class="font-mono-tech text-[10px] text-slate-400 flex items-center gap-2 leading-tight">
                <span>BB <strong class="text-slate-100">${snapshot.activeBackbones}/${snapshot.totalBackbones}</strong></span>
                <span class="text-slate-600">·</span>
                <span>Kabel <strong class="text-cyan-300">${catalogStr}</strong></span>
                <span class="text-slate-600">·</span>
                <span>Ausfälle <strong class="${
                  snapshot.totalFailureCount > 0 ? 'text-rose-400' : 'text-slate-200'
                }">${snapshot.totalFailureCount}</strong></span>
              </div>
            </div>
          </div>

          <div class="shrink-0 flex items-center gap-1.5">
            <span
              id="hud-status-badge"
              class="font-mono-tech text-[10px] sm:text-[11px] font-semibold tracking-wider px-2.5 py-1 rounded-full border ${st.bg} ${st.border} ${st.text}"
            >
              ${snapshot.status}
            </span>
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

    const islBtn = this.host.querySelector<HTMLButtonElement>('#hud-starlink-inspect-btn');
    if (islBtn) {
      islBtn.addEventListener('click', () => this.callbacks.onInspectStarlinkBackup());
    }
  }

  public getMode(): InteractionMode {
    return this.lastMode;
  }
}
