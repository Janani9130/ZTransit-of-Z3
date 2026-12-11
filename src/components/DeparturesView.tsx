import L from 'leaflet';
import {
  AlertCircle,
  Bus,
  CheckCircle2,
  Clock,
  MapPin,
  Radio,
  RefreshCw,
  Search,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {
  fetchStopDepartures,
  formatDelayLabel,
  TransitApiError,
} from '../services/transitApi';
import type {DeparturesResponse} from '../types/transit';
import {EmptyState, ErrorBanner, SkeletonRows} from './StateFeedback';
import {StopAutocompleteInput} from './StopAutocompleteInput';

interface DeparturesViewProps {
  initialStop?: {
    stopIdOrName: string;
    label?: string;
    requestId: number;
  } | null;
  onTrackBus: (busId: string, routeId?: string) => void;
}

export function DeparturesView({initialStop, onTrackBus}: DeparturesViewProps) {
  const [searchValue, setSearchValue] = useState(
    initialStop?.label || initialStop?.stopIdOrName || 'S03149'
  );
  const [activeStopQuery, setActiveStopQuery] = useState(
    initialStop?.stopIdOrName || 'S03149'
  );
  const [data, setData] = useState<DeparturesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scheduleTab, setScheduleTab] = useState<'departures' | 'routes'>('departures');
  const [showMap, setShowMap] = useState(false);

  const activeControllerRef = useRef<AbortController | null>(null);
  const miniMapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);

  const loadDepartures = async (stopTarget: string) => {
    const trimmed = stopTarget.trim();
    if (!trimmed) return;

    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;

    setLoading(true);
    setError(null);
    setActiveStopQuery(trimmed);

    try {
      const res = await fetchStopDepartures(trimmed, controller.signal);
      setData(res);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setData(null);
      setError(
        err instanceof TransitApiError
          ? err.message
          : 'Unable to fetch departures for this stop.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const target = initialStop?.stopIdOrName || 'S03149';
    if (initialStop?.label || initialStop?.stopIdOrName) {
      setSearchValue(initialStop.label || initialStop.stopIdOrName);
    }
    void loadDepartures(target);

    return () => {
      activeControllerRef.current?.abort();
    };
  }, [initialStop?.requestId]);

  // Mini map rendering when toggled open and coordinates are available
  useEffect(() => {
    if (!showMap || !miniMapRef.current || !data?.stop.lat || !data?.stop.lon) {
      if (leafletMapRef.current) {
        try {
          leafletMapRef.current.stop();
          leafletMapRef.current.off();
          leafletMapRef.current.remove();
        } catch {
          // ignore Leaflet cleanup errors
        }
        leafletMapRef.current = null;
      }
      return;
    }

    const map = L.map(miniMapRef.current, {
      center: [data.stop.lat, data.stop.lon],
      zoom: 16,
      zoomControl: true,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.circleMarker([data.stop.lat, data.stop.lon], {
      radius: 9,
      color: '#0B1F3A',
      weight: 3,
      fillColor: '#2563EB',
      fillOpacity: 0.9,
    })
      .bindPopup(`<strong>${data.stop.name}</strong>`)
      .addTo(map)
      .openPopup();

    leafletMapRef.current = map;

    return () => {
      try {
        map.stop();
        map.off();
        map.remove();
      } catch {
        // ignore Leaflet cleanup errors
      }
      leafletMapRef.current = null;
    };
  }, [showMap, data?.stop.lat, data?.stop.lon, data?.stop.name]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchValue.trim()) return;
    void loadDepartures(searchValue.trim());
  };

  const liveBuses = data?.live?.buses ?? [];
  const timetableDepartures = data?.timetable?.departures ?? [];
  const timetableRoutes = data?.timetable?.routes ?? [];

  return (
    <div className="space-y-6">
      {/* Stop Lookup Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
              Stop Departures & Live Arrivals
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Enter a Chennai stop name or stop ID (e.g. S03149, Adyar B.T., Guindy) to see real-time GPS estimates and scheduled departures.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDepartures(activeStopQuery)}
            disabled={loading}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-50 disabled:opacity-60 sm:self-center whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh Board</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <StopAutocompleteInput
              label="Stop Name or Stop ID"
              value={searchValue}
              onChange={setSearchValue}
              onSelectPlace={(place) => {
                const target =
                  place.stop_ids.length > 0
                    ? place.stop_ids[0]
                    : `${place.lat},${place.lon}`;
                setSearchValue(place.name);
                void loadDepartures(target);
              }}
              placeholder="e.g. Adyar, S03149, Koyambedu"
              required
              icon="stop"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !searchValue.trim()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Check Departures</span>
          </button>
        </form>
      </section>

      {error && (
        <ErrorBanner
          title="Could not load departures"
          message={error}
          onRetry={() => void loadDepartures(activeStopQuery)}
        />
      )}

      {loading && <SkeletonRows count={5} />}

      {!loading && !error && data && (
        <>
          {/* Selected Stop Header */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <MapPin className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <h2 className="text-xl font-bold text-[#0B1F3A]">{data.stop.name}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                  <span>
                    Stop ID:{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {data.stop.stop_ids.join(', ') || 'Matched by area'}
                    </span>
                  </span>
                  {typeof data.stop.lat === 'number' && typeof data.stop.lon === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {data.stop.lat.toFixed(5)}, {data.stop.lon.toFixed(5)}
                      </span>
                    </>
                  )}
                  {data.time?.from && data.time?.to && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Window {data.time.from}–{data.time.to} ({data.time.timezone || 'IST'})
                      </span>
                    </>
                  )}
                </div>
                {data.time?.day_note && (
                  <p className="text-xs text-slate-500">{data.time.day_note}</p>
                )}
              </div>

              {typeof data.stop.lat === 'number' && typeof data.stop.lon === 'number' && (
                <button
                  type="button"
                  onClick={() => setShowMap((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>{showMap ? 'Hide Stop Map' : 'Show Stop on Map'}</span>
                </button>
              )}
            </div>

            {data.stop.stop_ids.length > 1 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
                <span className="font-medium text-slate-600">Switch Stop ID / Bay:</span>
                {data.stop.stop_ids.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => void loadDepartures(id)}
                    className={`rounded-md px-2.5 py-1 font-mono font-semibold transition-colors ${
                      activeStopQuery === id
                        ? 'bg-[#0B1F3A] text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            )}

            {showMap && (
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                <div
                  ref={miniMapRef}
                  className="h-60 w-full bg-slate-100"
                  aria-label={`Map showing ${data.stop.name}`}
                />
              </div>
            )}
          </section>

          {/* SECTION 1: LIVE GPS ARRIVALS */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="mb-4 flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <Radio className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Live Arrivals (Real-Time GPS Estimate)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Calculated from live bus GPS positions and active trip updates.
                  </p>
                </div>
              </div>

              {data.live ? (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-800">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
                  <span>
                    Live Feed ·{' '}
                    {typeof data.live.feed_age_s === 'number'
                      ? `${data.live.feed_age_s}s old`
                      : 'Active'}
                  </span>
                </div>
              ) : (
                <span className="text-xs font-medium text-amber-800">
                  Live feed unavailable
                </span>
              )}
            </div>

            {!data.live ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
                Live GPS arrival estimates are currently unavailable for this stop. Please refer
                to the scheduled timetable below.
              </div>
            ) : liveBuses.length === 0 ? (
              <EmptyState
                title="No live GPS buses arriving in the next hour"
                description="No active GPS-tracked MTC buses are currently projected for this stop ID within the next 60 minutes. Check the scheduled timetable below or switch stop bays if available."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {liveBuses.map((bus, idx) => {
                  const delay = formatDelayLabel(bus.delay_min);
                  const serviceFeatures = [
                    bus.service,
                    bus.ac ? 'AC' : null,
                    bus.electric ? 'Electric' : null,
                  ].filter(Boolean);

                  return (
                    <div
                      key={`${bus.bus || bus.route}-${bus.at}-${idx}`}
                      className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3.5">
                        <span className="inline-flex min-w-[64px] items-center justify-center rounded-md bg-[#0B1F3A] px-2.5 py-1.5 font-mono text-sm font-bold text-white shrink-0">
                          {bus.route}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-semibold text-slate-900">
                            {bus.towards ? `Towards ${bus.towards}` : `Route ${bus.route}`}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span className="text-emerald-700 font-medium">Live Estimate</span>
                            {bus.bus && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Bus <span className="font-mono text-slate-700">{bus.bus}</span>
                                </span>
                              </>
                            )}
                            {serviceFeatures.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{serviceFeatures.join(' · ')}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end">
                        <div className="text-left sm:text-right">
                          <div className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                            {bus.in_min <= 0 ? 'Due now' : `${bus.in_min} min`}
                            <span className="ml-2 text-xs font-medium text-slate-500">
                              ({bus.at})
                            </span>
                          </div>
                          <div
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              delay.tone === 'late'
                                ? 'text-amber-700'
                                : delay.tone === 'early'
                                ? 'text-blue-700'
                                : delay.tone === 'ontime'
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {delay.tone === 'late' ? (
                              <AlertCircle className="h-3 w-3" aria-hidden="true" />
                            ) : delay.tone === 'ontime' ? (
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            ) : null}
                            <span>{delay.label}</span>
                          </div>
                        </div>

                        {bus.bus && (
                          <button
                            type="button"
                            onClick={() => onTrackBus(bus.bus!, bus.route_id || bus.route)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap"
                          >
                            <Bus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                            <span>Track Bus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* SECTION 2: SCHEDULED TIMETABLE */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="mb-4 flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-slate-600" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Scheduled Timetable
                  </h3>
                  <p className="text-xs text-slate-500">
                    Static weekday timetable departures (does not reflect live traffic delays).
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setScheduleTab('departures')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    scheduleTab === 'departures'
                      ? 'bg-white text-[#0B1F3A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Upcoming Times ({timetableDepartures.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleTab('routes')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    scheduleTab === 'routes'
                      ? 'bg-white text-[#0B1F3A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Route Summary ({timetableRoutes.length})
                </button>
              </div>
            </div>

            {scheduleTab === 'departures' ? (
              timetableDepartures.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No scheduled timetable departures found in this time window.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-4">Scheduled Time</th>
                        <th className="py-2.5 pr-4">Route</th>
                        <th className="py-2.5 pr-4">Destination</th>
                        <th className="py-2.5 text-right">Est. Ride to Terminus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {timetableDepartures.map((dep, idx) => (
                        <tr key={`${dep.route}-${dep.at}-${idx}`} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {dep.at}
                          </td>
                          <td className="py-2.5 pr-4 whitespace-nowrap">
                            <span className="inline-block rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                              {dep.route}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 text-slate-700">
                            {dep.towards || '—'}
                          </td>
                          <td className="py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {typeof dep.ride_to_last_stop_min === 'number'
                              ? `${dep.ride_to_last_stop_min} min`
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : timetableRoutes.length === 0 ? (
              <p className="text-sm text-slate-500">
                No timetable route summaries available for this stop window.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Route</th>
                      <th className="py-2.5 pr-4">Towards</th>
                      <th className="py-2.5 pr-4">Window</th>
                      <th className="py-2.5 pr-4 text-right">Trips</th>
                      <th className="py-2.5 text-right">Frequency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {timetableRoutes.map((routeSummary, idx) => (
                      <tr
                        key={`${routeSummary.route}-${idx}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="py-2.5 pr-4 whitespace-nowrap">
                          <span className="inline-block rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                            {routeSummary.route}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700">
                          {routeSummary.towards || '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {routeSummary.first} – {routeSummary.last}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {routeSummary.departures}
                        </td>
                        <td className="py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {typeof routeSummary.every_min === 'number'
                            ? `Every ~${routeSummary.every_min} min`
                            : 'Single/Irregular'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {data.source && (
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                Source: {data.source}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
