import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, RefreshCw } from 'lucide-react';
import {
  fetchAllStationsCurrent,
  fetchHistoricalStation,
  fetchPitForecast,
} from './api/weatherApi';
import { MINING_PITS, type PitId } from './data/stations';
import type { ActiveTab, UnitSystem } from './types/weather';
import {
  buildCurrentStationsCsv,
  buildForecastCsv,
  buildHistoricalCsv,
  downloadCsvFile,
} from './utils/weatherFormat';
import { CurrentView } from './components/CurrentView';
import { HistoricalView } from './components/HistoricalView';
import { ForecastView } from './components/ForecastView';

const NAV_TABS: { id: ActiveTab; label: string }[] = [
  { id: 'current', label: 'Current' },
  { id: 'historical', label: 'Historical' },
  { id: 'forecast', label: 'Forecast' },
];

const AUTO_REFRESH_MS = 5000;
const UNIT: UnitSystem = 'metric';
const DARK_MODE = true;

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('current');
  const [selectedStationId, setSelectedStationId] = useState<string>('ITABAL5');
  const [historicalStationId, setHistoricalStationId] = useState<string>('ITABAL5');
  const [selectedPit, setSelectedPit] = useState<PitId>('north');
  const initialStationResolvedRef = useRef(false);

  // Enforce Dark theme permanently per SiCaDa operational standard
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  // 1. Current all-stations query (auto-refresh every 5s)
  const currentQuery = useQuery({
    queryKey: ['stations-current'],
    queryFn: fetchAllStationsCurrent,
    refetchInterval: AUTO_REFRESH_MS,
  });

  useEffect(() => {
    if (initialStationResolvedRef.current || !currentQuery.data?.stations?.length) return;
    initialStationResolvedRef.current = true;
    const currentSel = currentQuery.data.stations.find((s) => s.stationID === selectedStationId);
    if (!currentSel || !currentSel.online) {
      const firstOnline = currentQuery.data.stations.find((s) => s.online);
      if (firstOnline) {
        setSelectedStationId(firstOnline.stationID);
        setHistoricalStationId(firstOnline.stationID);
      }
    }
  }, [currentQuery.data, selectedStationId]);

  // 2. Historical 7-day query
  const historicalQuery = useQuery({
    queryKey: ['historical-station', historicalStationId],
    queryFn: () => fetchHistoricalStation(historicalStationId),
    refetchInterval: activeTab === 'historical' ? AUTO_REFRESH_MS : false,
  });

  // 3. 15-Day Pit Forecast query
  const forecastQuery = useQuery({
    queryKey: ['pit-forecast', selectedPit],
    queryFn: () => fetchPitForecast(selectedPit),
    refetchInterval: activeTab === 'forecast' ? AUTO_REFRESH_MS : false,
  });

  const handleGlobalExportCsv = () => {
    if (activeTab === 'current' && currentQuery.data) {
      downloadCsvFile(
        buildCurrentStationsCsv(currentQuery.data.stations),
        'sicada_current_20stations.csv'
      );
      return;
    }
    if (activeTab === 'historical' && historicalQuery.data) {
      downloadCsvFile(
        buildHistoricalCsv(historicalQuery.data.summaries),
        `sicada_historical_${historicalStationId}_7d.csv`
      );
      return;
    }
    if (activeTab === 'forecast' && forecastQuery.data?.forecast) {
      const pitMeta = MINING_PITS.find((p) => p.id === selectedPit);
      downloadCsvFile(
        buildForecastCsv(forecastQuery.data.forecast, pitMeta?.label ?? selectedPit),
        `sicada_forecast_${selectedPit}_15day.csv`
      );
    }
  };

  const handleManualRefresh = () => {
    if (activeTab === 'current') void currentQuery.refetch();
    else if (activeTab === 'historical') void historicalQuery.refetch();
    else void forecastQuery.refetch();
  };

  const isFetchingAny =
    (activeTab === 'current' && currentQuery.isFetching) ||
    (activeTab === 'historical' && historicalQuery.isFetching) ||
    (activeTab === 'forecast' && forecastQuery.isFetching);

  const lastUpdatedIso =
    activeTab === 'current'
      ? currentQuery.data?.updatedAt
      : activeTab === 'historical'
      ? historicalQuery.data?.updatedAt
      : forecastQuery.data?.updatedAt;

  const lastUpdatedTime = lastUpdatedIso
    ? new Date(lastUpdatedIso).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200">
      {/* Top Bar Contract: 3 zones separated by gap-8, single-line controls */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('current')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            SiCaDa
          </button>

          {/* Zone 2: Exact 3 Tabs (Current, Historical, Forecast) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-8 text-sm font-medium"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-4 -my-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-sky-500 text-slate-900 dark:text-slate-50'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleGlobalExportCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {/* Mobile Tab Switcher (non-sticky so mobile sticky height stays minimal) */}
        <nav
          aria-label="Navigasi seluler"
          className="flex md:hidden items-center gap-1 p-1 mb-4 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          {NAV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Workspace Control Ribbon: Metadata & Manual Sync */}
        <div className="mb-6 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Sistem Informasi Cuaca Adaro
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">20 Stasiun Cuaca</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Update {lastUpdatedTime}</span>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleManualRefresh}
              aria-label="Perbarui data sekarang"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isFetchingAny ? 'animate-spin text-sky-500' : ''}`}
                aria-hidden="true"
              />
              <span>Sync</span>
            </button>
          </div>
        </div>

        {/* Active Tab Content */}
        {activeTab === 'current' && (
          <>
            {currentQuery.isLoading && (
              <div className="space-y-6 animate-pulse">
                <div className="h-[460px] rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
                  <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
                </div>
              </div>
            )}
            {currentQuery.isError && (
              <div className="bg-white dark:bg-slate-900 border border-rose-500/40 rounded-xl p-8 text-center">
                <p className="text-sm font-semibold text-rose-500">
                  Gagal memuat data stasiun terkini
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {currentQuery.error instanceof Error ? currentQuery.error.message : 'Kesalahan jaringan'}
                </p>
                <button
                  type="button"
                  onClick={() => void currentQuery.refetch()}
                  className="mt-4 px-4 py-2 text-xs font-medium rounded-lg bg-sky-600 text-white cursor-pointer"
                >
                  Coba Lagi
                </button>
              </div>
            )}
            {currentQuery.data && (
              <CurrentView
                data={currentQuery.data}
                selectedStationId={selectedStationId}
                onSelectStation={(id) => {
                  setSelectedStationId(id);
                  setHistoricalStationId(id);
                }}
                unit={UNIT}
                darkMode={DARK_MODE}
                refetchIntervalMs={AUTO_REFRESH_MS}
              />
            )}
          </>
        )}

        {activeTab === 'historical' && (
          <HistoricalView
            data={historicalQuery.data}
            isLoading={historicalQuery.isLoading}
            selectedStationId={historicalStationId}
            onSelectStation={setHistoricalStationId}
            unit={UNIT}
            darkMode={DARK_MODE}
          />
        )}

        {activeTab === 'forecast' && (
          <ForecastView
            data={forecastQuery.data}
            isLoading={forecastQuery.isLoading}
            selectedPit={selectedPit}
            onSelectPit={setSelectedPit}
            unit={UNIT}
            darkMode={DARK_MODE}
          />
        )}
      </main>

      <footer className="mt-10 border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>SiCaDa — Sistem Informasi Cuaca Adaro · Mining Weather Monitoring</span>
          <span className="font-mono tabular-nums">
            Map Center: 115.5100, -2.1950 · Asia/Makassar (WITA)
          </span>
        </div>
      </footer>
    </div>
  );
}
