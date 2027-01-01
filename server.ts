import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface StationMeta {
  stationID: string;
  location: string;
  lon: number;
  lat: number;
  elev: number;
  zone: 'North' | 'South' | 'Wara' | 'Hauling';
}

const STATIONS: StationMeta[] = [
  { stationID: 'IBALAN16', location: 'ROM-06', lon: 115.507004, lat: -2.225849, elev: 28, zone: 'South' },
  { stationID: 'IBALAN17', location: 'ROM-13', lon: 115.548, lat: -2.212, elev: 34, zone: 'South' },
  { stationID: 'IBALAN22', location: 'Lab Tanah - Prg', lon: 115.482, lat: -2.312, elev: 19, zone: 'South' },
  { stationID: 'IBALAN23', location: 'CSA HW6', lon: 115.593627, lat: -2.183378, elev: 42, zone: 'North' },
  { stationID: 'IEASTB117', location: 'KM 29', lon: 115.123, lat: -2.231, elev: 16, zone: 'Hauling' },
  { stationID: 'IEASTB118', location: 'KM 18', lon: 114.962, lat: -2.279, elev: 12, zone: 'Hauling' },
  { stationID: 'IEASTB119', location: 'KM 25', lon: 115.181, lat: -2.215, elev: 15, zone: 'Hauling' },
  { stationID: 'ISOUTH1693', location: 'SP Kelanis', lon: 114.877212, lat: -2.29563, elev: 9, zone: 'Hauling' },
  { stationID: 'ITABAL5', location: 'ROM-04 Wara', lon: 115.502, lat: -2.162, elev: 11.6, zone: 'Wara' },
  { stationID: 'ITABAL8', location: 'ROM-20', lon: 115.56897, lat: -2.155894, elev: 36, zone: 'North' },
  { stationID: 'ITABAL9', location: 'ROM-19', lon: 115.558981, lat: -2.17091, elev: 31, zone: 'North' },
  { stationID: 'ITABAL10', location: 'KM 67', lon: 115.453999, lat: -2.240983, elev: 14, zone: 'Hauling' },
  { stationID: 'ITABAL11', location: 'ROM-09', lon: 115.473997, lat: -2.234981, elev: 24, zone: 'South' },
  { stationID: 'ITABAL12', location: 'SP 3 Wara', lon: 115.451, lat: -2.172947, elev: 18, zone: 'Wara' },
  { stationID: 'ITABAL13', location: 'SP 2C Wara', lon: 115.51, lat: -2.146, elev: 22, zone: 'Wara' },
  { stationID: 'ITABAL15', location: 'WCC', lon: 115.47, lat: -2.19, elev: 21, zone: 'Wara' },
  { stationID: 'ITABAL14', location: 'North VP Sabang', lon: 115.59, lat: -2.133, elev: 48, zone: 'North' },
  { stationID: 'ITABAL16', location: 'South VP Komodo', lon: 115.51, lat: -2.195, elev: 29, zone: 'South' },
  { stationID: 'ITABAL18', location: 'KM 43', lon: 115.255, lat: -2.209, elev: 17, zone: 'Hauling' },
  { stationID: 'ITABAL21', location: 'KM 50', lon: 115.313, lat: -2.221, elev: 19, zone: 'Hauling' },
];

const STATION_MAP = new Map(STATIONS.map((s) => [s.stationID, s]));

const PIT_COORDS: Record<string, { label: string; lat: number; lon: number }> = {
  north: { label: 'Pit North', lat: -2.146853, lon: 115.583145 },
  south: { label: 'Pit South', lat: -2.216353, lon: 115.497752 },
  wara: { label: 'Pit Wara', lat: -2.159677, lon: 115.496168 },
};

// 1x1 transparent PNG fallback when upstream radar WMS fails/blocks
const TRANSPARENT_PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

const ASSETS_DIR = path.resolve(__dirname, 'public', 'assets', 'aistudio');

function loadBaselineJson<T>(filename: string): T | null {
  const resolved = path.resolve(ASSETS_DIR, filename);
  if (!resolved.startsWith(ASSETS_DIR + path.sep)) return null;
  try {
    return JSON.parse(fs.readFileSync(resolved, 'utf-8')) as T;
  } catch {
    return null;
  }
}

const baselineCurrent = loadBaselineJson<{ observations: Record<string, unknown>[] }>('current_4594ba4c.json');
const baselineDaily = loadBaselineJson<{ summaries: Record<string, unknown>[] }>('daily_summary_c57b196f.json');
const baselineForecast = loadBaselineJson<Record<string, unknown>>('forecast_6e81380c.json');

function stationSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h % 1000) / 1000;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatWitaIso(date: Date): string {
  const wita = new Date(date.getTime() + 8 * 3600 * 1000);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${wita.getUTCFullYear()}-${pad(wita.getUTCMonth() + 1)}-${pad(wita.getUTCDate())} ${pad(wita.getUTCHours())}:${pad(wita.getUTCMinutes())}:${pad(wita.getUTCSeconds())}`;
}

function getTodayWitaYYYYMMDD(date = new Date()): string {
  const wita = new Date(date.getTime() + 8 * 3600 * 1000);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${wita.getUTCFullYear()}${pad(wita.getUTCMonth() + 1)}${pad(wita.getUTCDate())}`;
}

function pickNum(...values: unknown[]): number | null {
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

function buildOfflineObservation(st: StationMeta) {
  return {
    stationID: st.stationID,
    obsTimeUtc: '',
    obsTimeLocal: 'Offline (HTTP 204)',
    neighborhood: st.location,
    softwareType: '—',
    country: 'ID',
    solarRadiation: null,
    lon: st.lon,
    realtimeFrequency: null,
    epoch: 0,
    lat: st.lat,
    uv: null,
    winddir: null,
    humidity: 0,
    qcStatus: -1,
    metric: {
      temp: 0,
      heatIndex: 0,
      dewpt: 0,
      windChill: 0,
      windSpeed: 0,
      windGust: 0,
      pressure: 0,
      precipRate: 0,
      precipTotal: 0,
      elev: st.elev,
    },
  };
}

function normalizeLiveObservation(raw: Record<string, unknown>, st: StationMeta) {
  const metricObj = ((raw.metric ?? raw.metric_si ?? {}) as Record<string, unknown>);
  const isSI = !raw.metric && Boolean(raw.metric_si);

  const temp = pickNum(metricObj.temp, metricObj.tempAvg, metricObj.tempHigh, metricObj.tempLow) ?? 0;
  const heatIndex =
    pickNum(metricObj.heatIndex, metricObj.heatindexAvg, metricObj.heatindexHigh, temp) ?? temp;
  const dewpt = pickNum(metricObj.dewpt, metricObj.dewptAvg, metricObj.dewptHigh, temp - 2) ?? temp;
  const windChill =
    pickNum(metricObj.windChill, metricObj.windchillAvg, metricObj.windchillHigh, temp) ?? temp;
  const windSpeed =
    pickNum(metricObj.windSpeed, metricObj.windspeedAvg, metricObj.windspeedHigh, 0) ?? 0;
  const windGust =
    pickNum(metricObj.windGust, metricObj.windgustHigh, metricObj.windgustAvg, windSpeed) ?? 0;
  const pressure =
    pickNum(metricObj.pressure, metricObj.pressureMax, metricObj.pressureMin, 1010) ?? 1010;
  const precipRate = pickNum(metricObj.precipRate, 0) ?? 0;
  const precipTotal = pickNum(metricObj.precipTotal, 0) ?? 0;
  const elev = pickNum(metricObj.elev, st.elev) ?? st.elev;

  const humidity =
    pickNum(raw.humidity, raw.humidityAvg, raw.humidityHigh, raw.humidityLow, 0) ?? 0;
  const winddir = pickNum(raw.winddir, raw.winddirAvg);
  const solarRadiation = pickNum(raw.solarRadiation, raw.solarRadiationHigh);
  const uv = pickNum(raw.uv, raw.uvHigh);
  const lat = pickNum(raw.lat, st.lat) ?? st.lat;
  const lon = pickNum(raw.lon, st.lon) ?? st.lon;
  const epoch = pickNum(raw.epoch, Math.floor(Date.now() / 1000)) ?? Math.floor(Date.now() / 1000);
  const qcStatus = pickNum(raw.qcStatus, 1) ?? 1;

  const metricBlock = {
    temp,
    heatIndex,
    dewpt,
    windChill,
    windSpeed: isSI ? round1(windSpeed * 3.6) : windSpeed,
    windGust: isSI ? round1(windGust * 3.6) : windGust,
    pressure,
    precipRate,
    precipTotal,
    elev,
  };

  return {
    stationID: typeof raw.stationID === 'string' && raw.stationID ? raw.stationID : st.stationID,
    obsTimeUtc: typeof raw.obsTimeUtc === 'string' ? raw.obsTimeUtc : new Date(epoch * 1000).toISOString(),
    obsTimeLocal: typeof raw.obsTimeLocal === 'string' ? raw.obsTimeLocal : formatWitaIso(new Date(epoch * 1000)),
    neighborhood:
      typeof raw.neighborhood === 'string' && raw.neighborhood.trim() ? raw.neighborhood : st.location,
    softwareType:
      typeof raw.softwareType === 'string' && raw.softwareType.trim() ? raw.softwareType : 'PWS Weather Station',
    country: typeof raw.country === 'string' && raw.country ? raw.country : 'ID',
    solarRadiation,
    lon,
    realtimeFrequency: typeof raw.realtimeFrequency === 'number' ? raw.realtimeFrequency : null,
    epoch,
    lat,
    uv,
    winddir,
    humidity,
    qcStatus,
    metric: metricBlock,
  };
}

function buildBaselineCurrentForStation(station: StationMeta) {
  const baseObs = (baselineCurrent?.observations?.[0] ?? {}) as Record<string, unknown>;
  const baseMetric = ((baseObs.metric_si ?? baseObs.metric ?? {}) as Record<string, number>);
  const seed = stationSeed(station.stationID);
  const now = new Date();
  const wave = Math.sin(now.getTime() / 22000 + seed * Math.PI * 2);

  const isAnchor = station.stationID === 'ITABAL10';
  const tempOffset = isAnchor ? 0 : (seed - 0.45) * 4.2 + wave * 0.25;
  const temp = round1((baseMetric.temp ?? 29.5) + tempOffset);
  const humidity = isAnchor
    ? Number(baseObs.humidity ?? 88)
    : Math.min(99, Math.max(64, Math.round(((baseObs.humidity as number) ?? 88) - tempOffset * 2.4 + wave * 1.5)));
  const heatIndex = isAnchor
    ? Number(baseMetric.heatIndex ?? 38.4)
    : round1(temp + (humidity - 55) * 0.24);
  const dewpt = isAnchor ? Number(baseMetric.dewpt ?? 27.3) : round1(temp - (100 - humidity) / 5);

  // Representative rainfall scenarios for baseline mode (when API key is unset)
  const isVeryHeavy = station.stationID === 'ITABAL14';
  const isHeavy = station.stationID === 'IBALAN23' || station.stationID === 'ITABAL8';
  const isNormalRain = station.stationID === 'ITABAL16' || station.stationID === 'IBALAN16';
  const isLightRain = station.stationID === 'ITABAL5' || station.stationID === 'ITABAL12';

  const precipRate = isAnchor
    ? Number(baseMetric.precipRate ?? 0)
    : isVeryHeavy
    ? round1(28.4 + Math.max(0, wave * 3.1))
    : isHeavy
    ? round1(18.2 + seed * 4.8)
    : isNormalRain
    ? round1(7.6 + seed * 5.2)
    : isLightRain
    ? round1(1.8 + seed * 2.4)
    : 0;

  const precipTotal = isAnchor
    ? Number(baseMetric.precipTotal ?? 0.2)
    : isVeryHeavy
    ? round1(42.5 + seed * 12)
    : isHeavy
    ? round1(22.4 + seed * 9)
    : isNormalRain
    ? round1(9.2 + seed * 6)
    : isLightRain
    ? round1(2.4 + seed * 3)
    : 0;

  const windSpeed = isAnchor ? Number(baseMetric.windSpeed ?? 0) : round1(4.2 + seed * 12.5 + wave * 1.2);
  const windGust = isAnchor ? Number(baseMetric.windGust ?? 0) : round1(windSpeed + 4.5 + seed * 6.2);
  const winddir = isAnchor
    ? Number(baseObs.winddir ?? 45)
    : Math.round((45 + seed * 315 + wave * 8 + 360) % 360);
  const pressure = isAnchor
    ? Number(baseMetric.pressure ?? 1009.31)
    : round2((baseMetric.pressure ?? 1009.31) - (station.elev - 14) * 0.11 + (seed - 0.5) * 1.8);
  const solarRadiation = isAnchor
    ? Number(baseObs.solarRadiation ?? 394.5)
    : round1(Math.max(40, (isVeryHeavy || isHeavy ? 145 : 480) + seed * 410 + wave * 18));
  const uv = isAnchor ? Number(baseObs.uv ?? 3) : Math.min(11, Math.max(0, Math.round(solarRadiation / 115)));

  const series = Array.from({ length: 12 }).map((_, idx) => {
    const hoursAgo = 11 - idx;
    const tDate = new Date(now.getTime() - hoursAgo * 3600 * 1000);
    const diurnal = Math.sin((idx / 11) * Math.PI * 0.85 + seed * 0.5);
    const slotTemp = round1(temp - 2.6 * (1 - diurnal));
    const slotHum = Math.min(99, Math.max(58, Math.round(humidity + (1 - diurnal) * 6)));
    const slotHi = round1(Math.max(slotTemp, heatIndex - 3.4 * (1 - diurnal)));
    const slotWind = round1(Math.max(0, windSpeed * (0.65 + 0.35 * diurnal)));
    const slotGust = round1(Math.max(slotWind, windGust * (0.65 + 0.35 * diurnal)));
    const slotRain =
      idx >= 8 && precipRate > 0
        ? round1(precipRate * (0.55 + ((idx - 7) / 4) * 0.45))
        : idx >= 6 && precipTotal > 2
        ? round1(Math.max(0, precipRate * 0.3))
        : 0;

    return {
      stationID: station.stationID,
      obsTimeUtc: tDate.toISOString().replace(/\.\d{3}Z$/, 'Z'),
      obsTimeLocal: formatWitaIso(tDate),
      epoch: Math.floor(tDate.getTime() / 1000),
      neighborhood: station.location,
      softwareType: isAnchor ? String(baseObs.softwareType ?? 'EasyWeatherPro_V5.1.9') : 'EasyWeatherPro_V5.1.5',
      country: 'ID',
      lat: station.lat,
      lon: station.lon,
      solarRadiation: round1(Math.max(0, solarRadiation * (0.4 + 0.6 * diurnal))),
      uv: Math.min(11, Math.max(0, Math.round(uv * (0.4 + 0.6 * diurnal)))),
      winddir: Math.round((winddir + (idx - 11) * 4 + 360) % 360),
      humidity: slotHum,
      qcStatus: 1,
      realtimeFrequency: null,
      metric: {
        temp: idx === 11 ? temp : slotTemp,
        heatIndex: idx === 11 ? heatIndex : slotHi,
        dewpt: idx === 11 ? dewpt : round1(slotTemp - (100 - slotHum) / 5),
        windChill: idx === 11 ? temp : slotTemp,
        windSpeed: idx === 11 ? windSpeed : slotWind,
        windGust: idx === 11 ? windGust : slotGust,
        pressure: idx === 11 ? pressure : round2(pressure + (11 - idx) * 0.05),
        precipRate: idx === 11 ? precipRate : slotRain,
        precipTotal: round1(precipTotal * ((idx + 1) / 12)),
        elev: station.elev,
      },
    };
  });

  return {
    latest: series[series.length - 1],
    observations: series,
  };
}

function buildBaselineDailyForStation(station: StationMeta) {
  const summaries = (baselineDaily?.summaries ?? []) as Record<string, unknown>[];
  if (station.stationID === 'ITABAL5') {
    return { summaries };
  }
  const seed = stationSeed(station.stationID);
  const tempShift = (seed - 0.5) * 2.4;
  const rainMult = 0.65 + seed * 0.8;
  const windMult = 0.75 + seed * 0.6;
  const dirShift = Math.round((seed - 0.5) * 70);

  return {
    summaries: summaries.map((entry) => {
      const m = (entry.metric ?? {}) as Record<string, number>;
      return {
        ...entry,
        stationID: station.stationID,
        lat: station.lat,
        lon: station.lon,
        winddirAvg: (((Number(entry.winddirAvg ?? 220) + dirShift) % 360) + 360) % 360,
        humidityHigh: Math.min(100, Math.round(Number(entry.humidityHigh ?? 97))),
        humidityLow: Math.max(52, Math.round(Number(entry.humidityLow ?? 68) - tempShift * 1.5)),
        humidityAvg: round1(Math.min(99, Math.max(65, Number(entry.humidityAvg ?? 90) - tempShift))),
        solarRadiationHigh: round1(Math.max(80, Number(entry.solarRadiationHigh ?? 900) * (0.88 + seed * 0.22))),
        metric: {
          ...m,
          tempHigh: round1(m.tempHigh + tempShift),
          tempLow: round1(m.tempLow + tempShift * 0.6),
          tempAvg: round1(m.tempAvg + tempShift * 0.8),
          heatindexHigh: round1(m.heatindexHigh + tempShift * 1.4),
          heatindexLow: round1(m.heatindexLow + tempShift * 0.6),
          heatindexAvg: round1(m.heatindexAvg + tempShift),
          dewptHigh: round1(m.dewptHigh + tempShift * 0.4),
          dewptLow: round1(m.dewptLow + tempShift * 0.3),
          dewptAvg: round1(m.dewptAvg + tempShift * 0.35),
          windchillHigh: round1(m.windchillHigh + tempShift),
          windchillLow: round1(m.windchillLow + tempShift * 0.6),
          windchillAvg: round1(m.windchillAvg + tempShift * 0.8),
          windspeedHigh: round1(m.windspeedHigh * windMult),
          windspeedAvg: round1(m.windspeedAvg * windMult),
          windgustHigh: round1(m.windgustHigh * windMult),
          windgustAvg: round1(m.windgustAvg * windMult),
          pressureMax: round2(m.pressureMax - (station.elev - 11.6) * 0.1),
          pressureMin: round2(m.pressureMin - (station.elev - 11.6) * 0.1),
          precipRate: round2(m.precipRate * rainMult),
          precipTotal: round2(m.precipTotal * rainMult),
        },
      };
    }),
  };
}

function buildBaselineForecastForPit(pitKey: string) {
  if (!baselineForecast) return null;
  if (pitKey === 'north') return baselineForecast;
  const shift = pitKey === 'south' ? 1 : -1;
  const rainFactor = pitKey === 'south' ? 1.12 : 0.9;

  const clone = JSON.parse(JSON.stringify(baselineForecast)) as Record<string, unknown>;
  if (Array.isArray(clone.temperatureMax)) {
    clone.temperatureMax = (clone.temperatureMax as number[]).map((t, i) => t + (i % 3 === 0 ? shift : 0));
  }
  if (Array.isArray(clone.qpfRain)) {
    clone.qpfRain = (clone.qpfRain as number[]).map((r) => round2(r * rainFactor));
    clone.qpf = clone.qpfRain;
  }
  if (Array.isArray(clone.daypart) && clone.daypart[0]) {
    const dp = clone.daypart[0] as Record<string, unknown[]>;
    if (Array.isArray(dp.qpfRain)) {
      dp.qpfRain = dp.qpfRain.map((r) => (typeof r === 'number' ? round2(r * rainFactor) : r));
      dp.qpf = dp.qpfRain;
    }
    if (Array.isArray(dp.precipChance)) {
      dp.precipChance = dp.precipChance.map((p) =>
        typeof p === 'number' ? Math.min(95, Math.max(15, Math.round(p * (pitKey === 'south' ? 1.05 : 0.95)))) : p
      );
    }
    if (Array.isArray(dp.windSpeed)) {
      dp.windSpeed = dp.windSpeed.map((w) => (typeof w === 'number' ? Math.max(2, w + shift) : w));
    }
  }
  return clone;
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data as T;
  return null;
}

function setCached<T>(key: string, data: T, ttlMs: number) {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

interface FetchResult<T> {
  status: number;
  data: T | null;
}

async function fetchWeatherComJson<T>(url: string, timeoutMs = 6500): Promise<FetchResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (res.status === 204) {
      return { status: 204, data: null };
    }
    if (!res.ok) {
      return { status: res.status, data: null };
    }
    const text = await res.text();
    if (!text.trim()) {
      return { status: 204, data: null };
    }
    return { status: res.status, data: JSON.parse(text) as T };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  const getApiKey = () => (process.env.WEATHER_COM_API_KEY || '').trim();

  // 1. All 20 stations latest snapshot (HTTP 204 => Offline)
  app.get('/api/weather/stations/current', async (_req, res) => {
    const apiKey = getApiKey();
    const cacheKey = `all_current_${apiKey ? 'live' : 'base'}`;
    const cached = getCached<unknown>(cacheKey);
    if (cached && apiKey) {
      return res.json(cached);
    }

    if (apiKey) {
      const results = await Promise.all(
        STATIONS.map(async (st) => {
          const url = `https://api.weather.com/v2/pws/observations/all/1day?stationId=${encodeURIComponent(
            st.stationID
          )}&units=m&format=json&numericPrecision=decimal&apiKey=${encodeURIComponent(apiKey)}`;
          const result = await fetchWeatherComJson<{ observations?: Record<string, unknown>[] }>(url, 5500);

          if (result.status === 204) {
            return {
              stationID: st.stationID,
              location: st.location,
              zone: st.zone,
              lon: st.lon,
              lat: st.lat,
              elev: st.elev,
              online: false,
              httpStatus: 204,
              source: 'live',
              latest: buildOfflineObservation(st),
            };
          }

          if (result.data?.observations && result.data.observations.length > 0) {
            const latestRaw = result.data.observations[result.data.observations.length - 1];
            const latest = normalizeLiveObservation(latestRaw, st);
            return {
              stationID: st.stationID,
              location: st.location,
              zone: st.zone,
              lon: st.lon,
              lat: st.lat,
              elev: st.elev,
              online: true,
              httpStatus: 200,
              source: 'live',
              latest,
            };
          }

          // Non-204 error or empty response when live key is active => treat station as Offline
          return {
            stationID: st.stationID,
            location: st.location,
            zone: st.zone,
            lon: st.lon,
            lat: st.lat,
            elev: st.elev,
            online: false,
            httpStatus: result.status || 204,
            source: 'live',
            latest: buildOfflineObservation(st),
          };
        })
      );

      const onlineCount = results.filter((r) => r.online).length;
      const payload = {
        updatedAt: new Date().toISOString(),
        source: 'live',
        liveStationCount: onlineCount,
        stations: results,
      };
      setCached(cacheKey, payload, 4500);
      return res.json(payload);
    }

    // No WEATHER_COM_API_KEY configured yet -> calibrated baseline from attached JSON
    const stations = STATIONS.map((st) => {
      const isOfflineDemo = st.stationID === 'IEASTB118';
      if (isOfflineDemo) {
        return {
          stationID: st.stationID,
          location: st.location,
          zone: st.zone,
          lon: st.lon,
          lat: st.lat,
          elev: st.elev,
          online: false,
          httpStatus: 204,
          source: 'attached-baseline',
          latest: buildOfflineObservation(st),
        };
      }
      const fb = buildBaselineCurrentForStation(st);
      return {
        stationID: st.stationID,
        location: st.location,
        zone: st.zone,
        lon: st.lon,
        lat: st.lat,
        elev: st.elev,
        online: true,
        httpStatus: 200,
        source: 'attached-baseline',
        latest: fb.latest,
      };
    });

    return res.json({
      updatedAt: new Date().toISOString(),
      source: 'attached-baseline',
      liveStationCount: 0,
      stations,
    });
  });

  // 2. Single station detail hourly history for today (yyyymmdd)
  // Endpoint: https://api.weather.com/v2/pws/history/hourly?stationId={StationId}&format=json&units=m&date={today}&apiKey={apiKey}
  app.get('/api/weather/realtime/:stationId', async (req, res) => {
    const stationId = String(req.params.stationId || '').toUpperCase();
    const station = STATION_MAP.get(stationId);
    if (!station) {
      return res.status(400).json({ error: 'Station ID tidak terdaftar dalam jaringan SiCaDa.' });
    }

    const todayDate = getTodayWitaYYYYMMDD();
    const apiKey = getApiKey();
    const cacheKey = `hourly_${stationId}_${todayDate}`;

    if (apiKey) {
      const cached = getCached<unknown>(cacheKey);
      if (cached) return res.json(cached);

      const url = `https://api.weather.com/v2/pws/history/hourly?stationId=${encodeURIComponent(
        station.stationID
      )}&format=json&units=m&date=${encodeURIComponent(todayDate)}&apiKey=${encodeURIComponent(apiKey)}`;

      const result = await fetchWeatherComJson<{ observations?: Record<string, unknown>[] }>(url, 6500);

      if (result.status === 204) {
        const payload = {
          source: 'live',
          online: false,
          httpStatus: 204,
          date: todayDate,
          station,
          observations: [],
          updatedAt: new Date().toISOString(),
        };
        setCached(cacheKey, payload, 4500);
        return res.json(payload);
      }

      if (result.data?.observations && result.data.observations.length > 0) {
        const normalized = result.data.observations.map((entry) => normalizeLiveObservation(entry, station));
        const payload = {
          source: 'live',
          online: true,
          httpStatus: 200,
          date: todayDate,
          station,
          observations: normalized,
          updatedAt: new Date().toISOString(),
        };
        setCached(cacheKey, payload, 4500);
        return res.json(payload);
      }

      return res.json({
        source: 'live',
        online: false,
        httpStatus: result.status || 204,
        date: todayDate,
        station,
        observations: [],
        updatedAt: new Date().toISOString(),
      });
    }

    const fb = buildBaselineCurrentForStation(station);
    return res.json({
      source: 'attached-baseline',
      online: station.stationID !== 'IEASTB118',
      httpStatus: station.stationID === 'IEASTB118' ? 204 : 200,
      date: todayDate,
      station,
      observations: station.stationID === 'IEASTB118' ? [] : fb.observations,
      updatedAt: new Date().toISOString(),
    });
  });

  // 3. Historical 7-day daily summary
  app.get('/api/weather/historical/:stationId', async (req, res) => {
    const stationId = String(req.params.stationId || '').toUpperCase();
    const station = STATION_MAP.get(stationId);
    if (!station) {
      return res.status(400).json({ error: 'Station ID tidak terdaftar dalam jaringan SiCaDa.' });
    }

    const apiKey = getApiKey();
    const cacheKey = `hist_${stationId}`;
    if (apiKey) {
      const cached = getCached<unknown>(cacheKey);
      if (cached) return res.json(cached);

      const url = `https://api.weather.com/v2/pws/dailysummary/7day?stationId=${encodeURIComponent(
        station.stationID
      )}&format=json&units=m&numericPrecision=decimal&apiKey=${encodeURIComponent(apiKey)}`;
      const result = await fetchWeatherComJson<{ summaries?: Record<string, unknown>[] }>(url, 6500);
      if (result.status === 204) {
        return res.json({
          source: 'live',
          online: false,
          httpStatus: 204,
          station,
          summaries: [],
          updatedAt: new Date().toISOString(),
        });
      }
      if (result.data?.summaries && result.data.summaries.length > 0) {
        const payload = {
          source: 'live',
          online: true,
          httpStatus: 200,
          station,
          summaries: result.data.summaries,
          updatedAt: new Date().toISOString(),
        };
        setCached(cacheKey, payload, 60_000);
        return res.json(payload);
      }
    }

    const fb = buildBaselineDailyForStation(station);
    return res.json({
      source: 'attached-baseline',
      online: true,
      httpStatus: 200,
      station,
      summaries: fb.summaries,
      updatedAt: new Date().toISOString(),
    });
  });

  // 4. 15-day forecast for 3 mining pits (north, south, wara)
  app.get('/api/weather/forecast/:pit', async (req, res) => {
    const pitKey = String(req.params.pit || 'north').toLowerCase();
    const pit = PIT_COORDS[pitKey];
    if (!pit) {
      return res.status(400).json({ error: 'Lokasi pit harus salah satu dari: north, south, atau wara.' });
    }

    const apiKey = getApiKey();
    const cacheKey = `fc_${pitKey}`;
    if (apiKey) {
      const cached = getCached<unknown>(cacheKey);
      if (cached) return res.json(cached);

      const url = `https://api.weather.com/v3/wx/forecast/daily/15day?geocode=${pit.lat},${pit.lon}&format=json&units=m&language=id&apiKey=${encodeURIComponent(
        apiKey
      )}`;
      const result = await fetchWeatherComJson<Record<string, unknown>>(url, 6500);
      if (result.data && Array.isArray(result.data.dayOfWeek)) {
        const payload = {
          source: 'live',
          pit: pitKey,
          pitLabel: pit.label,
          lat: pit.lat,
          lon: pit.lon,
          forecast: result.data,
          updatedAt: new Date().toISOString(),
        };
        setCached(cacheKey, payload, 120_000);
        return res.json(payload);
      }
    }

    const fb = buildBaselineForecastForPit(pitKey);
    return res.json({
      source: 'attached-baseline',
      pit: pitKey,
      pitLabel: pit.label,
      lat: pit.lat,
      lon: pit.lon,
      forecast: fb,
      updatedAt: new Date().toISOString(),
    });
  });

  // 5. Weather Radar helpers: 5-minute UTC timeseries frames (sidarma_mosaic_cmax:Indonesia_{YYYYMMDDHHMM}) + reliable WMS proxy
  const WORLD_HALF_MERCATOR = 20037508.342789244;

  function tileToEpsg3857Bbox(z: number, x: number, y: number): string {
    const n = 2 ** z;
    const tileSpan = (WORLD_HALF_MERCATOR * 2) / n;
    const minX = -WORLD_HALF_MERCATOR + x * tileSpan;
    const maxX = minX + tileSpan;
    const maxY = WORLD_HALF_MERCATOR - y * tileSpan;
    const minY = maxY - tileSpan;
    return `${minX.toFixed(3)},${minY.toFixed(3)},${maxX.toFixed(3)},${maxY.toFixed(3)}`;
  }

  function epsg3857BboxToTile(bbox: string, maxZoom = 7): { z: number; x: number; y: number } | null {
    const parts = bbox.split(',').map(Number);
    if (parts.length !== 4 || parts.some((v) => !Number.isFinite(v))) return null;
    const [minX, minY, maxX, maxY] = parts;
    const spanX = Math.abs(maxX - minX);
    if (spanX <= 0) return null;
    const zRaw = Math.round(Math.log2((WORLD_HALF_MERCATOR * 2) / spanX));
    const z = Math.max(0, Math.min(maxZoom, zRaw));
    const n = 2 ** z;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const x = Math.max(
      0,
      Math.min(n - 1, Math.floor(((centerX + WORLD_HALF_MERCATOR) / (WORLD_HALF_MERCATOR * 2)) * n))
    );
    const y = Math.max(
      0,
      Math.min(n - 1, Math.floor(((WORLD_HALF_MERCATOR - centerY) / (WORLD_HALF_MERCATOR * 2)) * n))
    );
    return { z, x, y };
  }

  // Exact BMKG WMS layer format in UTC: sidarma_mosaic_cmax:Indonesia_{YYYYMMDDHHMM}
  function formatBmkgLayerFromEpoch(epochSec: number): string {
    const d = new Date(epochSec * 1000);
    const pad = (v: number) => String(v).padStart(2, '0');
    return `sidarma_mosaic_cmax:Indonesia_${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(
      d.getUTCDate()
    )}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
  }

  function parseUtcEpochFromBmkgLayer(layerName: string): number | null {
    const match = /^sidarma_mosaic_cmax:Indonesia_(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(layerName);
    if (!match) return null;
    const [, yr, mo, dy, hr, mn] = match;
    const ms = Date.UTC(Number(yr), Number(mo) - 1, Number(dy), Number(hr), Number(mn), 0);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
  }

  // Latest radar timestamp rule: now() - 5 minutes, rounded down to the nearest 5-minute mark (UTC)
  // Example: 11:23 -> 11:23 - 00:05 = 11:18 -> floor(5m) = 11:15 -> sidarma_mosaic_cmax:Indonesia_YYYYMMDD1115
  function getLatest5MinUtcEpoch(nowMs = Date.now()): number {
    const fiveMinMs = 5 * 60 * 1000;
    return Math.floor((nowMs - fiveMinMs) / fiveMinMs) * 300;
  }

  function formatWitaHHmm(epochSec: number): string {
    const wita = new Date(epochSec * 1000 + 8 * 3600 * 1000);
    const pad = (v: number) => String(v).padStart(2, '0');
    return `${pad(wita.getUTCHours())}:${pad(wita.getUTCMinutes())} WITA`;
  }

  function buildLocalWmsProxyTileUrl(bmkgLayer: string): string {
    const params = new URLSearchParams({
      service: 'WMS',
      request: 'GetMap',
      layers: bmkgLayer,
      styles: 'CMAX_dBZ',
      format: 'image/png',
      transparent: 'true',
      version: '1.1.1',
      width: '512',
      height: '512',
      srs: 'EPSG:3857',
    });
    return `/api/radar/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
  }

  async function probeBmkgWmsAvailable(layerName: string): Promise<boolean> {
    const cacheKey = 'radar_bmkg_probe';
    const cached = getCached<boolean>(cacheKey);
    if (cached !== null) return cached;

    const testUrl = new URL('https://www.bmkg.go.id/cuaca/radar/wms');
    testUrl.searchParams.set('service', 'WMS');
    testUrl.searchParams.set('request', 'GetMap');
    testUrl.searchParams.set('layers', layerName);
    testUrl.searchParams.set('styles', 'CMAX_dBZ');
    testUrl.searchParams.set('format', 'image/png');
    testUrl.searchParams.set('transparent', 'true');
    testUrl.searchParams.set('version', '1.1.1');
    testUrl.searchParams.set('width', '256');
    testUrl.searchParams.set('height', '256');
    testUrl.searchParams.set('srs', 'EPSG:3857');
    testUrl.searchParams.set('bbox', tileToEpsg3857Bbox(7, 105, 64));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const r = await fetch(testUrl.toString(), {
        signal: controller.signal,
        headers: {
          Accept: 'image/png,image/*;q=0.8',
          'User-Agent': 'Mozilla/5.0 (compatible; SiCaDa-WeatherDashboard/1.0)',
        },
      });
      const ct = r.headers.get('content-type') || '';
      const ok = r.ok && ct.includes('image/png');
      setCached(cacheKey, ok, 10 * 60 * 1000);
      return ok;
    } catch {
      setCached(cacheKey, false, 5 * 60 * 1000);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  interface RainViewerPastEntry {
    time: number;
    path: string;
  }

  async function fetchRainViewerPastFrames(): Promise<RainViewerPastEntry[]> {
    const cacheKey = 'radar_rainviewer_maps';
    const cached = getCached<RainViewerPastEntry[]>(cacheKey);
    if (cached) return cached;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const r = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!r.ok) return [];
      const data = (await r.json()) as { radar?: { past?: RainViewerPastEntry[] } };
      const past = Array.isArray(data.radar?.past)
        ? data.radar!.past.filter(
            (p) =>
              typeof p?.time === 'number' &&
              typeof p?.path === 'string' &&
              /^\/v2\/radar\/[A-Za-z0-9_-]{4,64}$/.test(p.path)
          )
        : [];
      setCached(cacheKey, past, 2 * 60 * 1000);
      return past;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  function findClosestRainViewerPath(past: RainViewerPastEntry[], targetEpoch: number): string | null {
    if (past.length === 0) return null;
    let best = past[past.length - 1];
    let bestDiff = Math.abs(best.time - targetEpoch);
    for (const entry of past) {
      const diff = Math.abs(entry.time - targetEpoch);
      if (diff < bestDiff) {
        best = entry;
        bestDiff = diff;
      }
    }
    return best.path;
  }

  // 5-minute timeseries radar manifest (-30m, -25m, -20m, -15m, -10m, -5m, 0m)
  // Latest step is strictly floor((now() - 5m) / 5m) * 5m in UTC: sidarma_mosaic_cmax:Indonesia_{YYYYMMDDHHMM}
  app.get('/api/radar/frames', async (_req, res) => {
    const latestEpochSec = getLatest5MinUtcEpoch();
    const latestBmkgLayer = formatBmkgLayerFromEpoch(latestEpochSec);

    const [bmkgOk] = await Promise.all([
      probeBmkgWmsAvailable(latestBmkgLayer),
      fetchRainViewerPastFrames(),
    ]);

    const offsets = [-30, -25, -20, -15, -10, -5, 0];
    const maxzoom = bmkgOk ? 12 : 7;

    const layers = offsets.map((offsetMin, idx) => {
      const epoch = latestEpochSec + offsetMin * 60;
      const wmsLayer = formatBmkgLayerFromEpoch(epoch);
      return {
        key: `${bmkgOk ? 'bmkg' : 'wms'}_${idx}`,
        wmsLayer,
        tileUrl: buildLocalWmsProxyTileUrl(wmsLayer),
        maxzoom,
        tileSize: 512,
      };
    });

    const frames = offsets.map((offsetMin, idx) => {
      const epoch = latestEpochSec + offsetMin * 60;
      // On 10-min fallback cadence, smoothly blend odd 5-min intermediate slots (never the latest 0m frame)
      const shouldBlend = !bmkgOk && idx < offsets.length - 1 && epoch % 600 !== 0;
      return {
        index: idx,
        offsetMinutes: offsetMin,
        timeEpoch: epoch,
        timeUtc: new Date(epoch * 1000).toISOString(),
        timeWita: formatWitaHHmm(epoch),
        wmsLayer: layers[idx].wmsLayer,
        primaryLayerKey: layers[idx].key,
        blendLayerKey: shouldBlend ? layers[idx + 1].key : null,
      };
    });

    return res.json({
      provider: bmkgOk ? 'bmkg-wms' : 'bmkg-wms-fallback',
      intervalMinutes: 5,
      updatedAt: new Date().toISOString(),
      layers,
      frames,
    });
  });

  // Strict allowlisted BMKG Weather Radar WMS proxy (layers=sidarma_mosaic_cmax:Indonesia_{YYYYMMDDHHMM} UTC)
  app.get('/api/radar/wms', async (req, res) => {
    const defaultUtcLayer = formatBmkgLayerFromEpoch(getLatest5MinUtcEpoch());
    const rawLayers = String(req.query.layers || defaultUtcLayer);
    const rawBbox = String(req.query.bbox || '');
    const rawStyles = String(req.query.styles || 'CMAX_dBZ');

    // Strict input validation: require exact sidarma_mosaic_cmax:Indonesia_{YYYYMMDDHHMM} UTC layer format
    if (!/^sidarma_mosaic_cmax:Indonesia_\d{12}$/.test(rawLayers)) {
      return res
        .status(400)
        .send('Invalid WMS layers parameter (expected sidarma_mosaic_cmax:Indonesia_YYYYMMDDHHMM in UTC)');
    }
    if (!/^-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(rawBbox)) {
      return res.status(400).send('Invalid WMS bbox parameter');
    }
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(rawStyles)) {
      return res.status(400).send('Invalid WMS styles parameter');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const bmkgAvailable = await probeBmkgWmsAvailable(rawLayers);
      if (bmkgAvailable) {
        const wmsUrl = new URL('https://www.bmkg.go.id/cuaca/radar/wms');
        wmsUrl.searchParams.set('service', 'WMS');
        wmsUrl.searchParams.set('request', 'GetMap');
        wmsUrl.searchParams.set('layers', rawLayers);
        wmsUrl.searchParams.set('styles', rawStyles);
        wmsUrl.searchParams.set('format', 'image/png');
        wmsUrl.searchParams.set('transparent', 'true');
        wmsUrl.searchParams.set('version', '1.1.1');
        wmsUrl.searchParams.set('width', '512');
        wmsUrl.searchParams.set('height', '512');
        wmsUrl.searchParams.set('srs', 'EPSG:3857');
        wmsUrl.searchParams.set('bbox', rawBbox);

        const upstream = await fetch(wmsUrl.toString(), {
          signal: controller.signal,
          headers: {
            Accept: 'image/png,image/*;q=0.8',
            'User-Agent': 'Mozilla/5.0 (compatible; SiCaDa-WeatherDashboard/1.0)',
          },
        });
        const ct = upstream.headers.get('content-type') || '';
        if (upstream.ok && ct.includes('image/png')) {
          const buf = Buffer.from(await upstream.arrayBuffer());
          res.setHeader('Content-Type', 'image/png');
          res.setHeader('Cache-Control', 'public, max-age=300');
          return res.send(buf);
        }
      }

      // Fallback to georeferenced live composite radar matching the requested UTC timestamp & EPSG:3857 bbox
      const targetEpoch = parseUtcEpochFromBmkgLayer(rawLayers) ?? getLatest5MinUtcEpoch();
      const tileCoords = epsg3857BboxToTile(rawBbox, 7);
      const rvPast = await fetchRainViewerPastFrames();
      const rvPath = findClosestRainViewerPath(rvPast, targetEpoch);

      if (tileCoords && rvPath) {
        const rvUrl = `https://tilecache.rainviewer.com${rvPath}/512/${tileCoords.z}/${tileCoords.x}/${tileCoords.y}/6/1_1.png`;
        const rvRes = await fetch(rvUrl, {
          signal: controller.signal,
          headers: { Accept: 'image/png' },
        });
        const ct = rvRes.headers.get('content-type') || '';
        if (rvRes.ok && ct.includes('image/png')) {
          const buf = Buffer.from(await rvRes.arrayBuffer());
          res.setHeader('Content-Type', 'image/png');
          res.setHeader('Cache-Control', 'public, max-age=300');
          return res.send(buf);
        }
      }

      res.setHeader('Content-Type', 'image/png');
      return res.send(TRANSPARENT_PNG_1X1);
    } catch {
      res.setHeader('Content-Type', 'image/png');
      return res.send(TRANSPARENT_PNG_1X1);
    } finally {
      clearTimeout(timer);
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SiCaDa server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
