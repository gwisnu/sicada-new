import React, { useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts';
import { ChevronDown, ChevronUp, Download } from 'lucide-react';
import { STATION_DIRECTORY } from '../data/stations';
import type { HistoricalApiResponse, UnitSystem } from '../types/weather';
import {
  buildHistoricalCsv,
  classifyQcStatus,
  convertTempNum,
  degreesToCardinal,
  downloadCsvFile,
  formatPrecip,
  formatTemp,
  formatWind,
  getChartThemeTokens,
  getSummaryMetrics,
  parseLocalDateShort,
  tempUnitLabel,
} from '../utils/weatherFormat';
import { EChartBox } from './EChartBox';

interface HistoricalViewProps {
  data: HistoricalApiResponse | undefined;
  isLoading: boolean;
  selectedStationId: string;
  onSelectStation: (stationId: string) => void;
  unit: UnitSystem;
  darkMode: boolean;
}

function buildRangeAreaOption({
  dates,
  lows,
  highs,
  avgs,
  unitLabel,
  bandColor,
  lineColor,
  tokens,
  avgLabel = 'Average',
  yMin,
  yMax,
}: {
  dates: string[];
  lows: number[];
  highs: number[];
  avgs?: number[];
  unitLabel: string;
  bandColor: string;
  lineColor: string;
  tokens: ReturnType<typeof getChartThemeTokens>;
  avgLabel?: string;
  yMin?: number;
  yMax?: number;
}): EChartsCoreOption {
  const spans = highs.map((h, i) => Number(Math.max(0, h - lows[i]).toFixed(2)));
  const series: unknown[] = [
    {
      name: 'Low',
      type: 'line',
      stack: 'range-band',
      data: lows,
      lineStyle: { opacity: 0.45, width: 1, color: lineColor },
      itemStyle: { color: lineColor },
      symbol: 'none',
      areaStyle: { opacity: 0 },
    },
    {
      name: 'High - Low Band',
      type: 'line',
      stack: 'range-band',
      data: spans,
      lineStyle: { opacity: 0 },
      symbol: 'none',
      areaStyle: { color: bandColor },
      tooltip: { show: false },
    },
    {
      name: 'High',
      type: 'line',
      data: highs,
      lineStyle: { opacity: 0.7, width: 1.5, type: 'dashed', color: lineColor },
      itemStyle: { color: lineColor },
      symbolSize: 4,
    },
  ];

  if (avgs) {
    series.push({
      name: avgLabel,
      type: 'line',
      smooth: true,
      data: avgs,
      lineStyle: { width: 2.25, color: lineColor },
      itemStyle: { color: lineColor },
      symbolSize: 6,
    });
  }

  return {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: tokens.tooltipBg,
      borderColor: tokens.tooltipBorder,
      textStyle: { color: tokens.tooltipText, fontSize: 12 },
    },
    legend: {
      top: 0,
      data: avgs ? ['High', avgLabel, 'Low'] : ['High', 'Low'],
      textStyle: { color: tokens.textColor, fontSize: 11 },
    },
    grid: { left: 46, right: 20, top: 34, bottom: 28 },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: tokens.axisLine } },
      axisLabel: { color: tokens.mutedColor, fontSize: 10 },
    },
    yAxis: {
      type: 'value',
      name: unitLabel,
      min: yMin ?? 'dataMin',
      max: yMax ?? 'dataMax',
      scale: true,
      nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
      axisLabel: { color: tokens.mutedColor, fontSize: 10 },
      splitLine: { lineStyle: { color: tokens.gridLine } },
    },
    series,
  };
}

export const HistoricalView: React.FC<HistoricalViewProps> = ({
  data,
  isLoading,
  selectedStationId,
  onSelectStation,
  unit,
  darkMode,
}) => {
  const [showDetailed, setShowDetailed] = useState(true);
  const tUnit = tempUnitLabel(unit);
  const wUnit = unit === 'imperial' ? 'mph' : 'km/h';
  const tokens = useMemo(() => getChartThemeTokens(darkMode), [darkMode]);

  const summaries = useMemo(() => {
    const raw = data?.summaries ?? [];
    return [...raw].sort((a, b) => a.epoch - b.epoch);
  }, [data?.summaries]);

  const dates = useMemo(
    () => summaries.map((s) => parseLocalDateShort(s.obsTimeLocal).shortDate),
    [summaries]
  );

  // 1. Rainfall History (columnLine)
  const rainfallOption = useMemo<EChartsCoreOption>(() => {
    const totals = summaries.map((s) => {
      const mm = getSummaryMetrics(s).data.precipTotal;
      return unit === 'imperial' ? Number((mm / 25.4).toFixed(2)) : mm;
    });
    const rates = summaries.map((s) => {
      const mmh = getSummaryMetrics(s).data.precipRate;
      return unit === 'imperial' ? Number((mmh / 25.4).toFixed(2)) : mmh;
    });
    const rUnit = unit === 'imperial' ? 'in' : 'mm';

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        textStyle: { color: tokens.textColor, fontSize: 11 },
      },
      grid: { left: 46, right: 48, top: 36, bottom: 28 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: tokens.axisLine } },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          name: rUnit,
          min: 0,
          nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
          axisLabel: { color: tokens.mutedColor, fontSize: 10 },
          splitLine: { lineStyle: { color: tokens.gridLine } },
        },
        {
          type: 'value',
          name: `${rUnit}/h`,
          min: 0,
          nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
          axisLabel: { color: tokens.mutedColor, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: `Rainfall Total (${rUnit})`,
          type: 'bar',
          data: totals,
          barMaxWidth: 32,
          itemStyle: { color: '#0284c7', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: `Peak Rate (${rUnit}/h)`,
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          data: rates,
          itemStyle: { color: '#38bdf8' },
          lineStyle: { width: 2.25 },
          symbolSize: 6,
        },
      ],
    };
  }, [summaries, dates, unit, tokens]);

  // 2. Wind Speed & Gust (multiLine)
  const windOption = useMemo<EChartsCoreOption>(() => {
    const conv = (kmh: number) =>
      unit === 'imperial' ? Number((kmh * 0.621371).toFixed(1)) : Number(kmh.toFixed(1));
    const speedHigh = summaries.map((s) => conv(getSummaryMetrics(s).data.windspeedHigh));
    const speedAvg = summaries.map((s) => conv(getSummaryMetrics(s).data.windspeedAvg));
    const gustHigh = summaries.map((s) => conv(getSummaryMetrics(s).data.windgustHigh));
    const gustAvg = summaries.map((s) => conv(getSummaryMetrics(s).data.windgustAvg));

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        textStyle: { color: tokens.textColor, fontSize: 11 },
      },
      grid: { left: 46, right: 20, top: 36, bottom: 28 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: tokens.axisLine } },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: wUnit,
        min: 0,
        nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
        splitLine: { lineStyle: { color: tokens.gridLine } },
      },
      series: [
        {
          name: 'Wind Gust Max',
          type: 'line',
          smooth: true,
          data: gustHigh,
          itemStyle: { color: '#ef4444' },
          lineStyle: { width: 2.25 },
          symbolSize: 6,
        },
        {
          name: 'Wind Speed Max',
          type: 'line',
          smooth: true,
          data: speedHigh,
          itemStyle: { color: '#f59e0b' },
          lineStyle: { width: 2 },
          symbolSize: 5,
        },
        {
          name: 'Wind Gust Avg',
          type: 'line',
          smooth: true,
          data: gustAvg,
          itemStyle: { color: '#38bdf8' },
          lineStyle: { width: 1.5, type: 'dashed' },
          symbolSize: 4,
        },
        {
          name: 'Wind Speed Avg',
          type: 'line',
          smooth: true,
          data: speedAvg,
          itemStyle: { color: '#10b981' },
          lineStyle: { width: 1.5 },
          symbolSize: 4,
        },
      ],
    };
  }, [summaries, dates, unit, wUnit, tokens]);

  // 3. Temperature Trend (rangeAreaLine)
  const tempOption = useMemo(
    () =>
      buildRangeAreaOption({
        dates,
        lows: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.tempLow, unit)),
        highs: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.tempHigh, unit)),
        avgs: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.tempAvg, unit)),
        unitLabel: tUnit,
        bandColor: 'rgba(245, 158, 11, 0.16)',
        lineColor: '#f59e0b',
        tokens,
      }),
    [summaries, dates, unit, tUnit, tokens]
  );

  // 4. Heat Index Trend (rangeAreaLine)
  const heatIndexOption = useMemo(
    () =>
      buildRangeAreaOption({
        dates,
        lows: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.heatindexLow, unit)),
        highs: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.heatindexHigh, unit)),
        avgs: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.heatindexAvg, unit)),
        unitLabel: tUnit,
        bandColor: 'rgba(239, 68, 68, 0.16)',
        lineColor: '#ef4444',
        tokens,
      }),
    [summaries, dates, unit, tUnit, tokens]
  );

  // 5. Humidity Trend (rangeAreaLine)
  const humidityOption = useMemo(
    () =>
      buildRangeAreaOption({
        dates,
        lows: summaries.map((s) => s.humidityLow),
        highs: summaries.map((s) => s.humidityHigh),
        avgs: summaries.map((s) => s.humidityAvg),
        unitLabel: '%',
        bandColor: 'rgba(6, 182, 212, 0.16)',
        lineColor: '#06b6d4',
        tokens,
        yMin: 45,
        yMax: 100,
      }),
    [summaries, dates, tokens]
  );

  // 6. Atmospheric Pressure (rangeAreaLine + trend)
  const pressureOption = useMemo<EChartsCoreOption>(() => {
    const pMin = summaries.map((s) => getSummaryMetrics(s).data.pressureMin);
    const pMax = summaries.map((s) => getSummaryMetrics(s).data.pressureMax);
    const pTrend = summaries.map((s) => getSummaryMetrics(s).data.pressureTrend);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        textStyle: { color: tokens.textColor, fontSize: 11 },
      },
      grid: { left: 52, right: 44, top: 34, bottom: 28 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: tokens.axisLine } },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'hPa',
          scale: true,
          nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
          axisLabel: { color: tokens.mutedColor, fontSize: 10 },
          splitLine: { lineStyle: { color: tokens.gridLine } },
        },
        {
          type: 'value',
          name: 'Δ hPa',
          nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
          axisLabel: { color: tokens.mutedColor, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Pressure Max',
          type: 'line',
          smooth: true,
          data: pMax,
          itemStyle: { color: '#38bdf8' },
          lineStyle: { width: 2 },
        },
        {
          name: 'Pressure Min',
          type: 'line',
          smooth: true,
          data: pMin,
          itemStyle: { color: '#818cf8' },
          lineStyle: { width: 1.75, type: 'dashed' },
        },
        {
          name: 'Trend',
          type: 'bar',
          yAxisIndex: 1,
          data: pTrend,
          barMaxWidth: 16,
          itemStyle: {
            color: (p: { value: number }) => (p.value >= 0 ? '#10b981' : '#f43f5e'),
          },
        },
      ],
    };
  }, [summaries, dates, tokens]);

  // 7. Dew Point Trend (rangeAreaLine)
  const dewPointOption = useMemo(
    () =>
      buildRangeAreaOption({
        dates,
        lows: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.dewptLow, unit)),
        highs: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.dewptHigh, unit)),
        avgs: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.dewptAvg, unit)),
        unitLabel: tUnit,
        bandColor: 'rgba(16, 185, 129, 0.16)',
        lineColor: '#10b981',
        tokens,
      }),
    [summaries, dates, unit, tUnit, tokens]
  );

  // 8. Wind Chill Trend (rangeAreaLine)
  const windChillOption = useMemo(
    () =>
      buildRangeAreaOption({
        dates,
        lows: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.windchillLow, unit)),
        highs: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.windchillHigh, unit)),
        avgs: summaries.map((s) => convertTempNum(getSummaryMetrics(s).data.windchillAvg, unit)),
        unitLabel: tUnit,
        bandColor: 'rgba(56, 189, 248, 0.16)',
        lineColor: '#38bdf8',
        tokens,
      }),
    [summaries, dates, unit, tUnit, tokens]
  );

  // 9. Solar Radiation & UV (dualAxisLine)
  const solarUvOption = useMemo<EChartsCoreOption>(() => {
    const solar = summaries.map((s) => s.solarRadiationHigh ?? 0);
    const uv = summaries.map((s) => s.uvHigh ?? 0);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        textStyle: { color: tokens.textColor, fontSize: 11 },
      },
      grid: { left: 48, right: 40, top: 34, bottom: 28 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: tokens.axisLine } },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'W/m²',
          min: 0,
          nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
          axisLabel: { color: tokens.mutedColor, fontSize: 10 },
          splitLine: { lineStyle: { color: tokens.gridLine } },
        },
        {
          type: 'value',
          name: 'UV',
          min: 0,
          max: 12,
          nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
          axisLabel: { color: tokens.mutedColor, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Solar Radiation High (W/m²)',
          type: 'line',
          smooth: true,
          data: solar,
          itemStyle: { color: '#f59e0b' },
          areaStyle: { color: 'rgba(245, 158, 11, 0.14)' },
          lineStyle: { width: 2 },
        },
        {
          name: 'UV Index High',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          data: uv,
          itemStyle: { color: '#a855f7' },
          lineStyle: { width: 2, type: 'dashed' },
        },
      ],
    };
  }, [summaries, dates, tokens]);

  // 10. Wind Direction Polar Chart
  const windDirectionPolarOption = useMemo<EChartsCoreOption>(() => {
    // 8 compass sectors for rose aggregation + exact daily scatter points on polar coordinate
    const scatterData = summaries.map((s) => {
      const m = getSummaryMetrics(s).data;
      const deg = s.winddirAvg ?? 0;
      return {
        value: [m.windgustHigh, deg],
        name: parseLocalDateShort(s.obsTimeLocal).shortDate,
      };
    });

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.tooltipText, fontSize: 12 },
        formatter: (params: { name?: string; value?: [number, number] }) => {
          const val = params.value ?? [0, 0];
          const dir = degreesToCardinal(val[1]);
          return `${params.name ?? ''}<br/>Arah: ${val[1]}° (${dir.code})<br/>Gust Maks: ${val[0]} km/h`;
        },
      },
      polar: { radius: '74%' },
      angleAxis: {
        type: 'value',
        startAngle: 90,
        clockwise: true,
        min: 0,
        max: 360,
        interval: 45,
        axisLabel: {
          color: tokens.mutedColor,
          fontSize: 10,
          formatter: (v: number) => {
            const labels: Record<number, string> = {
              0: 'N',
              45: 'NE',
              90: 'E',
              135: 'SE',
              180: 'S',
              225: 'SW',
              270: 'W',
              315: 'NW',
            };
            return labels[v] ?? '';
          },
        },
        splitLine: { lineStyle: { color: tokens.gridLine } },
      },
      radiusAxis: {
        min: 0,
        axisLabel: { color: tokens.mutedColor, fontSize: 9 },
        splitLine: { lineStyle: { color: tokens.gridLine } },
      },
      series: [
        {
          name: 'Daily Wind Vector',
          type: 'scatter',
          coordinateSystem: 'polar',
          symbolSize: 11,
          data: scatterData,
          itemStyle: { color: '#38bdf8', borderColor: '#0284c7', borderWidth: 1.5 },
        },
      ],
    };
  }, [summaries, tokens]);

  const handleExportCsv = () => {
    if (summaries.length === 0) return;
    downloadCsvFile(buildHistoricalCsv(summaries), `sicada_historical_${selectedStationId}_7d.csv`);
  };

  const stationMeta = STATION_DIRECTORY.find((s) => s.stationID === selectedStationId);

  return (
    <div className="space-y-6">
      {/* Header & Station Selector */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedStationId}</span>
            <span aria-hidden="true">·</span>
            <span>{stationMeta?.location}</span>
            <span aria-hidden="true">·</span>
            <span>Asia/Makassar · Period 7d</span>
            {summaries[0] && typeof summaries[0].lat === 'number' && typeof summaries[0].lon === 'number' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {summaries[0].lat.toFixed(3)}°, {summaries[0].lon.toFixed(3)}°
                </span>
              </>
            )}
          </div>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Daily Weather Summary (7 Hari Historis)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="historical-station-select" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Stasiun:
            </label>
            <select
              id="historical-station-select"
              value={selectedStationId}
              onChange={(e) => onSelectStation(e.target.value)}
              className="px-3 py-2 text-xs font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
            >
              {STATION_DIRECTORY.map((st) => (
                <option key={st.stationID} value={st.stationID}>
                  {st.stationID} — {st.location} ({st.zone})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={summaries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </section>

      {isLoading && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-72 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
          ))}
        </div>
      )}

      {!isLoading && summaries.length > 0 && (
        <>
          {/* 5 Primary Mining Weather Charts */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Grafik Utama
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Rainfall · Wind · Temperature · Heat Index · Humidity
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 1. Rainfall History */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Rainfall History
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Hazard · Column + Rate Line
                  </span>
                </div>
                <EChartBox option={rainfallOption} height={260} />
              </div>

              {/* 2. Wind Speed & Gust */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Wind Speed &amp; Gust
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Hazard · Multi-Line ({wUnit})
                  </span>
                </div>
                <EChartBox option={windOption} height={260} />
              </div>

              {/* 3. Temperature Trend */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Temperature Trend
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Comfort · Min / Avg / Max ({tUnit})
                  </span>
                </div>
                <EChartBox option={tempOption} height={250} />
              </div>

              {/* 4. Heat Index Trend */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Heat Index Trend
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Comfort · Thermal Stress ({tUnit})
                  </span>
                </div>
                <EChartBox option={heatIndexOption} height={250} />
              </div>

              {/* 5. Humidity Trend (Full Width) */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Humidity Trend
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Comfort · Relative Humidity Low / Avg / High (%)
                  </span>
                </div>
                <EChartBox option={humidityOption} height={240} />
              </div>
            </div>
          </section>

          {/* Collapsible Panel: Detailed Weather Analytics (5 Additional Charts) */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDetailed((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Detailed Weather Analytics
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Atmospheric Pressure · Dew Point · Wind Chill · Solar Radiation &amp; UV · Wind Direction Polar
                </p>
              </div>
              {showDetailed ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              )}
            </button>

            {showDetailed && (
              <div className="p-6 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 6. Atmospheric Pressure */}
                <div className="pt-4">
                  <div className="flex items-baseline justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Atmospheric Pressure
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Environment · Min / Max &amp; Trend (hPa)
                    </span>
                  </div>
                  <EChartBox option={pressureOption} height={240} />
                </div>

                {/* 7. Dew Point Trend */}
                <div className="pt-4">
                  <div className="flex items-baseline justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Dew Point Trend
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Environment · Min / Avg / Max ({tUnit})
                    </span>
                  </div>
                  <EChartBox option={dewPointOption} height={240} />
                </div>

                {/* 8. Wind Chill Trend */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-baseline justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Wind Chill Trend
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Comfort · Min / Avg / Max ({tUnit})
                    </span>
                  </div>
                  <EChartBox option={windChillOption} height={240} />
                </div>

                {/* 9. Solar Radiation & UV */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-baseline justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Solar Radiation &amp; UV
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Comfort · W/m² &amp; UV Index
                    </span>
                  </div>
                  <EChartBox option={solarUvOption} height={240} />
                </div>

                {/* 10. Wind Direction Polar */}
                <div className="lg:col-span-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-baseline justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Wind Direction
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Hazard · Average Direction (°) vs Peak Gust (km/h)
                    </span>
                  </div>
                  <EChartBox option={windDirectionPolarOption} height={270} />
                </div>
              </div>
            )}
          </section>

          {/* Compact 7-Day Daily Summary Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tabel Ringkasan Harian ({summaries.length} hari · {selectedStationId})
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {summaries[0]?.tz}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Temp Min/Maks</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">HI Maks</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">RH Rata</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Hujan Total / Rate</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Gust Maks</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Arah Angin</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Tekanan</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">QC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {summaries.map((s) => {
                    const { data: m, isSI } = getSummaryMetrics(s);
                    const parsed = parseLocalDateShort(s.obsTimeLocal);
                    const rain = formatPrecip(m.precipTotal, unit);
                    const rate = formatPrecip(m.precipRate, unit);
                    const gust = formatWind(m.windgustHigh, unit, isSI);
                    const dir = degreesToCardinal(s.winddirAvg);
                    const qc = classifyQcStatus(s.qcStatus);

                    return (
                      <tr key={s.epoch} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {parsed.dateLabel}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatTemp(m.tempLow, unit, 1)} / {formatTemp(m.tempHigh, unit, 1)} {tUnit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 whitespace-nowrap">
                          {formatTemp(m.heatindexHigh, unit, 1)} {tUnit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {typeof s.humidityAvg === 'number' && Number.isFinite(s.humidityAvg)
                            ? `${s.humidityAvg.toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400 whitespace-nowrap">
                          {rain.value} {rain.unitLabel} · {rate.value}/h
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {gust.value} {gust.unitLabel}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {s.winddirAvg ?? '—'}° {dir.code}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {m.pressureMin.toFixed(1)}–{m.pressureMax.toFixed(1)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              qc.valid
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {qc.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
