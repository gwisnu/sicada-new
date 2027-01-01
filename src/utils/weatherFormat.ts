import type {
  CurrentMetricBlock,
  CurrentObservation,
  DailySummaryEntry,
  DailySummaryMetricBlock,
  EwsLevel,
  ForecastResponse,
  StationSnapshot,
  UnitSystem,
} from '../types/weather';

const ID_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const ID_DAY_MAP: Record<string, string> = {
  Sunday: 'Minggu',
  Monday: 'Senin',
  Tuesday: 'Selasa',
  Wednesday: 'Rabu',
  Thursday: 'Kamis',
  Friday: 'Jumat',
  Saturday: 'Sabtu',
};

const ID_MOON_PHASE_MAP: Record<string, string> = {
  'New Moon': 'Bulan Baru',
  'Waxing Crescent': 'Sabit Awal',
  'First Quarter': 'Perbani Awal',
  'Waxing Gibbous': 'Cembung Awal',
  'Full Moon': 'Purnama',
  'Waning Gibbous': 'Cembung Akhir',
  'Last Quarter': 'Perbani Akhir',
  'Waning Crescent': 'Sabit Akhir',
};

const ID_UV_DESC_MAP: Record<string, string> = {
  Low: 'Rendah',
  Moderate: 'Sedang',
  High: 'Tinggi',
  'Very High': 'Sangat Tinggi',
  Extreme: 'Ekstrem',
};

const CARDINAL_16 = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];

const CARDINAL_ID_MAP: Record<string, string> = {
  N: 'Utara',
  NNE: 'Utara Timur Laut',
  NE: 'Timur Laut',
  ENE: 'Timur Timur Laut',
  E: 'Timur',
  ESE: 'Timur Tenggara',
  SE: 'Tenggara',
  SSE: 'Selatan Tenggara',
  S: 'Selatan',
  SSW: 'Selatan Barat Daya',
  SW: 'Barat Daya',
  WSW: 'Barat Barat Daya',
  W: 'Barat',
  WNW: 'Barat Barat Laut',
  NW: 'Barat Laut',
  NNW: 'Utara Barat Laut',
};

function safeNum(...candidates: unknown[]): number {
  for (const c of candidates) {
    if (typeof c === 'number' && Number.isFinite(c)) return c;
  }
  return 0;
}

export function formatFixed(val: number | null | undefined, decimals = 1, fallback = '—'): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return val.toFixed(decimals);
}

export function getCurrentMetrics(obs: CurrentObservation): {
  data: CurrentMetricBlock;
  isSI: boolean;
} {
  const isSI = !obs?.metric && Boolean(obs?.metric_si);
  const raw = ((obs?.metric ?? obs?.metric_si ?? {}) as unknown as Record<string, unknown>);
  const temp = safeNum(raw.temp, raw.tempAvg, raw.tempHigh, raw.tempLow, 0);
  return {
    isSI,
    data: {
      temp,
      heatIndex: safeNum(raw.heatIndex, raw.heatindexAvg, raw.heatindexHigh, temp),
      dewpt: safeNum(raw.dewpt, raw.dewptAvg, raw.dewptHigh, temp),
      windChill: safeNum(raw.windChill, raw.windchillAvg, raw.windchillHigh, temp),
      windSpeed: safeNum(raw.windSpeed, raw.windspeedAvg, raw.windspeedHigh, 0),
      windGust: safeNum(raw.windGust, raw.windgustHigh, raw.windgustAvg, 0),
      pressure: safeNum(raw.pressure, raw.pressureMax, raw.pressureMin, 1010),
      precipRate: safeNum(raw.precipRate, 0),
      precipTotal: safeNum(raw.precipTotal, 0),
      elev: safeNum(raw.elev, 0),
    },
  };
}

export function getSummaryMetrics(entry: DailySummaryEntry): {
  data: DailySummaryMetricBlock;
  isSI: boolean;
} {
  const isSI = !entry?.metric && Boolean(entry?.metric_si);
  const raw = ((entry?.metric ?? entry?.metric_si ?? {}) as unknown as Record<string, unknown>);
  const tempAvg = safeNum(raw.tempAvg, raw.tempHigh, raw.tempLow, 0);
  return {
    isSI,
    data: {
      tempHigh: safeNum(raw.tempHigh, tempAvg),
      tempLow: safeNum(raw.tempLow, tempAvg),
      tempAvg,
      windspeedHigh: safeNum(raw.windspeedHigh, 0),
      windspeedLow: safeNum(raw.windspeedLow, 0),
      windspeedAvg: safeNum(raw.windspeedAvg, 0),
      windgustHigh: safeNum(raw.windgustHigh, 0),
      windgustLow: safeNum(raw.windgustLow, 0),
      windgustAvg: safeNum(raw.windgustAvg, 0),
      dewptHigh: safeNum(raw.dewptHigh, 0),
      dewptLow: safeNum(raw.dewptLow, 0),
      dewptAvg: safeNum(raw.dewptAvg, 0),
      windchillHigh: safeNum(raw.windchillHigh, tempAvg),
      windchillLow: safeNum(raw.windchillLow, tempAvg),
      windchillAvg: safeNum(raw.windchillAvg, tempAvg),
      heatindexHigh: safeNum(raw.heatindexHigh, tempAvg),
      heatindexLow: safeNum(raw.heatindexLow, tempAvg),
      heatindexAvg: safeNum(raw.heatindexAvg, tempAvg),
      pressureMax: safeNum(raw.pressureMax, 1010),
      pressureMin: safeNum(raw.pressureMin, 1010),
      pressureTrend: safeNum(raw.pressureTrend, 0),
      precipRate: safeNum(raw.precipRate, 0),
      precipTotal: safeNum(raw.precipTotal, 0),
    },
  };
}

export function toKmh(rawSpeed: number, isSI: boolean): number {
  return isSI ? rawSpeed * 3.6 : rawSpeed;
}

export function formatTemp(celsius: number | null | undefined, unit: UnitSystem, decimals = 1): string {
  if (celsius === null || celsius === undefined || Number.isNaN(celsius)) return '—';
  const value = unit === 'imperial' ? (celsius * 9) / 5 + 32 : celsius;
  return value.toFixed(decimals);
}

export function convertTempNum(celsius: number, unit: UnitSystem): number {
  return unit === 'imperial' ? Math.round(((celsius * 9) / 5 + 32) * 10) / 10 : Math.round(celsius * 10) / 10;
}

export function tempUnitLabel(unit: UnitSystem): string {
  return unit === 'imperial' ? '°F' : '°C';
}

export function formatWind(
  rawSpeed: number | null | undefined,
  unit: UnitSystem,
  sourceIsMetersPerSecond: boolean
): { value: string; unitLabel: string } {
  if (rawSpeed === null || rawSpeed === undefined || Number.isNaN(rawSpeed)) {
    return { value: '—', unitLabel: unit === 'imperial' ? 'mph' : 'km/h' };
  }
  const kmh = sourceIsMetersPerSecond ? rawSpeed * 3.6 : rawSpeed;
  if (unit === 'imperial') {
    return { value: (kmh * 0.621371).toFixed(1), unitLabel: 'mph' };
  }
  return { value: kmh.toFixed(1), unitLabel: 'km/h' };
}

export function formatPressure(hpa: number | null | undefined, unit: UnitSystem): { value: string; unitLabel: string } {
  if (hpa === null || hpa === undefined || Number.isNaN(hpa)) {
    return { value: '—', unitLabel: unit === 'imperial' ? 'inHg' : 'hPa' };
  }
  if (unit === 'imperial') {
    return { value: (hpa * 0.02953).toFixed(2), unitLabel: 'inHg' };
  }
  return { value: hpa.toFixed(2), unitLabel: 'hPa' };
}

export function formatPrecip(mm: number | null | undefined, unit: UnitSystem): { value: string; unitLabel: string } {
  if (mm === null || mm === undefined || Number.isNaN(mm)) {
    return { value: '—', unitLabel: unit === 'imperial' ? 'in' : 'mm' };
  }
  if (unit === 'imperial') {
    return { value: (mm / 25.4).toFixed(2), unitLabel: 'in' };
  }
  return { value: mm.toFixed(mm === 0 ? 1 : 2), unitLabel: 'mm' };
}

export function degreesToCardinal(deg: number | null | undefined): {
  code: string;
  labelId: string;
} {
  if (deg === null || deg === undefined || Number.isNaN(deg)) {
    return { code: '—', labelId: 'Tidak tersedia' };
  }
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 22.5) % 16;
  const code = CARDINAL_16[idx];
  return { code, labelId: CARDINAL_ID_MAP[code] || code };
}

export function translateDayOfWeek(en: string): string {
  return ID_DAY_MAP[en] || en;
}

export function translateMoonPhase(en: string): string {
  return ID_MOON_PHASE_MAP[en] || en;
}

export function translateUvDescription(en: string | null | undefined): string {
  if (!en) return '—';
  return ID_UV_DESC_MAP[en] || en;
}

export function parseLocalDateShort(isoOrLocal: string): {
  dateLabel: string;
  shortDate: string;
  timeLabel: string;
  isoDate: string;
} {
  const clean = (isoOrLocal || '').trim();
  const datePart = clean.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  const timeMatch = clean.match(/(\d{2}:\d{2}(?::\d{2})?)/);
  const timeLabel = timeMatch ? timeMatch[1] : '';
  const monthName = ID_MONTHS_SHORT[(m || 1) - 1] || '';
  return {
    dateLabel: `${d} ${monthName} ${y}`,
    shortDate: `${d} ${monthName}`,
    timeLabel,
    isoDate: datePart,
  };
}

export function extractTimeHHMM(isoLocal: string | null | undefined): string {
  if (!isoLocal) return '—';
  const match = isoLocal.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : isoLocal.slice(11, 16) || '—';
}

export function calculateDaylightDuration(sunriseIso: string, sunsetIso: string): string {
  const sr = extractTimeHHMM(sunriseIso);
  const ss = extractTimeHHMM(sunsetIso);
  if (sr === '—' || ss === '—') return '—';
  const [sh, sm] = sr.split(':').map(Number);
  const [eh, em] = ss.split(':').map(Number);
  const diffMin = eh * 60 + em - (sh * 60 + sm);
  if (diffMin <= 0) return '—';
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return `${h}j ${m}m`;
}

export interface EwsAssessment {
  level: EwsLevel;
  label: string;
  shortLabel: string;
  isDanger: boolean;
  colorHex: string;
  reasons: string[];
}

/**
 * SiCaDa EWS Rainfall Intensity Classification (precipRate ONLY; Gust & Heat Index excluded):
 * - Offline (HTTP 204 / !online) => Offline (#64748b)
 * - precipRate >= 25 mm/h => Bahaya / Sangat Lebat (Crimson #dc2626)
 * - precipRate 16 - <25 mm/h => Lebat (Red #ef4444)
 * - precipRate 5 - <16 mm/h => Normal (Orange #f97316)
 * - precipRate 1 - <5 mm/h => Ringan (Green #22c55e)
 * - precipRate < 1 mm/h => Kering / Tidak Hujan (Grey #94a3b8)
 */
export function classifyStationEws(obs: CurrentObservation, online = true): EwsAssessment {
  if (!online) {
    return {
      level: 'offline',
      label: 'Offline',
      shortLabel: 'Offline',
      isDanger: false,
      colorHex: '#475569',
      reasons: ['Stasiun offline (HTTP 204 · No Content)'],
    };
  }

  const { data: m } = getCurrentMetrics(obs);
  const rate = m.precipRate;

  if (rate >= 25) {
    return {
      level: 'very_heavy',
      label: 'Bahaya · Sangat Lebat',
      shortLabel: 'Sangat Lebat',
      isDanger: true,
      colorHex: '#dc2626',
      reasons: [`Hujan sangat lebat ${rate.toFixed(1)} mm/h (≥25 mm/h)`],
    };
  }
  if (rate >= 16) {
    return {
      level: 'heavy',
      label: 'Lebat',
      shortLabel: 'Lebat',
      isDanger: false,
      colorHex: '#ef4444',
      reasons: [`Hujan lebat ${rate.toFixed(1)} mm/h (16–24 mm/h)`],
    };
  }
  if (rate >= 5) {
    return {
      level: 'normal',
      label: 'Normal',
      shortLabel: 'Normal',
      isDanger: false,
      colorHex: '#f97316',
      reasons: [`Hujan normal ${rate.toFixed(1)} mm/h (5–15 mm/h)`],
    };
  }
  if (rate >= 1) {
    return {
      level: 'light',
      label: 'Ringan',
      shortLabel: 'Ringan',
      isDanger: false,
      colorHex: '#22c55e',
      reasons: [`Hujan ringan ${rate.toFixed(1)} mm/h (1–5 mm/h)`],
    };
  }
  return {
    level: 'dry',
    label: 'Tidak Hujan',
    shortLabel: 'Kering',
    isDanger: false,
    colorHex: '#64748b',
    reasons: [`Intensitas ${rate.toFixed(1)} mm/h (<1 mm/h)`],
  };
}

export function classifyQcStatus(qcStatus: number): { label: string; valid: boolean } {
  if (qcStatus === 1) return { label: 'QC Valid', valid: true };
  if (qcStatus === 0) return { label: 'QC Parsial', valid: false };
  if (qcStatus === -1) return { label: 'Offline', valid: false };
  return { label: 'QC Bermasalah', valid: false };
}

export function downloadCsvFile(csvText: string, filename: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildCurrentStationsCsv(stations: StationSnapshot[]): string {
  const headers = [
    'stationID',
    'location',
    'zone',
    'online',
    'httpStatus',
    'lat',
    'lon',
    'elev_m',
    'obsTimeLocal',
    'ews_status',
    'temp_C',
    'heatIndex_C',
    'humidity_pct',
    'precipRate_mm_h',
    'precipTotal_mm',
    'windSpeed_kmh',
    'windGust_kmh',
    'winddir_deg',
    'pressure_hPa',
    'dewpt_C',
    'solarRadiation_Wm2',
    'uv',
    'qcStatus',
  ];
  const rows = stations.map((s) => {
    const { data: m, isSI } = getCurrentMetrics(s.latest);
    const ews = classifyStationEws(s.latest, s.online);
    return [
      s.stationID,
      `"${s.location}"`,
      s.zone,
      s.online ? 'ONLINE' : 'OFFLINE',
      s.httpStatus ?? (s.online ? 200 : 204),
      s.lat,
      s.lon,
      m.elev ?? s.elev,
      `"${s.latest.obsTimeLocal}"`,
      ews.label,
      s.online ? m.temp : '',
      s.online ? m.heatIndex : '',
      s.online ? s.latest.humidity : '',
      s.online ? m.precipRate : '',
      s.online ? m.precipTotal : '',
      s.online ? toKmh(m.windSpeed, isSI).toFixed(1) : '',
      s.online ? toKmh(m.windGust, isSI).toFixed(1) : '',
      s.online ? s.latest.winddir ?? '' : '',
      s.online ? m.pressure : '',
      s.online ? m.dewpt : '',
      s.online ? s.latest.solarRadiation ?? '' : '',
      s.online ? s.latest.uv ?? '' : '',
      s.latest.qcStatus,
    ].join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}

export function buildHistoricalCsv(summaries: DailySummaryEntry[]): string {
  const headers = [
    'stationID',
    'date_local',
    'tz',
    'qcStatus',
    'tempLow_C',
    'tempAvg_C',
    'tempHigh_C',
    'heatindexLow_C',
    'heatindexAvg_C',
    'heatindexHigh_C',
    'dewptLow_C',
    'dewptAvg_C',
    'dewptHigh_C',
    'windchillAvg_C',
    'humidityLow_pct',
    'humidityAvg_pct',
    'humidityHigh_pct',
    'windspeedLow_kmh',
    'windspeedAvg_kmh',
    'windspeedHigh_kmh',
    'windgustLow_kmh',
    'windgustAvg_kmh',
    'windgustHigh_kmh',
    'winddirAvg_deg',
    'pressureMin_hPa',
    'pressureMax_hPa',
    'pressureTrend_hPa',
    'precipRate_mm_h',
    'precipTotal_mm',
    'solarRadiationHigh_Wm2',
    'uvHigh',
  ];

  const rows = summaries.map((s) => {
    const { data: m } = getSummaryMetrics(s);
    return [
      s.stationID,
      `"${s.obsTimeLocal}"`,
      s.tz,
      s.qcStatus,
      m.tempLow,
      m.tempAvg,
      m.tempHigh,
      m.heatindexLow,
      m.heatindexAvg,
      m.heatindexHigh,
      m.dewptLow,
      m.dewptAvg,
      m.dewptHigh,
      m.windchillAvg,
      s.humidityLow,
      s.humidityAvg,
      s.humidityHigh,
      m.windspeedLow,
      m.windspeedAvg,
      m.windspeedHigh,
      m.windgustLow,
      m.windgustAvg,
      m.windgustHigh,
      s.winddirAvg ?? '',
      m.pressureMin,
      m.pressureMax,
      m.pressureTrend,
      m.precipRate,
      m.precipTotal,
      s.solarRadiationHigh ?? '',
      s.uvHigh ?? '',
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function buildForecastCsv(forecast: ForecastResponse, pitLabel: string): string {
  const dp = forecast.daypart[0];
  const headers = [
    'pit',
    'date_local',
    'dayOfWeek',
    'tempMax_C',
    'tempMin_C',
    'qpfRain_mm',
    'day_precipChance_pct',
    'night_precipChance_pct',
    'day_heatIndex_C',
    'day_windSpeed_kmh',
    'day_windDir_deg',
    'night_windSpeed_kmh',
    'night_windDir_deg',
    'day_thunder',
    'night_thunder',
    'uvIndex_day',
    'sunrise',
    'sunset',
    'moonPhase',
  ];

  const rows = forecast.dayOfWeek.map((day, i) => {
    const dIdx = i * 2;
    const nIdx = i * 2 + 1;
    return [
      `"${pitLabel}"`,
      `"${forecast.validTimeLocal[i]}"`,
      day,
      forecast.temperatureMax[i],
      forecast.temperatureMin[i],
      forecast.qpfRain[i] ?? forecast.qpf[i] ?? 0,
      dp?.precipChance?.[dIdx] ?? '',
      dp?.precipChance?.[nIdx] ?? '',
      dp?.temperatureHeatIndex?.[dIdx] ?? '',
      dp?.windSpeed?.[dIdx] ?? '',
      dp?.windDirection?.[dIdx] ?? '',
      dp?.windSpeed?.[nIdx] ?? '',
      dp?.windDirection?.[nIdx] ?? '',
      `"${dp?.thunderCategory?.[dIdx] ?? ''}"`,
      `"${dp?.thunderCategory?.[nIdx] ?? ''}"`,
      dp?.uvIndex?.[dIdx] ?? '',
      `"${forecast.sunriseTimeLocal[i] ?? ''}"`,
      `"${forecast.sunsetTimeLocal[i] ?? ''}"`,
      `"${forecast.moonPhase[i] ?? ''}"`,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function getChartThemeTokens(darkMode: boolean) {
  return {
    textColor: darkMode ? '#cbd5e1' : '#334155',
    mutedColor: darkMode ? '#64748b' : '#64748b',
    gridLine: darkMode ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)',
    axisLine: darkMode ? 'rgba(148, 163, 184, 0.28)' : 'rgba(15, 23, 42, 0.18)',
    tooltipBg: darkMode ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.97)',
    tooltipBorder: darkMode ? '#334155' : '#cbd5e1',
    tooltipText: darkMode ? '#f1f5f9' : '#0f172a',
  };
}
