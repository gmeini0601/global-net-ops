import type { InspectableTarget } from '../types';

export interface InspectorSheetCallbacks {
  onClose: () => void;
  onToggleCut: (target: InspectableTarget) => void;
  onSetTraceNode?: (which: 'from' | 'to', nodeId: string) => void;
}

export class InspectorSheet {
  private readonly host: HTMLElement;
  private readonly callbacks: InspectorSheetCallbacks;
  private current: InspectableTarget | null = null;
  private dockCollapsed = false;

  constructor(host: HTMLElement, callbacks: InspectorSheetCallbacks) {
    this.host = host;
    this.callbacks = callbacks;
  }

  public setDockCollapsed(collapsed: boolean): void {
    this.dockCollapsed = collapsed;
    if (this.current) this.render(this.current);
  }

  public hide(): void {
    this.current = null;
    this.host.innerHTML = '';
  }

  public render(target: InspectableTarget | null): void {
    this.current = target;
    if (!target) {
      this.host.innerHTML = '';
      return;
    }

    const bottomOffset = this.dockCollapsed
      ? 'mb-[calc(44px+env(safe-area-inset-bottom))]'
      : 'mb-[calc(104px+env(safe-area-inset-bottom))]';

    const calloutToneClass =
      target.callout?.tone === 'magenta'
        ? 'bg-fuchsia-500/14 border-fuchsia-400/45 text-fuchsia-100'
        : target.callout?.tone === 'danger'
          ? 'bg-rose-500/15 border-rose-400/50 text-rose-100'
          : target.callout?.tone === 'warn'
            ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
            : 'bg-cyan-500/12 border-cyan-400/40 text-cyan-100';

    this.host.innerHTML = `
      <div class="w-full px-2.5 sm:px-4 ${bottomOffset} flex justify-center">
        <div
          id="inspector-card"
          class="pointer-events-auto noc-glass-strong rounded-2xl w-full max-w-lg overflow-hidden sheet-transition"
        >
          <div class="px-3.5 py-2.5 border-b border-slate-700/50 flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span
                  class="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style="background:${target.tierColor}; box-shadow: 0 0 10px ${target.tierColor}"
                ></span>
                <h2 class="text-sm font-bold text-slate-50 truncate">${escapeHtml(target.title)}</h2>
                <span
                  class="font-mono-tech text-[10px] font-semibold px-2 py-0.5 rounded-full border"
                  style="color:${target.statusColor}; border-color:${target.statusColor}66; background:${target.statusColor}1c"
                >
                  ${escapeHtml(target.statusText)}
                </span>
              </div>
              <p class="text-[11px] text-slate-400 mt-0.5 truncate">${escapeHtml(target.subtitle)}</p>
            </div>
            <button
              id="inspector-close-btn"
              type="button"
              aria-label="Inspektor schließen"
              class="w-7 h-7 rounded-lg bg-slate-800/70 hover:bg-slate-700/80 text-slate-300 flex items-center justify-center text-xs shrink-0 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div class="px-3.5 py-2.5 space-y-2 max-h-[29dvh] sm:max-h-[34dvh] noc-scroll">
            <div class="grid grid-cols-3 gap-2">
              ${target.metrics
                .map(
                  (m) => `
                <div class="rounded-xl bg-slate-900/70 border border-slate-700/40 px-2.5 py-1.5">
                  <div class="text-[9px] uppercase tracking-wider text-slate-400">${escapeHtml(m.label)}</div>
                  <div class="font-mono-tech text-xs sm:text-sm font-bold mt-0.5" style="color:${
                    m.accent ?? '#f8fafc'
                  }">${escapeHtml(m.value)}</div>
                </div>`
                )
                .join('')}
            </div>

            ${
              target.callout
                ? `<div class="rounded-xl border px-3 py-2 text-[11px] leading-snug ${calloutToneClass}">
                     <div class="font-semibold mb-0.5">${escapeHtml(target.callout.title)}</div>
                     <div class="opacity-90">${escapeHtml(target.callout.body)}</div>
                   </div>`
                : ''
            }

            <div class="space-y-1 text-[11px]">
              ${target.details
                .map(
                  (d) => `
                <div class="flex items-start justify-between gap-3 py-0.5 border-b border-slate-800/60 last:border-0">
                  <span class="text-slate-400 shrink-0">${escapeHtml(d.label)}</span>
                  <span class="text-slate-200 text-right font-medium">${escapeHtml(d.value)}</span>
                </div>`
                )
                .join('')}
            </div>
            ${
              target.nodeId
                ? `<div class="grid grid-cols-2 gap-1.5 pt-1">
                     <button id="inspector-trace-from" type="button" class="px-2 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 text-emerald-200 text-[10.5px] font-semibold cursor-pointer">
                       📡 Als Start A
                     </button>
                     <button id="inspector-trace-to" type="button" class="px-2 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 text-[10.5px] font-semibold cursor-pointer">
                       🎯 Als Ziel B
                     </button>
                   </div>`
                : ''
            }
          </div>

          ${
            target.canCut
              ? `<div class="px-3.5 py-2 bg-slate-950/60 border-t border-slate-800/70 flex items-center justify-between gap-2">
                  <span class="text-[10px] text-slate-400 font-mono-tech">
                    ${target.tierLabel ? escapeHtml(target.tierLabel) : 'LIVE-SIMULATION'}
                  </span>
                  <button
                    id="inspector-cut-action"
                    type="button"
                    class="px-3 py-1.5 rounded-xl text-xs font-semibold transition active:scale-95 cursor-pointer ${
                      target.isFailed
                        ? 'bg-emerald-500/20 border border-emerald-400/55 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-rose-500/20 border border-rose-500/55 text-rose-200 hover:bg-rose-500/30'
                    }"
                  >
                    ${target.isFailed ? '🔧 Störung reparieren' : '⚓ Jetzt kappen'}
                  </button>
                </div>`
              : ''
          }
        </div>
      </div>
    `;

    this.host.querySelector('#inspector-close-btn')?.addEventListener('click', () => {
      this.callbacks.onClose();
    });

    this.host.querySelector('#inspector-cut-action')?.addEventListener('click', () => {
      this.callbacks.onToggleCut(target);
    });

    if (target.nodeId) {
      const nodeId = target.nodeId;
      this.host.querySelector('#inspector-trace-from')?.addEventListener('click', () => {
        this.callbacks.onSetTraceNode?.('from', nodeId);
      });
      this.host.querySelector('#inspector-trace-to')?.addEventListener('click', () => {
        this.callbacks.onSetTraceNode?.('to', nodeId);
      });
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
