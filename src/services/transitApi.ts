import type {
  ApiErrorPayload,
  DeparturesResponse,
  GtfsCatalogResponse,
  JourneyPlanResponse,
  MtcLiveStatus,
  StopsSearchResponse,
  TripUpdatesResponse,
  VehiclePositionsResponse,
} from '../types/transit';

const ENDPOINTS = {
  FEEDS: 'https://maps.reclaim.city/gtfs/feeds.json',
  STATUS: 'https://maps.reclaim.city/mapsv2/rt/status.json',
  VEHICLES: 'https://maps.reclaim.city/mapsv2/rt/vehicle_positions.json',
  TRIP_UPDATES: 'https://maps.reclaim.city/mapsv2/rt/trip_updates.json',
  PLAN: 'https://api.reclaim.city/transit/v1/plan',
  STOPS: 'https://api.reclaim.city/transit/v1/stops',
  DEPARTURES: 'https://api.reclaim.city/transit/v1/departures',
} as const;

export class TransitApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'TransitApiError';
    this.status = status;
  }
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new TransitApiError(
      'Unable to reach Chennai transit servers. Please check your internet connection and try again.'
    );
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as ApiErrorPayload;
      if (payload?.error) {
        message = payload.error;
      } else if (payload?.message) {
        message = payload.message;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new TransitApiError(message, response.status);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new TransitApiError('Received malformed data from the transit service.');
  }
}

export function fetchGtfsFeeds(signal?: AbortSignal): Promise<GtfsCatalogResponse> {
  return fetchJson<GtfsCatalogResponse>(ENDPOINTS.FEEDS, signal);
}

export function fetchMtcLiveStatus(signal?: AbortSignal): Promise<MtcLiveStatus> {
  return fetchJson<MtcLiveStatus>(ENDPOINTS.STATUS, signal);
}

export function fetchVehiclePositions(signal?: AbortSignal): Promise<VehiclePositionsResponse> {
  return fetchJson<VehiclePositionsResponse>(ENDPOINTS.VEHICLES, signal);
}

export function fetchTripUpdates(signal?: AbortSignal): Promise<TripUpdatesResponse> {
  return fetchJson<TripUpdatesResponse>(ENDPOINTS.TRIP_UPDATES, signal);
}

export function searchBusStops(query: string, signal?: AbortSignal): Promise<StopsSearchResponse> {
  const params = new URLSearchParams({
    system: 'mtc',
    q: query.trim(),
  });
  return fetchJson<StopsSearchResponse>(`${ENDPOINTS.STOPS}?${params.toString()}`, signal);
}

export function planJourney(
  from: string,
  to: string,
  time?: string,
  signal?: AbortSignal
): Promise<JourneyPlanResponse> {
  const params = new URLSearchParams({
    system: 'mtc',
    from: from.trim(),
    to: to.trim(),
  });
  if (time && time.trim()) {
    params.set('time', time.trim());
  }
  return fetchJson<JourneyPlanResponse>(`${ENDPOINTS.PLAN}?${params.toString()}`, signal);
}

export function fetchStopDepartures(
  stopIdOrName: string,
  signal?: AbortSignal
): Promise<DeparturesResponse> {
  const params = new URLSearchParams({
    system: 'mtc',
    stop: stopIdOrName.trim(),
  });
  return fetchJson<DeparturesResponse>(`${ENDPOINTS.DEPARTURES}?${params.toString()}`, signal);
}

export function formatUnixTimestamp(ts?: string | number): string {
  if (ts === undefined || ts === null || ts === '') return 'Unavailable';
  const num = typeof ts === 'string' ? Number(ts) : ts;
  if (!Number.isFinite(num) || num <= 0) return 'Unavailable';
  const ms = num > 1e12 ? num : num * 1000;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleTimeString();
  }
}

export function formatIsoToIst(iso?: string): string {
  if (!iso) return 'Unavailable';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function getCurrentIstTimeHHMM(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const hour = parts.find((p) => p.type === 'hour')?.value ?? '09';
    const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${hour}:${minute}`;
  } catch {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatDelayLabel(delayMin?: number): {
  label: string;
  tone: 'ontime' | 'late' | 'early' | 'unknown';
} {
  if (delayMin === undefined || delayMin === null || Number.isNaN(delayMin)) {
    return { label: 'Schedule estimate', tone: 'unknown' };
  }
  if (delayMin === 0) {
    return { label: 'On time', tone: 'ontime' };
  }
  if (delayMin > 0) {
    return { label: `+${delayMin} min late`, tone: 'late' };
  }
  return { label: `${Math.abs(delayMin)} min early`, tone: 'early' };
}
