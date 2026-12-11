import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  RefreshCw,
  X,
} from 'lucide-react';
import {useEffect} from 'react';
import {formatIsoToIst, formatUnixTimestamp} from '../services/transitApi';
import type {GtfsFeed, MtcLiveStatus} from '../types/transit';
import {ErrorBanner} from './StateFeedback';

interface StatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: MtcLiveStatus | null;
  statusLoading: boolean;
  statusError: string | null;
  mtcFeed: GtfsFeed | null;
  chennaiFeeds: GtfsFeed[];
  catalogGenerated?: string;
  onRefresh: () => void;
}

export function StatusModal({
  isOpen,
  onClose,
  status,
  statusLoading,
  statusError,
  mtcFeed,
  chennaiFeeds,
  catalogGenerated,
  onRefresh,
}: StatusModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isHealthy = Boolean(status && status.ok && !statusError);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="network-status-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-[#0B1F3A]" aria-hidden="true" />
            <h2 id="network-status-title" className="text-lg font-bold text-[#0B1F3A]">
              MTC Live Network & Feed Status
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={statusLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close network status"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-6 p-6">
          {statusError && (
            <ErrorBanner
              title="Live feed status unavailable"
              message={statusError}
              onRetry={onRefresh}
            />
          )}

          {/* Live Feed Health Banner */}
          {status && (
            <div
              className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${
                isHealthy
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-start gap-3">
                {isHealthy ? (
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {isHealthy
                      ? 'Chennai MTC Live Feed Operational'
                      : 'Chennai MTC Live Feed Degraded'}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {status.error
                      ? status.error
                      : `Last generated ${formatIsoToIst(status.generated_iso)} (IST) · Network: ${status.network.toUpperCase()}`}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold whitespace-nowrap ${
                  isHealthy ? 'text-emerald-800' : 'text-amber-800'
                }`}
              >
                {isHealthy ? 'Live Online' : 'Check Feed'}
              </span>
            </div>
          )}

          {/* Real-time Telemetry Grid */}
          {status && (
            <div>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Real-Time Feed Metrics
              </h3>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <dt className="text-xs text-slate-500">Tracked Vehicles</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-[#0B1F3A] tabular-nums">
                    {status.vehicles.toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <dt className="text-xs text-slate-500">Active On Trip</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                    {status.on_trip.toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <dt className="text-xs text-slate-500">On Route Total</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-blue-700 tabular-nums">
                    {(status.on_route ?? status.on_trip).toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <dt className="text-xs text-slate-500">Trip Updates</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {status.trip_updates.toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <dt className="text-xs text-slate-500">Stop Time Updates</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {(status.stop_time_updates ?? 0).toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <dt className="text-xs text-slate-500">Newest GPS Fix Age</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {typeof status.newest_fix_age_s === 'number'
                      ? `${status.newest_fix_age_s}s`
                      : 'N/A'}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>
                  Feed Timestamp:{' '}
                  <span className="font-mono text-slate-700">
                    {formatUnixTimestamp(status.generated)}
                  </span>
                </span>
                {typeof status.input_age_s === 'number' && (
                  <span>
                    Input Age: <span className="font-mono text-slate-700">{status.input_age_s}s</span>
                  </span>
                )}
                {typeof status.cycle_ms === 'number' && (
                  <span>
                    Cycle: <span className="font-mono text-slate-700">{status.cycle_ms} ms</span>
                  </span>
                )}
                {status.static_feed_version && (
                  <span>
                    Static Version:{' '}
                    <span className="font-mono text-slate-700">{status.static_feed_version}</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* GTFS Feed Catalog Metadata */}
          <div className="border-t border-slate-200 pt-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  GTFS Feed Catalog (Chennai)
                </h3>
              </div>
              {catalogGenerated && (
                <span className="text-xs text-slate-500">
                  Catalog: {formatIsoToIst(catalogGenerated)}
                </span>
              )}
            </div>

            {mtcFeed ? (
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#0B1F3A]">{mtcFeed.name}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {mtcFeed.agencies?.join(', ') || 'Metropolitan Transport Corporation (Chennai)'}
                    </div>
                  </div>
                  {mtcFeed.source?.url && (
                    <a
                      href={mtcFeed.source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <span>Source</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-slate-500">Routes</span>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {mtcFeed.routes?.toLocaleString() ?? '—'}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Stops</span>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {mtcFeed.stops?.toLocaleString() ?? '—'}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Trips</span>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {mtcFeed.trips?.toLocaleString() ?? '—'}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Service Window</span>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {mtcFeed.service_start && mtcFeed.service_end
                        ? `${mtcFeed.service_start}–${mtcFeed.service_end}`
                        : '—'}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Chennai MTC catalog details are currently unavailable.
              </p>
            )}

            {chennaiFeeds.length > 1 && (
              <div className="mt-3 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Other Tamil Nadu feeds in catalog
                </div>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {chennaiFeeds
                    .filter((f) => f.id !== 'mtc')
                    .map((feed) => (
                      <div
                        key={feed.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-800">{feed.name}</div>
                          <div className="text-slate-500">
                            {(feed.modes || []).join(', ')} · {feed.routes?.toLocaleString() ?? 0} routes ·{' '}
                            {feed.stops?.toLocaleString() ?? 0} stops
                          </div>
                        </div>
                        <span className="font-mono text-slate-500 shrink-0">{feed.id}</span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
