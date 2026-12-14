# GLOBAL NET-OPS — Interaktive 3D-Visualisierung des weltweiten Internets

Eine installierbare Mobile-First 3D-PWA (Vite + TypeScript + Three.js + Tailwind CSS), die zeigt, wie das weltweite Internet physisch funktioniert:

- **736+ reale TeleGeography-Unterseekabel** (Slerp-unterteilt, 4 Neon-Kapazitätsklassen, GLSL-Lichtstrom-Shader) inkl. **38 interaktiver Haupt-Backbones** (*Amitié, Grace Hopper, Dunant, MAREA, 2Africa, SEA-ME-WE 6, PEACE, Bifrost, Echo, Firmina* u. v. m.)
- **Zuschaltbares Terrestrisches Land-Netz** in Neon-Amber mit **103 realen IXP- & CLS-Knoten** (DE-CIX, AMS-IX, LINX, Equinix Ashburn, IX.br, JPIX u. a.) inkl. Smart-Zoom-LOD und realen Kontinental-Korridoren (FLAP-D, TEA/DREAM Eurasien, US-Transkontinental)
- **GPU-basierte Starlink-LEO-Megakonstellation** (2.500 / 6.500 / 9.000 Satelliten in 5 realen Orbital-Shells bei 0 % CPU-Last) inkl. Zoom-Laser-Mesh und dynamischem **Neon-Magenta-Laser-Backup (ISL)**
- **Live-Störungssimulation** (Kabelbruch, Baggerbiss, IXP-Ausfall) mit Echtzeit-Multi-Path-Dijkstra-Umleitung

## Entwicklung & Build

```bash
npm install
npm run fetch-assets   # Lädt & optimiert TeleGeography, Natural Earth 50m & NASA WebP-Texturen
npm run dev            # Lokaler Dev-Server
npm run build          # TypeScript-Check + Produktions-PWA-Build nach dist/
```
