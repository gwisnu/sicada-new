import React, { useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts';
import { CloudLightning, Download, ShieldCheck } from 'lucide-react';
import { MINING_PITS, type PitId } from '../data/stations';
import type { ForecastApiResponse, ForecastRangeView, UnitSystem } from '../types/weather';
import {
  buildForecastCsv,
  calculateDaylightDuration,
  convertTempNum,
  downloadCsvFile,
  extractTimeHHMM,
  formatPrecip,
  formatTemp,
  formatWind,
  getChartThemeTokens,
  parseLocalDateShort,
  tempUnitLabel,
  translateDayOfWeek,
  translateMoonPhase,
  translateUvDescription,
} from '../utils/weatherFormat';
import { EChartBox } from './EChartBox';
import { MoonPhaseGlyph, WeatherConditionIcon } from './WeatherIcons';

interface ForecastViewProps {
  data: ForecastApiResponse | undefined;
  isLoading: boolean;
  selectedPit: PitId;
  onSelectPit: (pit: PitId) => void;
  unit: UnitSystem;
  darkMode: boolean;
}

const ARROW_SYMBOL = 'path://M12 2L17 19L12 15L7 19Z';

export const ForecastView: React.FC<ForecastViewProps> = ({
  data,
  isLoading,
  selectedPit,
  onSelectPit,
  unit,
  darkMode,
}) => {
  const [rangeView, setRangeView] = useState<ForecastRangeView>('15d');
  const [selectedDay, setSelectedDay] = useState(0);

  const tUnit = tempUnitLabel(unit);
  const wUnit = unit === 'imperial' ? 'mph' : 'km/h';
  const rUnit = unit === 'imperial' ? 'in' : 'mm';
  const tokens = useMemo(() => getChartThemeTokens(darkMode), [darkMode]);

  const forecast = data?.forecast;
  const dp = forecast?.daypart?.[0];

  const visibleCount = rangeView === '3d' ? 3 : rangeView === '7d' ? 7 : 15;

  const days = useMemo(() => {
    if (!forecast || !dp) return [];
    const total = Math.min(visibleCount, forecast.dayOfWeek.length);
    return Array.from({ length: total }).map((_, i) => {
      const dIdx = i * 2;
      const nIdx = i * 2 + 1;
      const parsed = parseLocalDateShort(forecast.validTimeLocal[i]);
      return {
        index: i,
        dateLabel: parsed.dateLabel,
        shortDate: parsed.shortDate,
        dayName: translateDayOfWeek(forecast.dayOfWeek[i]),
        tempMax: forecast.temperatureMax[i],
        tempMin: forecast.temperatureMin[i],
        qpfRain: forecast.qpfRain[i] ?? forecast.qpf[i] ?? 0,
        narrative: forecast.narrative[i],
        sunrise: forecast.sunriseTimeLocal[i],
        sunset: forecast.sunsetTimeLocal[i],
        moonrise: forecast.moonriseTimeLocal[i],
        moonset: forecast.moonsetTimeLocal[i],
        moonPhase: forecast.moonPhase[i],
        moonPhaseCode: forecast.moonPhaseCode[i],
        moonPhaseDay: forecast.moonPhaseDay[i],
        day: {
          name: dp.daypartName?.[dIdx] ?? 'Day',
          temp: dp.temperature?.[dIdx] ?? null,
          heatIndex: dp.temperatureHeatIndex?.[dIdx] ?? null,
          precipChance: dp.precipChance?.[dIdx] ?? 0,
          qpfRain: dp.qpfRain?.[dIdx] ?? 0,
          cloudCover: dp.cloudCover?.[dIdx] ?? null,
          humidity: dp.relativeHumidity?.[dIdx] ?? null,
          uvIndex: dp.uvIndex?.[dIdx] ?? 0,
          uvDesc: dp.uvDescription?.[dIdx] ?? null,
          thunderCategory: dp.thunderCategory?.[dIdx] ?? 'No thunder',
          thunderIndex: dp.thunderIndex?.[dIdx] ?? 0,
          windDirection: dp.windDirection?.[dIdx] ?? 0,
          windCardinal: dp.windDirectionCardinal?.[dIdx] ?? '—',
          windSpeed: dp.windSpeed?.[dIdx] ?? 0,
          wxLong: dp.wxPhraseLong?.[dIdx] ?? '—',
          wxShort: dp.wxPhraseShort?.[dIdx] ?? '—',
          iconCode: dp.iconCode?.[dIdx] ?? null,
          narrative: dp.narrative?.[dIdx] ?? '',
        },
        night: {
          name: dp.daypartName?.[nIdx] ?? 'Night',
          temp: dp.temperature?.[nIdx] ?? null,
          heatIndex: dp.temperatureHeatIndex?.[nIdx] ?? null,
          precipChance: dp.precipChance?.[nIdx] ?? 0,
          qpfRain: dp.qpfRain?.[nIdx] ?? 0,
          cloudCover: dp.cloudCover?.[nIdx] ?? null,
          humidity: dp.relativeHumidity?.[nIdx] ?? null,
          uvIndex: dp.uvIndex?.[nIdx] ?? 0,
          uvDesc: dp.uvDescription?.[nIdx] ?? null,
          thunderCategory: dp.thunderCategory?.[nIdx] ?? 'No thunder',
          thunderIndex: dp.thunderIndex?.[nIdx] ?? 0,
          windDirection: dp.windDirection?.[nIdx] ?? 0,
          windCardinal: dp.windDirectionCardinal?.[nIdx] ?? '—',
          windSpeed: dp.windSpeed?.[nIdx] ?? 0,
          wxLong: dp.wxPhraseLong?.[nIdx] ?? '—',
          wxShort: dp.wxPhraseShort?.[nIdx] ?? '—',
          iconCode: dp.iconCode?.[nIdx] ?? null,
          narrative: dp.narrative?.[nIdx] ?? '',
        },
      };
    });
  }, [forecast, dp, visibleCount]);

  const activeDay = days[Math.min(selectedDay, Math.max(0, days.length - 1))];
  const dates = useMemo(() => days.map((d) => d.shortDate), [days]);

  // Visualization 2: Rainfall Forecast (Column Chart)
  const rainfallOption = useMemo<EChartsCoreOption>(() => {
    const vals = days.map((d) =>
      unit === 'imperial' ? Number((d.qpfRain / 25.4).toFixed(2)) : Number(d.qpfRain.toFixed(1))
    );
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.tooltipText, fontSize: 12 },
      },
      grid: { left: 46, right: 18, top: 30, bottom: 28 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: tokens.axisLine } },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: rUnit,
        min: 0,
        nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
        splitLine: { lineStyle: { color: tokens.gridLine } },
      },
      series: [
        {
          name: `Daily Rainfall (${rUnit})`,
          type: 'bar',
          data: vals.map((v, idx) => ({
            value: v,
            itemStyle: {
              color: idx === selectedDay ? '#38bdf8' : '#2196F3',
              borderRadius: [4, 4, 0, 0],
            },
          })),
          barMaxWidth: 28,
          label: {
            show: true,
            position: 'top',
            color: tokens.textColor,
            fontSize: 10,
            formatter: '{c}',
          },
        },
      ],
    };
  }, [days, dates, unit, rUnit, selectedDay, tokens]);

  // Visualization 3: Rain Probability Heatmap (Day / Night x Dates)
  const rainHeatmapOption = useMemo<EChartsCoreOption>(() => {
    // y=1 -> Day (top), y=0 -> Night (bottom)
    const heatData: [number, number, number][] = [];
    days.forEach((d, idx) => {
      heatData.push([idx, 1, d.day.precipChance ?? 0]);
      heatData.push([idx, 0, d.night.precipChance ?? 0]);
    });

    return {
      backgroundColor: 'transparent',
      tooltip: {
        position: 'top',
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.tooltipText, fontSize: 12 },
        formatter: (params: { value?: [number, number, number] }) => {
          const [x, y, val] = params.value ?? [0, 0, 0];
          const dayLabel = dates[x] ?? '';
          const period = y === 1 ? 'Day (Siang)' : 'Night (Malam)';
          return `${dayLabel} · ${period}<br/>Rain Probability: <b>${val}%</b>`;
        },
      },
      grid: { left: 56, right: 20, top: 16, bottom: 52 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: tokens.axisLine } },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
        splitArea: { show: false },
      },
      yAxis: {
        type: 'category',
        data: ['Night', 'Day'],
        axisLine: { lineStyle: { color: tokens.axisLine } },
        axisLabel: { color: tokens.textColor, fontSize: 11, fontWeight: 500 },
      },
      visualMap: {
        min: 0,
        max: 100,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 4,
        itemWidth: 12,
        itemHeight: 120,
        text: ['100%', '0%'],
        textStyle: { color: tokens.mutedColor, fontSize: 10 },
        inRange: {
          color: ['#E3F2FD', '#90CAF9', '#42A5F5', '#1976D2', '#0D47A1'],
        },
      },
      series: [
        {
          name: 'Rain Probability',
          type: 'heatmap',
          data: heatData,
          label: {
            show: true,
            formatter: (p: { value?: [number, number, number] }) => `${p.value?.[2] ?? 0}%`,
            fontSize: 10,
            fontWeight: 600,
            color: '#0f172a',
          },
          itemStyle: {
            borderColor: darkMode ? '#0f172a' : '#ffffff',
            borderWidth: 2,
            borderRadius: 4,
          },
        },
      ],
    };
  }, [days, dates, darkMode, tokens]);

  // Visualization 5: Temperature & Heat Index Forecast (MultiLine)
  const tempHeatOption = useMemo<EChartsCoreOption>(() => {
    const maxs = days.map((d) => convertTempNum(d.tempMax, unit));
    const mins = days.map((d) => convertTempNum(d.tempMin, unit));
    const heatIdx = days.map((d) =>
      d.day.heatIndex !== null ? convertTempNum(d.day.heatIndex, unit) : null
    );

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
        name: tUnit,
        scale: true,
        nameTextStyle: { color: tokens.mutedColor, fontSize: 10 },
        axisLabel: { color: tokens.mutedColor, fontSize: 10 },
        splitLine: { lineStyle: { color: tokens.gridLine } },
      },
      series: [
        {
          name: 'Daytime Heat Index',
          type: 'line',
          smooth: true,
          data: heatIdx,
          itemStyle: { color: '#F44336' },
          lineStyle: { width: 2, type: 'dashed' },
          symbolSize: 6,
        },
        {
          name: 'Maximum Temperature',
          type: 'line',
          smooth: true,
          data: maxs,
          itemStyle: { color: '#FF9800' },
          lineStyle: { width: 2.25 },
          symbolSize: 6,
        },
        {
          name: 'Minimum Temperature',
          type: 'line',
          smooth: true,
          data: mins,
          itemStyle: { color: '#42A5F5' },
          lineStyle: { width: 2 },
          symbolSize: 5,
        },
      ],
    };
  }, [days, dates, unit, tUnit, tokens]);

  // Visualization 6: Wind Forecast (windArrowLine)
  const windOption = useMemo<EChartsCoreOption>(() => {
    const conv = (kmh: number) =>
      unit === 'imperial' ? Number((kmh * 0.621371).toFixed(1)) : kmh;

    const dayWindData = days.map((d) => ({
      value: conv(d.day.windSpeed),
      symbol: ARROW_SYMBOL,
      symbolSize: 13,
      symbolRotate: -(d.day.windDirection ?? 0),
      windDir: d.day.windDirection,
      cardinal: d.day.windCardinal,
    }));

    const nightWindData = days.map((d) => ({
      value: conv(d.night.windSpeed),
      symbol: ARROW_SYMBOL,
      symbolSize: 11,
      symbolRotate: -(d.night.windDirection ?? 0),
      windDir: d.night.windDirection,
      cardinal: d.night.windCardinal,
    }));

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [];
          if (!list.length) return '';
          const header = (list[0] as { axisValue?: string }).axisValue ?? '';
          const lines = list.map((item) => {
            const p = item as {
              seriesName?: string;
              value?: number;
              data?: { windDir?: number; cardinal?: string };
            };
            return `${p.seriesName}: <b>${p.value} ${wUnit}</b> (${p.data?.windDir ?? '—'}° ${p.data?.cardinal ?? ''})`;
          });
          return `${header}<br/>${lines.join('<br/>')}`;
        },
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
          name: 'Day Wind Speed',
          type: 'line',
          smooth: true,
          data: dayWindData,
          itemStyle: { color: '#00BCD4' },
          lineStyle: { width: 2 },
        },
        {
          name: 'Night Wind Speed',
          type: 'line',
          smooth: true,
          data: nightWindData,
          itemStyle: { color: '#6366f1' },
          lineStyle: { width: 2 },
        },
      ],
    };
  }, [days, dates, unit, wUnit, tokens]);

  const currentPitMeta = MINING_PITS.find((p) => p.id === selectedPit) || MINING_PITS[0];

  const handleExportCsv = () => {
    if (!forecast) return;
    downloadCsvFile(
      buildForecastCsv(forecast, currentPitMeta.label),
      `sicada_forecast_${selectedPit}_15day.csv`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + 3-Pit Location Selector + Horizon Toggle (3d / 7d / 15d) */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {currentPitMeta.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {currentPitMeta.lat.toFixed(6)}°, {currentPitMeta.lon.toFixed(6)}°
            </span>
            <span aria-hidden="true">·</span>
            <span>Asia/Makassar · Weather.com v3</span>
          </div>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            15-Day Weather Forecast
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 3 Pit Selector: North (default), South, Wara */}
          <div
            role="group"
            aria-label="Pilih lokasi pit"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          >
            {MINING_PITS.map((pit) => (
              <button
                key={pit.id}
                type="button"
                onClick={() => {
                  onSelectPit(pit.id);
                  setSelectedDay(0);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedPit === pit.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {pit.label}
              </button>
            ))}
          </div>

          {/* 3d / 7d / 15d View Selector */}
          <div
            role="group"
            aria-label="Rentang hari prakiraan"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          >
            {(['3d', '7d', '15d'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setRangeView(v);
                  setSelectedDay(0);
                }}
                className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rangeView === v
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {v.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!forecast}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </section>

      {isLoading && (
        <div className="space-y-6 animate-pulse">
          <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-72 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
            <div className="lg:col-span-5 h-72 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
          </div>
        </div>
      )}

      {!isLoading && days.length > 0 && (
        <>
          {/* Priority 1: Horizontal Scrollable Forecast Overview Cards */}
          <section aria-label="Ringkasan prakiraan harian">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {visibleCount}-Day Forecast Overview
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Klik kartu hari untuk menyinkronkan detail siang/malam &amp; grafik
              </span>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-2">
              {days.map((d) => {
                const isToday = d.index === 0;
                const isSelected = d.index === selectedDay;
                const rain = formatPrecip(d.qpfRain, unit);
                return (
                  <button
                    key={d.index}
                    type="button"
                    onClick={() => setSelectedDay(d.index)}
                    className={`min-w-[148px] shrink-0 text-left rounded-xl p-3.5 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 dark:border-sky-400'
                        : isToday
                        ? 'bg-white dark:bg-slate-900 border-amber-500/60 hover:border-sky-400'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {isToday ? 'Hari Ini' : d.dayName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {d.shortDate}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <WeatherConditionIcon
                        iconCode={d.day.iconCode}
                        dayOrNight="D"
                        className="w-7 h-7"
                      />
                      <div className="text-right font-mono tabular-nums">
                        <span className="text-base font-semibold text-slate-900 dark:text-slate-50">
                          {formatTemp(d.tempMax, unit, 0)}°
                        </span>
                        <span className="text-xs text-slate-400 ml-1">
                          {formatTemp(d.tempMin, unit, 0)}°
                        </span>
                      </div>
                    </div>

                    <p className="mt-2 text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
                      {d.day.wxShort} / {d.night.wxShort}
                    </p>

                    <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-sky-600 dark:text-sky-400">
                        {rain.value} {rain.unitLabel}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {d.day.precipChance}%·{d.night.precipChance}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Priority 2 (60%) Rainfall Forecast Column + Priority 4 (40%) Thunderstorm Outlook Matrix */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-baseline justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Rainfall Forecast ({rUnit})
                </h2>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Hazard · Daily QPF Rain
                </span>
              </div>
              <EChartBox
                option={rainfallOption}
                height={280}
                onItemClick={(idx) => setSelectedDay(idx)}
              />
            </div>

            {/* Thunderstorm Outlook Status Matrix */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Thunderstorm Outlook
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Hazard · Status Matrix
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-mono">
                        <th className="py-2 pr-2 font-medium">Tanggal</th>
                        <th className="py-2 px-2 font-medium">Day (Siang)</th>
                        <th className="py-2 pl-2 font-medium">Night (Malam)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {days.map((d) => {
                        const dayStorm = d.day.thunderIndex > 0 || d.day.thunderCategory.toLowerCase().includes('expected');
                        const nightStorm = d.night.thunderIndex > 0 || d.night.thunderCategory.toLowerCase().includes('expected');
                        const isSel = d.index === selectedDay;
                        return (
                          <tr
                            key={d.index}
                            onClick={() => setSelectedDay(d.index)}
                            className={`cursor-pointer transition-colors ${
                              isSel ? 'bg-sky-50/70 dark:bg-sky-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="py-1.5 pr-2 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {d.shortDate}
                            </td>
                            <td className="py-1.5 px-2 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  dayStorm
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {dayStorm ? (
                                  <CloudLightning className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                ) : (
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                )}
                                {dayStorm ? 'Thunderstorm' : 'No Thunder'}
                              </span>
                            </td>
                            <td className="py-1.5 pl-2 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  nightStorm
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {nightStorm ? (
                                  <CloudLightning className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                ) : (
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                )}
                                {nightStorm ? 'Thunderstorm' : 'No Thunder'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span className="text-rose-600 dark:text-rose-400">▲ Thunderstorm Expected</span>
                <span className="text-emerald-600 dark:text-emerald-400">● No Thunder</span>
              </div>
            </div>
          </section>

          {/* Priority 3: Rain Probability Heatmap (100% Width) */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-baseline justify-between mb-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rain Probability Heatmap (Day / Night)
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Hazard · Precip Chance (%)
              </span>
            </div>
            <EChartBox option={rainHeatmapOption} height={210} />
          </section>

          {/* Priority 5 & 6: Temperature & Heat Index Forecast + Wind Direction Arrow Forecast */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-baseline justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Temperature &amp; Heat Index Forecast
                </h2>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Comfort · Max / Min / Daytime HI ({tUnit})
                </span>
              </div>
              <EChartBox
                option={tempHeatOption}
                height={290}
                onItemClick={(idx) => setSelectedDay(idx)}
              />
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-baseline justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Wind Forecast (Speed &amp; Direction Arrows)
                </h2>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Environment · Day / Night ({wUnit})
                </span>
              </div>
              <EChartBox
                option={windOption}
                height={290}
                onItemClick={(idx) => setSelectedDay(idx)}
              />
            </div>
          </section>

          {/* Selected Day Detail & Astronomical Ephemeris */}
          {activeDay && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Detail Hari Terpilih — {activeDay.dayName}, {activeDay.dateLabel} ({currentPitMeta.label})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {activeDay.narrative}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>
                    Terbit {extractTimeHHMM(activeDay.sunrise)} · Terbenam {extractTimeHHMM(activeDay.sunset)} (
                    {calculateDaylightDuration(activeDay.sunrise, activeDay.sunset)})
                  </span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-4 space-y-1.5">
                  <p className="text-xs font-mono font-semibold text-sky-600 dark:text-sky-400">
                    Siang · {activeDay.day.wxLong}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeDay.day.narrative}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Angin {formatWind(activeDay.day.windSpeed, unit, false).value} {wUnit} {activeDay.day.windCardinal} · UV{' '}
                    {activeDay.day.uvIndex} ({translateUvDescription(activeDay.day.uvDesc)}) · RH {activeDay.day.humidity}%
                  </p>
                </div>

                <div className="lg:col-span-4 space-y-1.5 lg:border-l border-slate-100 dark:border-slate-800 lg:pl-6">
                  <p className="text-xs font-mono font-semibold text-indigo-500 dark:text-indigo-400">
                    Malam · {activeDay.night.wxLong}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeDay.night.narrative}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Angin {formatWind(activeDay.night.windSpeed, unit, false).value} {wUnit} {activeDay.night.windCardinal} · Awan{' '}
                    {activeDay.night.cloudCover}% · RH {activeDay.night.humidity}%
                  </p>
                </div>

                <div className="lg:col-span-4 flex items-center gap-4 lg:border-l border-slate-100 dark:border-slate-800 lg:pl-6">
                  <MoonPhaseGlyph phaseDay={activeDay.moonPhaseDay} size={46} />
                  <div className="text-xs">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {translateMoonPhase(activeDay.moonPhase)}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {activeDay.moonPhase} ({activeDay.moonPhaseCode}) · Hari ke-{activeDay.moonPhaseDay}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Bulan {extractTimeHHMM(activeDay.moonrise)} – {extractTimeHHMM(activeDay.moonset)} WITA
                    </p>
                  </div>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
