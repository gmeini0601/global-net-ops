import { DISASTER_SCENARIOS, type DisasterScenarioId } from '../simulation/FailureManager';
import type { AppSettings, StarlinkPreset } from '../types';

export interface SettingsDrawerCallbacks {
  onClose: () => void;
  onStarlinkPresetChange: (preset: StarlinkPreset) => void;
  onToggleBloom: () => void;
  onToggleHighDpi: () => void;
  onToggleAutoRotate: () => void;
  onToggleLabels: () => void;
  onToggleFullscreen: () => void;
  onTriggerScenario: (id: DisasterScenarioId) => void;
  onResetAll: () => void;
}

const SCENARIO_TONE: Record<
  'rose' | 'amber' | 'fuchsia' | 'cyan',
  { card: string; title: string; badge: string }
> = {
  rose: {
    card: 'bg-rose-500/10 hover:bg-rose-500/18 border-rose-500/40',
    title: 'text-rose-200',
    badge: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
  },
  amber: {
    card: 'bg-amber-500/10 hover:bg-amber-500/18 border-amber-500/40',
    title: 'text-amber-200',
    badge: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
  },
  fuchsia: {
    card: 'bg-fuchsia-500/12 hover:bg-fuchsia-500/22 border-fuchsia-400/45',
    title: 'text-fuchsia-200',
    badge: 'bg-fuchsia-500/25 text-fuchsia-100 border-fuchsia-400/55',
  },
  cyan: {
    card: 'bg-cyan-500/10 hover:bg-cyan-500/18 border-cyan-500/40',
    title: 'text-cyan-200',
    badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45',
  },
};

export class SettingsDrawer {
  private readonly host: HTMLElement;
  private readonly callbacks: SettingsDrawerCallbacks;
  private open = false;
  private isFullscreen = false;

  constructor(host: HTMLElement, callbacks: SettingsDrawerCallbacks) {
    this.host = host;
    this.callbacks = callbacks;
  }

  public get isOpen(): boolean {
    return this.open;
  }

  public setOpen(open: boolean, settings: AppSettings, isFullscreen = this.isFullscreen): void {
    this.open = open;
    this.isFullscreen = isFullscreen;
    this.render(settings, isFullscreen);
  }

  public render(settings: AppSettings, isFullscreen = this.isFullscreen): void {
    this.isFullscreen = isFullscreen;
    if (!this.open) {
      this.host.innerHTML = '';
      return;
    }

    const presets: { value: StarlinkPreset; label: string; desc: string }[] = [
      { value: 2500, label: 'Eco 2.5K', desc: '2.500 Satelliten' },
      { value: 6500, label: 'Standard 6.5K', desc: '6.500 Satelliten' },
      { value: 9000, label: 'Ultra 9K', desc: '9.000 Satelliten' },
    ];

    this.host.innerHTML = `
      <div
        id="settings-backdrop"
        class="pointer-events-auto fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-4"
      >
        <div
          id="settings-panel"
          class="noc-glass-strong rounded-2xl w-full max-w-lg max-h-[88dvh] flex flex-col overflow-hidden"
        >
          <div class="px-4 py-3 border-b border-slate-700/60 flex items-center justify-between">
            <div>
              <h2 class="text-sm font-bold tracking-wide text-slate-100">NOC Einstellungen, Szenarien & Anleitung</h2>
              <p class="text-[11px] text-slate-400">Katastrophen-Vorwahlen, Kurzhilfe, Vollbild, 3D-Labels & Starlink</p>
            </div>
            <button
              id="settings-close-btn"
              type="button"
              aria-label="Einstellungen schließen"
              class="w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div class="p-4 space-y-4 noc-scroll text-xs">
            <!-- USER GUIDE / BEDIENUNGSANLEITUNG -->
            <section class="space-y-2">
              <h3 class="font-mono-tech text-[10px] uppercase tracking-widest text-emerald-300">
                📖 Anleitung & Kurzhilfe
              </h3>
              <div class="rounded-xl bg-slate-900/75 border border-emerald-500/25 p-3 space-y-2 text-[11px] text-slate-300 leading-snug">
                ${guideStep('🌍', 'Navigation & Zoom', '1 Finger / Maus ziehen dreht den Globus mit sanfter Trägheit; 2 Finger Pinch oder Mausrad zoomt stufenlos bis auf Meerengen (Suez, Sizilien, Malakka). Im Querformat/Desktop sitzen alle Werkzeuge links und alle Live-Infos rechts neben dem Globus.')}
                ${guideStep('🔍', 'Info-Modus', 'Tippe auf eines der 736+ Seekabel, eine Land-Trasse oder einen IXP-Knoten für Kapazität, Länge, Betreiber und aktuelle Live-Auslastung.')}
                ${guideStep('⚓', 'Kappen-Modus (Störungssimulation)', 'Im Kappen-Modus trennt jeder Tipp Seekabel („Schiffsanker“), Land-Trassen („Baggerbiss“) oder ganze IXP-Rechenzentren. Erneutes Antippen repariert die Leitung wieder. Überlastete Ersatzrouten färben sich live Gelb → Alarm-Rot.')}
                ${guideStep('📡', 'Live-Traceroute (A → B)', 'Wähle eine Schnell-Route (z. B. Frankfurt → Tokio) oder tippe 2 beliebige IXPs auf dem Globus an. Hintergrundkabel dimmen ab (Spotlight), ein Daten-Komet zeigt jeden Hop inkl. Latenz (ms). Kappst du unterwegs ein Kabel, siehst du live die Umleitung & das Latenz-Delta.')}
                ${guideStep('🟠', 'Land-Netz & Smart Zoom-LOD', 'Aktiviert kontinentale Glasfaserkorridore (FLAP-D, Trans-Eurasien TEA/DREAM, USA) und 103 reale IXPs/CLS. Tier-1 Mega-IXPs sind global sichtbar; Regional-Hubs & Landestationen erscheinen beim Hineinzoomen.')}
                ${guideStep('🛰️', 'Starlink LEO & Laser-Backup (ISL)', 'Simuliert 2.500 bis 9.000 Satelliten direkt auf der GPU. Bei Überlast oder Isolation schaltet sich dynamisches Live-Satelliten-Tracking mit automatischem Handover zu — schneller im Vakuum als lange Glasfaser-Umwege, aber mit stark begrenzter Bandbreite.')}
                ${guideStep('🔎', 'Suche, 3D-Labels & Vollbild', 'Über die Suche findest du jedes der 736 Seekabel und alle 103 IXPs mit direktem Kamera-Anflug. Mit ⛶ wechselst du in den Vollbildmodus; als PWA lässt sich die App am Handy direkt auf den Startbildschirm installieren.')}
              </div>
            </section>

            <!-- 8 CURATED DISASTER SCENARIOS -->
            <section class="space-y-2">
              <div class="flex items-center justify-between">
                <h3 class="font-mono-tech text-[10px] uppercase tracking-widest text-rose-300">
                  Katastrophen-Szenarien (${DISASTER_SCENARIOS.length} Vorwahlen)
                </h3>
                <button
                  id="scenario-reset"
                  type="button"
                  class="font-mono-tech text-[10px] px-2 py-0.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer transition"
                >
                  ↺ Alles reparieren
                </button>
              </div>
              <div class="grid grid-cols-1 gap-1.5">
                ${DISASTER_SCENARIOS.map((sc) => {
                  const tone = SCENARIO_TONE[sc.tone];
                  return `
                  <button
                    id="scenario-${sc.id}"
                    data-scenario-id="${sc.id}"
                    type="button"
                    class="w-full text-left px-3 py-2.5 rounded-xl border transition active:scale-[0.99] cursor-pointer ${tone.card}"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold ${tone.title}">${sc.icon} ${sc.title}</span>
                      <span class="font-mono-tech text-[9px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${tone.badge}">
                        ${sc.severity}
                      </span>
                    </div>
                    <div class="text-[10px] text-slate-300 mt-1 leading-snug">
                      ${sc.description}
                    </div>
                  </button>`;
                }).join('')}
              </div>
            </section>

            <!-- GRAPHICS, LABELS, FULLSCREEN & PERFORMANCE -->
            <section class="space-y-2">
              <h3 class="font-mono-tech text-[10px] uppercase tracking-widest text-cyan-300">
                Ansicht, 3D-Labels & 60-FPS Steuerung
              </h3>
              <div class="space-y-1.5">
                ${toggleRow('toggle-labels', 'Smart-LOD 3D-Labels', 'Kollisionsfreie Orts-, Traceroute- & Kabel-Beschriftungen', settings.showLabels)}
                ${toggleRow('toggle-fullscreen', 'Vollbildansicht (Fullscreen)', 'Maximale 3D-Globus-Fläche ohne Browser-Leiste', isFullscreen)}
                ${toggleRow('toggle-bloom', 'Selektiver Neon-Bloom', 'Post-Processing Glow für aktive Datenströme', settings.bloomEnabled)}
                ${toggleRow('toggle-hidpi', 'Retina Pixel-Ratio (bis 2×)', 'Aus = schont mobile GPUs (1.25× Cap)', settings.highDpi)}
                ${toggleRow('toggle-autorotate', 'Globus Auto-Rotation', 'Sanfte Erdrotation im Leerlauf', settings.autoRotate)}
              </div>
            </section>

            <!-- STARLINK PRESET -->
            <section class="space-y-2">
              <div class="flex items-center justify-between">
                <h3 class="font-mono-tech text-[10px] uppercase tracking-widest text-fuchsia-300">
                  Starlink LEO-Konstellation (GPU-Shader)
                </h3>
                <span class="font-mono-tech text-[10px] text-slate-400">0 % CPU-Last</span>
              </div>
              <div class="grid grid-cols-3 gap-1.5">
                ${presets
                  .map(
                    (p) => `
                  <button
                    type="button"
                    data-starlink-preset="${p.value}"
                    class="px-2 py-2 rounded-xl border text-center transition cursor-pointer ${
                      settings.starlinkCount === p.value
                        ? 'bg-fuchsia-500/20 border-fuchsia-400/70 text-fuchsia-100'
                        : 'bg-slate-900/70 border-slate-700/60 text-slate-300 hover:border-slate-500'
                    }"
                  >
                    <div class="font-mono-tech font-bold text-[11px]">${p.label}</div>
                    <div class="text-[9px] text-slate-400 mt-0.5">${p.desc}</div>
                  </button>`
                  )
                  .join('')}
              </div>
            </section>

            <!-- LEGEND -->
            <section class="space-y-2">
              <h3 class="font-mono-tech text-[10px] uppercase tracking-widest text-cyan-300">
                Kapazitäts- & Layer-Legende
              </h3>
              <div class="grid grid-cols-1 gap-1.5 bg-slate-900/65 rounded-xl p-3 border border-slate-800/80">
                ${legendRow('#00F5FF', 'Ultra-Seekabel (≥ 250 Tbps)', 'Amitié, Grace Hopper, Dunant, Bifrost, Firmina')}
                ${legendRow('#00FF9D', 'High-Seekabel (150–249 Tbps)', 'MAREA, 2Africa, PEACE, BlueMed, MIST, IEX')}
                ${legendRow('#3B82F6', 'Medium-Seekabel (80–149 Tbps)', 'SEA-ME-WE 6, JUPITER, Equiano, EllaLink, NO-UK')}
                ${legendRow('#A855F7', 'Regional-Seekabel (< 80 Tbps)', 'FASTER, IMEWE, WACS, EASSy, SAm-1, Southern Cross')}
                <div class="h-px bg-slate-800 my-1"></div>
                ${legendRow('#FFB020', 'Terrestrisches Land-Netz & IXPs', 'DE-CIX, AMS-IX, FLAP-D, TEA/DREAM Eurasien, CLS')}
                ${legendRow('#FF00E5', 'Starlink LEO & Laser-Backup (ISL)', '5 Orbital-Shells (530–570 km) + dynamisches Tracking')}
                ${legendRow('#FACC15', 'Warnung / Aktive Umleitung', 'Erhöhte Ersatzlast (72–95 %)')}
                ${legendRow('#FF2A4B', 'Alarm / Überlast / Kabelbruch', 'Sättigung ≥ 96 % oder gekappte Leitung')}
              </div>
            </section>
          </div>
        </div>
      </div>
    `;

    this.host.querySelector('#settings-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.callbacks.onClose();
    });
    this.host.querySelector('#settings-close-btn')?.addEventListener('click', () =>
      this.callbacks.onClose()
    );

    this.host.querySelectorAll<HTMLButtonElement>('[data-scenario-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.scenarioId as DisasterScenarioId;
        this.callbacks.onTriggerScenario(id);
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-starlink-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.starlinkPreset) as StarlinkPreset;
        this.callbacks.onStarlinkPresetChange(val);
      });
    });

    this.host.querySelector('#toggle-labels')?.addEventListener('click', () =>
      this.callbacks.onToggleLabels()
    );
    this.host.querySelector('#toggle-fullscreen')?.addEventListener('click', () =>
      this.callbacks.onToggleFullscreen()
    );
    this.host.querySelector('#toggle-bloom')?.addEventListener('click', () =>
      this.callbacks.onToggleBloom()
    );
    this.host.querySelector('#toggle-hidpi')?.addEventListener('click', () =>
      this.callbacks.onToggleHighDpi()
    );
    this.host.querySelector('#toggle-autorotate')?.addEventListener('click', () =>
      this.callbacks.onToggleAutoRotate()
    );
    this.host.querySelector('#scenario-reset')?.addEventListener('click', () =>
      this.callbacks.onResetAll()
    );
  }
}

function guideStep(icon: string, title: string, text: string): string {
  return `
    <div class="flex items-start gap-2">
      <span class="text-sm leading-none mt-0.5 shrink-0">${icon}</span>
      <div>
        <span class="font-semibold text-slate-100">${title}:</span>
        <span class="text-slate-300"> ${text}</span>
      </div>
    </div>
  `;
}

function legendRow(color: string, title: string, detail: string): string {
  return `
    <div class="flex items-start gap-2.5">
      <span class="w-3 h-3 rounded-full mt-0.5 shrink-0" style="background:${color}; box-shadow:0 0 8px ${color}"></span>
      <div class="min-w-0">
        <div class="font-semibold text-slate-100 leading-tight">${title}</div>
        <div class="text-[10px] text-slate-400 leading-tight">${detail}</div>
      </div>
    </div>
  `;
}

function toggleRow(id: string, title: string, subtitle: string, checked: boolean): string {
  return `
    <button
      id="${id}"
      type="button"
      class="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-slate-700 transition cursor-pointer text-left"
    >
      <div>
        <div class="font-semibold text-slate-100">${title}</div>
        <div class="text-[10px] text-slate-400">${subtitle}</div>
      </div>
      <span class="relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-cyan-500/80' : 'bg-slate-700'
      }">
        <span class="inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-0.5 ${
          checked ? 'translate-x-4.5' : 'translate-x-0.5'
        }"></span>
      </span>
    </button>
  `;
}
