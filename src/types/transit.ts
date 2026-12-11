export type AppView = 'dashboard' | 'planner' | 'stops' | 'departures' | 'live';

// 1. GTFS Feed Catalog: https://maps.reclaim.city/gtfs/feeds.json
export interface GtfsFeed {
  id: string;
  name: string;
  state?: string;
  path?: string;
  download?: string;
  mirror?: string;
  map?: string | null;
  modes?: string[];
  agencies?: string[];
  routes?: number;
  stops?: number;
  trips?: number;
  shapes?: number;
  trips_with_shape?: number;
  files?: string[];
  service_start?: string;
  service_end?: string;
  source?: {
    name?: string;
    url?: string;
    licence?: string | null;
    detail?: string;
  } | null;
  note?: string | null;
  bytes?: number;
  realtime?: {
    vehicle_positions?: string;
    trip_updates?: string;
    status?: string;
    service_alerts?: string;
    service_alerts_status?: string;
  };
}

export interface GtfsCatalogResponse {
  generated: string;
  repository?: string;
  feeds: GtfsFeed[];
}

// 2. MTC Live Status: https://maps.reclaim.city/mapsv2/rt/status.json
export interface MtcLiveStatus {
  network: string;
  generated: number;
  generated_iso: string;
  generator?: string;
  proto?: string;
  ok: boolean;
  error: string | null;
  feed_written?: boolean;
  feed_time?: number;
  written?: number;
  vehicles: number;
  on_trip: number;
  on_new_trip?: number;
  on_route?: number;
  trip_updates: number;
  stop_time_updates?: number;
  input_buses?: number;
  input_time?: number;
  newest_fix?: number;
  input_age_s?: number;
  newest_fix_age_s?: number;
  static_feed_version?: string;
  counters?: Record<string, number>;
  last_ok?: number;
  consecutive_failures?: number;
  cycle_ms?: number;
}

// 3. Live Vehicle Positions: https://maps.reclaim.city/mapsv2/rt/vehicle_positions.json
export interface GtfsRtHeader {
  gtfsRealtimeVersion: string;
  incrementality: string;
  timestamp: string | number;
  feedVersion?: string;
}

export interface VehiclePositionEntity {
  id: string;
  vehicle: {
    trip?: {
      tripId?: string;
      startDate?: string;
      scheduleRelationship?: string;
      routeId?: string;
    };
    position?: {
      latitude: number;
      longitude: number;
      bearing?: number;
      speed?: number;
    };
    currentStopSequence?: number;
    currentStatus?: 'IN_TRANSIT_TO' | 'STOPPED_AT' | 'INCOMING_AT' | string;
    timestamp?: string | number;
    stopId?: string;
    vehicle?: {
      id?: string;
      label?: string;
      licensePlate?: string;
    };
  };
}

export interface VehiclePositionsResponse {
  header: GtfsRtHeader;
  entity: VehiclePositionEntity[];
}

// 4. Live Trip Updates: https://maps.reclaim.city/mapsv2/rt/trip_updates.json
export interface StopTimeUpdate {
  stopSequence?: number;
  arrival?: {
    delay?: number;
    time?: string | number;
  };
  departure?: {
    delay?: number;
    time?: string | number;
  };
  stopId?: string;
  scheduleRelationship?: string;
}

export interface TripUpdateEntity {
  id: string;
  tripUpdate: {
    trip?: {
      tripId?: string;
      startDate?: string;
      scheduleRelationship?: string;
      routeId?: string;
    };
    stopTimeUpdate?: StopTimeUpdate[];
    vehicle?: {
      id?: string;
      label?: string;
    };
    timestamp?: string | number;
  };
}

export interface TripUpdatesResponse {
  header: GtfsRtHeader;
  entity: TripUpdateEntity[];
}

// 5. Journey Planner: https://api.reclaim.city/transit/v1/plan
export interface WalkLeg {
  walk_min: number;
  walk_m?: number;
  role?: 'access' | 'egress' | 'transfer' | string;
}

export interface BusLeg {
  bus: string;
  towards?: string;
  board: string;
  board_stop_id?: string;
  board_at: string;
  alight: string;
  alight_stop_id?: string;
  arrive_at: string;
  stops?: number;
  every_min?: number | null;
  other_routes_same_stretch?: string[];
  map?: string;
}

export type JourneyLeg = WalkLeg | BusLeg;

export interface JourneyOption {
  label?: string;
  leave: string;
  arrive: string;
  total_min: number;
  walk_min: number;
  wait_min: number;
  ride_min: number;
  changes: number;
  legs: JourneyLeg[];
}

export interface JourneyEndpoint {
  name: string;
  lat?: number;
  lon?: number;
  also_matched?: string[];
}

export interface JourneyPlanResponse {
  system: string;
  map?: string;
  from: JourneyEndpoint;
  to: JourneyEndpoint;
  time?: {
    leave_after: string;
    timezone: string;
  };
  options: JourneyOption[];
  how?: string;
  source?: string;
}

// 6. Bus Stop Search: https://api.reclaim.city/transit/v1/stops
export interface StopPlace {
  name: string;
  kind: 'stop' | 'landmark' | string;
  lat: number;
  lon: number;
  stop_ids: string[];
  trips_a_day?: number;
  map?: string;
}

export interface StopsSearchResponse {
  system: string;
  map?: string;
  query: string;
  places: StopPlace[];
  next?: string;
}

// 7. Stop Departures: https://api.reclaim.city/transit/v1/departures
export interface LiveDepartureBus {
  at: string;
  route: string;
  towards?: string;
  route_id?: string;
  stop_id?: string;
  delay_min?: number;
  bus?: string;
  service?: string;
  ac?: boolean;
  electric?: boolean;
  trip?: string;
  in_min: number;
  map?: string;
}

export interface TimetableRouteSummary {
  route: string;
  towards?: string;
  departures: number;
  first: string;
  last: string;
  every_min?: number | null;
}

export interface TimetableDeparture {
  at: string;
  route: string;
  towards?: string;
  ride_to_last_stop_min?: number;
}

export interface DeparturesResponse {
  system: string;
  map?: string;
  stop: {
    name: string;
    stop_ids: string[];
    lat?: number;
    lon?: number;
    map?: string;
    also_matched?: string[];
  };
  time?: {
    from: string;
    to: string;
    timezone?: string;
    day_note?: string;
  };
  live?: {
    feed_age_s?: number;
    buses: LiveDepartureBus[];
  } | null;
  timetable?: {
    routes?: TimetableRouteSummary[];
    departures?: TimetableDeparture[];
  } | null;
  source?: string;
}

export interface ApiErrorPayload {
  error?: string;
  message?: string;
}
