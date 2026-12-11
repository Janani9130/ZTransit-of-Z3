# ZTransit – Chennai Public Transport Assistant

## Project Overview
ZTransit is a public transport assistant designed to help users access Chennai MTC bus information, search bus stops, plan journeys, check bus departures, and view live vehicle locations.

## API Integration
**Primary API Provider:** Reclaim Chennai

**Data Source:** Chennai MTC GTFS and GTFS-Realtime feeds.

## Integrated APIs

| API | Method | Purpose |
|---|---|---|
| GTFS Feed Catalog | GET | Fetch available transport feeds |
| MTC Live Status | GET | Check live data status |
| Vehicle Positions | GET | Retrieve live bus locations |
| Trip Updates | GET | Retrieve trip and delay information |
| Journey Planner | GET | Find routes between locations |
| Stop Search | GET | Search Chennai bus stops |
| Stop Departures | GET | Retrieve bus departure information |

## Technologies
- REST APIs
- JSON
- Postman
- GitHub
- GTFS / GTFS-Realtime

## API Testing
All seven API endpoints were tested using Postman. Successful responses included route information, stop details, journey options, vehicle positions, and departure information.

## Postman Collection
The Postman collection is available in this repository:

`ZTransit.postman_collection.json`

## Future Enhancements
- User-friendly web/mobile interface
- Interactive bus tracking map
- Favourite bus stops
- Improved journey planning
- Real-time arrival notifications

## Project Status
API exploration and initial integration testing completed.
