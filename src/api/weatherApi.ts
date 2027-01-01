import type {
  AllStationsCurrentResponse,
  ForecastApiResponse,
  HistoricalApiResponse,
  RealtimeStationResponse,
} from '../types/weather';
import type { PitId } from '../data/stations';

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `Request gagal (${res.status})`);
  }
  return (await res.json()) as T;
}

export function fetchAllStationsCurrent(): Promise<AllStationsCurrentResponse> {
  return fetchJson<AllStationsCurrentResponse>('/api/weather/stations/current');
}

export function fetchRealtimeStation(stationId: string): Promise<RealtimeStationResponse> {
  return fetchJson<RealtimeStationResponse>(`/api/weather/realtime/${encodeURIComponent(stationId)}`);
}

export function fetchHistoricalStation(stationId: string): Promise<HistoricalApiResponse> {
  return fetchJson<HistoricalApiResponse>(`/api/weather/historical/${encodeURIComponent(stationId)}`);
}

export function fetchPitForecast(pit: PitId): Promise<ForecastApiResponse> {
  return fetchJson<ForecastApiResponse>(`/api/weather/forecast/${encodeURIComponent(pit)}`);
}
