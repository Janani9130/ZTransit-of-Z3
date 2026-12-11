# ZTransit – Chennai Public Transport Assistant

ZTransit is a web-based public transport assistant designed to help users explore Chennai MTC bus services using real-time transit data.

## Features

- Live MTC vehicle tracking on an interactive map.
- Bus stop search and location details.
- Live bus arrivals and departure information.
- Journey planning between bus stops.
- Live transit network status.
- Automatic data refresh.
- Stale GPS data validation.
- Error handling for temporarily unavailable live updates.

## Live Data Sources

ZTransit integrates with Reclaim Chennai transit APIs:

- GTFS Feed Information
- Live Network Status
- Vehicle Positions
- Trip Updates
- Journey Planning
- Stop Search
- Stop Departures

## Tech Stack

- React
- TypeScript
- Vite
- Leaflet
- OpenStreetMap
- GTFS / GTFS-Realtime APIs

## Run Locally

**Prerequisite:** Node.js

1. Clone this repository:

   ```bash
   git clone https://github.com/Janani9130/ZTransit-of-Z3.git
   ```

2. Open the project folder:

   ```bash
   cd ZTransit-of-Z3
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open the local URL shown in your terminal.

## Build for Production

```bash
npm run build
```

The production-ready files will be generated in the `dist` folder.

## API Documentation

Refer to [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for endpoint details and integration information.

## Important Notes

- Live vehicle positions may be filtered when GPS data is stale or invalid.
- Journey planning uses scheduled timetable information.
- Live arrival predictions depend on the availability of the transit API.
- API data availability and reuse are subject to the source provider's terms.

## Project

**ZTransit – Chennai Public Transport Assistant**

Developed as an internship project.
