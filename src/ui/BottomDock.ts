import type { AppSettings, InteractionMode } from '../types';

export interface BottomDockCallbacks {
  onModeChange: (mode: InteractionMode) => void;
  onToggleAllCables: () => void;
  onToggleTerrestrial: () => void;
  onToggleStarlink: () => void;
  onReset: () => void;
  onOpenSettings: () => void;
  onCollapseChange?: (collapsed: boolean) => void;
}

export class BottomDock {
  private readonly host: HTMLElement;
  private readonly callbacks: BottomDockCallbacks;
  private collapsed = false;

  constructor(host: HTMLElement, callbacks: BottomDockCallbacks) {
    this.host = host;
    this.callbacks = callbacks;
  }

  public get isCollapsed(): boolean {
    return this.collapsed;
  }

  public render(mode: InteractionMode, settings: AppSettings, failureCount: number): void {
    const starlinkLabel =
      settings.starlinkCount === 2500
        ? 'Starlink 2.5K'
        : settings.starlinkCount === 9000
          ? 'Starlink 9K'
          : 'Starlink 6.5K';

    this.host.innerHTML = `
      <div class="w-full px-2.5 sm:px-4 pb-[max(10px,env(safe-area-inset-bottom))] flex flex-col items-center">
        <button
          id="dock-collapse-toggle"
          type="button"
          aria-label="${this.collapsed ? 'Dock einblenden' : 'Dock einklappen'}"
          class="pointer-events-auto mb-1.5 px-4 py-1 rounded-full noc-glass text-[10px] font-mono-tech text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
        >
          <span class="w-5 h-0.5 rounded-full bg-slate-400/70"></span>
          <span>${this.collapsed ? 'Steuerung öffnen' : 'Einklappen'}</span>
        </button>

        ${
          this.collapsed
            ? ''
            : `<div class="pointer-events-auto noc-glass-strong rounded-2xl p-1.5 w-full max-w-md sm:max-w-fit">
                <div class="grid grid-cols-7 sm:flex sm:items-center gap-1 sm:gap-1.5">
                  <button
                    id="btn-mode-info"
                    type="button"
                    class="dock-btn"
                    data-active="${mode === 'info'}"
                  >
                    <span class="text-sm sm:text-base leading-none">🔍</span>
                    <span>Info</span>
                  </button>

                  <button
                    id="btn-mode-cut"
                    type="button"
                    class="dock-btn"
                    data-variant="danger"
                    data-active="${mode === 'cut'}"
                  >
                    <span class="text-sm sm:text-base leading-none">⚓</span>
                    <span>Kappen</span>
                  </button>

                  <button
                    id="btn-toggle-all-cables"
                    type="button"
                    class="dock-btn"
                    data-active="${settings.showAllCables}"
                  >
                    <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <circle cx="12" cy="12" r="9"/>
                      <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/>
                    </svg>
                    <span class="sm:hidden">Kabel</span>
                    <span class="hidden sm:inline">Alle Kabel</span>
                  </button>

                  <button
                    id="btn-toggle-terrestrial"
                    type="button"
                    class="dock-btn"
                    data-variant="amber"
                    data-active="${settings.showTerrestrial}"
                  >
                    <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <circle cx="5" cy="12" r="2.5"/>
                      <circle cx="19" cy="6" r="2.5"/>
                      <circle cx="19" cy="18" r="2.5"/>
                      <path d="M7.3 11l9.4-4M7.3 13l9.4 4"/>
                    </svg>
                    <span class="sm:hidden">Land</span>
                    <span class="hidden sm:inline">Land-Netz</span>
                  </button>

                  <button
                    id="btn-toggle-starlink"
                    type="button"
                    class="dock-btn"
                    data-variant="magenta"
                    data-active="${settings.showStarlink}"
                  >
                    <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4"/>
                      <circle cx="12" cy="12" r="3"/>
                    </svg>
                    <span class="sm:hidden">LEO ${settings.starlinkCount === 2500 ? '2.5K' : settings.starlinkCount === 9000 ? '9K' : '6.5K'}</span>
                    <span class="hidden sm:inline">${starlinkLabel}</span>
                  </button>

                  <button
                    id="btn-reset-sim"
                    type="button"
                    class="dock-btn ${failureCount > 0 ? '!text-rose-200 !border-rose-500/45 !bg-rose-500/15' : ''}"
                    data-active="false"
                  >
                    <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
                      <path d="M3 3v5h5"/>
                    </svg>
                    <span>Reset</span>
                  </button>

                  <button
                    id="btn-open-settings"
                    type="button"
                    class="dock-btn"
                    data-active="false"
                    aria-label="Einstellungen und Legende"
                  >
                    <span class="text-sm sm:text-base leading-none">⚙️</span>
                    <span>Setup</span>
                  </button>
                </div>
              </div>`
        }
      </div>
    `;

    this.host.querySelector('#dock-collapse-toggle')?.addEventListener('click', () => {
      this.collapsed = !this.collapsed;
      this.render(mode, settings, failureCount);
      this.callbacks.onCollapseChange?.(this.collapsed);
    });

    this.host.querySelector('#btn-mode-info')?.addEventListener('click', () =>
      this.callbacks.onModeChange('info')
    );
    this.host.querySelector('#btn-mode-cut')?.addEventListener('click', () =>
      this.callbacks.onModeChange('cut')
    );
    this.host.querySelector('#btn-toggle-all-cables')?.addEventListener('click', () =>
      this.callbacks.onToggleAllCables()
    );
    this.host.querySelector('#btn-toggle-terrestrial')?.addEventListener('click', () =>
      this.callbacks.onToggleTerrestrial()
    );
    this.host.querySelector('#btn-toggle-starlink')?.addEventListener('click', () =>
      this.callbacks.onToggleStarlink()
    );
    this.host.querySelector('#btn-reset-sim')?.addEventListener('click', () =>
      this.callbacks.onReset()
    );
    this.host.querySelector('#btn-open-settings')?.addEventListener('click', () =>
      this.callbacks.onOpenSettings()
    );
  }
}
