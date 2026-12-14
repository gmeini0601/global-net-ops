import type { TerrestrialCorridor } from '../types';

/**
 * Real multi-waypoint terrestrial fiber backbone & CLS backhaul corridors.
 * Includes:
 * - European FLAP-D core & Germany/Alps ring
 * - Trans-Eurasian land routes (TEA / DREAM / EPEG / Silk Way) for Red Sea outage rerouting
 * - North America transcontinental East-West & North-South corridors
 * - Egypt/Arabia land bridges, India/China/Japan/Australia/Africa/South America backbones
 * - Direct CLS-to-IXP inland feeders
 */
export const TERRESTRIAL_CORRIDORS: TerrestrialCorridor[] = [
  // ================= EUROPE FLAP-D & GERMAN / ALPINE RING =================
  {
    id: 'eu-fra-ams',
    name: 'FLAP-D Rhein-Korridor (FRA–AMS)',
    fromNodeId: 'fra',
    toNodeId: 'ams',
    capacityTbps: 280,
    lengthKm: 440,
    corridorType: 'backbone',
    operator: 'EUNetworks / Colt / GasLINE',
    region: 'Europa',
    baseLoadTbps: 132,
    waypoints: [
      [50.11, 8.68],
      [50.94, 6.96], // Köln
      [51.23, 6.78], // Düsseldorf
      [52.0, 5.8],
      [52.37, 4.9],
    ],
  },
  {
    id: 'eu-ams-lon',
    name: 'FLAP-D Nordsee-Brücke (AMS–LON)',
    fromNodeId: 'ams',
    toNodeId: 'lon',
    capacityTbps: 240,
    lengthKm: 365,
    corridorType: 'backbone',
    operator: 'EXA / Zayo / Colt',
    region: 'Europa',
    baseLoadTbps: 118,
    waypoints: [
      [52.37, 4.9],
      [52.08, 4.3],
      [51.95, 2.5],
      [51.8, 1.2],
      [51.51, -0.13],
    ],
  },
  {
    id: 'eu-lon-par',
    name: 'Eurotunnel-Trasse (LON–PAR)',
    fromNodeId: 'lon',
    toNodeId: 'par',
    capacityTbps: 220,
    lengthKm: 455,
    corridorType: 'backbone',
    operator: 'Eurotunnel / Zayo / Orange',
    region: 'Europa',
    baseLoadTbps: 108,
    waypoints: [
      [51.51, -0.13],
      [51.08, 1.18], // Folkestone
      [50.95, 1.85], // Calais
      [49.89, 2.3], // Amiens
      [48.86, 2.35],
    ],
  },
  {
    id: 'eu-par-fra',
    name: 'FLAP-D Ost-West (PAR–FRA)',
    fromNodeId: 'par',
    toNodeId: 'fra',
    capacityTbps: 240,
    lengthKm: 575,
    corridorType: 'backbone',
    operator: 'Orange / Telekom / Colt',
    region: 'Europa',
    baseLoadTbps: 114,
    waypoints: [
      [48.86, 2.35],
      [49.25, 4.03], // Reims
      [49.12, 6.18], // Metz
      [49.49, 8.46], // Mannheim
      [50.11, 8.68],
    ],
  },
  {
    id: 'eu-ams-bru-par',
    name: 'Benelux-Achse (AMS–BRU–PAR)',
    fromNodeId: 'ams',
    toNodeId: 'par',
    capacityTbps: 160,
    lengthKm: 510,
    corridorType: 'backbone',
    operator: 'Proximus / KPN / Eurofiber',
    region: 'Europa',
    baseLoadTbps: 72,
    waypoints: [
      [52.37, 4.9],
      [51.22, 4.4], // Antwerpen
      [50.85, 4.35], // Brüssel
      [50.63, 3.06], // Lille
      [48.86, 2.35],
    ],
  },
  {
    id: 'eu-fra-ham-cph-sto',
    name: 'Nord-Europa-Trasse (FRA–HAM–CPH–STO)',
    fromNodeId: 'fra',
    toNodeId: 'sto',
    capacityTbps: 180,
    lengthKm: 1460,
    corridorType: 'backbone',
    operator: 'Arelion / GlobalConnect / Deutsche Telekom',
    region: 'Europa',
    baseLoadTbps: 84,
    waypoints: [
      [50.11, 8.68],
      [52.37, 9.73], // Hannover
      [53.55, 9.99], // Hamburg
      [54.78, 9.43], // Flensburg
      [55.68, 12.57], // Kopenhagen
      [57.7, 14.2],
      [59.33, 18.07],
    ],
  },
  {
    id: 'eu-fra-ber-waw',
    name: 'Mitteleuropa-Ost-Korridor (FRA–BER–WAW)',
    fromNodeId: 'fra',
    toNodeId: 'waw',
    capacityTbps: 170,
    lengthKm: 1120,
    corridorType: 'backbone',
    operator: 'Deutsche Telekom / Orange Polska / EXATEL',
    region: 'Europa',
    baseLoadTbps: 78,
    waypoints: [
      [50.11, 8.68],
      [51.34, 12.37], // Leipzig
      [52.52, 13.41], // Berlin
      [52.41, 16.92], // Posen
      [52.23, 21.01],
    ],
  },
  {
    id: 'eu-fra-muc-vie',
    name: 'Donau-Korridor (FRA–MUC–VIE)',
    fromNodeId: 'fra',
    toNodeId: 'vie',
    capacityTbps: 190,
    lengthKm: 740,
    corridorType: 'backbone',
    operator: 'Deutsche Telekom / A1 / Colt',
    region: 'Europa',
    baseLoadTbps: 88,
    waypoints: [
      [50.11, 8.68],
      [49.45, 11.08], // Nürnberg
      [48.14, 11.58], // München
      [47.8, 13.05], // Salzburg
      [48.3, 14.28], // Linz
      [48.21, 16.37],
    ],
  },
  {
    id: 'eu-fra-zrh-mil',
    name: 'Alpen-Gotthard-Trasse (FRA–ZRH–MIL)',
    fromNodeId: 'fra',
    toNodeId: 'mil',
    capacityTbps: 185,
    lengthKm: 670,
    corridorType: 'backbone',
    operator: 'Swisscom / Retelit / Sparkle',
    region: 'Europa',
    baseLoadTbps: 86,
    waypoints: [
      [50.11, 8.68],
      [48.78, 9.18], // Stuttgart
      [47.56, 7.59], // Basel
      [47.38, 8.54], // Zürich
      [46.55, 8.57], // Gotthard
      [45.46, 9.19],
    ],
  },
  {
    id: 'eu-fra-prg-vie',
    name: 'Böhmen-Ring (FRA–PRG–VIE)',
    fromNodeId: 'fra',
    toNodeId: 'prg',
    capacityTbps: 130,
    lengthKm: 520,
    corridorType: 'backbone',
    operator: 'České Radiokomunikace / Dial Telecom',
    region: 'Europa',
    baseLoadTbps: 58,
    waypoints: [
      [50.11, 8.68],
      [49.79, 9.95],
      [49.75, 13.38], // Pilsen
      [50.08, 14.44],
    ],
  },
  {
    id: 'eu-prg-vie',
    name: 'Mitteleuropa Nord-Süd (PRG–VIE)',
    fromNodeId: 'prg',
    toNodeId: 'vie',
    capacityTbps: 130,
    lengthKm: 330,
    corridorType: 'backbone',
    operator: 'A1 / CETIN',
    region: 'Europa',
    baseLoadTbps: 54,
    waypoints: [
      [50.08, 14.44],
      [49.19, 16.61], // Brünn
      [48.21, 16.37],
    ],
  },
  {
    id: 'eu-par-marseille',
    name: 'Rhône-Med-Korridor (PAR–MRS)',
    fromNodeId: 'par',
    toNodeId: 'cls-marseille',
    capacityTbps: 220,
    lengthKm: 775,
    corridorType: 'cls-backhaul',
    operator: 'Orange / SFR / Zayo',
    region: 'Europa',
    baseLoadTbps: 112,
    waypoints: [
      [48.86, 2.35],
      [47.32, 5.04], // Dijon
      [45.76, 4.84], // Lyon
      [43.95, 4.81], // Avignon
      [43.3, 5.37],
    ],
  },
  {
    id: 'eu-mil-marseille',
    name: 'Ligurien-Küste (MIL–GEN–MRS)',
    fromNodeId: 'mil',
    toNodeId: 'cls-marseille',
    capacityTbps: 170,
    lengthKm: 515,
    corridorType: 'cls-backhaul',
    operator: 'Sparkle / Retelit / Colt',
    region: 'Europa',
    baseLoadTbps: 82,
    waypoints: [
      [45.46, 9.19],
      [44.41, 8.95], // Genua
      [43.7, 7.26], // Nizza
      [43.3, 5.37],
    ],
  },
  {
    id: 'eu-mil-genoa',
    name: 'Genua CLS-Zubringer (MIL–GEN)',
    fromNodeId: 'mil',
    toNodeId: 'cls-genoa',
    capacityTbps: 190,
    lengthKm: 145,
    corridorType: 'cls-backhaul',
    operator: 'Sparkle / Equinix',
    region: 'Europa',
    baseLoadTbps: 92,
    waypoints: [
      [45.46, 9.19],
      [44.9, 8.86],
      [44.41, 8.95],
    ],
  },
  {
    id: 'eu-mil-sicily',
    name: 'Italien-Rückenmark (MIL–ROM–PAL)',
    fromNodeId: 'mil',
    toNodeId: 'cls-sicily',
    capacityTbps: 150,
    lengthKm: 1320,
    corridorType: 'cls-backhaul',
    operator: 'Sparkle / Open Fiber',
    region: 'Europa',
    baseLoadTbps: 74,
    waypoints: [
      [45.46, 9.19],
      [44.49, 11.34], // Bologna
      [41.9, 12.5], // Rom
      [40.85, 14.27], // Neapel
      [38.19, 15.55], // Messina
      [38.12, 13.36],
    ],
  },
  {
    id: 'eu-par-bilbao-mad',
    name: 'Iberien-Atlantik-Zubringer (PAR–BIO–MAD)',
    fromNodeId: 'par',
    toNodeId: 'cls-bilbao',
    capacityTbps: 200,
    lengthKm: 880,
    corridorType: 'cls-backhaul',
    operator: 'Telxius / Orange / Colt',
    region: 'Europa',
    baseLoadTbps: 96,
    waypoints: [
      [48.86, 2.35],
      [47.39, 0.69], // Tours
      [44.84, -0.58], // Bordeaux
      [43.32, -1.98], // San Sebastián
      [43.38, -2.98],
    ],
  },
  {
    id: 'eu-bilbao-mad',
    name: 'Nordspanien-Backhaul (BIO–MAD)',
    fromNodeId: 'cls-bilbao',
    toNodeId: 'mad',
    capacityTbps: 180,
    lengthKm: 400,
    corridorType: 'cls-backhaul',
    operator: 'Telxius / Lyntia',
    region: 'Europa',
    baseLoadTbps: 86,
    waypoints: [
      [43.38, -2.98],
      [42.34, -3.7], // Burgos
      [40.42, -3.7],
    ],
  },
  {
    id: 'eu-mad-lisbon',
    name: 'Iberia-West-Achse (MAD–LIS)',
    fromNodeId: 'mad',
    toNodeId: 'cls-lisbon',
    capacityTbps: 175,
    lengthKm: 625,
    corridorType: 'cls-backhaul',
    operator: 'EllaLink / Telxius / Altice',
    region: 'Europa',
    baseLoadTbps: 82,
    waypoints: [
      [40.42, -3.7],
      [38.88, -6.97], // Badajoz
      [38.64, -9.1],
    ],
  },
  {
    id: 'eu-lon-bude',
    name: 'Cornwall Transatlantik-Zubringer (LON–BUDE)',
    fromNodeId: 'lon',
    toNodeId: 'cls-bude',
    capacityTbps: 320,
    lengthKm: 360,
    corridorType: 'cls-backhaul',
    operator: 'BT Openreach / Vodafone / Zayo',
    region: 'Europa',
    baseLoadTbps: 170,
    waypoints: [
      [51.51, -0.13],
      [51.45, -2.59], // Bristol
      [50.72, -3.53], // Exeter
      [50.83, -4.55],
    ],
  },
  {
    id: 'eu-par-penmarch',
    name: 'Bretagne/Vendée CLS-Zubringer (PAR–PEN)',
    fromNodeId: 'par',
    toNodeId: 'cls-penmarch',
    capacityTbps: 220,
    lengthKm: 450,
    corridorType: 'cls-backhaul',
    operator: 'Orange / Google',
    region: 'Europa',
    baseLoadTbps: 105,
    waypoints: [
      [48.86, 2.35],
      [48.0, 0.2], // Le Mans
      [47.22, -1.55], // Nantes
      [46.72, -1.95],
    ],
  },
  {
    id: 'eu-lon-newcastle',
    name: 'UK Ostküsten-Backbone (LON–NCL)',
    fromNodeId: 'lon',
    toNodeId: 'cls-newcastle',
    capacityTbps: 140,
    lengthKm: 455,
    corridorType: 'cls-backhaul',
    operator: 'Neos Networks / BT',
    region: 'Europa',
    baseLoadTbps: 64,
    waypoints: [
      [51.51, -0.13],
      [52.95, -1.15], // Nottingham
      [53.8, -1.55], // Leeds
      [55.13, -1.51],
    ],
  },
  {
    id: 'eu-stavanger-sto',
    name: 'Skandinavien-Querverbindung (SVG–STO)',
    fromNodeId: 'cls-stavanger',
    toNodeId: 'sto',
    capacityTbps: 120,
    lengthKm: 830,
    corridorType: 'cls-backhaul',
    operator: 'Altibox / GlobalConnect',
    region: 'Europa',
    baseLoadTbps: 48,
    waypoints: [
      [58.97, 5.73],
      [59.91, 10.75], // Oslo
      [59.38, 13.5], // Karlstad
      [59.33, 18.07],
    ],
  },
  {
    id: 'eu-blaabjerg-ham',
    name: 'Jütland Havfrue-Zubringer (ESB–HAM)',
    fromNodeId: 'cls-blaabjerg',
    toNodeId: 'fra',
    capacityTbps: 135,
    lengthKm: 760,
    corridorType: 'cls-backhaul',
    operator: 'Bulk / GlobalConnect',
    region: 'Europa',
    baseLoadTbps: 58,
    waypoints: [
      [55.74, 8.22],
      [54.78, 9.43],
      [53.55, 9.99],
      [52.37, 9.73],
      [50.11, 8.68],
    ],
  },

  // ================= TRANS-EURASIA LAND ROUTES (TEA / DREAM / EPEG / SILK WAY) =================
  {
    id: 'tea-vie-sof-ist',
    name: 'Balkan-Korridor / EPEG West (VIE–SOF–IST)',
    fromNodeId: 'vie',
    toNodeId: 'ist',
    capacityTbps: 140,
    lengthKm: 1580,
    corridorType: 'transcontinental',
    operator: 'Türk Telekom / Deutsche Telekom / A1',
    region: 'Eurasien',
    baseLoadTbps: 62,
    waypoints: [
      [48.21, 16.37],
      [47.5, 19.04], // Budapest
      [44.8, 20.46], // Belgrad
      [42.7, 23.32], // Sofia
      [41.01, 28.98],
    ],
  },
  {
    id: 'tea-ist-tbs-bak',
    name: 'Digital Silk Way / Kaukasus (IST–TBS–BAK)',
    fromNodeId: 'ist',
    toNodeId: 'bak',
    capacityTbps: 115,
    lengthKm: 2180,
    corridorType: 'transcontinental',
    operator: 'AzerTelecom / Caucasus Online / Türk Telekom',
    region: 'Eurasien',
    baseLoadTbps: 46,
    waypoints: [
      [41.01, 28.98],
      [39.93, 32.86], // Ankara
      [41.0, 39.72], // Trabzon
      [41.72, 44.83], // Tiflis
      [40.41, 49.87], // Baku
    ],
  },
  {
    id: 'tea-bak-ala',
    name: 'Trans-Caspian / DREAM Zentralasien (BAK–ALA)',
    fromNodeId: 'bak',
    toNodeId: 'ala',
    capacityTbps: 110,
    lengthKm: 2650,
    corridorType: 'transcontinental',
    operator: 'Kazakhtelecom / AzerTelecom (TransCaspian)',
    region: 'Zentralasien',
    baseLoadTbps: 42,
    waypoints: [
      [40.41, 49.87],
      [43.65, 51.16], // Aktau (Kaspisches Meer)
      [44.85, 65.5], // Kysylorda
      [42.34, 69.59], // Schymkent
      [43.22, 76.85], // Almaty
    ],
  },
  {
    id: 'tea-waw-ala',
    name: 'TEA / DREAM Nord-Trasse (WAW–ALA)',
    fromNodeId: 'waw',
    toNodeId: 'ala',
    capacityTbps: 95,
    lengthKm: 4380,
    corridorType: 'transcontinental',
    operator: 'RETN / MegaFon DREAM / Rostelecom',
    region: 'Eurasien',
    baseLoadTbps: 40,
    waypoints: [
      [52.23, 21.01],
      [53.9, 27.56],
      [55.75, 37.62],
      [53.2, 50.15],
      [51.17, 71.47], // Astana
      [43.22, 76.85],
    ],
  },
  {
    id: 'tea-ala-pek',
    name: 'Seidenstraßen-Glasfaser (ALA–PEK)',
    fromNodeId: 'ala',
    toNodeId: 'pek',
    capacityTbps: 135,
    lengthKm: 3420,
    corridorType: 'transcontinental',
    operator: 'China Telecom / China Unicom / Kazakhtelecom',
    region: 'Zentral–Ostasien',
    baseLoadTbps: 58,
    waypoints: [
      [43.22, 76.85],
      [44.2, 80.4], // Khorgos
      [43.82, 87.61], // Ürümqi
      [36.06, 103.83], // Lanzhou
      [39.9, 116.41], // Peking
    ],
  },
  {
    id: 'tea-ist-dxb',
    name: 'Nahost-Landbrücke (IST–RUH–DXB)',
    fromNodeId: 'ist',
    toNodeId: 'dxb',
    capacityTbps: 120,
    lengthKm: 3250,
    corridorType: 'transcontinental',
    operator: 'STC / Center3 / Türk Telekom (JADI)',
    region: 'Naher Osten',
    baseLoadTbps: 54,
    waypoints: [
      [41.01, 28.98],
      [37.0, 35.32], // Adana
      [31.95, 35.91], // Amman
      [28.4, 36.57],
      [24.71, 46.68], // Riad
      [25.2, 55.27], // Dubai
    ],
  },

  // ================= MIDDLE EAST & EGYPT LAND BRIDGES =================
  {
    id: 'me-egypt-bridge',
    name: 'Ägypten-Landbrücke (ALEX–CAI–SUEZ)',
    fromNodeId: 'cls-alex',
    toNodeId: 'cls-suez',
    capacityTbps: 260,
    lengthKm: 340,
    corridorType: 'cls-backhaul',
    operator: 'Telecom Egypt (Diversified Land Corridor)',
    region: 'Naher Osten',
    baseLoadTbps: 145,
    waypoints: [
      [31.1, 29.74],
      [30.04, 31.24], // Kairo
      [29.97, 32.55], // Suez
    ],
  },
  {
    id: 'me-jeddah-dxb',
    name: 'Arabische Halbinsel-Trasse (JED–RUH–DXB)',
    fromNodeId: 'cls-jeddah',
    toNodeId: 'dxb',
    capacityTbps: 165,
    lengthKm: 1850,
    corridorType: 'backbone',
    operator: 'STC / Etisalat / Center3',
    region: 'Naher Osten',
    baseLoadTbps: 76,
    waypoints: [
      [21.49, 39.19],
      [24.71, 46.68], // Riad
      [25.3, 50.1], // Dammam
      [24.45, 54.37], // Abu Dhabi
      [25.2, 55.27],
    ],
  },
  {
    id: 'me-dxb-mct',
    name: 'Golf-Oman-Korridor (DXB–MCT)',
    fromNodeId: 'dxb',
    toNodeId: 'mct',
    capacityTbps: 140,
    lengthKm: 440,
    corridorType: 'cls-backhaul',
    operator: 'Etisalat / Omantel',
    region: 'Naher Osten',
    baseLoadTbps: 62,
    waypoints: [
      [25.2, 55.27],
      [25.12, 56.33], // Fujairah
      [23.59, 58.38],
    ],
  },

  // ================= NORTH AMERICA TRANSCONTINENTAL =================
  {
    id: 'na-nyc-ash',
    name: 'US-Ostküste I-95 Korridor (NYC–ASH)',
    fromNodeId: 'nyc',
    toNodeId: 'ash',
    capacityTbps: 360,
    lengthKm: 370,
    corridorType: 'backbone',
    operator: 'Zayo / Lumen / Verizon',
    region: 'Nordamerika',
    baseLoadTbps: 182,
    waypoints: [
      [40.71, -74.01],
      [39.95, -75.16], // Philadelphia
      [39.29, -76.61], // Baltimore
      [39.04, -77.49],
    ],
  },
  {
    id: 'na-boston-nyc',
    name: 'New England Backbone (BOS–NYC)',
    fromNodeId: 'cls-boston',
    toNodeId: 'nyc',
    capacityTbps: 240,
    lengthKm: 345,
    corridorType: 'cls-backhaul',
    operator: 'Crown Castle / Zayo',
    region: 'Nordamerika',
    baseLoadTbps: 118,
    waypoints: [
      [42.47, -70.95],
      [41.82, -71.41], // Providence
      [41.3, -72.92], // New Haven
      [40.71, -74.01],
    ],
  },
  {
    id: 'na-wall-nyc',
    name: 'New Jersey CLS-Zubringer (WALL–NYC)',
    fromNodeId: 'cls-wall',
    toNodeId: 'nyc',
    capacityTbps: 260,
    lengthKm: 95,
    corridorType: 'cls-backhaul',
    operator: 'NJFX / Zayo',
    region: 'Nordamerika',
    baseLoadTbps: 124,
    waypoints: [
      [40.17, -74.07],
      [40.48, -74.28],
      [40.71, -74.01],
    ],
  },
  {
    id: 'na-vabeach-ash',
    name: 'Virginia Beach CLS-Zubringer (ORF–ASH)',
    fromNodeId: 'cls-vabeach',
    toNodeId: 'ash',
    capacityTbps: 320,
    lengthKm: 330,
    corridorType: 'cls-backhaul',
    operator: 'Telxius / SummitIG / Zayo',
    region: 'Nordamerika',
    baseLoadTbps: 165,
    waypoints: [
      [36.85, -75.98],
      [37.54, -77.44], // Richmond
      [39.04, -77.49],
    ],
  },
  {
    id: 'na-myrtle-ash',
    name: 'Carolinas CLS-Zubringer (MYR–ASH)',
    fromNodeId: 'cls-myrtle',
    toNodeId: 'ash',
    capacityTbps: 240,
    lengthKm: 720,
    corridorType: 'cls-backhaul',
    operator: 'Google / DC BLOX / Zayo',
    region: 'Nordamerika',
    baseLoadTbps: 112,
    waypoints: [
      [33.69, -78.89],
      [35.78, -78.64], // Raleigh
      [37.54, -77.44],
      [39.04, -77.49],
    ],
  },
  {
    id: 'na-ash-atl-mia',
    name: 'US-Südost-Trasse (ASH–ATL–MIA)',
    fromNodeId: 'ash',
    toNodeId: 'mia',
    capacityTbps: 240,
    lengthKm: 1760,
    corridorType: 'backbone',
    operator: 'AT&T / Lumen / Zayo',
    region: 'Nordamerika',
    baseLoadTbps: 118,
    waypoints: [
      [39.04, -77.49],
      [35.22, -80.84], // Charlotte
      [33.75, -84.39], // Atlanta
      [30.33, -81.66], // Jacksonville
      [25.76, -80.19],
    ],
  },
  {
    id: 'na-nyc-ord-den-sjc',
    name: 'US Transkontinental-Nord (NYC–ORD–DEN–SJC)',
    fromNodeId: 'nyc',
    toNodeId: 'sjc',
    capacityTbps: 300,
    lengthKm: 4720,
    corridorType: 'transcontinental',
    operator: 'Lumen / Zayo / Arelion',
    region: 'Nordamerika',
    baseLoadTbps: 148,
    waypoints: [
      [40.71, -74.01],
      [41.5, -81.69], // Cleveland
      [41.88, -87.63], // Chicago
      [41.25, -95.93], // Omaha
      [39.74, -104.99], // Denver
      [40.76, -111.89], // Salt Lake City
      [37.34, -121.89],
    ],
  },
  {
    id: 'na-ash-dfw-lax',
    name: 'US Transkontinental-Süd (ASH–DFW–LAX)',
    fromNodeId: 'ash',
    toNodeId: 'lax',
    capacityTbps: 280,
    lengthKm: 4250,
    corridorType: 'transcontinental',
    operator: 'AT&T / Verizon / Zayo',
    region: 'Nordamerika',
    baseLoadTbps: 136,
    waypoints: [
      [39.04, -77.49],
      [36.16, -86.78], // Nashville
      [32.78, -96.8], // Dallas
      [31.76, -106.49], // El Paso
      [33.45, -112.07], // Phoenix
      [34.05, -118.24],
    ],
  },
  {
    id: 'na-sea-hil-sjc-lax',
    name: 'US-Westküste I-5 Korridor (SEA–HIL–SJC–LAX)',
    fromNodeId: 'cls-hillsboro',
    toNodeId: 'sjc',
    capacityTbps: 260,
    lengthKm: 980,
    corridorType: 'cls-backhaul',
    operator: 'Wave / Zayo / Lumen',
    region: 'Nordamerika',
    baseLoadTbps: 124,
    waypoints: [
      [43.12, -124.41],
      [42.33, -122.87],
      [38.58, -121.49], // Sacramento
      [37.34, -121.89],
    ],
  },
  {
    id: 'na-sjc-lax',
    name: 'Kalifornien-Achse (SJC–LAX)',
    fromNodeId: 'sjc',
    toNodeId: 'lax',
    capacityTbps: 310,
    lengthKm: 550,
    corridorType: 'backbone',
    operator: 'Equinix / Zayo / AT&T',
    region: 'Nordamerika',
    baseLoadTbps: 152,
    waypoints: [
      [37.34, -121.89],
      [36.74, -119.78], // Fresno
      [35.37, -119.02], // Bakersfield
      [34.05, -118.24],
    ],
  },

  // ================= ASIA / INDIA / JAPAN / AUSTRALIA =================
  {
    id: 'as-pek-sha-hkg',
    name: 'China Ost-Backbone (PEK–SHA–HKG)',
    fromNodeId: 'pek',
    toNodeId: 'hkg',
    capacityTbps: 260,
    lengthKm: 2450,
    corridorType: 'backbone',
    operator: 'China Telecom / China Unicom / CMCC',
    region: 'Ostasien',
    baseLoadTbps: 128,
    waypoints: [
      [39.9, 116.41],
      [36.65, 117.12], // Jinan
      [31.23, 121.47], // Shanghai
      [28.23, 112.94], // Changsha
      [23.13, 113.26], // Guangzhou
      [22.32, 114.17],
    ],
  },
  {
    id: 'as-sha-sel-tyo',
    name: 'Ostasien-Bogen (PEK–SEL)',
    fromNodeId: 'pek',
    toNodeId: 'sel',
    capacityTbps: 150,
    lengthKm: 1180,
    corridorType: 'backbone',
    operator: 'KT / SKB / China Unicom',
    region: 'Ostasien',
    baseLoadTbps: 72,
    waypoints: [
      [39.9, 116.41],
      [38.91, 121.61], // Dalian
      [37.57, 126.98],
    ],
  },
  {
    id: 'as-chikura-tyo',
    name: 'Tokio Pazifik-CLS-Zubringer (CHK–TYO)',
    fromNodeId: 'cls-chikura',
    toNodeId: 'tyo',
    capacityTbps: 340,
    lengthKm: 120,
    corridorType: 'cls-backhaul',
    operator: 'NTT / KDDI / SoftBank',
    region: 'Ostasien',
    baseLoadTbps: 175,
    waypoints: [
      [34.98, 139.95],
      [35.35, 139.92],
      [35.68, 139.65],
    ],
  },
  {
    id: 'as-bom-del-maa',
    name: 'Indien Golden-Quadrilateral (BOM–DEL–MAA)',
    fromNodeId: 'bom',
    toNodeId: 'cls-kochi',
    capacityTbps: 160,
    lengthKm: 1380,
    corridorType: 'backbone',
    operator: 'Bharti Airtel / Tata / Reliance Jio',
    region: 'Südasien',
    baseLoadTbps: 76,
    waypoints: [
      [19.08, 72.88],
      [18.52, 73.86], // Pune
      [12.97, 77.59], // Bangalore
      [9.93, 76.27], // Kochi
    ],
  },
  {
    id: 'as-karachi-bom',
    name: 'Südasien West-Brücke (KHI–DEL–BOM)',
    fromNodeId: 'cls-karachi',
    toNodeId: 'bom',
    capacityTbps: 95,
    lengthKm: 1180,
    corridorType: 'backbone',
    operator: 'TWA / Tata / Airtel',
    region: 'Südasien',
    baseLoadTbps: 42,
    waypoints: [
      [24.86, 67.0],
      [23.02, 72.57], // Ahmedabad
      [19.08, 72.88],
    ],
  },
  {
    id: 'au-per-syd',
    name: 'Australien Transkontinental (PER–MEL–SYD)',
    fromNodeId: 'per',
    toNodeId: 'syd',
    capacityTbps: 120,
    lengthKm: 3980,
    corridorType: 'transcontinental',
    operator: 'Telstra / Vocus / Optus',
    region: 'Ozeanien',
    baseLoadTbps: 54,
    waypoints: [
      [-31.95, 115.86],
      [-31.7, 128.0], // Nullarbor
      [-34.93, 138.6], // Adelaide
      [-37.81, 144.96], // Melbourne
      [-33.87, 151.21],
    ],
  },

  // ================= SOUTH AMERICA & AFRICA INLAND =================
  {
    id: 'sa-fort-sao',
    name: 'Brasilien Atlantik-Trasse (FOR–RIO–SAO)',
    fromNodeId: 'cls-fortaleza',
    toNodeId: 'sao',
    capacityTbps: 190,
    lengthKm: 3050,
    corridorType: 'backbone',
    operator: 'V.tal / Telxius / GlobeNet',
    region: 'Südamerika',
    baseLoadTbps: 92,
    waypoints: [
      [-3.73, -38.53],
      [-8.05, -34.88], // Recife
      [-12.97, -38.5], // Salvador
      [-22.91, -43.17], // Rio
      [-23.55, -46.63],
    ],
  },
  {
    id: 'sa-santos-sao',
    name: 'São Paulo CLS-Zubringer (STS–SAO)',
    fromNodeId: 'cls-santos',
    toNodeId: 'sao',
    capacityTbps: 240,
    lengthKm: 85,
    corridorType: 'cls-backhaul',
    operator: 'V.tal / Telxius / Equinix',
    region: 'Südamerika',
    baseLoadTbps: 118,
    waypoints: [
      [-24.01, -46.4],
      [-23.75, -46.52],
      [-23.55, -46.63],
    ],
  },
  {
    id: 'sa-sao-toninas',
    name: 'Mercosur-Korridor (SAO–BUE–TON)',
    fromNodeId: 'sao',
    toNodeId: 'cls-toninas',
    capacityTbps: 130,
    lengthKm: 2260,
    corridorType: 'backbone',
    operator: 'Internexa / Telecom Argentina / Silica',
    region: 'Südamerika',
    baseLoadTbps: 58,
    waypoints: [
      [-23.55, -46.63],
      [-30.03, -51.22], // Porto Alegre
      [-34.9, -56.16], // Montevideo
      [-34.6, -58.38], // Buenos Aires
      [-36.49, -56.7],
    ],
  },
  {
    id: 'sa-bue-valparaiso',
    name: 'Anden-Glasfaserquerung (TON–SCL–VAL)',
    fromNodeId: 'cls-toninas',
    toNodeId: 'cls-valparaiso',
    capacityTbps: 110,
    lengthKm: 1580,
    corridorType: 'transcontinental',
    operator: 'Silica Networks / Gtd / Entel',
    region: 'Südamerika',
    baseLoadTbps: 48,
    waypoints: [
      [-36.49, -56.7],
      [-34.6, -58.38],
      [-32.89, -68.85], // Mendoza
      [-33.45, -70.67], // Santiago
      [-33.05, -71.61],
    ],
  },
  {
    id: 'af-za-ring',
    name: 'Südafrika NLD-Backbone (CPT–JNB–MTZ)',
    fromNodeId: 'cls-melkbos',
    toNodeId: 'cls-mtunzini',
    capacityTbps: 145,
    lengthKm: 2040,
    corridorType: 'backbone',
    operator: 'Openserve / Liquid Intelligent / Teraco',
    region: 'Afrika',
    baseLoadTbps: 66,
    waypoints: [
      [-33.73, 18.44],
      [-33.92, 18.42], // Kapstadt
      [-29.12, 26.21], // Bloemfontein
      [-26.2, 28.05], // Johannesburg
      [-28.96, 31.75], // Mtunzini
    ],
  },
  {
    id: 'af-melkbos-jnb',
    name: 'Kapstadt–Johannesburg Core (CPT–JNB)',
    fromNodeId: 'cls-melkbos',
    toNodeId: 'jnb',
    capacityTbps: 140,
    lengthKm: 1420,
    corridorType: 'cls-backhaul',
    operator: 'Liquid / DFA / Teraco',
    region: 'Afrika',
    baseLoadTbps: 62,
    waypoints: [
      [-33.73, 18.44],
      [-32.35, 22.58],
      [-29.12, 26.21],
      [-26.2, 28.05],
    ],
  },
  {
    id: 'af-jnb-mtunzini',
    name: 'Johannesburg–Mtunzini CLS-Link (JNB–MTZ)',
    fromNodeId: 'jnb',
    toNodeId: 'cls-mtunzini',
    capacityTbps: 130,
    lengthKm: 620,
    corridorType: 'cls-backhaul',
    operator: 'SEACOM / WIOCC / Openserve',
    region: 'Afrika',
    baseLoadTbps: 56,
    waypoints: [
      [-26.2, 28.05],
      [-27.8, 29.9],
      [-28.96, 31.75],
    ],
  },
  {
    id: 'af-luanda-jnb',
    name: 'Südliches Afrika West-Süd (LUA–JNB)',
    fromNodeId: 'cls-luanda',
    toNodeId: 'jnb',
    capacityTbps: 65,
    lengthKm: 3180,
    corridorType: 'transcontinental',
    operator: 'Liquid / Paratus / Angola Cables',
    region: 'Afrika',
    baseLoadTbps: 24,
    waypoints: [
      [-8.84, 13.29],
      [-17.8, 15.9],
      [-22.56, 17.08], // Windhoek
      [-24.62, 25.92], // Gaborone
      [-26.2, 28.05],
    ],
  },
];

export const TERRESTRIAL_CORRIDOR_MAP: Map<string, TerrestrialCorridor> = new Map(
  TERRESTRIAL_CORRIDORS.map((c) => [c.id, c])
);
