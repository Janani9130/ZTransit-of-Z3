import {
  Activity,
  ArrowRight,
  ArrowUpDown,
  Bus,
  Clock,
  Compass,
  MapPin,
  Radio,
  RefreshCw,
  Search,
} from 'lucide-react';
import {useState} from 'react';
import {formatIsoToIst, getCurrentIstTimeHHMM} from '../services/transitApi';
import type {AppView, GtfsFeed, MtcLiveStatus} from '../types/transit';
import {StopAutocompleteInput} from './StopAutocompleteInput';

interface DashboardViewProps {
  liveStatus: MtcLiveStatus | null;
  statusLoading: boolean;
  statusError: string | null;
  mtcFeed: GtfsFeed | null;
  onRefreshStatus: () => void;
  onOpenStatusModal: () => void;
  onSearchJourney: (from: string, to: string, time: string) => void;
  onNavigate: (view: AppView) => void;
}

const CORRIDOR_EXAMPLES = [
  {from: 'Adyar', to: 'Central'},
  {from: 'T. Nagar', to: 'Tambaram'},
  {from: 'Guindy', to: 'Koyambedu'},
];

export function DashboardView({
  liveStatus,
  statusLoading,
  statusError,
  mtcFeed,
  onRefreshStatus,
  onOpenStatusModal,
  onSearchJourney,
  onNavigate,
}: DashboardViewProps) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [time, setTime] = useState(() => getCurrentIstTimeHHMM());

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!from.trim() || !to.trim()) return;
    onSearchJourney(from.trim(), to.trim(), time);
  };

  const handleQuickRoute = (presetFrom: string, presetTo: string) => {
    setFrom(presetFrom);
    setTo(presetTo);
    onSearchJourney(presetFrom, presetTo, time);
  };

  const isHealthy = Boolean(liveStatus && liveStatus.ok && !statusError);

  return (
    <div className="space-y-8">
      {/* Hero Split: Search Form + Live MTC Network Status */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left: Welcome & Quick Journey Search */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
          <div>
            <p className="text-xs font-semibold tracking-wide text-blue-700">
              Chennai Metropolitan Transport Corporation
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0B1F3A] sm:text-4xl text-balance">
              Your Chennai Journey Starts Here
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Search MTC bus connections, inspect real-time departures at any stop, and
              track active buses across Chennai on a live map.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
                <StopAutocompleteInput
                  label="From"
                  value={from}
                  onChange={setFrom}
                  placeholder="Starting stop or area (e.g. Adyar)"
                  required
                  icon="origin"
                />

                <div className="flex justify-center sm:pb-0.5">
                  <button
                    type="button"
                    onClick={handleSwap}
                    aria-label="Swap starting point and destination"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0B1F3A] focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <StopAutocompleteInput
                  label="To"
                  value={to}
                  onChange={setTo}
                  placeholder="Destination stop or area (e.g. Central)"
                  required
                  icon="destination"
                />
              </div>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-end">
                <div className="w-full sm:w-44">
                  <label
                    htmlFor="dashboard-leave-time"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Leave After (IST)
                  </label>
                  <div className="relative flex items-center">
                    <Clock
                      className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="dashboard-leave-time"
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!from.trim() || !to.trim()}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>Search Buses</span>
                </button>
              </div>
            </form>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span className="font-medium text-slate-600">Try a route:</span>
            {CORRIDOR_EXAMPLES.map((route) => (
              <button
                key={`${route.from}-${route.to}`}
                type="button"
                onClick={() => handleQuickRoute(route.from, route.to)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                {route.from} → {route.to}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Live Network Status Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#0B1F3A]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0B1F3A]">
                  MTC Live Network Status
                </h2>
              </div>
              <button
                type="button"
                onClick={onRefreshStatus}
                disabled={statusLoading}
                aria-label="Refresh live network status"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            </div>

            {statusError ? (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <div className="text-sm font-semibold text-amber-900">
                  Live Status Unavailable
                </div>
                <p className="mt-1 text-xs leading-relaxed text-amber-800">
                  {statusError}
                </p>
              </div>
            ) : statusLoading && !liveStatus ? (
              <div className="mt-5 grid grid-cols-2 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded-xl border border-slate-200 bg-slate-50"
                  />
                ))}
              </div>
            ) : liveStatus ? (
              <>
                <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        isHealthy ? 'bg-emerald-600' : 'bg-amber-600'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-slate-900">
                      {isHealthy ? 'Live Feed Active' : 'Feed Degraded'}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-slate-600 tabular-nums">
                    {typeof liveStatus.newest_fix_age_s === 'number'
                      ? `GPS fix ${liveStatus.newest_fix_age_s}s ago`
                      : 'GTFS-RT'}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 p-3.5">
                    <dt className="text-xs text-slate-500">Live Buses</dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                      {liveStatus.vehicles.toLocaleString()}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3.5">
                    <dt className="text-xs text-slate-500">On Active Trip</dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                      {liveStatus.on_trip.toLocaleString()}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3.5">
                    <dt className="text-xs text-slate-500">MTC Routes</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                      {mtcFeed?.routes?.toLocaleString() ??
                        liveStatus.on_route?.toLocaleString() ??
                        '—'}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3.5">
                    <dt className="text-xs text-slate-500">MTC Bus Stops</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                      {mtcFeed?.stops?.toLocaleString() ?? '—'}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                Live telemetry is currently unavailable.
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span className="truncate">
              {liveStatus?.generated_iso
                ? `Updated ${formatIsoToIst(liveStatus.generated_iso)}`
                : 'Chennai MTC Feed'}
            </span>
            <button
              type="button"
              onClick={onOpenStatusModal}
              className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Feed details
            </button>
          </div>
        </div>
      </section>

      {/* Quick Access Strip */}
      <section aria-label="Quick access tools">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Radio className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-3.5 text-base font-bold text-[#0B1F3A]">
                Live Bus Tracking
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Watch MTC buses move across OpenStreetMap in real time and view upcoming stop predictions.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 group-hover:translate-x-0.5 transition-transform">
              <span>Open Live Map</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('stops')}
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-3.5 text-base font-bold text-[#0B1F3A]">
                Bus Stop Search
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Look up Chennai stops by name, inspect stop IDs, coordinates, and daily service frequency.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 group-hover:translate-x-0.5 transition-transform">
              <span>Find a Stop</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('departures')}
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#0B1F3A]">
                <Bus className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-3.5 text-base font-bold text-[#0B1F3A]">
                Stop Departures
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                View real-time GPS arrival estimates alongside scheduled weekday timetable departures.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 group-hover:translate-x-0.5 transition-transform">
              <span>Check Departures</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      {/* Live vs Scheduled Clarity Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Compass className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3A]">
                Understanding Live GPS vs. Scheduled Timetable Data
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Journey plans use the official MTC weekday timetable. For real-time arrival estimates
                with live bus delays, check{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('departures')}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  Departures
                </button>{' '}
                or track individual buses on the{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('live')}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  Live Map
                </button>
                .
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
