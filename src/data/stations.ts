export interface StationDirectoryEntry {
  stationID: string;
  location: string;
  lon: number;
  lat: number;
  zone: 'North' | 'South' | 'Wara' | 'Hauling';
}

export const MAP_DEFAULT_CENTER: [number, number] = [115.51, -2.195];

export const STATION_DIRECTORY: StationDirectoryEntry[] = [
  { stationID: 'IBALAN16', location: 'ROM-06', lon: 115.507004, lat: -2.225849, zone: 'South' },
  { stationID: 'IBALAN17', location: 'ROM-13', lon: 115.548, lat: -2.212, zone: 'South' },
  { stationID: 'IBALAN22', location: 'Lab Tanah - Prg', lon: 115.482, lat: -2.312, zone: 'South' },
  { stationID: 'IBALAN23', location: 'CSA HW6', lon: 115.593627, lat: -2.183378, zone: 'North' },
  { stationID: 'IEASTB117', location: 'KM 29', lon: 115.123, lat: -2.231, zone: 'Hauling' },
  { stationID: 'IEASTB118', location: 'KM 18', lon: 114.962, lat: -2.279, zone: 'Hauling' },
  { stationID: 'IEASTB119', location: 'KM 25', lon: 115.181, lat: -2.215, zone: 'Hauling' },
  { stationID: 'ISOUTH1693', location: 'SP Kelanis', lon: 114.877212, lat: -2.29563, zone: 'Hauling' },
  { stationID: 'ITABAL5', location: 'ROM-04 Wara', lon: 115.502, lat: -2.162, zone: 'Wara' },
  { stationID: 'ITABAL8', location: 'ROM-20', lon: 115.56897, lat: -2.155894, zone: 'North' },
  { stationID: 'ITABAL9', location: 'ROM-19', lon: 115.558981, lat: -2.17091, zone: 'North' },
  { stationID: 'ITABAL10', location: 'KM 67', lon: 115.453999, lat: -2.240983, zone: 'Hauling' },
  { stationID: 'ITABAL11', location: 'ROM-09', lon: 115.473997, lat: -2.234981, zone: 'South' },
  { stationID: 'ITABAL12', location: 'SP 3 Wara', lon: 115.451, lat: -2.172947, zone: 'Wara' },
  { stationID: 'ITABAL13', location: 'SP 2C Wara', lon: 115.51, lat: -2.146, zone: 'Wara' },
  { stationID: 'ITABAL15', location: 'WCC', lon: 115.47, lat: -2.19, zone: 'Wara' },
  { stationID: 'ITABAL14', location: 'North VP Sabang', lon: 115.59, lat: -2.133, zone: 'North' },
  { stationID: 'ITABAL16', location: 'South VP Komodo', lon: 115.51, lat: -2.195, zone: 'South' },
  { stationID: 'ITABAL18', location: 'KM 43', lon: 115.255, lat: -2.209, zone: 'Hauling' },
  { stationID: 'ITABAL21', location: 'KM 50', lon: 115.313, lat: -2.221, zone: 'Hauling' },
];

export type PitId = 'north' | 'south' | 'wara';

export interface PitLocation {
  id: PitId;
  label: string;
  shortLabel: string;
  lat: number;
  lon: number;
}

export const MINING_PITS: PitLocation[] = [
  { id: 'north', label: 'Pit North', shortLabel: 'North', lat: -2.146853, lon: 115.583145 },
  { id: 'south', label: 'Pit South', shortLabel: 'South', lat: -2.216353, lon: 115.497752 },
  { id: 'wara', label: 'Pit Wara', shortLabel: 'Wara', lat: -2.159677, lon: 115.496168 },
];
