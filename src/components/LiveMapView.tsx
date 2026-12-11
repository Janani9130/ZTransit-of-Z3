import L from 'leaflet';
import {
  ArrowLeft,
  Bus,
  Clock,
  Compass,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  fetchTripUpdates,
  fetchVehiclePositions,
  formatDelayLabel,
  formatUnixTimestamp,
  TransitApiError,
} from '../services/transitApi';
import type {
  GtfsRtHeader,
  TripUpdateEntity,
  VehiclePositionEntity,
} from '../types/transit';
import {EmptyState, ErrorBanner} from './StateFeedback';

interface LiveMapViewProps {
  initialFocus?: {
    busId?: string;
    routeId?: string;
    requestId: number;
  } | null;
  onOpenDepartures: (stopId: string) => void;
}

type VehicleFilter = 'all' | 'on_trip' | 'scheduled' | 'new';

const MAX_GPS_AGE_SECONDS = 5 * 60;
const CHENNAI_BOUNDS = {
  minLatitude: 12.5,
  maxLatitude: 13.5,
  minLongitude: 79.7,
  maxLongitude: 80.5,
};

function formatMovementStatus(status?: string): string {
  switch (status) {
    case 'IN_TRANSIT_TO':
      return 'In transit to next stop';
    case 'STOPPED_AT':
      return 'Stopped at stop';
    case 'INCOMING_AT':
      return 'Arriving at stop';
    default:
      return status || 'Active GPS signal';
  }
}

export function LiveMapView({initialFocus, onOpenDepartures}: LiveMapViewProps) {
  const [vehicles, setVehicles] = useState<VehiclePositionEntity[]>([]);
  const [header, setHeader] = useState<GtfsRtHeader | null>(null);
  const [tripUpdatesMap, setTripUpdatesMap] = useState<Map<string, TripUpdateEntity>>(
    () => new Map()
  );
  const [tripUpdatesUnavailable, setTripUpdatesUnavailable] = useState(false);
  const [tripUpdatesLoading, setTripUpdatesLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const [searchTerm, setSearchTerm] = useState(
    initialFocus?.busId || initialFocus?.routeId || ''
  );
  const [filterMode, setFilterMode] = useState<VehicleFilter>('all');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(
    initialFocus?.busId || null
  );

  const inFlightRef = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const canvasRendererRef = useRef<L.Canvas | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const selectedLayerRef = useRef<L.LayerGroup | null>(null);
  const hasCenteredInitialBusRef = useRef(false);

  const loadLiveFeed = useCallback(async (isInitial = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    if (isInitial) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError(null);

    const loadPositions = async () => {
      try {
        const vpRes = await fetchVehiclePositions(controller.signal);
        if (controller.signal.aborted) return;
        setVehicles(Array.isArray(vpRes.entity) ? vpRes.entity : []);
        setHeader(vpRes.header || null);
        setLastFetchedAt(new Date());
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setError(
          err instanceof TransitApiError
            ? err.message
            : 'Unable to fetch live Chennai bus positions.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    const loadTripUpdates = async () => {
      setTripUpdatesLoading(true);
      try {
        const tuRes = await fetchTripUpdates(controller.signal);
        if (controller.signal.aborted) return;
        if (!Array.isArray(tuRes.entity)) {
          throw new TransitApiError('Received malformed trip updates data.');
        }

        const map = new Map<string, TripUpdateEntity>();
        for (const item of tuRes.entity) {
          const vId = item.tripUpdate?.vehicle?.id;
          const tId = item.tripUpdate?.trip?.tripId;
          if (vId) map.set(`v:${vId}`, item);
          if (tId) map.set(`t:${tId}`, item);
        }
        setTripUpdatesMap(map);
        setTripUpdatesUnavailable(false);
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setTripUpdatesMap(new Map());
        setTripUpdatesUnavailable(true);
      } finally {
        if (!controller.signal.aborted) {
          setTripUpdatesLoading(false);
        }
      }
    };

    try {
      await Promise.all([loadPositions(), loadTripUpdates()]);
    } finally {
      inFlightRef.current = false;
      if (!controller.signal.aborted) {
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadLiveFeed(true);
    return () => {
      controllerRef.current?.abort();
    };
  }, [loadLiveFeed]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(interval);
  }, []);

  // Apply external focus request (e.g. from Departures "Track Bus")
  useEffect(() => {
    if (initialFocus?.busId) {
      setSearchTerm(initialFocus.busId);
      setSelectedBusId(initialFocus.busId);
      hasCenteredInitialBusRef.current = false;
    } else if (initialFocus?.routeId) {
      setSearchTerm(initialFocus.routeId);
    }
  }, [initialFocus?.requestId]);

  // Periodic auto-refresh every 15 seconds
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadLiveFeed(false);
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [autoRefresh, loadLiveFeed]);

  // Initialize Leaflet Map with Canvas renderer for 2,500+ vehicles
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const renderer = L.canvas({padding: 0.5});
    const map = L.map(mapContainerRef.current, {
      center: [13.0674, 80.2376],
      zoom: 12,
      preferCanvas: true,
      zoomControl: true,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    const selectedLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    canvasRendererRef.current = renderer;
    markersLayerRef.current = markersLayer;
    selectedLayerRef.current = selectedLayer;

    return () => {
      try {
        map.stop();
        map.off();
        map.remove();
      } catch {
        // ignore Leaflet cleanup errors
      }
      mapRef.current = null;
      canvasRendererRef.current = null;
      markersLayerRef.current = null;
      selectedLayerRef.current = null;
    };
  }, []);

  const {
    freshVehicles,
    staleVehicleCount,
    unknownAgeVehicleCount,
    invalidPositionCount,
  } = useMemo(() => {
    const fresh: VehiclePositionEntity[] = [];
    let stale = 0;
    let unknownAge = 0;
    let invalidPosition = 0;
    const nowSeconds = now / 1000;

    for (const item of vehicles) {
      const position = item.vehicle?.position;
      if (
        !position ||
        !Number.isFinite(position.latitude) ||
        !Number.isFinite(position.longitude) ||
        position.latitude < CHENNAI_BOUNDS.minLatitude ||
        position.latitude > CHENNAI_BOUNDS.maxLatitude ||
        position.longitude < CHENNAI_BOUNDS.minLongitude ||
        position.longitude > CHENNAI_BOUNDS.maxLongitude
      ) {
        invalidPosition++;
        continue;
      }

      const rawTimestamp = item.vehicle?.timestamp;
      const timestamp = rawTimestamp === undefined || rawTimestamp === null
        ? Number.NaN
        : Number(rawTimestamp);
      if (!Number.isFinite(timestamp) || timestamp <= 0) {
        unknownAge++;
        continue;
      }

      const timestampSeconds = timestamp > 1e12 ? timestamp / 1000 : timestamp;
      const ageSeconds = nowSeconds - timestampSeconds;
      if (ageSeconds < 0) {
        unknownAge++;
        continue;
      }
      if (ageSeconds > MAX_GPS_AGE_SECONDS) {
        stale++;
        continue;
      }

      fresh.push(item);
    }

    return {
      freshVehicles: fresh,
      staleVehicleCount: stale,
      unknownAgeVehicleCount: unknownAge,
      invalidPositionCount: invalidPosition,
    };
  }, [vehicles, now]);

  const counts = useMemo(() => {
    let onTrip = 0;
    let scheduled = 0;
    let newTrip = 0;
    for (const item of freshVehicles) {
      const trip = item.vehicle?.trip;
      if (trip?.tripId || trip?.routeId) onTrip++;
      if (trip?.scheduleRelationship === 'SCHEDULED') scheduled++;
      if (trip?.scheduleRelationship === 'NEW') newTrip++;
    }
    return {all: freshVehicles.length, onTrip, scheduled, newTrip};
  }, [freshVehicles]);

  const filteredVehicles = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return freshVehicles.filter((item) => {
      const trip = item.vehicle?.trip;
      if (filterMode === 'on_trip' && !trip?.tripId && !trip?.routeId) {
        return false;
      }
      if (filterMode === 'scheduled' && trip?.scheduleRelationship !== 'SCHEDULED') {
        return false;
      }
      if (filterMode === 'new' && trip?.scheduleRelationship !== 'NEW') {
        return false;
      }

      if (!term) return true;

      const busId = (item.vehicle?.vehicle?.id || item.id || '').toLowerCase();
      const routeId = (trip?.routeId || '').toLowerCase();
      const tripId = (trip?.tripId || '').toLowerCase();
      return busId.includes(term) || routeId.includes(term) || tripId.includes(term);
    });
  }, [freshVehicles, searchTerm, filterMode]);

  const selectedVehicle = useMemo(() => {
    if (!selectedBusId) return null;
    return (
      freshVehicles.find(
        (v) => v.id === selectedBusId || v.vehicle?.vehicle?.id === selectedBusId
      ) ?? null
    );
  }, [freshVehicles, selectedBusId]);

  const selectedTripUpdate = useMemo(() => {
    if (!selectedVehicle) return null;
    const vId = selectedVehicle.vehicle?.vehicle?.id || selectedVehicle.id;
    const tId = selectedVehicle.vehicle?.trip?.tripId;
    return (
      (tId ? tripUpdatesMap.get(`t:${tId}`) : undefined) ||
      (vId ? tripUpdatesMap.get(`v:${vId}`) : undefined) ||
      null
    );
  }, [selectedVehicle, tripUpdatesMap]);

  // Render filtered vehicles on Leaflet Canvas
  useEffect(() => {
    const layer = markersLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!layer || !renderer) return;

    layer.clearLayers();

    for (const item of filteredVehicles) {
      const pos = item.vehicle?.position;
      if (!pos) continue;

      const rel = item.vehicle?.trip?.scheduleRelationship;
      const hasRoute = Boolean(item.vehicle?.trip?.routeId);
      const busId = item.vehicle?.vehicle?.id || item.id;
      const routeId = item.vehicle?.trip?.routeId || 'No route';

      const color =
        rel === 'NEW'
          ? '#15803D'
          : hasRoute
          ? '#1D4ED8'
          : '#64748B';

      const marker = L.circleMarker([pos.latitude, pos.longitude], {
        renderer,
        radius: searchTerm.trim() ? 6.5 : 4.5,
        color: '#FFFFFF',
        weight: 1,
        fillColor: color,
        fillOpacity: 0.88,
      });

      marker.bindTooltip(`Bus ${busId} · Route ${routeId}`, {
        direction: 'top',
        offset: [0, -4],
      });

      marker.on('click', () => {
        setSelectedBusId(busId);
      });

      marker.addTo(layer);
    }
  }, [filteredVehicles, searchTerm]);

  // Render highlight marker for selected vehicle & fly/pan to it
  useEffect(() => {
    const map = mapRef.current;
    const selectedLayer = selectedLayerRef.current;
    if (!map || !selectedLayer) return;

    selectedLayer.clearLayers();

    if (!selectedVehicle?.vehicle?.position) return;

    const {latitude, longitude} = selectedVehicle.vehicle.position;
    const busId = selectedVehicle.vehicle?.vehicle?.id || selectedVehicle.id;
    const routeId = selectedVehicle.vehicle?.trip?.routeId || 'Unassigned';

    const halo = L.circleMarker([latitude, longitude], {
      radius: 14,
      color: '#0B1F3A',
      weight: 3,
      fillColor: '#F59E0B',
      fillOpacity: 0.35,
    });

    const core = L.circleMarker([latitude, longitude], {
      radius: 7,
      color: '#FFFFFF',
      weight: 2,
      fillColor: '#0B1F3A',
      fillOpacity: 1,
    }).bindTooltip(`Selected: Bus ${busId} (Route ${routeId})`, {
      permanent: false,
      direction: 'top',
    });

    halo.addTo(selectedLayer);
    core.addTo(selectedLayer);

    if (!hasCenteredInitialBusRef.current) {
      map.setView([latitude, longitude], Math.max(map.getZoom(), 14), {
        animate: false,
      });
      hasCenteredInitialBusRef.current = true;
    }
  }, [selectedVehicle]);

  const handleSelectBusFromList = (item: VehiclePositionEntity) => {
    const busId = item.vehicle?.vehicle?.id || item.id;
    hasCenteredInitialBusRef.current = false;
    setSelectedBusId(busId);
  };

  const listVehicles = filteredVehicles.slice(0, 80);

  return (
    <div className="space-y-5">
      {/* Controls & Status Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                Live Chennai MTC Bus Map
              </h1>
              {header?.timestamp && (
                <span className="text-xs font-medium text-emerald-800">
                  · Feed time {formatUnixTimestamp(header.timestamp)} IST
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Real-time GPS positions for active Chennai MTC buses. Click any bus marker or search by route or bus ID.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 select-none">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Auto-refresh (15s)</span>
            </label>

            <button
              type="button"
              onClick={() => void loadLiveFeed(false)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Updating...' : 'Refresh Now'}</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by route (e.g. 21G, 102) or bus ID (K0110)"
              aria-label="Filter live buses by route or bus ID"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                {id: 'all', label: `All (${counts.all.toLocaleString()})`},
                {id: 'on_trip', label: `On Trip (${counts.onTrip.toLocaleString()})`},
                {id: 'scheduled', label: `Scheduled (${counts.scheduled.toLocaleString()})`},
                {id: 'new', label: `New Trip (${counts.newTrip.toLocaleString()})`},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterMode === tab.id
                    ? 'bg-white text-[#0B1F3A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <ErrorBanner
          title="Live bus tracking unavailable"
          message={error}
          onRetry={() => void loadLiveFeed(true)}
        />
      )}
      {tripUpdatesUnavailable && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900"
        >
          Live stop predictions temporarily unavailable.
        </div>
      )}

      {/* Map + Vehicle Details Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Leaflet OpenStreetMap */}
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="relative">
              <div
                ref={mapContainerRef}
                className="h-[420px] w-full bg-slate-100 lg:h-[600px]"
                aria-label="Live Chennai MTC buses map"
              />
              {loading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/75 backdrop-blur-xs">
                  <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-[#0B1F3A] shadow-sm">
                    <RefreshCw className="h-4 w-4 animate-spin text-blue-700" />
                    <span>Loading live Chennai buses...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Map Legend & Sync Footer */}
            <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-700" aria-hidden="true" />
                  <span>Scheduled Trip</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" aria-hidden="true" />
                  <span>Live New Trip</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-500" aria-hidden="true" />
                  <span>No Route Assigned</span>
                </span>
              </div>

              <div className="font-mono tabular-nums text-slate-500">
                Showing {filteredVehicles.length.toLocaleString()} buses
                {lastFetchedAt ? ` · Synced ${lastFetchedAt.toLocaleTimeString()}` : ''}
                {` · Excluded: ${staleVehicleCount.toLocaleString()} stale, ${unknownAgeVehicleCount.toLocaleString()} unknown age, ${invalidPositionCount.toLocaleString()} invalid/outside Chennai`}
              </div>
            </div>
          </div>
        </div>

        {/* Right Side Panel: Selected Bus Inspector OR Filtered List */}
        <div className="lg:col-span-4">
          <div className="flex h-[520px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:h-[644px]">
            {selectedVehicle ? (
              <SelectedVehiclePanel
                entity={selectedVehicle}
                tripUpdate={selectedTripUpdate}
                tripUpdatesUnavailable={tripUpdatesUnavailable}
                tripUpdatesLoading={tripUpdatesLoading}
                onClose={() => setSelectedBusId(null)}
                onOpenDepartures={onOpenDepartures}
              />
            ) : (
              <>
                <div className="border-b border-slate-200 px-4 py-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#0B1F3A]">
                      Active Vehicles
                    </h2>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {filteredVehicles.length.toLocaleString()} matched
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Select any bus to center the map and inspect live stop predictions.
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                  {loading ? (
                    <div className="space-y-3 p-4">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <div
                          key={i}
                          className="h-14 animate-pulse rounded-lg bg-slate-100"
                        />
                      ))}
                    </div>
                  ) : listVehicles.length === 0 ? (
                    <div className="p-4">
                      <EmptyState
                        title="No matching live buses"
                        description="Clear the route or bus ID filter to view all active MTC vehicles."
                      />
                    </div>
                  ) : (
                    listVehicles.map((item) => {
                      const busId = item.vehicle?.vehicle?.id || item.id;
                      const routeId = item.vehicle?.trip?.routeId;
                      const rel = item.vehicle?.trip?.scheduleRelationship;
                      const statusText = formatMovementStatus(item.vehicle?.currentStatus);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectBusFromList(item)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-[#0B1F3A] px-2 py-0.5 font-mono text-xs font-semibold text-white">
                                {routeId || '—'}
                              </span>
                              <span className="font-mono text-xs font-semibold text-slate-800">
                                {busId}
                              </span>
                            </div>
                            <div className="truncate text-xs text-slate-500">
                              {statusText}
                              {item.vehicle?.stopId ? ` · Stop ${item.vehicle.stopId}` : ''}
                            </div>
                          </div>

                          <span
                            className={`text-xs font-medium shrink-0 ${
                              rel === 'NEW' ? 'text-emerald-700' : 'text-blue-700'
                            }`}
                          >
                            {rel === 'NEW' ? 'Live Trip' : rel === 'SCHEDULED' ? 'Scheduled' : 'GPS'}
                          </span>
                        </button>
                      );
                    })
                  )}
                  {filteredVehicles.length > listVehicles.length && (
                    <div className="bg-slate-50 px-4 py-2.5 text-center text-xs text-slate-500">
                      Showing first {listVehicles.length} of{' '}
                      {filteredVehicles.length.toLocaleString()} vehicles. Filter by route or bus ID to narrow down.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SelectedVehiclePanel({
  entity,
  tripUpdate,
  tripUpdatesUnavailable,
  tripUpdatesLoading,
  onClose,
  onOpenDepartures,
}: {
  entity: VehiclePositionEntity;
  tripUpdate: TripUpdateEntity | null;
  tripUpdatesUnavailable: boolean;
  tripUpdatesLoading: boolean;
  onClose: () => void;
  onOpenDepartures: (stopId: string) => void;
}) {
  const v = entity.vehicle;
  const busId = v.vehicle?.id || entity.id;
  const routeId = v.trip?.routeId || 'Unassigned';
  const tripId = v.trip?.tripId || 'Unavailable';
  const rel = v.trip?.scheduleRelationship || 'Unknown';
  const pos = v.position;
  const upcomingStops = tripUpdate?.tripUpdate?.stopTimeUpdate ?? [];

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>All Vehicles</span>
        </button>
        <span className="text-xs font-semibold text-emerald-700">Live Telemetry</span>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Bus Identity */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#0B1F3A] px-2.5 py-1 font-mono text-sm font-bold text-white">
                <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{routeId}</span>
              </span>
              <h2 className="font-mono text-lg font-bold text-[#0B1F3A]">{busId}</h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {formatMovementStatus(v.currentStatus)}
            </p>
          </div>
        </div>

        {/* Telemetry Fields */}
        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
          <div>
            <dt className="text-slate-500">Trip ID</dt>
            <dd className="mt-0.5 truncate font-mono font-semibold text-slate-900" title={tripId}>
              {tripId}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Schedule Match</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">{rel}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Current Stop ID</dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900">
              {v.stopId || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Stop Sequence</dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
              {typeof v.currentStopSequence === 'number' ? `#${v.currentStopSequence}` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Coordinates</dt>
            <dd className="mt-0.5 font-mono text-slate-800 tabular-nums">
              {pos ? `${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)}` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Bearing</dt>
            <dd className="mt-0.5 inline-flex items-center gap-1 font-mono text-slate-800 tabular-nums">
              <Compass className="h-3 w-3 text-slate-500" aria-hidden="true" />
              <span>{typeof pos?.bearing === 'number' ? `${Math.round(pos.bearing)}°` : '—'}</span>
            </dd>
          </div>
          <div className="col-span-2 border-t border-slate-200 pt-2">
            <dt className="text-slate-500">Last GPS Fix (IST)</dt>
            <dd className="mt-0.5 font-mono font-medium text-slate-900">
              {formatUnixTimestamp(v.timestamp)}
            </dd>
          </div>
        </dl>

        {v.stopId && (
          <button
            type="button"
            onClick={() => onOpenDepartures(v.stopId!)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0B1F3A] transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
          >
            <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>View Departures at Stop {v.stopId}</span>
          </button>
        )}

        {/* Live Upcoming Stop Predictions from trip_updates.json */}
        <div className="border-t border-slate-200 pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]">
              <Navigation className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Live Stop Predictions</span>
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {upcomingStops.length > 0
                ? `${upcomingStops.length} stops`
                : tripUpdatesUnavailable
                ? 'Unavailable'
                : tripUpdatesLoading
                ? 'Loading'
                : 'None'}
            </span>
          </div>

          {tripUpdatesUnavailable ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
              Live stop predictions temporarily unavailable.
            </p>
          ) : tripUpdatesLoading && upcomingStops.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
              Loading live stop predictions...
            </p>
          ) : upcomingStops.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
              No upcoming stop predictions are available in the trip updates feed for this bus.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {upcomingStops.slice(0, 12).map((stu, idx) => {
                const etaTs = stu.arrival?.time ?? stu.departure?.time;
                const delaySec = stu.arrival?.delay ?? stu.departure?.delay;
                const delayMin =
                  typeof delaySec === 'number' ? Math.round(delaySec / 60) : undefined;
                const delayInfo = formatDelayLabel(delayMin);

                return (
                  <li
                    key={`${stu.stopId || idx}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {typeof stu.stopSequence === 'number' && (
                          <span className="font-mono text-slate-400 tabular-nums">
                            #{stu.stopSequence}
                          </span>
                        )}
                        {stu.stopId ? (
                          <button
                            type="button"
                            onClick={() => onOpenDepartures(stu.stopId!)}
                            className="font-mono font-semibold text-blue-700 hover:underline"
                          >
                            {stu.stopId}
                          </button>
                        ) : (
                          <span className="text-slate-700">Stop</span>
                        )}
                      </div>
                      <div
                        className={`text-[11px] ${
                          delayInfo.tone === 'late'
                            ? 'text-amber-700'
                            : delayInfo.tone === 'ontime'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {delayInfo.label}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 font-mono font-medium text-slate-800 tabular-nums shrink-0">
                      <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      <span>{etaTs ? formatUnixTimestamp(etaTs) : '—'}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
