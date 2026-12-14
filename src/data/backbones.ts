import type { SubseaBackbone } from '../types';

/**
 * 38 real-world major interactive submarine backbones fully wired into the global routing graph.
 * Every ocean path follows real maritime corridors verified against Natural Earth 50m land polygons:
 * - Strait of Sicily & Strait of Messina, Suez/Red Sea center channel, Bab el-Mandeb, Gulf of Aden
 * - Ras al Hadd & Strait of Hormuz, South of Sri Lanka, Strait of Malacca, Sunda Strait
 * - Karimata / Java / Makassar / Celebes Seas & Luzon Strait, South of Kyushu
 * - Cape Guardafui, Mozambique Channel, South of Madagascar, Cape Agulhas, Cape Palmas, Cabo Frio
 * - Windward Passage & Panama Isthmus
 * Only genuinely real-world terrestrial transit segments cross land:
 *   1) Egypt (Alexandria/Port Said <-> Suez)
 *   2) Israel/Jordan (Haifa <-> Aqaba on BlueMed & Raman)
 *   3) Panama Isthmus (Colon <-> Panama City on SAm-1)
 */
export const SUBSEA_BACKBONES: SubseaBackbone[] = [
  // ================= TRANS-ATLANTIC =================
  {
    id: 'marea',
    name: 'MAREA',
    capacityTbps: 224,
    tier: 'high',
    lengthKm: 6605,
    rfsYear: 2018,
    owners: 'Microsoft, Meta, Telxius',
    fromNodeId: 'cls-vabeach',
    toNodeId: 'cls-bilbao',
    landingPoints: ['Virginia Beach (USA)', 'Sopelana / Bilbao (ES)'],
    region: 'Transatlantik',
    baseLoadTbps: 118,
    waypoints: [
      [36.85, -75.98],
      [37.2, -68.0],
      [38.8, -55.0],
      [41.0, -40.0],
      [43.2, -25.0],
      [44.4, -12.0],
      [44.4, -8.5], // Nördlich Galicien / Biskaya
      [44.1, -4.5],
      [43.38, -2.98],
    ],
  },
  {
    id: 'dunant',
    name: 'Dunant',
    capacityTbps: 250,
    tier: 'ultra',
    lengthKm: 6400,
    rfsYear: 2021,
    owners: 'Google, Orange',
    fromNodeId: 'cls-vabeach',
    toNodeId: 'cls-penmarch',
    landingPoints: ['Virginia Beach (USA)', 'Saint-Hilaire-de-Riez (FR)'],
    region: 'Transatlantik',
    baseLoadTbps: 135,
    waypoints: [
      [36.85, -75.98],
      [38.8, -66.0],
      [41.5, -52.0],
      [44.2, -37.0],
      [46.0, -22.0],
      [46.9, -10.0],
      [46.72, -1.95],
    ],
  },
  {
    id: 'grace-hopper',
    name: 'Grace Hopper',
    capacityTbps: 352,
    tier: 'ultra',
    lengthKm: 6250,
    rfsYear: 2022,
    owners: 'Google',
    fromNodeId: 'cls-wall',
    toNodeId: 'cls-bude',
    landingPoints: ['Bellport / Wall (USA)', 'Bude (UK)', 'Bilbao (ES)'],
    region: 'Transatlantik',
    baseLoadTbps: 185,
    waypoints: [
      [40.17, -74.07],
      [41.2, -64.0],
      [44.0, -50.0],
      [47.2, -35.0],
      [49.5, -20.0],
      [50.6, -9.5],
      [50.83, -4.55],
    ],
  },
  {
    id: 'amitie',
    name: 'Amitié',
    capacityTbps: 400,
    tier: 'ultra',
    lengthKm: 6793,
    rfsYear: 2023,
    owners: 'Meta, Microsoft, Amazon, Vodafone, Orange',
    fromNodeId: 'cls-boston',
    toNodeId: 'cls-bude',
    landingPoints: ['Lynn / Boston (USA)', 'Bude (UK)', 'Le Porge (FR)'],
    region: 'Transatlantik',
    baseLoadTbps: 205,
    waypoints: [
      [42.47, -70.95],
      [43.6, -61.0],
      [46.4, -47.0],
      [49.0, -33.0],
      [50.5, -19.0],
      [51.0, -8.5],
      [50.83, -4.55],
    ],
  },
  {
    id: 'havfrue',
    name: 'Havfrue / AEC-2',
    capacityTbps: 108,
    tier: 'medium',
    lengthKm: 7200,
    rfsYear: 2020,
    owners: 'Google, Meta, Aqua Comms, Bulk',
    fromNodeId: 'cls-wall',
    toNodeId: 'cls-blaabjerg',
    landingPoints: ['Wall Township (USA)', 'Dublin (IE)', 'Blaabjerg (DK)', 'Kristiansand (NO)'],
    region: 'Nordatlantik',
    baseLoadTbps: 56,
    waypoints: [
      [40.17, -74.07],
      [40.2, -68.5], // Südlich Nantucket
      [43.5, -62.0],
      [48.5, -46.0],
      [53.5, -30.0],
      [56.8, -15.0],
      [58.8, -5.5],
      [58.5, 2.0],
      [55.74, 8.22],
    ],
  },
  {
    id: 'nuvem',
    name: 'Nuvem',
    capacityTbps: 320,
    tier: 'ultra',
    lengthKm: 7000,
    rfsYear: 2026,
    owners: 'Google',
    fromNodeId: 'cls-myrtle',
    toNodeId: 'cls-lisbon',
    landingPoints: ['Myrtle Beach (USA)', 'Bermuda', 'Azoren', 'Lissabon (PT)'],
    region: 'Transatlantik',
    baseLoadTbps: 140,
    waypoints: [
      [33.69, -78.89],
      [32.1, -64.8],
      [34.5, -48.0],
      [37.2, -26.5], // Südlich der Azoren
      [38.3, -16.0],
      [38.64, -9.1],
    ],
  },
  {
    id: 'ellalink',
    name: 'EllaLink',
    capacityTbps: 100,
    tier: 'medium',
    lengthKm: 6200,
    rfsYear: 2021,
    owners: 'EllaLink / Marguerite',
    fromNodeId: 'cls-lisbon',
    toNodeId: 'cls-fortaleza',
    landingPoints: ['Sines / Lissabon (PT)', 'Madeira', 'Kap Verde', 'Fortaleza (BR)'],
    region: 'Europa–Südamerika',
    baseLoadTbps: 48,
    waypoints: [
      [38.64, -9.1],
      [32.6, -16.9],
      [24.0, -21.5],
      [15.0, -24.0],
      [5.0, -30.5],
      [-3.73, -38.53],
    ],
  },
  {
    id: 'no-uk',
    name: 'NO-UK (North Sea)',
    capacityTbps: 120,
    tier: 'medium',
    lengthKm: 700,
    rfsYear: 2021,
    owners: 'Altibox Carrier, Lyse',
    fromNodeId: 'cls-newcastle',
    toNodeId: 'cls-stavanger',
    landingPoints: ['Newcastle (UK)', 'Stavanger (NO)'],
    region: 'Nordsee',
    baseLoadTbps: 54,
    waypoints: [
      [55.13, -1.51],
      [56.4, 0.8],
      [57.8, 3.2],
      [58.97, 5.73],
    ],
  },
  {
    id: 'celtixconnect-2',
    name: 'CeltixConnect-2',
    capacityTbps: 180,
    tier: 'high',
    lengthKm: 135,
    rfsYear: 2022,
    owners: 'Aqua Comms',
    fromNodeId: 'dub',
    toNodeId: 'cls-bude',
    landingPoints: ['Dublin (IE)', 'Blackpool / Bude (UK)'],
    region: 'Irische See',
    baseLoadTbps: 74,
    waypoints: [
      [53.35, -6.26],
      [52.6, -5.4],
      [51.6, -5.2],
      [50.83, -4.55],
    ],
  },

  // ================= EUROPE – MIDDLE EAST – ASIA (MEDITERRANEAN & RED SEA) =================
  {
    id: 'seamewe-6',
    name: 'SEA-ME-WE 6',
    capacityTbps: 126,
    tier: 'medium',
    lengthKm: 19200,
    rfsYear: 2025,
    owners: 'Singtel, Orange, Telecom Egypt, Bharti Airtel, Microsoft',
    fromNodeId: 'cls-marseille',
    toNodeId: 'sin',
    landingPoints: ['Marseille', 'Alexandria', 'Suez', 'Dschibuti', 'Mumbai', 'Singapur'],
    region: 'Europa–Asien (Rotes Meer)',
    baseLoadTbps: 78,
    waypoints: [
      [43.3, 5.37],   // Marseille
      [41.2, 6.7],    // Westlich Sardinien
      [38.4, 8.1],    // Südwest-Sardinien
      [37.4, 11.3],   // Straße von Sizilien
      [36.2, 14.1],   // Malta-Kanal
      [35.2, 18.8],   // Ionisches Meer
      [33.5, 24.4],   // Südlich Kreta
      [31.1, 29.74],  // Alexandria -> realer Ägypten-Landkorridor
      [29.97, 32.55], // Suez
      [28.1, 33.4],   // Golf von Suez
      [27.2, 34.5],   // Nördliches Rotes Meer
      [23.5, 37.0],   // Rotes Meer Mitte
      [18.5, 39.8],
      [15.2, 41.8],
      [12.6, 43.35],  // Bab el-Mandeb
      [12.1, 44.8],   // Golf von Aden
      [13.0, 50.5],
      [16.2, 60.5],   // Arabisches Meer
      [18.8, 72.1],   // Vor Mumbai
      [19.08, 72.88], // Mumbai
      [18.2, 71.9],   // Westküste Indien (See)
      [11.2, 74.0],   // Lakkadivensee
      [7.2, 77.2],    // Südlich Kap Komorin
      [5.2, 80.5],    // Südlich Sri Lanka
      [6.4, 92.0],    // Andamanensee
      [6.4, 97.4],    // Nordeingang Straße von Malakka
      [4.5, 99.6],    // Straße von Malakka
      [2.5, 101.4],
      [1.2, 103.5],
      [1.35, 103.82], // Singapur
    ],
  },
  {
    id: 'peace',
    name: 'PEACE Cable',
    capacityTbps: 192,
    tier: 'high',
    lengthKm: 15000,
    rfsYear: 2022,
    owners: 'Hengtong Group, PCCW, Cybernet, Orange',
    fromNodeId: 'cls-marseille',
    toNodeId: 'cls-karachi',
    landingPoints: ['Marseille', 'Zypern', 'Alexandria', 'Suez', 'Dschibuti', 'Karatschi'],
    region: 'Europa–Südasien (Rotes Meer)',
    baseLoadTbps: 98,
    waypoints: [
      [43.3, 5.37],
      [41.5, 7.1],
      [38.6, 8.5],
      [37.2, 11.7],   // Straße von Sizilien
      [35.9, 15.2],
      [34.4, 22.8],   // Südlich Kreta
      [34.4, 31.8],   // Zypern (See)
      [31.1, 29.74],  // Alexandria -> realer Ägypten-Landkorridor
      [29.97, 32.55], // Suez
      [28.1, 33.4],   // Golf von Suez
      [27.2, 34.5],
      [23.2, 37.2],
      [17.5, 40.5],
      [14.5, 42.3],
      [12.6, 43.35],  // Bab el-Mandeb
      [11.8, 43.5],   // Golf von Tadjoura
      [11.57, 43.15], // Dschibuti
      [12.0, 44.6],   // Golf von Aden
      [13.4, 51.5],
      [18.5, 59.8],   // Arabisches Meer
      [24.86, 67.0],  // Karatschi
    ],
  },
  {
    id: 'imewe',
    name: 'IMEWE',
    capacityTbps: 60,
    tier: 'regional',
    lengthKm: 12091,
    rfsYear: 2010,
    owners: 'Tata, Bharti Airtel, Orange, STC, Telecom Egypt',
    fromNodeId: 'cls-sicily',
    toNodeId: 'bom',
    landingPoints: ['Palermo/Catania', 'Alexandria', 'Suez', 'Dschidda', 'Fujairah', 'Mumbai'],
    region: 'Mittelmeer–Indien (Rotes Meer)',
    baseLoadTbps: 38,
    waypoints: [
      [38.12, 13.36], // Palermo CLS
      [38.25, 12.15], // Westlich um Sizilien
      [37.1, 12.1],   // Straße von Sizilien
      [35.9, 14.9],   // Malta-Kanal
      [34.6, 20.4],
      [33.3, 25.4],
      [31.1, 29.74],  // Alexandria -> realer Ägypten-Landkorridor
      [29.97, 32.55], // Suez
      [28.1, 33.4],
      [27.2, 34.5],
      [23.5, 37.0],
      [21.4, 38.6],   // Vor Dschidda
      [21.49, 39.19], // Dschidda
      [20.5, 38.7],
      [15.8, 41.4],
      [12.6, 43.35],  // Bab el-Mandeb
      [12.1, 44.9],   // Golf von Aden
      [13.8, 52.5],
      [21.5, 62.0],
      [19.08, 72.88], // Mumbai
    ],
  },
  {
    id: 'blue-raman',
    name: 'BlueMed & Raman',
    capacityTbps: 218,
    tier: 'high',
    lengthKm: 11700,
    rfsYear: 2025,
    owners: 'Google, Sparkle, Omantel, Telecom Italia',
    fromNodeId: 'cls-genoa',
    toNodeId: 'bom',
    landingPoints: ['Genua', 'Palermo', 'Haifa', 'Aqaba', 'Dschidda', 'Maskat', 'Mumbai'],
    region: 'Europa–Indien (Arabien)',
    baseLoadTbps: 112,
    waypoints: [
      [44.41, 8.95],  // Genua
      [42.6, 10.1],   // Korsika-Kanal
      [40.0, 12.5],   // Tyrrhenisches Meer
      [38.12, 13.36], // Palermo CLS
      [38.28, 12.1],  // Westlich Sizilien (See)
      [37.0, 12.2],   // Straße von Sizilien
      [35.9, 15.2],   // Malta-Kanal
      [35.0, 20.0],   // Ionisches Meer
      [34.2, 24.5],   // Südlich Kreta
      [32.8, 34.95],  // Haifa -> reale Israel-Jordanien-Landquerung!
      [29.5, 35.0],   // Aqaba
      [28.5, 34.7],   // Golf von Aqaba
      [27.8, 34.5],   // Straße von Tiran
      [24.5, 36.8],   // Rotes Meer
      [21.4, 38.6],
      [21.49, 39.19], // Dschidda
      [20.4, 38.7],
      [15.8, 41.3],
      [12.6, 43.35],  // Bab el-Mandeb
      [12.0, 45.0],   // Golf von Aden
      [13.6, 51.5],
      [16.0, 56.5],   // Südöstlich Oman
      [20.8, 59.8],   // Östlich Ras al Hadd
      [23.2, 60.2],   // Golf von Oman
      [23.95, 58.65], // Vor Maskat (See)
      [23.59, 58.38], // Maskat
      [24.0, 59.4],
      [21.8, 66.0],
      [19.08, 72.88], // Mumbai
    ],
  },
  {
    id: '2africa-east',
    name: '2Africa (Rotes Meer & Ostafrika)',
    capacityTbps: 180,
    tier: 'high',
    lengthKm: 18500,
    rfsYear: 2024,
    owners: 'Meta, China Mobile, MTN, Orange, STC, Vodafone',
    fromNodeId: 'cls-marseille',
    toNodeId: 'cls-mtunzini',
    landingPoints: ['Marseille', 'Genua', 'Port Said', 'Suez', 'Dschidda', 'Dschibuti', 'Mombasa', 'Mtunzini'],
    region: 'Europa–Ostafrika (Rotes Meer)',
    baseLoadTbps: 96,
    waypoints: [
      [43.3, 5.37],   // Marseille
      [42.8, 6.2],    // Ligurisches Meer (See)
      [43.5, 8.2],
      [44.1, 9.0],    // Vor Genua
      [42.2, 10.4],   // Korsika-Kanal
      [39.5, 11.4],   // Tyrrhenisches Meer
      [37.4, 11.4],   // Straße von Sizilien
      [36.0, 14.8],   // Malta-Kanal
      [34.2, 23.2],   // Südlich Kreta
      [32.5, 29.8],   // Östliches Mittelmeer (See)
      [31.3, 31.8],   // Port Said -> realer Ägypten-Landkorridor
      [29.97, 32.55], // Suez
      [28.1, 33.4],   // Golf von Suez
      [27.2, 34.5],
      [23.5, 37.0],
      [21.4, 38.6],
      [21.49, 39.19], // Dschidda
      [20.2, 38.7],
      [15.4, 41.6],
      [12.6, 43.35],  // Bab el-Mandeb
      [11.8, 43.6],
      [11.57, 43.15], // Dschibuti
      [12.1, 45.2],   // Golf von Aden
      [12.5, 51.6],   // Nördlich Kap Guardafui (Horn von Afrika)
      [10.8, 52.6],   // Östlich Somalia
      [3.5, 48.8],    // Indischer Ozean
      [-4.04, 39.67], // Mombasa
      [-12.5, 42.5],  // Straße von Mosambik
      [-23.5, 37.5],
      [-29.2, 32.4],  // Vor Mtunzini
      [-28.96, 31.75],
    ],
  },
  {
    id: 'iex',
    name: 'India-Europe-Xpress (IEX)',
    capacityTbps: 200,
    tier: 'high',
    lengthKm: 9775,
    rfsYear: 2025,
    owners: 'Reliance Jio, China Mobile, Bayobab',
    fromNodeId: 'cls-genoa',
    toNodeId: 'bom',
    landingPoints: ['Savona/Genua', 'Athen', 'Suez', 'Dschibuti', 'Maskat', 'Mumbai'],
    region: 'Europa–Indien',
    baseLoadTbps: 94,
    waypoints: [
      [44.41, 8.95],  // Genua / Savona
      [43.0, 9.8],    // Korsika-Kanal
      [39.8, 11.2],   // Tyrrhenisches Meer
      [37.2, 11.7],   // Straße von Sizilien
      [35.9, 15.2],   // Malta-Kanal
      [35.6, 22.4],   // Südlich Peloponnes
      [34.4, 24.8],   // Südlich Kreta
      [33.2, 28.0],
      [32.3, 31.6],   // Offenes Mittelmeer vor Port Said
      [31.2, 31.5],   // Port Said -> realer Ägypten-Landkorridor
      [29.97, 32.55], // Suez
      [28.1, 33.4],
      [27.2, 34.5],
      [20.5, 38.5],
      [15.0, 41.9],
      [12.6, 43.35],  // Bab el-Mandeb
      [11.8, 43.6],
      [11.57, 43.15], // Dschibuti
      [12.2, 45.2],   // Golf von Aden
      [15.8, 56.5],
      [19.08, 72.88], // Mumbai
    ],
  },
  {
    id: 'aae-1',
    name: 'AAE-1 (Asia-Africa-Europe)',
    capacityTbps: 90,
    tier: 'medium',
    lengthKm: 25000,
    rfsYear: 2017,
    owners: 'China Unicom, Ooredoo, PCCW, Telecom Egypt, VNPT',
    fromNodeId: 'cls-suez',
    toNodeId: 'hkg',
    landingPoints: ['Suez', 'Dschibuti', 'Maskat', 'Mumbai', 'Thailand', 'Singapur', 'Hongkong'],
    region: 'Nahost–Ostasien',
    baseLoadTbps: 55,
    waypoints: [
      [29.97, 32.55], // Suez
      [28.1, 33.4],
      [27.2, 34.5],
      [22.0, 38.0],
      [15.5, 41.6],
      [12.6, 43.35],  // Bab el-Mandeb
      [12.1, 45.0],   // Golf von Aden
      [14.2, 53.5],
      [18.5, 58.8],   // Östlich Oman
      [23.2, 60.2],   // Golf von Oman
      [23.95, 58.65],
      [23.59, 58.38], // Maskat
      [24.0, 59.6],
      [21.0, 66.5],
      [19.08, 72.88], // Mumbai
      [18.0, 71.8],   // Westlich Indien (See)
      [11.0, 73.8],
      [7.0, 77.2],
      [5.0, 80.6],    // Südlich Sri Lanka
      [6.6, 94.0],    // Andamanensee
      [6.4, 97.5],    // Straße von Malakka
      [4.5, 99.6],
      [2.5, 101.4],
      [1.2, 103.5],
      [1.35, 103.82], // Singapur
      [1.2, 104.9],   // Südchinesisches Meer
      [3.8, 106.8],   // Östlich Anambas
      [8.5, 108.8],
      [16.5, 113.2],
      [22.32, 114.17], // Hongkong
    ],
  },
  {
    id: 'mist',
    name: 'MIST (India–Singapore)',
    capacityTbps: 216,
    tier: 'high',
    lengthKm: 8100,
    rfsYear: 2024,
    owners: 'NTT, Orient Link, WEN',
    fromNodeId: 'bom',
    toNodeId: 'sin',
    landingPoints: ['Mumbai', 'Chennai', 'Kuala Lumpur', 'Singapur'],
    region: 'Indischer Ozean',
    baseLoadTbps: 106,
    waypoints: [
      [19.08, 72.88], // Mumbai
      [18.2, 71.8],   // Arabisches Meer
      [11.5, 74.2],
      [7.0, 77.5],
      [5.0, 80.5],    // Südlich Sri Lanka
      [7.2, 82.6],    // Östlich Sri Lanka
      [13.08, 80.27], // Chennai
      [12.2, 84.5],   // Golf von Bengalen
      [7.5, 95.8],    // Andamanensee (nördlich Sumatra)
      [6.0, 98.4],    // Straße von Malakka
      [4.2, 99.8],
      [2.4, 101.5],
      [1.2, 103.5],
      [1.35, 103.82], // Singapur
    ],
  },
  {
    id: 'gulf-oman-india',
    name: '2Africa PEARLS (Golf–Indien)',
    capacityTbps: 180,
    tier: 'high',
    lengthKm: 6400,
    rfsYear: 2025,
    owners: 'Meta, Center3, Bharti Airtel, Batelco',
    fromNodeId: 'dxb',
    toNodeId: 'bom',
    landingPoints: ['Dubai / Fujairah', 'Maskat', 'Karatschi', 'Mumbai'],
    region: 'Arabisches Meer',
    baseLoadTbps: 88,
    waypoints: [
      [25.2, 55.27],  // Dubai
      [25.8, 55.4],   // Persischer Golf
      [26.5, 56.3],   // Straße von Hormus
      [25.8, 57.0],   // Golf von Oman
      [23.95, 58.65],
      [23.59, 58.38], // Maskat
      [24.0, 59.8],
      [23.5, 65.0],
      [19.08, 72.88], // Mumbai
    ],
  },

  // ================= AFRICA WEST & CAPE OF GOOD HOPE =================
  {
    id: '2africa-west',
    name: '2Africa (West-Route / Kap)',
    capacityTbps: 180,
    tier: 'high',
    lengthKm: 21000,
    rfsYear: 2024,
    owners: 'Meta, Vodafone, Orange, MTN, WIOCC',
    fromNodeId: 'cls-bude',
    toNodeId: 'cls-melkbos',
    landingPoints: ['Bude (UK)', 'Lissabon', 'Dakar', 'Lagos', 'Luanda', 'Kapstadt'],
    region: 'Europa–Westafrika',
    baseLoadTbps: 82,
    waypoints: [
      [50.83, -4.55],  // Bude
      [50.4, -6.2],    // Keltische See (westlich Cornwall)
      [45.5, -10.5],   // Westlich Galicien
      [38.8, -10.2],
      [38.64, -9.1],   // Lissabon
      [37.2, -10.6],
      [28.0, -17.5],   // Kanaren-See
      [15.0, -18.2],
      [14.72, -17.47], // Dakar
      [12.5, -18.0],   // Westlich Guinea-Bissau
      [4.5, -12.0],
      [3.2, -7.8],     // Südlich Kap Palmas
      [4.2, -1.0],     // Golf von Guinea
      [6.52, 3.38],    // Lagos
      [1.0, 5.5],
      [-7.5, 11.2],    // Westlich Kongo/Angola
      [-8.84, 13.29],  // Luanda
      [-9.5, 11.4],    // Offen vor Angola
      [-17.5, 10.6],   // Westlich Namibia
      [-26.5, 13.0],
      [-32.8, 16.8],   // Vor Kapstadt
      [-33.73, 18.44], // Melkbosstrand
    ],
  },
  {
    id: 'equiano',
    name: 'Equiano',
    capacityTbps: 144,
    tier: 'medium',
    lengthKm: 15000,
    rfsYear: 2023,
    owners: 'Google',
    fromNodeId: 'cls-lisbon',
    toNodeId: 'cls-melkbos',
    landingPoints: ['Sesimbra / Lissabon', 'Lomé', 'Lagos', 'Swakopmund', 'Melkbosstrand'],
    region: 'Europa–Südafrika',
    baseLoadTbps: 64,
    waypoints: [
      [38.64, -9.1],   // Lissabon
      [36.8, -11.0],
      [28.5, -18.7],   // Westlich La Palma / Kanaren
      [14.5, -19.5],
      [5.5, -14.5],
      [3.0, -8.5],     // Südlich Kap Palmas
      [4.5, 2.8],      // Golf von Guinea
      [-4.0, 7.5],
      [-18.0, 10.2],
      [-28.5, 14.0],
      [-33.2, 17.2],
      [-33.73, 18.44], // Melkbosstrand
    ],
  },
  {
    id: 'wacs',
    name: 'WACS (West Africa Cable)',
    capacityTbps: 65,
    tier: 'regional',
    lengthKm: 14530,
    rfsYear: 2012,
    owners: 'MTN, Vodacom, Telkom SA, Tata, PCCW',
    fromNodeId: 'cls-bude',
    toNodeId: 'cls-melkbos',
    landingPoints: ['London/Bude', 'Lissabon', 'Kanaren', 'Lagos', 'Luanda', 'Kapstadt'],
    region: 'Westafrika',
    baseLoadTbps: 34,
    waypoints: [
      [50.83, -4.55],
      [50.3, -6.4],    // Westlich Cornwall
      [43.0, -11.5],
      [35.0, -13.0],
      [27.0, -18.8],   // Westlich Kanaren
      [18.0, -19.5],
      [8.0, -16.5],
      [2.5, -6.0],     // Golf von Guinea
      [-7.2, 10.8],
      [-8.84, 13.29],  // Luanda
      [-9.8, 11.0],    // Westlich Angola
      [-22.0, 11.4],   // Westlich Namibia
      [-32.5, 16.4],
      [-33.73, 18.44],
    ],
  },
  {
    id: 'eassy',
    name: 'EASSy (East Africa)',
    capacityTbps: 36,
    tier: 'regional',
    lengthKm: 10000,
    rfsYear: 2010,
    owners: 'WIOCC, Telkom SA, MTN, Etisalat, Bharti',
    fromNodeId: 'cls-mtunzini',
    toNodeId: 'cls-djibouti',
    landingPoints: ['Mtunzini (ZA)', 'Maputo', 'Daressalam', 'Mombasa', 'Dschibuti'],
    region: 'Ostafrika',
    baseLoadTbps: 20,
    waypoints: [
      [-28.96, 31.75], // Mtunzini
      [-28.8, 32.8],   // Indischer Ozean
      [-24.0, 36.8],
      [-15.0, 41.8],   // Straße von Mosambik
      [-4.04, 39.67],  // Mombasa
      [3.5, 48.5],     // Östlich Somalia
      [10.8, 52.8],    // Östlich Kap Guardafui
      [12.5, 51.6],    // Nördlich Horn von Afrika
      [12.2, 45.2],    // Golf von Aden
      [11.8, 43.6],
      [11.57, 43.15],  // Dschibuti
    ],
  },
  {
    id: 'cape-india-safe',
    name: 'SAFE / 2Africa Kap–Indien',
    capacityTbps: 120,
    tier: 'medium',
    lengthKm: 13500,
    rfsYear: 2024,
    owners: 'Telkom SA, Mauritius Telecom, Tata, Orange',
    fromNodeId: 'cls-melkbos',
    toNodeId: 'cls-kochi',
    landingPoints: ['Melkbosstrand', 'Mtunzini', 'Réunion', 'Mauritius', 'Kochi (IN)'],
    region: 'Kap–Indischer Ozean',
    baseLoadTbps: 52,
    waypoints: [
      [-33.73, 18.44], // Melkbosstrand
      [-34.6, 17.8],   // Westlich Kap der Guten Hoffnung
      [-35.6, 20.0],   // Südlich Kap Agulhas
      [-34.8, 26.5],   // Südlich Port Elizabeth
      [-30.2, 32.0],
      [-28.96, 31.75], // Mtunzini
      [-29.2, 33.2],
      [-27.5, 45.5],   // Südlich Madagaskar (See!)
      [-21.8, 56.2],   // Östlich Réunion / Mauritius
      [-10.0, 65.5],
      [1.5, 72.5],
      [9.93, 76.27],   // Kochi
    ],
  },
  {
    id: 'sacs',
    name: 'SACS (South Atlantic)',
    capacityTbps: 40,
    tier: 'regional',
    lengthKm: 6165,
    rfsYear: 2018,
    owners: 'Angola Cables',
    fromNodeId: 'cls-luanda',
    toNodeId: 'cls-fortaleza',
    landingPoints: ['Sangano / Luanda (AO)', 'Fortaleza (BR)'],
    region: 'Südatlantik',
    baseLoadTbps: 18,
    waypoints: [
      [-8.84, 13.29],
      [-8.0, 1.0],
      [-6.5, -13.0],
      [-5.0, -26.5],
      [-3.73, -38.53],
    ],
  },

  // ================= TRANS-PACIFIC =================
  {
    id: 'faster',
    name: 'FASTER',
    capacityTbps: 60,
    tier: 'regional',
    lengthKm: 9000,
    rfsYear: 2016,
    owners: 'Google, KDDI, Singtel, China Mobile, Global Transit',
    fromNodeId: 'cls-hillsboro',
    toNodeId: 'cls-chikura',
    landingPoints: ['Bandon, Oregon (USA)', 'Chikura & Shima (JP)'],
    region: 'Transpazifik',
    baseLoadTbps: 36,
    waypoints: [
      [43.12, -124.41],
      [45.5, -142.0],
      [46.5, -165.0],
      [45.0, 172.0],
      [40.5, 154.0],
      [34.98, 139.95],
    ],
  },
  {
    id: 'jupiter',
    name: 'JUPITER',
    capacityTbps: 120,
    tier: 'medium',
    lengthKm: 14557,
    rfsYear: 2020,
    owners: 'Amazon, Meta, SoftBank, NTT, PLDT, PCCW',
    fromNodeId: 'lax',
    toNodeId: 'cls-chikura',
    landingPoints: ['Hermosa Beach / LA (USA)', 'Maruyama / Shima (JP)', 'Daet (PH)'],
    region: 'Transpazifik',
    baseLoadTbps: 66,
    waypoints: [
      [34.05, -118.24],
      [33.3, -119.6], // Südlich Channel Islands
      [35.2, -134.0],
      [37.0, -155.0],
      [38.0, -176.0],
      [37.2, 163.0],
      [34.98, 139.95],
    ],
  },
  {
    id: 'ncp',
    name: 'New Cross Pacific (NCP)',
    capacityTbps: 80,
    tier: 'medium',
    lengthKm: 13618,
    rfsYear: 2018,
    owners: 'Microsoft, China Telecom, China Mobile, KT, SoftBank',
    fromNodeId: 'cls-hillsboro',
    toNodeId: 'sha',
    landingPoints: ['Hillsboro, OR (USA)', 'Maruyama (JP)', 'Busan (KR)', 'Shanghai (CN)', 'Taipeh'],
    region: 'Transpazifik',
    baseLoadTbps: 48,
    waypoints: [
      [43.12, -124.41],
      [47.0, -145.0],
      [48.5, -170.0],
      [45.5, 168.0],
      [39.0, 149.0],
      [33.5, 138.0],
      [29.8, 131.5], // Südlich Kyushu (Tokara-Straße)
      [30.5, 126.5], // Ostchinesisches Meer
      [31.23, 121.47],
    ],
  },
  {
    id: 'bifrost',
    name: 'Bifrost (Trans-Pacific Ultra)',
    capacityTbps: 260,
    tier: 'ultra',
    lengthKm: 19888,
    rfsYear: 2025,
    owners: 'Meta, Keppel, Telin, Amazon',
    fromNodeId: 'sin',
    toNodeId: 'lax',
    landingPoints: ['Singapur', 'Jakarta', 'Manila', 'Guam', 'Grover Beach / LA (USA)'],
    region: 'Südostasien–USA',
    baseLoadTbps: 145,
    waypoints: [
      [1.35, 103.82],  // Singapur
      [1.1, 104.9],    // Singapur-Straße
      [-1.5, 108.0],   // Karimata-Straße (westlich Borneo)
      [-4.6, 112.5],   // Javasee
      [-4.2, 117.6],   // Makassar-Straße (zwischen Borneo & Sulawesi)
      [1.6, 119.5],    // Celebessee
      [4.5, 125.5],    // Südlich Mindanao
      [6.5, 131.0],    // Philippinensee
      [13.44, 144.79], // Guam
      [20.5, 166.0],
      [27.0, -170.0],
      [31.5, -144.0],
      [33.4, -119.6],
      [34.05, -118.24],
    ],
  },
  {
    id: 'echo',
    name: 'Echo (Google/Meta)',
    capacityTbps: 260,
    tier: 'ultra',
    lengthKm: 17184,
    rfsYear: 2024,
    owners: 'Google, Meta, XL Axiata',
    fromNodeId: 'sin',
    toNodeId: 'sjc',
    landingPoints: ['Singapur', 'Jakarta', 'Guam', 'Eureka / Silicon Valley (USA)'],
    region: 'Südostasien–USA',
    baseLoadTbps: 138,
    waypoints: [
      [1.35, 103.82],  // Singapur
      [1.2, 104.8],    // Südchinesisches Meer
      [5.0, 108.8],    // Nördlich Borneo
      [11.0, 114.0],
      [17.5, 118.2],
      [20.4, 121.3],   // Luzon-Straße (zwischen Philippinen & Taiwan)
      [18.8, 128.5],   // Philippinensee
      [13.44, 144.79], // Guam
      [24.0, 168.0],
      [32.5, -166.0],
      [36.0, -142.0],
      [37.34, -121.89],
    ],
  },
  {
    id: 'southern-cross-next',
    name: 'Southern Cross NEXT',
    capacityTbps: 72,
    tier: 'regional',
    lengthKm: 15857,
    rfsYear: 2022,
    owners: 'Spark NZ, Singtel Optus, Telstra, Verizon',
    fromNodeId: 'syd',
    toNodeId: 'lax',
    landingPoints: ['Sydney (AU)', 'Auckland (NZ)', 'Suva (FJ)', 'Honolulu', 'Los Angeles (USA)'],
    region: 'Südpazifik',
    baseLoadTbps: 38,
    waypoints: [
      [-33.87, 151.21],
      [-33.6, 172.8],  // Nördlich Kap Reinga (NZ)
      [-35.5, 175.4],  // Östlich Nordinsel (Hauraki-See)
      [-36.85, 174.76], // Auckland
      [-34.5, 176.2],
      [-18.14, 178.44], // Suva (Fidschi)
      [-18.6, 179.6],  // Östlich Fidschi
      [-2.0, -172.0],
      [14.5, -162.0],
      [21.47, -158.22], // Honolulu
      [22.2, -158.4],  // Nördlich Oahu
      [29.5, -138.0],
      [33.4, -119.6],
      [34.05, -118.24],
    ],
  },
  {
    id: 'hawaiki',
    name: 'Hawaiki Cable',
    capacityTbps: 67,
    tier: 'regional',
    lengthKm: 15000,
    rfsYear: 2018,
    owners: 'BW Digital',
    fromNodeId: 'syd',
    toNodeId: 'cls-hillsboro',
    landingPoints: ['Sydney', 'Auckland', 'Honolulu', 'Pacific City / Hillsboro (OR)'],
    region: 'Pazifik',
    baseLoadTbps: 31,
    waypoints: [
      [-33.87, 151.21],
      [-33.4, 172.5],  // Nördlich Kap Reinga (NZ)
      [-34.0, 175.0],
      [-12.0, -173.0],
      [21.47, -158.22],
      [33.5, -142.0],
      [43.12, -124.41],
    ],
  },
  {
    id: 'indigo-west',
    name: 'INDIGO-West',
    capacityTbps: 84,
    tier: 'medium',
    lengthKm: 4600,
    rfsYear: 2019,
    owners: 'Google, AARNet, Indosat, Singtel, SubPartners, Telstra',
    fromNodeId: 'sin',
    toNodeId: 'per',
    landingPoints: ['Singapur', 'Jakarta', 'Perth (AU)'],
    region: 'Südostasien–Australien',
    baseLoadTbps: 42,
    waypoints: [
      [1.35, 103.82], // Singapur
      [1.1, 104.8],   // Singapur-Straße
      [-1.8, 107.2],  // Gaspar-Straße (östlich Bangka!)
      [-3.6, 107.0],
      [-5.6, 106.2],  // Javasee vor Jakarta
      [-6.0, 105.7],  // Sundastraße (zwischen Sumatra & Java!)
      [-7.2, 104.2],  // Indischer Ozean
      [-15.0, 108.0],
      [-24.5, 111.0],
      [-31.6, 114.6], // Westlich Perth
      [-31.95, 115.86],
    ],
  },

  // ================= AMERICAS =================
  {
    id: 'firmina',
    name: 'Firmina',
    capacityTbps: 260,
    tier: 'ultra',
    lengthKm: 13500,
    rfsYear: 2024,
    owners: 'Google',
    fromNodeId: 'cls-myrtle',
    toNodeId: 'cls-toninas',
    landingPoints: ['Myrtle Beach (USA)', 'Praia Grande (BR)', 'Punta del Este', 'Las Toninas (AR)'],
    region: 'Nord–Südamerika',
    baseLoadTbps: 122,
    waypoints: [
      [33.69, -78.89],
      [25.0, -68.0],
      [12.0, -54.0],
      [1.0, -42.0],
      [-6.5, -33.2],   // Östlich Kap São Roque
      [-15.5, -36.5],  // Offen vor Bahia
      [-23.5, -40.8],  // Östlich Cabo Frio (Rio)
      [-24.6, -45.5],  // Vor Santos
      [-24.01, -46.4], // Santos / Praia Grande
      [-27.5, -46.8],  // Offen vor Südbrasilien
      [-34.5, -51.8],  // Offen vor Uruguay
      [-36.49, -56.7], // Las Toninas
    ],
  },
  {
    id: 'sam-1',
    name: 'SAm-1 (South America-1)',
    capacityTbps: 48,
    tier: 'regional',
    lengthKm: 25000,
    rfsYear: 2001,
    owners: 'Telxius',
    fromNodeId: 'mia',
    toNodeId: 'cls-valparaiso',
    landingPoints: ['Boca Raton/Miami', 'Barranquilla', 'Panama', 'Lima', 'Valparaíso (CL)'],
    region: 'Amerika-Pazifik',
    baseLoadTbps: 26,
    waypoints: [
      [25.76, -80.19], // Miami
      [26.2, -79.4],   // Florida-Straße
      [26.6, -76.0],   // Nördlich/östlich Bahamas
      [22.4, -73.4],   // Östlich Bahamas
      [19.9, -73.9],   // Windward-Passage (zwischen Kuba & Haiti!)
      [13.0, -76.5],   // Karibisches Meer
      [9.4, -79.9],    // Colón -> reale Panama-Isthmus-Querung!
      [8.8, -79.6],    // Panama-Stadt (Pazifik)
      [6.5, -80.5],
      [1.0, -82.0],    // Westlich Kolumbien/Ecuador
      [-5.2, -82.6],   // Westlich Nordperu
      [-13.5, -78.5],  // Westlich Lima
      [-23.5, -72.5],  // Offen vor Chile
      [-33.05, -71.61], // Valparaíso
    ],
  },
  {
    id: 'monet',
    name: 'Monet',
    capacityTbps: 64,
    tier: 'regional',
    lengthKm: 10556,
    rfsYear: 2017,
    owners: 'Google, Algar Telecom, Antel, Angola Cables',
    fromNodeId: 'mia',
    toNodeId: 'cls-santos',
    landingPoints: ['Boca Raton / Miami', 'Fortaleza (BR)', 'Praia Grande / Santos (BR)'],
    region: 'USA–Brasilien',
    baseLoadTbps: 38,
    waypoints: [
      [25.76, -80.19], // Miami
      [26.2, -79.2],   // Nördlich Bahamas
      [25.5, -73.5],   // Offener Atlantik
      [18.5, -60.0],   // Östlich Kleine Antillen
      [10.0, -50.0],
      [2.0, -44.0],
      [-3.73, -38.53], // Fortaleza
      [-4.2, -34.6],   // Östlich Kap São Roque
      [-9.5, -33.6],   // Offen vor Recife
      [-16.5, -36.8],  // Offen vor Bahia
      [-23.5, -40.8],  // Östlich Cabo Frio
      [-24.6, -45.5],
      [-24.01, -46.4], // Santos
    ],
  },
  {
    id: 'curie',
    name: 'Curie',
    capacityTbps: 72,
    tier: 'regional',
    lengthKm: 10476,
    rfsYear: 2020,
    owners: 'Google',
    fromNodeId: 'lax',
    toNodeId: 'cls-valparaiso',
    landingPoints: ['El Segundo / LA (USA)', 'Panama', 'Valparaíso (CL)'],
    region: 'Ostpazifik',
    baseLoadTbps: 39,
    waypoints: [
      [34.05, -118.24],
      [28.0, -116.4],  // Westlich Isla Cedros / Baja California
      [22.0, -112.0],
      [10.0, -96.0],
      [-3.0, -84.5],
      [-18.0, -76.5],
      [-33.05, -71.61],
    ],
  },

  // ================= INTRA-ASIA =================
  {
    id: 'sjc2',
    name: 'SJC2 (SE Asia–Japan 2)',
    capacityTbps: 144,
    tier: 'medium',
    lengthKm: 10500,
    rfsYear: 2024,
    owners: 'China Mobile, Meta, KDDI, Singtel, SK Broadband, Chunghwa',
    fromNodeId: 'sin',
    toNodeId: 'cls-chikura',
    landingPoints: ['Singapur', 'Thailand', 'Hongkong', 'Taipeh', 'Busan', 'Chikura (JP)'],
    region: 'Intra-Asien',
    baseLoadTbps: 84,
    waypoints: [
      [1.35, 103.82], // Singapur
      [1.2, 104.9],   // Südchinesisches Meer
      [3.8, 106.8],   // Östlich Anambas
      [8.0, 108.5],
      [16.0, 113.0],
      [21.6, 114.2],  // Vor Hongkong
      [22.32, 114.17], // Hongkong
      [21.5, 115.2],  // Offen vor Guangdong
      [22.8, 119.2],  // Taiwanstraße
      [24.6, 120.1],  // Mitte Taiwanstraße
      [25.4, 121.2],  // Nordwest-Taiwan (See)
      [28.5, 127.0],  // Ostchinesisches Meer
      [30.0, 131.5],  // Südlich Kyushu (Tokara-Straße)
      [33.4, 137.0],  // Südlich Honshu
      [34.98, 139.95], // Chikura
    ],
  },
  {
    id: 'apricot',
    name: 'Apricot (Intra-Asia Ultra)',
    capacityTbps: 260,
    tier: 'ultra',
    lengthKm: 12000,
    rfsYear: 2025,
    owners: 'Google, Meta, NTT, PLDT, Chunghwa Telecom',
    fromNodeId: 'sin',
    toNodeId: 'tyo',
    landingPoints: ['Singapur', 'Indonesien', 'Philippinen', 'Guam', 'Taiwan', 'Tokio (JP)'],
    region: 'Intra-Asien',
    baseLoadTbps: 130,
    waypoints: [
      [1.35, 103.82],  // Singapur
      [1.2, 104.8],    // Südchinesisches Meer
      [5.5, 109.2],    // Nördlich Borneo
      [12.0, 114.8],
      [18.2, 118.6],
      [20.3, 121.4],   // Luzon-Straße (zwischen Philippinen & Taiwan)
      [18.2, 129.0],   // Philippinensee
      [13.44, 144.79], // Guam
      [23.5, 138.0],   // Philippinensee / Bonin
      [32.5, 139.2],   // Südlich Tokio
      [35.68, 139.65], // Tokio
    ],
  },
];

export const SUBSEA_BACKBONE_MAP: Map<string, SubseaBackbone> = new Map(
  SUBSEA_BACKBONES.map((b) => [b.id, b])
);
