import type { PitId } from '../data/stations';

export type UnitSystem = 'metric' | 'imperial';

export type ActiveTab = 'current' | 'historical' | 'forecast';

export type MapLayerId =
  | 'status'
  | 'temperature'
  | 'heatIndex'
  | 'rainfall'
  | 'wind'
  | 'humidity'
  | 'health';

export type EwsLevel = 'very_heavy' | 'heavy' | 'normal' | 'light' | 'dry' | 'offline';

export type ForecastRangeView = '3d' | '7d' | '15d';

export interface CurrentMetricBlock {
  temp: number;
  heatIndex: number;
  dewpt: number;
  windChill: number;
  windSpeed: number;
  windGust: number;
  pressure: number;
  precipRate: number;
  precipTotal: number;
  elev: number;
}

export interface CurrentObservation {
  stationID: string;
  obsTimeUtc: string;
  obsTimeLocal: string;
  neighborhood: string;
  softwareType: string;
  country: string;
  solarRadiation: number | null;
  lon: number;
  realtimeFrequency: number | null;
  epoch: number;
  lat: number;
  uv: number | null;
  winddir: number | null;
  humidity: number;
  qcStatus: number;
  metric_si?: CurrentMetricBlock;
  metric?: CurrentMetricBlock;
}

export interface StationSnapshot {
  stationID: string;
  location: string;
  zone: 'North' | 'South' | 'Wara' | 'Hauling';
  lon: number;
  lat: number;
  elev: number;
  online: boolean;
  httpStatus?: number;
  source: 'live' | 'attached-baseline';
  latest: CurrentObservation;
}

export interface AllStationsCurrentResponse {
  updatedAt: string;
  source: 'live' | 'attached-baseline';
  liveStationCount: number;
  stations: StationSnapshot[];
}

export interface RealtimeStationResponse {
  source: 'live' | 'attached-baseline';
  online?: boolean;
  httpStatus?: number;
  date?: string;
  updatedAt: string;
  station: {
    stationID: string;
    location: string;
    lon: number;
    lat: number;
    elev: number;
    zone: string;
  };
  observations: CurrentObservation[];
}

export interface DailySummaryMetricBlock {
  tempHigh: number;
  tempLow: number;
  tempAvg: number;
  windspeedHigh: number;
  windspeedLow: number;
  windspeedAvg: number;
  windgustHigh: number;
  windgustLow: number;
  windgustAvg: number;
  dewptHigh: number;
  dewptLow: number;
  dewptAvg: number;
  windchillHigh: number;
  windchillLow: number;
  windchillAvg: number;
  heatindexHigh: number;
  heatindexLow: number;
  heatindexAvg: number;
  pressureMax: number;
  pressureMin: number;
  pressureTrend: number;
  precipRate: number;
  precipTotal: number;
}

export interface DailySummaryEntry {
  stationID: string;
  tz: string;
  obsTimeUtc: string;
  obsTimeLocal: string;
  epoch: number;
  lat: number;
  lon: number;
  solarRadiationHigh: number | null;
  uvHigh: number | null;
  winddirAvg: number | null;
  humidityHigh: number;
  humidityLow: number;
  humidityAvg: number;
  qcStatus: number;
  metric?: DailySummaryMetricBlock;
  metric_si?: DailySummaryMetricBlock;
}

export interface HistoricalApiResponse {
  source: 'live' | 'attached-baseline';
  updatedAt: string;
  station: {
    stationID: string;
    location: string;
    lon: number;
    lat: number;
    elev: number;
    zone: string;
  };
  summaries: DailySummaryEntry[];
}

export interface ForecastDaypart {
  cloudCover: (number | null)[];
  dayOrNight: ('D' | 'N' | null)[];
  daypartName: (string | null)[];
  iconCode: (number | null)[];
  iconCodeExtend: (number | null)[];
  narrative: (string | null)[];
  precipChance: (number | null)[];
  precipType: (string | null)[];
  qpf: (number | null)[];
  qpfIce: (number | null)[];
  qpfRain: (number | null)[];
  qpfSnow: (number | null)[];
  qualifierCode: (string | null)[];
  qualifierPhrase: (string | null)[];
  relativeHumidity: (number | null)[];
  snowRange: (string | null)[];
  temperature: (number | null)[];
  temperatureHeatIndex: (number | null)[];
  temperatureWindChill: (number | null)[];
  thunderCategory: (string | null)[];
  thunderIndex: (number | null)[];
  uvDescription: (string | null)[];
  uvIndex: (number | null)[];
  windDirection: (number | null)[];
  windDirectionCardinal: (string | null)[];
  windPhrase: (string | null)[];
  windSpeed: (number | null)[];
  wxPhraseLong: (string | null)[];
  wxPhraseShort: (string | null)[];
}

export interface ForecastResponse {
  calendarDayTemperatureMax: number[];
  calendarDayTemperatureMin: number[];
  dayOfWeek: string[];
  expirationTimeUtc: number[];
  moonPhase: string[];
  moonPhaseCode: string[];
  moonPhaseDay: number[];
  moonriseTimeLocal: (string | null)[];
  moonriseTimeUtc: (number | null)[];
  moonsetTimeLocal: (string | null)[];
  moonsetTimeUtc: (number | null)[];
  narrative: string[];
  qpf: number[];
  qpfIce: number[];
  qpfRain: number[];
  qpfSnow: number[];
  sunriseTimeLocal: string[];
  sunriseTimeUtc: number[];
  sunsetTimeLocal: string[];
  sunsetTimeUtc: number[];
  temperatureMax: number[];
  temperatureMin: number[];
  validTimeLocal: string[];
  validTimeUtc: number[];
  daypart: ForecastDaypart[];
}

export interface ForecastApiResponse {
  source: 'live' | 'attached-baseline';
  updatedAt: string;
  pit: PitId;
  pitLabel: string;
  lat: number;
  lon: number;
  forecast: ForecastResponse;
}
