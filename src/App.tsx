import {useCallback, useEffect, useRef, useState} from 'react';
import {BusStopsView} from './components/BusStopsView';
import {DashboardView} from './components/DashboardView';
import {DeparturesView} from './components/DeparturesView';
import {JourneyPlannerView} from './components/JourneyPlannerView';
import {LiveMapView} from './components/LiveMapView';
import {Navbar} from './components/Navbar';
import {StatusModal} from './components/StatusModal';
import {
  fetchGtfsFeeds,
  fetchMtcLiveStatus,
  TransitApiError,
} from './services/transitApi';
import type {AppView, GtfsFeed, MtcLiveStatus} from './types/transit';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [statusModalOpen, setStatusModalOpen] = useState(false);

  // Live Network Status & GTFS Catalog state
  const [liveStatus, setLiveStatus] = useState<MtcLiveStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [mtcFeed, setMtcFeed] = useState<GtfsFeed | null>(null);
  const [chennaiFeeds, setChennaiFeeds] = useState<GtfsFeed[]>([]);
  const [catalogGenerated, setCatalogGenerated] = useState<string | undefined>(undefined);

  // Cross-view navigation payloads
  const [plannerQuery, setPlannerQuery] = useState<{
    from: string;
    to: string;
    time?: string;
    requestId: number;
  } | null>(null);

  const [departuresTarget, setDeparturesTarget] = useState<{
    stopIdOrName: string;
    label?: string;
    requestId: number;
  } | null>(null);

  const [liveFocus, setLiveFocus] = useState<{
    busId?: string;
    routeId?: string;
    requestId: number;
  } | null>(null);

  const statusControllerRef = useRef<AbortController | null>(null);

  const loadNetworkOverview = useCallback(async () => {
    statusControllerRef.current?.abort();
    const controller = new AbortController();
    statusControllerRef.current = controller;

    setStatusLoading(true);
    setStatusError(null);

    const [statusResult, feedsResult] = await Promise.allSettled([
      fetchMtcLiveStatus(controller.signal),
      fetchGtfsFeeds(controller.signal),
    ]);

    if (controller.signal.aborted) return;

    if (statusResult.status === 'fulfilled') {
      setLiveStatus(statusResult.value);
      if (!statusResult.value.ok && statusResult.value.error) {
        setStatusError(statusResult.value.error);
      }
    } else {
      const reason = statusResult.reason;
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setStatusError(
          reason instanceof TransitApiError
            ? reason.message
            : 'Unable to retrieve MTC live status.'
        );
      }
    }

    if (feedsResult.status === 'fulfilled') {
      const feeds = feedsResult.value.feeds || [];
      setCatalogGenerated(feedsResult.value.generated);
      const foundMtc = feeds.find((f) => f.id === 'mtc') ?? null;
      setMtcFeed(foundMtc);
      setChennaiFeeds(
        feeds.filter(
          (f) =>
            f.id === 'mtc' ||
            (f.state || '').toLowerCase().includes('tamil nadu')
        )
      );
    }

    setStatusLoading(false);
  }, []);

  useEffect(() => {
    void loadNetworkOverview();
    return () => {
      statusControllerRef.current?.abort();
    };
  }, [loadNetworkOverview]);

  const handleSearchJourney = (from: string, to: string, time: string) => {
    setPlannerQuery({
      from,
      to,
      time,
      requestId: Date.now(),
    });
    setActiveView('planner');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleOpenDepartures = (stopIdOrName: string, label?: string) => {
    setDeparturesTarget({
      stopIdOrName,
      label,
      requestId: Date.now(),
    });
    setActiveView('departures');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleTrackBus = (busId: string, routeId?: string) => {
    setLiveFocus({
      busId,
      routeId,
      requestId: Date.now(),
    });
    setActiveView('live');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenStatus={() => setStatusModalOpen(true)}
        liveStatus={liveStatus}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {activeView === 'dashboard' && (
          <DashboardView
            liveStatus={liveStatus}
            statusLoading={statusLoading}
            statusError={statusError}
            mtcFeed={mtcFeed}
            onRefreshStatus={() => void loadNetworkOverview()}
            onOpenStatusModal={() => setStatusModalOpen(true)}
            onSearchJourney={handleSearchJourney}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'planner' && (
          <JourneyPlannerView
            initialQuery={plannerQuery}
            onOpenDepartures={handleOpenDepartures}
          />
        )}

        {activeView === 'stops' && (
          <BusStopsView onSelectStopForDepartures={handleOpenDepartures} />
        )}

        {activeView === 'departures' && (
          <DeparturesView
            initialStop={departuresTarget}
            onTrackBus={handleTrackBus}
          />
        )}

        {activeView === 'live' && (
          <LiveMapView
            initialFocus={liveFocus}
            onOpenDepartures={(stopId) => handleOpenDepartures(stopId)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <span className="font-semibold text-[#0B1F3A]">ZTransit</span> · Chennai Public
            Transport Assistant
          </div>
          <div>
            Live GTFS-RT & MTC schedule data via Reclaim Chennai · Map tiles &copy;
            OpenStreetMap contributors
          </div>
        </div>
      </footer>

      <StatusModal
        isOpen={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        status={liveStatus}
        statusLoading={statusLoading}
        statusError={statusError}
        mtcFeed={mtcFeed}
        chennaiFeeds={chennaiFeeds}
        catalogGenerated={catalogGenerated}
        onRefresh={() => void loadNetworkOverview()}
      />
    </div>
  );
}
