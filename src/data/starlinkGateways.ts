import type { StarlinkGateway } from '../types';

/**
 * 24 real-world Starlink Ground Station Gateways (PoPs / Gateway Teleports)
 * distributed across all continents for dynamic LEO Optical ISL backup routing.
 */
export const STARLINK_GATEWAYS: StarlinkGateway[] = [
  { id: 'gw-usingen', name: 'Starlink GW Usingen (DE)', city: 'Frankfurt / Usingen', region: 'Europa', lat: 50.33, lon: 8.53, linkedNodeId: 'fra', capacityTbps: 1.8 },
  { id: 'gw-gravelines', name: 'Starlink GW Gravelines (FR)', city: 'Gravelines / Paris', region: 'Europa', lat: 50.98, lon: 2.13, linkedNodeId: 'par', capacityTbps: 1.6 },
  { id: 'gw-goonhilly', name: 'Starlink GW Goonhilly (UK)', city: 'Cornwall / London', region: 'Europa', lat: 50.05, lon: -5.18, linkedNodeId: 'cls-bude', capacityTbps: 1.8 },
  { id: 'gw-villarejo', name: 'Starlink GW Villarejo (ES)', city: 'Madrid / Villarejo', region: 'Europa', lat: 40.17, lon: -3.27, linkedNodeId: 'mad', capacityTbps: 1.4 },
  { id: 'gw-fucino', name: 'Starlink GW Fucino (IT)', city: 'Rom / Mailand', region: 'Europa', lat: 41.98, lon: 13.6, linkedNodeId: 'cls-sicily', capacityTbps: 1.5 },
  { id: 'gw-wola', name: 'Starlink GW Wola Krobowska (PL)', city: 'Warschau', region: 'Europa', lat: 51.96, lon: 20.89, linkedNodeId: 'waw', capacityTbps: 1.4 },
  { id: 'gw-tromso', name: 'Starlink GW Tromsø / Polar (NO)', city: 'Stavanger / Norwegen', region: 'Nordeuropa', lat: 59.1, lon: 5.8, linkedNodeId: 'cls-stavanger', capacityTbps: 1.2 },
  { id: 'gw-manassas', name: 'Starlink GW Manassas (VA)', city: 'Ashburn, VA', region: 'Nordamerika', lat: 38.75, lon: -77.47, linkedNodeId: 'ash', capacityTbps: 2.2 },
  { id: 'gw-lockport', name: 'Starlink GW Lockport (NY)', city: 'New York', region: 'Nordamerika', lat: 40.95, lon: -74.1, linkedNodeId: 'nyc', capacityTbps: 1.9 },
  { id: 'gw-punta', name: 'Starlink GW Punta Gorda (FL)', city: 'Miami, FL', region: 'Nordamerika', lat: 26.93, lon: -82.05, linkedNodeId: 'mia', capacityTbps: 1.6 },
  { id: 'gw-hawthorne', name: 'Starlink GW Hawthorne (CA)', city: 'Los Angeles, CA', region: 'Nordamerika', lat: 33.92, lon: -118.33, linkedNodeId: 'lax', capacityTbps: 2.0 },
  { id: 'gw-arbuckle', name: 'Starlink GW Arbuckle (CA)', city: 'San Jose, CA', region: 'Nordamerika', lat: 39.01, lon: -122.05, linkedNodeId: 'sjc', capacityTbps: 1.8 },
  { id: 'gw-kalama', name: 'Starlink GW Kalama (WA/OR)', city: 'Hillsboro / Seattle', region: 'Nordamerika', lat: 45.99, lon: -122.84, linkedNodeId: 'cls-hillsboro', capacityTbps: 1.7 },
  { id: 'gw-saopaulo', name: 'Starlink GW Santana de Parnaíba (BR)', city: 'São Paulo', region: 'Südamerika', lat: -23.44, lon: -46.92, linkedNodeId: 'sao', capacityTbps: 1.6 },
  { id: 'gw-fortaleza', name: 'Starlink GW Fortaleza (BR)', city: 'Fortaleza', region: 'Südamerika', lat: -3.82, lon: -38.54, linkedNodeId: 'cls-fortaleza', capacityTbps: 1.3 },
  { id: 'gw-santiago', name: 'Starlink GW Caldera / Santiago (CL)', city: 'Santiago', region: 'Südamerika', lat: -33.42, lon: -70.75, linkedNodeId: 'cls-valparaiso', capacityTbps: 1.3 },
  { id: 'gw-doha', name: 'Starlink GW Doha / Golf (ME)', city: 'Dubai / Golf', region: 'Naher Osten', lat: 25.28, lon: 55.3, linkedNodeId: 'dxb', capacityTbps: 1.5 },
  { id: 'gw-cairo', name: 'Starlink GW Rotes Meer / Aqaba', city: 'Suez / Rotes Meer', region: 'Naher Osten', lat: 29.55, lon: 34.95, linkedNodeId: 'cls-suez', capacityTbps: 1.4 },
  { id: 'gw-mumbai', name: 'Starlink GW Mumbai (IN)', city: 'Mumbai', region: 'Südasien', lat: 19.12, lon: 72.9, linkedNodeId: 'bom', capacityTbps: 1.7 },
  { id: 'gw-singapore', name: 'Starlink GW Singapur / Johor', city: 'Singapur', region: 'Südostasien', lat: 1.48, lon: 103.76, linkedNodeId: 'sin', capacityTbps: 1.9 },
  { id: 'gw-tokyo', name: 'Starlink GW Yamaguchi / Tokio (JP)', city: 'Tokio', region: 'Ostasien', lat: 35.65, lon: 139.75, linkedNodeId: 'tyo', capacityTbps: 1.9 },
  { id: 'gw-sydney', name: 'Starlink GW Terrey Hills (AU)', city: 'Sydney', region: 'Ozeanien', lat: -33.68, lon: 151.22, linkedNodeId: 'syd', capacityTbps: 1.6 },
  { id: 'gw-nairobi', name: 'Starlink GW Nairobi (KE)', city: 'Nairobi / Ostafrika', region: 'Afrika', lat: -1.3, lon: 36.82, linkedNodeId: 'cls-djibouti', capacityTbps: 1.2 },
  { id: 'gw-capetown', name: 'Starlink GW Kapstadt / SA', city: 'Kapstadt / JNB', region: 'Afrika', lat: -33.9, lon: 18.45, linkedNodeId: 'cls-melkbos', capacityTbps: 1.3 },
];
