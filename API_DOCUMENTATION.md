# ZTransit – API Documentation

## 1. Project Information

**Project:** ZTransit – Chennai Public Transport Assistant  
**Primary Network:** Chennai MTC  
**API Provider:** Reclaim Chennai  
**Protocol:** HTTPS  
**Data Format:** JSON  
**HTTP Method:** GET

## 2. API Endpoints

### 2.1 GTFS Feed Catalog

- **Method:** GET
- **URL:** `https://maps.reclaim.city/gtfs/feeds.json`
- **Purpose:** Retrieves available public transport feed information.
- **Response:** Feed name, routes, stops, trips, source and feed download links.

### 2.2 MTC Live Status

- **Method:** GET
- **URL:** `https://maps.reclaim.city/mapsv2/rt/status.json`
- **Purpose:** Checks the live MTC data feed status.
- **Response fields observed:** `network`, `ok`, `vehicles`, `on_trip`, `trip_updates`, `input_age_s`.

### 2.3 Live Vehicle Positions

- **Method:** GET
- **URL:** `https://maps.reclaim.city/mapsv2/rt/vehicle_positions.json`
- **Purpose:** Retrieves live bus location information.
- **Response fields observed:** `tripId`, `routeId`, `latitude`, `longitude`, `bearing`, `stopId`, `vehicle.id`.

### 2.4 Live Trip Updates

- **Method:** GET
- **URL:** `https://maps.reclaim.city/mapsv2/rt/trip_updates.json`
- **Purpose:** Retrieves trip and stop-level update information.
- **Response fields observed:** `tripId`, `routeId`, `stopId`, `arrival.delay`, `arrival.time`.

### 2.5 Journey Planner

- **Method:** GET
- **URL:** `https://api.reclaim.city/transit/v1/plan`
- **Query Parameters:**
  - `system` – Transport network (`mtc`)
  - `from` – Starting location
  - `to` – Destination
  - `time` – Requested departure time

**Test URL:**

`https://api.reclaim.city/transit/v1/plan?system=mtc&from=Tambaram&to=T%20Nagar&time=15:00`

**Purpose:** Finds journey options between two locations.

### 2.6 Bus Stop Search

- **Method:** GET
- **URL:** `https://api.reclaim.city/transit/v1/stops`
- **Query Parameters:**
  - `system` – Transport network (`mtc`)
  - `q` – Stop or location search term

**Test URL:**

`https://api.reclaim.city/transit/v1/stops?system=mtc&q=Tambaram`

**Purpose:** Searches for bus stops and related locations.

### 2.7 Stop Departures

- **Method:** GET
- **URL:** `https://api.reclaim.city/transit/v1/departures`
- **Query Parameters:**
  - `system` – Transport network (`mtc`)
  - `stop` – Bus stop ID

**Test URL:**

`https://api.reclaim.city/transit/v1/departures?system=mtc&stop=S00495`

**Purpose:** Retrieves departure estimates, bus details, delays and timetable information.

## 3. API Testing Results

All seven endpoints were tested using Postman. Successful JSON responses were received during testing.

| Test | Result |
|---|---|
| Feed Catalog | Successful |
| Live Status | Successful |
| Vehicle Positions | Successful |
| Trip Updates | Successful |
| Journey Planner | Successful |
| Stop Search | Successful |
| Stop Departures | Successful |

## 4. Important Notes

- Live vehicle information depends on the availability of the real-time
