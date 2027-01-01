import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Compass, LocateFixed, Pause, Play, Radar } from 'lucide-react';
import { MAP_DEFAULT_CENTER } from '../data/stations';
import type { MapLayerId, StationSnapshot, UnitSystem } from '../types/weather';
import {
  classifyStationEws,
  degreesToCardinal,
  formatTemp,
  formatWind,
  getCurrentMetrics,
  tempUnitLabel,
  toKmh,
} from '../utils/weatherFormat';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface StationMapProps {
  stations: StationSnapshot[];
  selectedStationId: string;
  activeLayer: MapLayerId;
  unit: UnitSystem;
  onSelectStation: (stationId: string) => void;
}

type BasemapMode = 'satellite' | 'hybrid';

interface RadarLayerDescriptor {
  key: string;
  tileUrl: string;
  maxzoom: number;
  tileSize: number;
}

interface RadarFrame {
  index: number;
  offsetMinutes: number;
  timeEpoch: number;
  timeUtc: string;
  timeWita: string;
  primaryLayerKey: string;
  blendLayerKey: string | null;
}

interface RadarManifest {
  provider: string;
  intervalMinutes: number;
  updatedAt: string;
  layers: RadarLayerDescriptor[];
  frames: RadarFrame[];
}

function getTempColor(tempC: number): string {
  if (tempC >= 34) return '#ef4444';
  if (tempC >= 31) return '#f97316';
  if (tempC >= 28) return '#eab308';
  if (tempC >= 25) return '#10b981';
  return '#38bdf8';
}

function getHeatColor(hiC: number): string {
  if (hiC >= 41) return '#dc2626';
  if (hiC >= 38) return '#f97316';
  if (hiC >= 33) return '#f59e0b';
  return '#10b981';
}

function getRainColor(rate: number, online: boolean): string {
  if (!online) return '#475569';
  if (rate >= 25) return '#dc2626'; // Sangat Lebat (Bahaya EWS)
  if (rate >= 16) return '#ef4444'; // Lebat (Red)
  if (rate >= 5) return '#f97316'; // Normal (Orange)
  if (rate >= 1) return '#22c55e'; // Ringan (Green)
  return '#64748b'; // Kering / <1 (Grey)
}

function getHumidityColor(rh: number): string {
  if (rh >= 92) return '#0284c7';
  if (rh >= 80) return '#06b6d4';
  if (rh >= 65) return '#10b981';
  return '#f59e0b';
}

/**
 * Safely build popup DOM nodes without innerHTML string interpolation.
 */
function buildPopupElement(station: StationSnapshot, unit: UnitSystem): HTMLElement {
  const { data: m, isSI } = getCurrentMetrics(station.latest);
  const ews = classifyStationEws(station.latest, station.online);
  const wind = formatWind(m.windSpeed, unit, isSI);
  const dir = degreesToCardinal(station.latest.winddir);
  const tUnit = tempUnitLabel(unit);
  const obsTimeLocalText =
    typeof station.latest.obsTimeLocal === 'string' && station.latest.obsTimeLocal.trim()
      ? station.latest.obsTimeLocal.trim()
      : '—';

  const root = document.createElement('div');
  root.className = 'sicada-popup min-w-[240px] text-slate-100';

  const header = document.createElement('div');
  header.className = 'flex items-baseline justify-between gap-2 pb-2 mb-2 border-b border-slate-700';

  const titleWrap = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'font-semibold text-sm text-white';
  title.textContent = station.location;
  const sub = document.createElement('div');
  sub.className = 'font-mono text-[11px] text-slate-400';
  sub.textContent = `${station.stationID} · ${station.zone}`;
  titleWrap.appendChild(title);
  titleWrap.appendChild(sub);

  const statusText = document.createElement('span');
  statusText.className = 'font-mono text-[11px] font-semibold shrink-0';
  statusText.style.color = ews.colorHex;
  statusText.textContent = ews.label;

  header.appendChild(titleWrap);
  header.appendChild(statusText);
  root.appendChild(header);

  if (!station.online) {
    const offlineMsg = document.createElement('div');
    offlineMsg.className = 'py-2 text-xs text-slate-300';
    offlineMsg.textContent = `Stasiun tidak mengirim data (HTTP ${station.httpStatus ?? 204}).`;
    root.appendChild(offlineMsg);
    return root;
  }

  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs';

  const humidityVal =
    typeof station.latest.humidity === 'number' && Number.isFinite(station.latest.humidity)
      ? `${station.latest.humidity}%`
      : '—';

  const rows: [string, string][] = [
    ['Hujan Rate', `${m.precipRate.toFixed(1)} mm/h`],
    ['Hujan Total', `${m.precipTotal.toFixed(1)} mm`],
    ['Suhu', `${formatTemp(m.temp, unit, 1)} ${tUnit}`],
    ['Heat Index', `${formatTemp(m.heatIndex, unit, 1)} ${tUnit}`],
    ['Kelembapan', humidityVal],
    ['Angin', `${wind.value} ${wind.unitLabel} ${dir.code}`],
    ['Tekanan', `${m.pressure.toFixed(1)} hPa`],
    ['Koordinat', `${station.lat.toFixed(3)}, ${station.lon.toFixed(3)}`],
  ];

  for (const [label, val] of rows) {
    const cell = document.createElement('div');
    cell.className = 'flex justify-between gap-2';
    const lEl = document.createElement('span');
    lEl.className = 'text-slate-400';
    lEl.textContent = label;
    const vEl = document.createElement('span');
    vEl.className = 'font-mono font-medium text-slate-100 tabular-nums';
    vEl.textContent = val;
    cell.appendChild(lEl);
    cell.appendChild(vEl);
    grid.appendChild(cell);
  }
  root.appendChild(grid);

  const footer = document.createElement('div');
  footer.className =
    'mt-2.5 pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400';
  const ts = document.createElement('span');
  ts.className = 'tabular-nums';
  ts.textContent = `Update: ${obsTimeLocalText}`;
  const qc = document.createElement('span');
  qc.className = 'shrink-0';
  qc.textContent = station.latest.qcStatus === 1 ? 'QC Valid' : 'QC Parsial';
  footer.appendChild(ts);
  footer.appendChild(qc);
  root.appendChild(footer);

  return root;
}

function createMarkerDom(
  station: StationSnapshot,
  activeLayer: MapLayerId,
  isSelected: boolean,
  unit: UnitSystem
): HTMLElement {
  const { data: m, isSI } = getCurrentMetrics(station.latest);
  const ews = classifyStationEws(station.latest, station.online);

  const wrapper = document.createElement('button');
  wrapper.type = 'button';
  wrapper.setAttribute('aria-label', `${station.location} (${station.stationID})`);
  wrapper.className = 'group relative flex flex-col items-center cursor-pointer focus:outline-none';

  const core = document.createElement('div');
  const ringClass = isSelected
    ? 'ring-2 ring-white shadow-lg scale-110'
    : 'ring-1 ring-slate-950/80 shadow-md hover:scale-110';

  if (!station.online && activeLayer !== 'health') {
    core.className = `px-2 h-6 rounded-md bg-slate-700/95 border border-slate-500 font-mono text-[10px] font-semibold text-slate-200 flex items-center justify-center transition-transform ${ringClass}`;
    core.textContent = 'OFF';
  } else if (activeLayer === 'wind') {
    const kmh = toKmh(m.windSpeed, isSI);
    const angle = station.latest.winddir ?? 0;
    const color = kmh >= 25 ? '#f59e0b' : kmh >= 12 ? '#38bdf8' : '#22d3ee';
    core.className = `w-9 h-9 rounded-full bg-slate-950/90 border border-slate-700 flex items-center justify-center transition-transform ${ringClass}`;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.style.transform = `rotate(${angle}deg)`;
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', 'M12 2L17 20L12 16L7 20L12 2Z');
    path.setAttribute('fill', color);
    svg.appendChild(path);
    core.appendChild(svg);
  } else if (activeLayer === 'heatIndex') {
    const color = getHeatColor(m.heatIndex);
    const halo = document.createElement('span');
    halo.className = 'absolute rounded-full pointer-events-none';
    const haloSize = m.heatIndex >= 40 ? 58 : m.heatIndex >= 36 ? 46 : 36;
    halo.style.width = `${haloSize}px`;
    halo.style.height = `${haloSize}px`;
    halo.style.top = '50%';
    halo.style.left = '50%';
    halo.style.transform = 'translate(-50%, -62%)';
    halo.style.background = `radial-gradient(circle, ${color}66 0%, ${color}00 72%)`;
    wrapper.appendChild(halo);

    core.className = `relative z-10 px-2 h-7 min-w-[44px] rounded-md font-mono text-[11px] font-semibold text-white flex items-center justify-center tabular-nums transition-transform ${ringClass}`;
    core.style.backgroundColor = color;
    core.textContent = `${formatTemp(m.heatIndex, unit, 0)}°`;
  } else if (activeLayer === 'rainfall') {
    const color = getRainColor(m.precipRate, station.online);
    const size = m.precipRate >= 25 ? 38 : m.precipRate >= 16 ? 34 : m.precipRate >= 5 ? 30 : m.precipRate >= 1 ? 26 : 22;
    core.className = `rounded-full font-mono text-[10px] font-semibold text-white flex items-center justify-center tabular-nums transition-transform ${ringClass}`;
    core.style.width = `${size}px`;
    core.style.height = `${size}px`;
    core.style.backgroundColor = color;
    core.textContent = m.precipRate >= 1 ? m.precipRate.toFixed(0) : '0';
  } else if (activeLayer === 'temperature') {
    const color = getTempColor(m.temp);
    core.className = `px-2 h-7 min-w-[44px] rounded-md font-mono text-[11px] font-semibold text-slate-950 flex items-center justify-center tabular-nums transition-transform ${ringClass}`;
    core.style.backgroundColor = color;
    core.textContent = `${formatTemp(m.temp, unit, 1)}°`;
  } else if (activeLayer === 'humidity') {
    const color = getHumidityColor(station.latest.humidity);
    core.className = `px-2 h-7 min-w-[44px] rounded-md font-mono text-[11px] font-semibold text-white flex items-center justify-center tabular-nums transition-transform ${ringClass}`;
    core.style.backgroundColor = color;
    core.textContent = `${station.latest.humidity}%`;
  } else if (activeLayer === 'health') {
    const healthy = station.online && station.latest.qcStatus === 1;
    const partial = station.online && station.latest.qcStatus === 0;
    const bg = healthy ? '#22c55e' : partial ? '#f97316' : '#475569';
    core.className = `px-1.5 h-7 min-w-[32px] rounded-md font-mono text-[10px] font-bold text-white flex items-center justify-center transition-transform ${ringClass}`;
    core.style.backgroundColor = bg;
    core.textContent = healthy ? 'ON' : partial ? 'QC' : 'OFF';
  } else {
    // Weather Status: Rainfall EWS Colored Circle
    const sizeClass = ews.isDanger ? 'w-7 h-7' : 'w-6 h-6';
    core.className = `${sizeClass} rounded-full border-2 border-slate-950 transition-transform ${ringClass}`;
    core.style.backgroundColor = ews.colorHex;
  }

  wrapper.appendChild(core);

  const caption = document.createElement('span');
  caption.className = `mt-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono leading-none whitespace-nowrap ${
    isSelected ? 'text-white font-semibold' : 'text-slate-200'
  }`;
  caption.textContent = station.location;
  wrapper.appendChild(caption);

  return wrapper;
}

export const StationMap: React.FC<StationMapProps> = ({
  stations,
  selectedStationId,
  activeLayer,
  unit,
  onSelectStation,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const popupRef = useRef<maplibregl.Popup | null>(null);

  const [basemap, setBasemap] = useState<BasemapMode>('satellite');
  const [radarEnabled, setRadarEnabled] = useState<boolean>(false);
  const [radarOpacity, setRadarOpacity] = useState<number>(0.5);
  const [radarManifest, setRadarManifest] = useState<RadarManifest | null>(null);
  const [radarFrameIdx, setRadarFrameIdx] = useState<number>(6);
  const [radarPlaying, setRadarPlaying] = useState<boolean>(false);
  const [mapReady, setMapReady] = useState(false);
  const mountedRadarLayersRef = useRef<string[]>([]);

  const onSelectRef = useRef(onSelectStation);
  onSelectRef.current = onSelectStation;

  // Initialize MapLibre GL JS with Google Satellite basemap centered at [115.51, -2.195] (South VP Komodo)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      center: MAP_DEFAULT_CENTER,
      zoom: 11.2,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          'google-satellite': {
            type: 'raster',
            tiles: ['https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}'],
            tileSize: 256,
            maxzoom: 20,
          },
          'google-hybrid': {
            type: 'raster',
            tiles: ['https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'],
            tileSize: 256,
            maxzoom: 20,
          },
        },
        layers: [
          {
            id: 'google-satellite-layer',
            type: 'raster',
            source: 'google-satellite',
            layout: { visibility: 'visible' },
          },
          {
            id: 'google-hybrid-layer',
            type: 'raster',
            source: 'google-hybrid',
            layout: { visibility: 'none' },
          },
        ],
      },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

    map.on('error', () => {
      // Prevent upstream radar WMS tile errors (e.g. Cloudflare/CORS) from surfacing unhandled crashes
    });

    map.on('load', () => {
      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      popupRef.current?.remove();
      markersRef.current.forEach((mk) => mk.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Toggle Satellite vs Hybrid layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('google-satellite-layer') && map.getLayer('google-hybrid-layer')) {
      map.setLayoutProperty(
        'google-satellite-layer',
        'visibility',
        basemap === 'satellite' ? 'visible' : 'none'
      );
      map.setLayoutProperty(
        'google-hybrid-layer',
        'visibility',
        basemap === 'hybrid' ? 'visible' : 'none'
      );
    }
  }, [basemap, mapReady]);

  // Fetch 5-minute radar timeseries manifest (-30m to 0m) when enabled; poll every 60s so 5-min boundary rollovers apply promptly without flicker
  useEffect(() => {
    if (!radarEnabled) {
      setRadarPlaying(false);
      return;
    }

    let cancelled = false;
    const loadManifest = async () => {
      try {
        const res = await fetch('/api/radar/frames');
        if (!res.ok) return;
        const json = (await res.json()) as RadarManifest;
        if (!cancelled && Array.isArray(json.frames) && json.frames.length > 0) {
          setRadarManifest((prev) => {
            const prevLatest = prev?.frames[prev.frames.length - 1]?.timeEpoch;
            const nextLatest = json.frames[json.frames.length - 1]?.timeEpoch;
            if (prev && prev.provider === json.provider && prevLatest === nextLatest) {
              return prev;
            }
            return json;
          });
          setRadarFrameIdx((prev) =>
            prev >= 0 && prev < json.frames.length ? prev : json.frames.length - 1
          );
        }
      } catch {
        // Ignore transient radar manifest errors
      }
    };

    void loadManifest();
    const timer = window.setInterval(() => {
      void loadManifest();
    }, 60 * 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [radarEnabled]);

  // Preload all radar raster sources/layers onto MapLibre for zero-flicker 5-minute animation
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const cleanupLayers = () => {
      for (const layerId of mountedRadarLayersRef.current) {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(layerId)) map.removeSource(layerId);
      }
      mountedRadarLayersRef.current = [];
    };

    cleanupLayers();

    if (!radarEnabled || !radarManifest || radarManifest.layers.length === 0) return;

    const mounted: string[] = [];
    for (const desc of radarManifest.layers) {
      const id = `sicada-radar-${desc.key}`;
      map.addSource(id, {
        type: 'raster',
        tiles: [desc.tileUrl],
        tileSize: desc.tileSize,
        maxzoom: desc.maxzoom,
      });
      map.addLayer({
        id,
        type: 'raster',
        source: id,
        paint: {
          'raster-opacity': 0,
          'raster-fade-duration': 0,
        },
      });
      mounted.push(id);
    }
    mountedRadarLayersRef.current = mounted;

    return cleanupLayers;
  }, [mapReady, radarEnabled, radarManifest]);

  // Update active radar frame & opacity smoothly (including 5-minute cross-fade for intermediate slots)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !radarEnabled || !radarManifest) return;

    const activeFrame =
      radarManifest.frames[radarFrameIdx] ?? radarManifest.frames[radarManifest.frames.length - 1];
    if (!activeFrame) return;

    const primaryId = activeFrame.primaryLayerKey
      ? `sicada-radar-${activeFrame.primaryLayerKey}`
      : '';
    const blendId = activeFrame.blendLayerKey
      ? `sicada-radar-${activeFrame.blendLayerKey}`
      : '';

    for (const layerId of mountedRadarLayersRef.current) {
      if (!map.getLayer(layerId)) continue;
      let targetOpacity = 0;
      if (blendId && (layerId === primaryId || layerId === blendId)) {
        targetOpacity = layerId === primaryId ? radarOpacity * 0.55 : radarOpacity * 0.45;
      } else if (layerId === primaryId) {
        targetOpacity = radarOpacity;
      }
      map.setPaintProperty(layerId, 'raster-opacity', targetOpacity);
    }
  }, [mapReady, radarEnabled, radarManifest, radarFrameIdx, radarOpacity]);

  // Timeseries playback loop (5-minute steps from -30m to 0m)
  useEffect(() => {
    if (!radarEnabled || !radarPlaying || !radarManifest || radarManifest.frames.length <= 1) {
      return;
    }
    const total = radarManifest.frames.length;
    const delayMs = radarFrameIdx === total - 1 ? 1400 : 750;
    const timer = window.setTimeout(() => {
      setRadarFrameIdx((prev) => (prev + 1) % total);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [radarEnabled, radarPlaying, radarManifest, radarFrameIdx]);

  // Sync dynamic station markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((mk) => mk.remove());
    markersRef.current.clear();

    for (const station of stations) {
      const isSelected = station.stationID === selectedStationId;
      const el = createMarkerDom(station, activeLayer, isSelected, unit);

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectRef.current(station.stationID);

        popupRef.current?.remove();
        const popup = new maplibregl.Popup({
          offset: 22,
          closeButton: true,
          closeOnClick: false,
          maxWidth: '300px',
          className: 'sicada-maplibre-popup',
        })
          .setLngLat([station.lon, station.lat])
          .setDOMContent(buildPopupElement(station, unit))
          .addTo(map);
        popupRef.current = popup;
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([station.lon, station.lat])
        .addTo(map);

      markersRef.current.set(station.stationID, marker);
    }
  }, [stations, selectedStationId, activeLayer, unit]);

  // Pan to selected station when selection changes externally (e.g. clicking a station card)
  const prevSelectedRef = useRef<string>(selectedStationId);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevSelectedRef.current === selectedStationId) return;
    prevSelectedRef.current = selectedStationId;
    const target = stations.find((s) => s.stationID === selectedStationId);
    if (target) {
      map.easeTo({
        center: [target.lon, target.lat],
        duration: 500,
      });
    }
  }, [selectedStationId, stations]);

  const handleCenterDefault = () => {
    mapRef.current?.flyTo({ center: MAP_DEFAULT_CENTER, zoom: 11.2, duration: 500 });
  };

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || stations.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    stations.forEach((s) => bounds.extend([s.lon, s.lat]));
    map.fitBounds(bounds, { padding: 48, duration: 600, maxZoom: 12 });
  };

  return (
    <div className="relative w-full h-[460px] lg:h-[510px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Top-Left Map & BMKG Radar WMS Controls */}
      <div className="absolute top-3 left-3 z-10 flex flex-col gap-2 max-w-[calc(100%-64px)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-950/88 border border-slate-700/80 rounded-lg backdrop-blur-xs">
            <button
              type="button"
              onClick={() => setBasemap('satellite')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                basemap === 'satellite'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Satellite
            </button>
            <button
              type="button"
              onClick={() => setBasemap('hybrid')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                basemap === 'hybrid'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Hybrid
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRadarEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border backdrop-blur-xs transition-colors cursor-pointer whitespace-nowrap ${
              radarEnabled
                ? 'bg-sky-600 border-sky-400 text-white'
                : 'bg-slate-950/88 border-slate-700/80 text-slate-200 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Radar className="w-3.5 h-3.5" aria-hidden="true" />
            Radar BMKG (WMS)
          </button>

          <button
            type="button"
            onClick={handleCenterDefault}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-slate-950/88 border border-slate-700/80 text-slate-200 hover:text-white hover:bg-slate-900 backdrop-blur-xs cursor-pointer whitespace-nowrap"
            title="Pusatkan ke South VP Komodo (115.51, -2.195)"
          >
            <LocateFixed className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            South VP
          </button>

          <button
            type="button"
            onClick={handleFitAll}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-slate-950/88 border border-slate-700/80 text-slate-200 hover:text-white hover:bg-slate-900 backdrop-blur-xs cursor-pointer whitespace-nowrap"
            title="Tampilkan seluruh stasiun aktif"
          >
            <Compass className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            Semua ({stations.length})
          </button>
        </div>

        {/* Compact Radar Timeseries Animation (5m interval, -30m to 0m) & Opacity Controls */}
        {radarEnabled && (
          <div className="w-fit max-w-full px-3 py-2 rounded-lg bg-slate-950/92 border border-slate-700/90 backdrop-blur-xs flex flex-wrap items-center gap-3 text-[11px] text-slate-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRadarPlaying((v) => !v)}
                aria-label={radarPlaying ? 'Jeda animasi radar' : 'Putar animasi radar'}
                className="inline-flex items-center justify-center w-6 h-6 rounded bg-sky-600 hover:bg-sky-500 text-white transition-colors cursor-pointer shrink-0"
              >
                {radarPlaying ? (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={Math.max(0, (radarManifest?.frames.length ?? 7) - 1)}
                step={1}
                value={radarFrameIdx}
                onChange={(e) => {
                  setRadarPlaying(false);
                  setRadarFrameIdx(Number(e.target.value));
                }}
                aria-label="Timeline radar cuaca per 5 menit (30 menit terakhir)"
                className="w-28 sm:w-36 accent-sky-500 cursor-pointer"
              />

              <span className="font-mono tabular-nums text-sky-300 whitespace-nowrap min-w-[108px]">
                {(() => {
                  const frame = radarManifest?.frames[radarFrameIdx];
                  if (!frame) return 'Memuat...';
                  const offsetLabel =
                    frame.offsetMinutes === 0 ? 'Terkini' : `${frame.offsetMinutes}m`;
                  return `${frame.timeWita.replace(' WITA', '')} (${offsetLabel})`;
                })()}
              </span>
            </div>

            <span className="hidden sm:inline text-slate-700" aria-hidden="true">
              |
            </span>

            <label className="inline-flex items-center gap-2 font-mono whitespace-nowrap">
              <span className="text-slate-400">Opasitas</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(radarOpacity * 100)}
                onChange={(e) => setRadarOpacity(Number(e.target.value) / 100)}
                aria-label="Opasitas radar cuaca"
                className="w-20 accent-sky-500 cursor-pointer"
              />
              <span className="tabular-nums w-8 text-right">{Math.round(radarOpacity * 100)}%</span>
            </label>
          </div>
        )}
      </div>

      {/* Bottom-Right Compact Layer Legend */}
      <div className="absolute bottom-3 right-3 z-10 px-3 py-2 rounded-lg bg-slate-950/90 border border-slate-700/80 text-[11px] text-slate-200 backdrop-blur-xs max-w-[380px]">
        {(activeLayer === 'status' || activeLayer === 'rainfall') && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
            <span className="text-red-500 font-semibold">● ≥25 Bahaya</span>
            <span className="text-red-400">● 16–24 Lebat</span>
            <span className="text-orange-400">● 5–15 Normal</span>
            <span className="text-green-400">● 1–5 Ringan</span>
            <span className="text-slate-400">● &lt;1 Kering</span>
            <span className="text-slate-500">● Offline</span>
          </div>
        )}
        {activeLayer === 'temperature' && (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-sky-400">&lt;25°</span>
            <span className="text-emerald-400">25–28°</span>
            <span className="text-yellow-400">28–31°</span>
            <span className="text-orange-400">31–34°</span>
            <span className="text-rose-400">34°+</span>
          </div>
        )}
        {activeLayer === 'heatIndex' && (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-emerald-400">&lt;33°</span>
            <span className="text-amber-400">33–38°</span>
            <span className="text-orange-400">38–41°</span>
            <span className="text-rose-400">41°+</span>
          </div>
        )}
        {activeLayer === 'wind' && (
          <div className="font-mono text-slate-300">
            Panah arah asal angin (meteorologi) · Klik marker untuk detail kecepatan
          </div>
        )}
        {activeLayer === 'humidity' && (
          <div className="flex items-center gap-2.5 font-mono">
            <span className="text-amber-400">&lt;65%</span>
            <span className="text-emerald-400">65–80%</span>
            <span className="text-cyan-400">80–92%</span>
            <span className="text-sky-400">92%+</span>
          </div>
        )}
        {activeLayer === 'health' && (
          <div className="flex items-center gap-3 font-mono">
            <span className="text-green-400">ON Online/QC</span>
            <span className="text-orange-400">QC Parsial</span>
            <span className="text-slate-400">OFF (HTTP 204)</span>
          </div>
        )}
      </div>
    </div>
  );
};
