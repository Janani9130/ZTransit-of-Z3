import L from 'leaflet';
import {Clock, LocateFixed, MapPin, Search} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {searchBusStops, TransitApiError} from '../services/transitApi';
import type {StopPlace} from '../types/transit';
import {EmptyState, ErrorBanner, SkeletonRows} from './StateFeedback';

interface BusStopsViewProps {
  onSelectStopForDepartures: (stopIdOrCoords: string, label?: string) => void;
}

const SAMPLE_STOP_QUERIES = ['Adyar', 'T. Nagar', 'Guindy', 'Tambaram'];

export function BusStopsView({onSelectStopForDepartures}: BusStopsViewProps) {
  const [query, setQuery] = useState('Adyar');
  const [places, setPlaces] = useState<StopPlace[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const activeControllerRef = useRef<AbortController | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const runSearch = async (searchTerm: string) => {
    const trimmed = searchTerm.trim();
    if (!trimmed) return;

    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const res = await searchBusStops(trimmed, controller.signal);
      setPlaces(res.places);
      setSelectedIdx(res.places.length > 0 ? 0 : null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setPlaces([]);
      setSelectedIdx(null);
      setError(
        err instanceof TransitApiError
          ? err.message
          : 'Failed to search Chennai bus stops.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  // Run initial stop search on mount so user immediately sees real stops + map
  useEffect(() => {
    void runSearch('Adyar');
    return () => {
      activeControllerRef.current?.abort();
    };
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [13.0827, 80.2707],
      zoom: 12,
      zoomControl: true,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      try {
        map.stop();
        map.off();
        map.remove();
      } catch {
        // ignore Leaflet cleanup errors
      }
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Sync markers with search results and selected index
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (places.length === 0) return;

    const bounds: [number, number][] = [];

    places.forEach((place, idx) => {
      if (typeof place.lat !== 'number' || typeof place.lon !== 'number') return;
      const isSelected = idx === selectedIdx;
      const coords: [number, number] = [place.lat, place.lon];
      bounds.push(coords);

      const marker = L.circleMarker(coords, {
        radius: isSelected ? 10 : 7,
        color: isSelected ? '#0B1F3A' : '#1D4ED8',
        weight: isSelected ? 3 : 2,
        fillColor: isSelected ? '#2563EB' : '#60A5FA',
        fillOpacity: isSelected ? 0.95 : 0.8,
      });

      const stopIdsText =
        place.stop_ids.length > 0 ? `ID: ${place.stop_ids.join(', ')}` : 'Area landmark';
      marker.bindTooltip(`${place.name} (${stopIdsText})`, {
        direction: 'top',
        offset: [0, -6],
      });

      marker.on('click', () => {
        setSelectedIdx(idx);
      });

      marker.addTo(layer);
    });

    if (selectedIdx !== null && places[selectedIdx]) {
      const target = places[selectedIdx];
      map.setView([target.lat, target.lon], 15, {animate: false});
    } else if (bounds.length > 0) {
      map.fitBounds(bounds, {padding: [36, 36], maxZoom: 15, animate: false});
    }
  }, [places, selectedIdx]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            Chennai Bus Stop Search
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Find MTC bus stops by name, inspect stop IDs and coordinates, and view live departures.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Chennai bus stops (e.g. Adyar, Guindy, Tambaram, Koyambedu)"
              aria-label="Search Chennai bus stops"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? 'Searching...' : 'Search Stops'}</span>
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Quick searches:</span>
          {SAMPLE_STOP_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                void runSearch(sample);
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <ErrorBanner
          title="Could not load bus stops"
          message={error}
          onRetry={() => void runSearch(query)}
        />
      )}

      {/* Results + Map Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {loading ? (
            <SkeletonRows count={5} />
          ) : hasSearched && places.length === 0 && !error ? (
            <EmptyState
              title={`No stops matching "${query}"`}
              description="Check your spelling or try a broader Chennai neighborhood name such as Adyar, Anna Nagar, or Velachery."
            />
          ) : (
            places.map((place, idx) => {
              const isSelected = idx === selectedIdx;
              const targetParam =
                place.stop_ids.length > 0
                  ? place.stop_ids[0]
                  : `${place.lat},${place.lon}`;

              return (
                <article
                  key={`${place.name}-${place.lat}-${place.lon}-${idx}`}
                  className={`rounded-xl border bg-white p-4 transition-colors ${
                    isSelected
                      ? 'border-blue-600 ring-1 ring-blue-600/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <MapPin
                          className={`h-4 w-4 shrink-0 ${
                            place.kind === 'landmark' ? 'text-slate-400' : 'text-blue-700'
                          }`}
                          aria-hidden="true"
                        />
                        <h2 className="truncate text-base font-bold text-[#0B1F3A]">
                          {place.name}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span>
                          {place.kind === 'landmark' ? 'Landmark' : 'MTC Bus Stop'}
                        </span>
                        {place.stop_ids.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Stop ID{place.stop_ids.length > 1 ? 's' : ''}:{' '}
                              <span className="font-mono font-semibold text-slate-800">
                                {place.stop_ids.join(', ')}
                              </span>
                            </span>
                          </>
                        )}
                        {typeof place.trips_a_day === 'number' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {place.trips_a_day.toLocaleString()} trips/day
                            </span>
                          </>
                        )}
                      </div>

                      <div className="font-mono text-xs text-slate-500 tabular-nums">
                        Coordinates: {place.lat.toFixed(5)}, {place.lon.toFixed(5)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                      >
                        <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Show on Map</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectStopForDepartures(targetParam, place.name)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Departures</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Map Panel */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="text-sm font-semibold text-[#0B1F3A]">
                Stop Locations (OpenStreetMap)
              </div>
              {selectedIdx !== null && places[selectedIdx] && (
                <span className="truncate max-w-[180px] text-xs font-medium text-blue-700">
                  {places[selectedIdx].name}
                </span>
              )}
            </div>
            <div
              ref={mapContainerRef}
              className="h-[360px] w-full bg-slate-100 lg:h-[520px]"
              aria-label="Map of matching Chennai bus stops"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
