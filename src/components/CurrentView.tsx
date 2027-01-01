import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { EChartsCoreOption } from 'echarts';
import { AlertTriangle, ChevronDown, Search, WifiOff } from 'lucide-react';
import { fetchRealtimeStation } from '../api/weatherApi';
import type {
  AllStationsCurrentResponse,
  EwsLevel,
  MapLayerId,
  StationSnapshot,
  UnitSystem,
} from '../types/weather';
import {
  classifyQcStatus,
  classifyStationEws,
  convertTempNum,
  degreesToCardinal,
  formatPrecip,
  formatPressure,
  formatTemp,
  formatWind,
  getChartThemeTokens,
  getCurrentMetrics,
  parseLocalDateShort,
  tempUnitLabel,
  toKmh,
} from '../utils/weatherFormat';
import { EChartBox } from './EChartBox';
import { StationMap } from './StationMap';

interface CurrentViewProps {
  data: AllStationsCurrentResponse;
  selectedStationId: string;
  onSelectStation: (stationId: string) => void;
  unit: UnitSystem;
  darkMode: boolean;
  refetchIntervalMs: number | false;
}

const LAYER_OPTIONS: { id: MapLayerId; label: string }[] = [
  { id: 'status', label: 'Weather Status' },
  { id: 'temperature', label: 'Temperature' },
  { id: 'heatIndex', label: 'Heat Index' },
  { id: 'rainfall', label: 'Rainfall Rate' },
  { id: 'wind', label: 'Wind' },
  { id: 'humidity', label: 'Humidity' },
  { id: 'health', label: 'Station Health' },
];

type HazardFilter = 'all' | EwsLevel;

function ewsTextClass(level: EwsLevel): string {
  switch (level) {
    case 'very_heavy':
      return 'text-red-500 dark:text-red-400';
    case 'heavy':
      return 'text-red-600 dark:text-red-400';
    case 'normal':
      return 'text-orange-600 dark:text-orange-400';
    case 'light':
      return 'text-green-600 dark:text-green-400';
    case 'dry':
      return 'text-slate-500 dark:text-slate-400';
    case 'offline':
      return 'text-slate-500 dark:text-slate-500';
  }
}

function ewsCardBorderClass(level: EwsLevel, isSelected: boolean): string {
  if (isSelected) {
    return 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/45 ring-1 ring-sky-500/60';
  }
  if (level === 'very_heavy') {
    return 'border-red-500/70 bg-red-50/40 dark:bg-red-950/25 hover:border-red-400';
  }
  if (level === 'heavy') {
    return 'border-red-400/50 bg-white dark:bg-slate-900 hover:border-red-400';
  }
  if (level === 'normal') {
    return 'border-orange-500/40 bg-white dark:bg-slate-900 hover:border-orange-400';
  }
  if (level === 'light') {
    return 'border-green-500/40 bg-white dark:bg-slate-900 hover:border-green-400';
  }
  if (level === 'offline') {
    return 'border-slate-200 dark:border-slate-800/80 bg-slate-100/70 dark:bg-slate-950/70 opacity-80 hover:opacity-100';
  }
  return 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600';
}

export const CurrentView: React.FC<CurrentViewProps> = ({
  data,
  selectedStationId,
  onSelectStation,
  unit,
  darkMode,
  refetchIntervalMs,
}) => {
  const [activeLayer, setActiveLayer] = useState<MapLayerId>('status');
  const [hazardFilter, setHazardFilter] = useState<HazardFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const tUnit = tempUnitLabel(unit);
  const chartTokens = useMemo(() => getChartThemeTokens(darkMode), [darkMode]);

  // Evaluate rainfall-only EWS (precipRate >= 25 Bahaya, 16-24 Lebat, 5-15 Normal, 1-5 Ringan, <1 Kering, 204 Offline)
  const assessedStations = useMemo(() => {
    return data.stations.map((st) => ({
      station: st,
      ews: classifyStationEws(st.latest, st.online),
    }));
  }, [data.stations]);

  const ewsCounts = useMemo(() => {
    const counts: Record<EwsLevel, number> = {
      very_heavy: 0,
      heavy: 0,
      normal: 0,
      light: 0,
      dry: 0,
      offline: 0,
    };
    assessedStations.forEach(({ ews }) => {
      counts[ews.level] += 1;
    });
    return counts;
  }, [assessedStations]);

  // EWS Danger Banner strictly triggers on precipRate >= 25 mm/h (Sangat Lebat)
  const dangerAlerts = useMemo(
    () => assessedStations.filter(({ ews }) => ews.level === 'very_heavy'),
    [assessedStations]
  );

  const filteredStations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return assessedStations.filter(({ station, ews }) => {
      if (hazardFilter !== 'all' && ews.level !== hazardFilter) return false;
      if (!q) return true;
      return (
        station.stationID.toLowerCase().includes(q) ||
        station.location.toLowerCase().includes(q) ||
        station.zone.toLowerCase().includes(q)
      );
    });
  }, [assessedStations, hazardFilter, searchTerm]);

  const mapStations: StationSnapshot[] = useMemo(
    () => filteredStations.map((item) => item.station),
    [filteredStations]
  );

  const selectedEntry = useMemo(() => {
    return (
      assessedStations.find((s) => s.station.stationID === selectedStationId) ||
      assessedStations[0]
    );
  }, [assessedStations, selectedStationId]);

  // Fetch hourly history for today (yyyymmdd) via /v2/pws/history/hourly
  const hourlyQuery = useQuery({
    queryKey: ['hourly-station', selectedEntry?.station.stationID],
    queryFn: () => fetchRealtimeStation(selectedEntry.station.stationID),
    enabled: Boolean(selectedEntry?.station.stationID),
    refetchInterval: refetchIntervalMs,
  });

  // Use latest hourly observation for detail cards when available, falling back to station snapshot
  const detailObs = useMemo(() => {
    const list = hourlyQuery.data?.observations;
    if (list && list.length > 0) {
      return list[list.length - 1];
    }
    return selectedEntry?.station.latest;
  }, [hourlyQuery.data, selectedEntry]);

  const isSelectedOffline =
    !selectedEntry?.station.online || hourlyQuery.data?.httpStatus === 204;

  // Hourly Temperature, Heat Index & Humidity ECharts
  const tempHourlyOption: EChartsCoreOption = useMemo(() => {
    const obsList = hourlyQuery.data?.observations ?? [];
    const labels = obsList.map((o) => parseLocalDateShort(o.obsTimeLocal).timeLabel.slice(0, 5));
    const temps = obsList.map((o) => convertTempNum(getCurrentMetrics(o).data.temp, unit));
    const heatIdx = obsList.map((o) => convertTempNum(getCurrentMetrics(o).data.heatIndex, unit));
    const rh = obsList.map((o) => o.humidity);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: chartTokens.tooltipBg,
        borderColor: chartTokens.tooltipBorder,
        textStyle: { color: chartTokens.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        textStyle: { color: chartTokens.textColor, fontSize: 11 },
      },
      grid: { left: 44, right: 44, top: 36, bottom: 28 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: chartTokens.axisLine } },
        axisLabel: { color: chartTokens.mutedColor, fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          name: tUnit,
          nameTextStyle: { color: chartTokens.mutedColor, fontSize: 10 },
          axisLabel: { color: chartTokens.mutedColor, fontSize: 10 },
          splitLine: { lineStyle: { color: chartTokens.gridLine } },
        },
        {
          type: 'value',
          name: '% RH',
          min: 40,
          max: 100,
          nameTextStyle: { color: chartTokens.mutedColor, fontSize: 10 },
          axisLabel: { color: chartTokens.mutedColor, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: `Air Temp (${tUnit})`,
          type: 'line',
          smooth: true,
          data: temps,
          itemStyle: { color: '#f59e0b' },
          lineStyle: { width: 2 },
          symbolSize: 5,
        },
        {
          name: `Heat Index (${tUnit})`,
          type: 'line',
          smooth: true,
          data: heatIdx,
          itemStyle: { color: '#ef4444' },
          lineStyle: { width: 1.75, type: 'dashed' },
          symbolSize: 4,
        },
        {
          name: 'Humidity (%)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          data: rh,
          itemStyle: { color: '#06b6d4' },
          lineStyle: { width: 1.75 },
          areaStyle: { color: 'rgba(6, 182, 212, 0.10)' },
          symbolSize: 4,
        },
      ],
    };
  }, [hourlyQuery.data, unit, tUnit, chartTokens]);

  // Hourly Rainfall Rate, Accumulation (precipTotal) & Wind Speed/Gust ECharts
  const hazardHourlyOption: EChartsCoreOption = useMemo(() => {
    const obsList = hourlyQuery.data?.observations ?? [];
    const labels = obsList.map((o) => parseLocalDateShort(o.obsTimeLocal).timeLabel.slice(0, 5));
    const rainRate = obsList.map((o) => getCurrentMetrics(o).data.precipRate);
    const rainTotalSeries = obsList.map((o) =>
      Number(getCurrentMetrics(o).data.precipTotal.toFixed(1))
    );
    const windSpeed = obsList.map((o) => {
      const { data: m, isSI } = getCurrentMetrics(o);
      const kmh = toKmh(m.windSpeed, isSI);
      return unit === 'imperial' ? Number((kmh * 0.621371).toFixed(1)) : Number(kmh.toFixed(1));
    });
    const windGust = obsList.map((o) => {
      const { data: m, isSI } = getCurrentMetrics(o);
      const kmh = toKmh(m.windGust, isSI);
      return unit === 'imperial' ? Number((kmh * 0.621371).toFixed(1)) : Number(kmh.toFixed(1));
    });
    const wUnit = unit === 'imperial' ? 'mph' : 'km/h';

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: chartTokens.tooltipBg,
        borderColor: chartTokens.tooltipBorder,
        textStyle: { color: chartTokens.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        type: 'scroll',
        textStyle: { color: chartTokens.textColor, fontSize: 11 },
      },
      grid: { left: 44, right: 44, top: 40, bottom: 28 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: chartTokens.axisLine } },
        axisLabel: { color: chartTokens.mutedColor, fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'mm',
          min: 0,
          nameTextStyle: { color: chartTokens.mutedColor, fontSize: 10 },
          axisLabel: { color: chartTokens.mutedColor, fontSize: 10 },
          splitLine: { lineStyle: { color: chartTokens.gridLine } },
        },
        {
          type: 'value',
          name: wUnit,
          min: 0,
          nameTextStyle: { color: chartTokens.mutedColor, fontSize: 10 },
          axisLabel: { color: chartTokens.mutedColor, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Rainfall Rate (mm/h)',
          type: 'bar',
          data: rainRate.map((v) => ({
            value: v,
            itemStyle: {
              color:
                v >= 25
                  ? '#dc2626'
                  : v >= 16
                  ? '#ef4444'
                  : v >= 5
                  ? '#f97316'
                  : v >= 1
                  ? '#22c55e'
                  : '#64748b',
              borderRadius: [3, 3, 0, 0],
            },
          })),
          barMaxWidth: 20,
        },
        {
          name: 'Rainfall Accum (mm)',
          type: 'line',
          yAxisIndex: 0,
          smooth: true,
          data: rainTotalSeries,
          itemStyle: { color: '#3b82f6' },
          lineStyle: { width: 2 },
          areaStyle: { color: 'rgba(59, 130, 246, 0.14)' },
          symbolSize: 4,
        },
        {
          name: `Wind Speed (${wUnit})`,
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          data: windSpeed,
          itemStyle: { color: '#22d3ee' },
          lineStyle: { width: 2 },
          symbolSize: 4,
        },
        {
          name: `Wind Gust (${wUnit})`,
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          data: windGust,
          itemStyle: { color: '#a855f7' },
          lineStyle: { width: 1.75, type: 'dashed' },
          symbolSize: 5,
        },
      ],
    };
  }, [hourlyQuery.data, unit, chartTokens]);

  if (!selectedEntry || !detailObs) return null;

  const st = selectedEntry.station;
  const obs = detailObs;
  const { data: m, isSI } = getCurrentMetrics(obs);
  const ews = classifyStationEws(obs, !isSelectedOffline);
  const windSpd = formatWind(m.windSpeed, unit, isSI);
  const windGst = formatWind(m.windGust, unit, isSI);
  const windDir = degreesToCardinal(obs.winddir);
  const pressure = formatPressure(m.pressure, unit);
  const rainTotal = formatPrecip(m.precipTotal, unit);
  const qc = classifyQcStatus(isSelectedOffline ? -1 : obs.qcStatus);
  const windAngle = obs.winddir ?? 0;

  return (
    <div className="space-y-6">
      {/* EWS Severe Rainfall Alert Strip (ONLY precipRate >= 25 mm/h — Sangat Lebat) */}
      {dangerAlerts.length > 0 && (
        <section
          aria-label="Peringatan Dini Hujan Sangat Lebat"
          className="bg-white dark:bg-slate-900 border border-red-500/60 rounded-xl p-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="w-4 h-4 text-red-500 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-red-600 dark:text-red-400">
                  Peringatan Bahaya EWS (Hujan Sangat Lebat ≥ 25 mm/h) — {dangerAlerts.length} Stasiun
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Indikator bahaya aktif berdasarkan intensitas curah hujan. Klik stasiun untuk memusatkan peta.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dangerAlerts.map(({ station, ews: stEws }) => (
                <button
                  key={station.stationID}
                  type="button"
                  onClick={() => onSelectStation(station.stationID)}
                  className={`px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    station.stationID === selectedStationId
                      ? 'bg-red-600 text-white border-red-500'
                      : 'bg-slate-50 dark:bg-slate-950 border-red-500/50 text-slate-800 dark:text-slate-100 hover:bg-red-950/30'
                  }`}
                >
                  <span className="font-semibold">{station.location}</span>
                  <span className="mx-1.5 opacity-50">·</span>
                  <span className="font-mono text-[11px]">{stEws.reasons[0]}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Map Parameter Layer Selector + EWS Rainfall Filter Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        {(() => {
          const filterOptions = [
            { id: 'all' as const, label: `Semua (${data.stations.length})`, dot: null },
            { id: 'very_heavy' as const, label: `Bahaya ≥25 (${ewsCounts.very_heavy})`, dot: '#dc2626' },
            { id: 'heavy' as const, label: `Lebat 16–24 (${ewsCounts.heavy})`, dot: '#ef4444' },
            { id: 'normal' as const, label: `Normal 5–15 (${ewsCounts.normal})`, dot: '#f97316' },
            { id: 'light' as const, label: `Ringan 1–5 (${ewsCounts.light})`, dot: '#22c55e' },
            { id: 'dry' as const, label: `Kering <1 (${ewsCounts.dry})`, dot: '#64748b' },
            { id: 'offline' as const, label: `Offline (${ewsCounts.offline})`, dot: '#475569' },
          ];

          return (
            <>
              {/* Mobile (< md): Side-by-side 2-column dropdowns to save vertical space */}
              <div className="grid grid-cols-2 gap-2 md:hidden">
                <div className="min-w-0">
                  <label
                    htmlFor="mobile-layer-select"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    Visualisasi
                  </label>
                  <div className="relative">
                    <select
                      id="mobile-layer-select"
                      value={activeLayer}
                      onChange={(e) => setActiveLayer(e.target.value as MapLayerId)}
                      className="w-full min-h-[44px] appearance-none pl-3 pr-8 py-2 text-xs font-medium rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer truncate"
                    >
                      {LAYER_OPTIONS.map((layer) => (
                        <option key={layer.id} value={layer.id}>
                          {layer.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor="mobile-filter-select"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    Filter Status
                  </label>
                  <div className="relative">
                    <select
                      id="mobile-filter-select"
                      value={hazardFilter}
                      onChange={(e) => setHazardFilter(e.target.value as HazardFilter)}
                      className="w-full min-h-[44px] appearance-none pl-3 pr-8 py-2 text-xs font-medium rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer truncate"
                    >
                      {filterOptions.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                {/* Desktop (≥ md): 7 Dynamic Marker Layer Buttons */}
                <div className="hidden md:flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200/80 dark:border-slate-800">
                  {LAYER_OPTIONS.map((layer) => (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => setActiveLayer(layer.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeLayer === layer.id
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {layer.label}
                    </button>
                  ))}
                </div>

                {/* Search Input */}
                <div className="relative w-full xl:w-64">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Cari stasiun, ROM, KM, zona..."
                    aria-label="Cari stasiun cuaca"
                    className="w-full min-h-[40px] md:min-h-0 pl-8 pr-3 py-2 md:py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  />
                </div>
              </div>

              {/* Desktop (≥ md): Rainfall EWS Intensity & Station Status Filter Buttons */}
              <div className="hidden md:flex flex-wrap items-center gap-1.5 pt-1">
                {filterOptions.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHazardFilter(f.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      hazardFilter === f.id
                        ? 'bg-slate-900 text-white border-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-200'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    {f.dot && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: f.dot }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{f.label}</span>
                  </button>
                ))}
              </div>
            </>
          );
        })()}
      </section>

      {/* Full-Width MapLibre Google Satellite Map + BMKG Radar WMS Overlay */}
      <section aria-label="Peta Sebaran Stasiun Cuaca dan Radar BMKG">
        <StationMap
          stations={mapStations}
          selectedStationId={st.stationID}
          activeLayer={activeLayer}
          unit={unit}
          onSelectStation={onSelectStation}
        />
      </section>

      {/* 20 Station Data Cards Grid (Replaces PWS Table — Click any card to focus & inspect) */}
      <section aria-label="Kartu Data 20 Stasiun Cuaca">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Data Stasiun Cuaca ({filteredStations.length} dari {data.stations.length} stasiun)
          </h2>
        </div>

        {filteredStations.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Tidak ada stasiun sesuai filter intensitas hujan atau pencarian saat ini.
            </p>
            <button
              type="button"
              onClick={() => {
                setHazardFilter('all');
                setSearchTerm('');
              }}
              className="mt-3 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-sky-600 text-white cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {filteredStations.map(({ station, ews: cardEws }) => {
              const { data: cm, isSI: cardSI } = getCurrentMetrics(station.latest);
              const cWind = formatWind(cm.windSpeed, unit, cardSI);
              const isSelected = station.stationID === st.stationID;

              return (
                <button
                  key={station.stationID}
                  type="button"
                  onClick={() => onSelectStation(station.stationID)}
                  className={`text-left rounded-xl p-3.5 border transition-colors cursor-pointer flex flex-col justify-between ${ewsCardBorderClass(
                    cardEws.level,
                    isSelected
                  )}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {station.location}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {station.stationID} · {station.zone}
                        </p>
                      </div>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                        style={{ backgroundColor: cardEws.colorHex }}
                        aria-hidden="true"
                      />
                    </div>

                    {/* Rainfall EWS Indicator Line */}
                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <span className={`text-[11px] font-semibold ${ewsTextClass(cardEws.level)}`}>
                        {cardEws.isDanger ? '▲ ' : ''}
                        {cardEws.label}
                      </span>
                      {station.online ? (
                        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {cm.precipRate.toFixed(1)}{' '}
                          <span className="text-[10px] font-normal text-slate-400">mm/h</span>
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-slate-500">HTTP {station.httpStatus ?? 204}</span>
                      )}
                    </div>
                  </div>

                  {/* Secondary Station Telemetry Row */}
                  {station.online ? (
                    <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 grid grid-cols-4 gap-1 text-[11px] font-mono tabular-nums">
                      <div>
                        <span className="block text-[9px] text-slate-400">Accum</span>
                        <span
                          className={
                            cm.precipTotal > 0
                              ? 'text-sky-600 dark:text-sky-400 font-semibold whitespace-nowrap'
                              : 'text-slate-800 dark:text-slate-200 whitespace-nowrap'
                          }
                        >
                          {cm.precipTotal.toFixed(1)}mm
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-400">Temp</span>
                        <span className="text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {formatTemp(cm.temp, unit, 1)}°
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-400">RH</span>
                        <span className="text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {typeof station.latest.humidity === 'number' ? `${Math.round(station.latest.humidity)}%` : '—'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[9px] text-slate-400">Wind</span>
                        <span className="text-slate-800 dark:text-slate-200 whitespace-nowrap">{cWind.value}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Tidak ada data aktif</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Selected Station Detail Header Strip */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{st.stationID}</span>
            <span aria-hidden="true">·</span>
            <span>Zona {st.zone}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {st.lat.toFixed(5)}°, {st.lon.toFixed(5)}°
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-sans font-semibold ${ewsTextClass(ews.level)}`}>
              EWS: {ews.label}
            </span>
          </div>
          <h2 className="mt-1 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50">
            Detail Data ({st.stationID} - {st.location})
          </h2>
        </div>
        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {isSelectedOffline
            ? `Status: Offline (HTTP ${hourlyQuery.data?.httpStatus ?? st.httpStatus ?? 204})`
            : `${obs.obsTimeLocal} WITA · ${ews.reasons[0]}`}
        </p>
      </section>

      {isSelectedOffline ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
          <WifiOff className="w-6 h-6 text-slate-500 mx-auto" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Stasiun {st.location} ({st.stationID}) Saat Ini Offline
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            API mengembalikan respons HTTP 204 (No Content) untuk tanggal {hourlyQuery.data?.date ?? 'hari ini'}. Pilih stasiun lain pada kartu di atas untuk melihat data aktif.
          </p>
        </section>
      ) : (
        <>
          {/* 4-Category Grouped Cards: Hazard, Comfort, Environment, Station Health */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* Priority 1: Weather Hazard & Early Warning */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    Weather Hazard &amp; Early Warning
                  </h3>
                  <span className={`text-xs font-semibold ${ewsTextClass(ews.level)}`}>
                    {ews.label}
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Rainfall Rate</p>
                  <p
                    className="mt-1.5 text-2xl font-mono font-semibold tabular-nums"
                    style={{ color: ews.colorHex }}
                  >
                    {m.precipRate.toFixed(1)}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400">mm/h</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Rainfall Total</p>
                  <p className="mt-1.5 text-2xl font-mono font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                    {rainTotal.value}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400">{rainTotal.unitLabel}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Wind Gust</p>
                  <p className="mt-1.5 text-2xl font-mono font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                    {windGst.value}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400">{windGst.unitLabel}</p>
                </div>
              </div>
            </div>

            {/* Priority 2: Human Comfort & Health */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Human Comfort &amp; Health
                </h3>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-x-4 gap-y-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Heat Index</p>
                  <p className="mt-1 text-xl font-mono font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                    {formatTemp(m.heatIndex, unit, 1)}
                    <span className="text-xs font-normal text-slate-400 ml-1">{tUnit}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Air Temperature</p>
                  <p className="mt-1 text-xl font-mono font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                    {formatTemp(m.temp, unit, 1)}
                    <span className="text-xs font-normal text-slate-400 ml-1">{tUnit}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Relative Humidity</p>
                  <p className="mt-1 text-xl font-mono font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums">
                    {obs.humidity}
                    <span className="text-xs font-normal text-slate-400 ml-1">%</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">UV Index</p>
                  <p className="mt-1 text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {obs.uv ?? '—'}
                    <span className="text-xs font-normal text-slate-400 ml-1">index</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Solar Radiation</p>
                  <p className="mt-1 text-lg font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    {typeof obs.solarRadiation === 'number' && Number.isFinite(obs.solarRadiation)
                      ? obs.solarRadiation.toFixed(1)
                      : '—'}
                    <span className="text-xs font-normal text-slate-400 ml-1">W/m²</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Wind Chill</p>
                  <p className="mt-1 text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatTemp(m.windChill, unit, 1)}
                    <span className="text-xs font-normal text-slate-400 ml-1">{tUnit}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Priority 3: Atmospheric Conditions + Wind Speed Compass */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Atmospheric Conditions
                </h3>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-6">
                <svg
                  width="124"
                  height="124"
                  viewBox="0 0 124 124"
                  className="shrink-0"
                  role="img"
                  aria-label={`Indikator angin ${windSpd.value} ${windSpd.unitLabel} arah ${windAngle} derajat`}
                >
                  <circle
                    cx="62"
                    cy="62"
                    r="50"
                    fill="none"
                    className="stroke-slate-200 dark:stroke-slate-700"
                    strokeWidth="1.25"
                  />
                  <circle
                    cx="62"
                    cy="62"
                    r="36"
                    fill="none"
                    className="stroke-slate-100 dark:stroke-slate-800"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <text x="62" y="10" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">N</text>
                  <text x="118" y="65" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">E</text>
                  <text x="62" y="121" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">S</text>
                  <text x="6" y="65" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">W</text>
                  <g transform={`rotate(${windAngle} 62 62)`}>
                    <polygon points="62,14 67,25 57,25" className="fill-sky-500" />
                    <line x1="62" y1="22" x2="62" y2="39" className="stroke-sky-500" strokeWidth="2" />
                  </g>
                  <text
                    x="62"
                    y="62"
                    textAnchor="middle"
                    className="fill-slate-900 dark:fill-slate-50 text-[16px] font-mono font-semibold tabular-nums"
                  >
                    {windSpd.value}
                  </text>
                  <text
                    x="62"
                    y="75"
                    textAnchor="middle"
                    className="fill-slate-400 text-[9px] font-mono"
                  >
                    {windSpd.unitLabel}
                  </text>
                </svg>

                <div className="flex-1 w-full grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Atmospheric Pressure</p>
                    <p className="mt-1 text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {pressure.value}
                      <span className="text-xs font-normal text-slate-400 ml-1">{pressure.unitLabel}</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Dew Point</p>
                    <p className="mt-1 text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatTemp(m.dewpt, unit, 1)}
                      <span className="text-xs font-normal text-slate-400 ml-1">{tUnit}</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Wind Speed</p>
                    <p className="mt-1 text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {windSpd.value}
                      <span className="text-xs font-normal text-slate-400 ml-1">{windSpd.unitLabel}</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Wind Direction</p>
                    <p className="mt-1 text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {obs.winddir ?? '—'}°
                      <span className="text-xs font-normal text-slate-400 ml-1.5">{windDir.code}</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Priority 4: Station Health & Data Quality */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    Station Health &amp; Data Quality
                  </h3>
                  <span
                    className={`text-xs font-semibold ${
                      qc.valid ? 'text-green-600 dark:text-green-400' : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {qc.valid ? '● ' : '▲ '}
                    {qc.label} (qcStatus={obs.qcStatus})
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Station ID</p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">{obs.stationID}</p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Neighborhood</p>
                  <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 truncate">
                    {obs.neighborhood || st.location}, {obs.country}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Elevation</p>
                  <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    {m.elev ?? st.elev} m
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Coordinates</p>
                  <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    {(typeof obs.lat === 'number' ? obs.lat : st.lat).toFixed(4)},{' '}
                    {(typeof obs.lon === 'number' ? obs.lon : st.lon).toFixed(4)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Software</p>
                  <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100 truncate">{obs.softwareType}</p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Hourly Records</p>
                  <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    {hourlyQuery.data?.observations?.length ?? 0} jam ({hourlyQuery.data?.date ?? '—'})
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Local: {obs.obsTimeLocal}</span>
                  <span>UTC: {obs.obsTimeUtc}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Hourly History Charts (from /v2/pws/history/hourly?date=yyyymmdd) */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Hourly Temperature, Heat Index &amp; Humidity
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Weather Station History Hourly ({hourlyQuery.data?.date ?? 'today'}) · {st.location} ({st.stationID})
                  </p>
                </div>
              </div>
              <EChartBox option={tempHourlyOption} height={260} />
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Hourly Rainfall Rate, Accumulation &amp; Wind Speed/Gust
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pembaruan otomatis {refetchIntervalMs ? `${refetchIntervalMs / 1000}s` : 'dijeda'}
                  </p>
                </div>
              </div>
              <EChartBox option={hazardHourlyOption} height={260} />
            </div>
          </section>
        </>
      )}
    </div>
  );
};
