import {
  ArrowRight,
  ArrowUpDown,
  Bus,
  Clock,
  Footprints,
  Info,
  MapPin,
  Search,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {getCurrentIstTimeHHMM, planJourney, TransitApiError} from '../services/transitApi';
import type {BusLeg, JourneyLeg, JourneyOption, JourneyPlanResponse, WalkLeg} from '../types/transit';
import {EmptyState, ErrorBanner, SkeletonRows} from './StateFeedback';
import {StopAutocompleteInput} from './StopAutocompleteInput';

interface JourneyPlannerViewProps {
  initialQuery?: {
    from: string;
    to: string;
    time?: string;
    requestId: number;
  } | null;
  onOpenDepartures: (stopIdOrName: string, stopLabel?: string) => void;
}

function isBusLeg(leg: JourneyLeg): leg is BusLeg {
  return 'bus' in leg;
}

function formatWalkRole(role?: WalkLeg['role']): string {
  if (role === 'access') return 'Walk to boarding stop';
  if (role === 'egress') return 'Walk to destination';
  if (role === 'transfer') return 'Walk to transfer stop';
  return 'Walking connection';
}

export function JourneyPlannerView({
  initialQuery,
  onOpenDepartures,
}: JourneyPlannerViewProps) {
  const [from, setFrom] = useState(initialQuery?.from ?? '');
  const [to, setTo] = useState(initialQuery?.to ?? '');
  const [time, setTime] = useState(initialQuery?.time || getCurrentIstTimeHHMM());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<JourneyPlanResponse | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const activeControllerRef = useRef<AbortController | null>(null);

  const runSearch = async (fromVal: string, toVal: string, timeVal: string) => {
    if (!fromVal.trim() || !toVal.trim()) return;

    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const data = await planJourney(fromVal, toVal, timeVal, controller.signal);
      setPlan(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setPlan(null);
      setError(
        err instanceof TransitApiError
          ? err.message
          : 'Could not plan this journey right now. Please try again.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.from && initialQuery.to) {
      const nextTime = initialQuery.time || getCurrentIstTimeHHMM();
      setFrom(initialQuery.from);
      setTo(initialQuery.to);
      setTime(nextTime);
      void runSearch(initialQuery.from, initialQuery.to, nextTime);
    }
    return () => {
      activeControllerRef.current?.abort();
    };
  }, [initialQuery?.requestId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(from, to, time);
  };

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
  };

  return (
    <div className="space-y-6">
      {/* Header & Search Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            Chennai Journey Planner
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Find direct or transfer MTC bus routes between any two Chennai stops, landmarks, or coordinates.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-[1fr_auto_1fr_170px_auto]">
            <StopAutocompleteInput
              label="Starting Point"
              value={from}
              onChange={setFrom}
              placeholder="e.g. Adyar, Tambaram, 13.00,80.25"
              required
              icon="origin"
            />

            <div className="flex justify-center lg:pb-0.5">
              <button
                type="button"
                onClick={handleSwap}
                aria-label="Swap starting point and destination"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0B1F3A]"
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <StopAutocompleteInput
              label="Destination"
              value={to}
              onChange={setTo}
              placeholder="e.g. Central, Guindy, Velachery"
              required
              icon="destination"
            />

            <div>
              <label
                htmlFor="planner-time-input"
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
                  id="planner-time-input"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !from.trim() || !to.trim()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? 'Searching...' : 'Plan Journey'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Error State */}
      {error && (
        <ErrorBanner
          title="Journey search could not be completed"
          message={error}
          onRetry={() => void runSearch(from, to, time)}
        />
      )}

      {/* Loading Skeleton */}
      {loading && <SkeletonRows count={3} />}

      {/* Initial Prompt before first search */}
      {!loading && !error && !hasSearched && (
        <EmptyState
          title="Enter your starting point and destination"
          description="Search any Chennai neighborhood, MTC bus stop, or landmark to compare fastest, fewest-transfer, and least-walking bus options."
        />
      )}

      {/* Empty Results */}
      {!loading && !error && hasSearched && plan && plan.options.length === 0 && (
        <EmptyState
          title="No bus journeys found for this query"
          description="Try adjusting your departure time or selecting specific nearby MTC stop names from the suggestions."
        />
      )}

      {/* Results */}
      {!loading && !error && plan && plan.options.length > 0 && (
        <div className="space-y-5">
          {/* Resolved Endpoints & Timetable Distinction Notice */}
          <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                <span>{plan.from.name}</span>
                <ArrowRight className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <span>{plan.to.name}</span>
                {plan.time?.leave_after && (
                  <span className="font-mono text-xs font-medium text-slate-600">
                    · Leave after {plan.time.leave_after} ({plan.time.timezone || 'IST'})
                  </span>
                )}
              </div>
              <div className="flex items-start gap-2 text-xs text-slate-700">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
                <span>
                  <strong>Scheduled Weekday Timetable:</strong> Journey times and headways below
                  are calculated from the MTC timetable. Use{' '}
                  <em>Check Live Departures</em> on any boarding stop for real-time GPS bus arrivals.
                </span>
              </div>
            </div>
            <div className="text-xs font-semibold text-blue-900 whitespace-nowrap shrink-0">
              {plan.options.length} route {plan.options.length === 1 ? 'option' : 'options'}
            </div>
          </div>

          {/* Journey Option Cards */}
          <div className="space-y-4">
            {plan.options.map((option, idx) => (
              <JourneyOptionCard
                key={`${option.leave}-${option.arrive}-${idx}`}
                option={option}
                index={idx}
                onOpenDepartures={onOpenDepartures}
              />
            ))}
          </div>

          {plan.source && (
            <p className="text-xs text-slate-500">Data source: {plan.source}</p>
          )}
        </div>
      )}
    </div>
  );
}

function JourneyOptionCard({
  option,
  index,
  onOpenDepartures,
}: {
  option: JourneyOption;
  index: number;
  onOpenDepartures: (stopIdOrName: string, stopLabel?: string) => void;
}) {
  const busLegs = option.legs.filter(isBusLeg);

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      {/* Option Summary Header */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-blue-700">
              {option.label || `Option ${index + 1}`}
            </span>
            <span aria-hidden="true">·</span>
            <span>Scheduled Timetable</span>
            <span aria-hidden="true">·</span>
            <span>
              {option.changes === 0
                ? 'Direct bus'
                : `${option.changes} ${option.changes === 1 ? 'transfer' : 'transfers'}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">
              {option.leave} → {option.arrive}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {busLegs.map((leg, i) => (
                <span key={`${leg.bus}-${i}`} className="inline-flex items-center gap-1.5">
                  {i > 0 && (
                    <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  )}
                  <span className="rounded-md bg-[#0B1F3A] px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                    {leg.bus}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Duration Metrics */}
        <div className="flex flex-wrap items-center gap-5 text-right sm:justify-end">
          <div>
            <div className="text-xs text-slate-500">Total Time</div>
            <div className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">
              {option.total_min} min
            </div>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
          <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums">
            <div>
              <span className="block text-slate-400">Ride</span>
              <span className="font-mono font-semibold text-slate-800">
                {option.ride_min}m
              </span>
            </div>
            <div>
              <span className="block text-slate-400">Walk</span>
              <span className="font-mono font-semibold text-slate-800">
                {option.walk_min}m
              </span>
            </div>
            <div>
              <span className="block text-slate-400">Wait</span>
              <span className="font-mono font-semibold text-slate-800">
                {option.wait_min}m
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Step-by-step Legs */}
      <ol className="mt-4 space-y-3">
        {option.legs.map((leg, legIdx) => {
          if (!isBusLeg(leg)) {
            return (
              <li
                key={`walk-${legIdx}`}
                className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-700"
              >
                <Footprints className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span>
                  <span className="font-medium text-slate-900">
                    {formatWalkRole(leg.role)}
                  </span>{' '}
                  <span className="text-slate-600 tabular-nums">
                    · {leg.walk_min} min
                    {typeof leg.walk_m === 'number' ? ` (${leg.walk_m} m)` : ''}
                  </span>
                </span>
              </li>
            );
          }

          return (
            <li
              key={`bus-${leg.bus}-${legIdx}`}
              className="rounded-xl border border-slate-200 p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-2.5 py-1 font-mono text-xs font-bold text-white">
                      <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{leg.bus}</span>
                    </span>
                    {leg.towards && (
                      <span className="text-sm font-semibold text-slate-900">
                        Towards {leg.towards}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 text-sm sm:grid-cols-2 sm:gap-x-6">
                    <div>
                      <span className="text-xs text-slate-500">Board at</span>
                      <div className="font-medium text-slate-900">
                        {leg.board}{' '}
                        <span className="font-mono text-xs text-slate-500">
                          {leg.board_stop_id ? `(${leg.board_stop_id})` : ''}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-blue-700 tabular-nums">
                        Scheduled {leg.board_at}
                      </div>
                    </div>

                    <div>
                      <span className="text-xs text-slate-500">Alight at</span>
                      <div className="font-medium text-slate-900">
                        {leg.alight}{' '}
                        <span className="font-mono text-xs text-slate-500">
                          {leg.alight_stop_id ? `(${leg.alight_stop_id})` : ''}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-slate-600 tabular-nums">
                        Scheduled {leg.arrive_at}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    {typeof leg.stops === 'number' && (
                      <span className="tabular-nums">{leg.stops} stops</span>
                    )}
                    {typeof leg.every_min === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Estimated headway: every ~{leg.every_min} min
                        </span>
                      </>
                    )}
                    {leg.other_routes_same_stretch &&
                      leg.other_routes_same_stretch.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            Also on this stretch:{' '}
                            <span className="font-mono text-slate-700">
                              {leg.other_routes_same_stretch.join(', ')}
                            </span>
                          </span>
                        </>
                      )}
                  </div>
                </div>

                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDepartures(leg.board_stop_id || leg.board, leg.board)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap"
                  >
                    <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Live Departures</span>
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
