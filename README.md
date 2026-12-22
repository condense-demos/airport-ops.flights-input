# airport-ops.flights-input

Publishes live aircraft around Indian airports from the public [adsb.lol](https://adsb.lol) feed (no account or API key). Data is made available by adsb.lol under the ODbL.

## Topics

| Topic | Content |
|---|---|
| `airport.flights.positions` | One event per aircraft per poll |
| `airport.flights.summary` | One traffic count per airport per poll |

Topics are created by the app at startup if they are missing.

## Deploy

Set `KAFKA_BROKERS`, `KAFKA_USERNAME` and `KAFKA_PASSWORD` (paste `condense.env.json` to create them). The connection uses SASL SCRAM-SHA-512 without TLS; all other settings are in `src/index.js`.

## Run locally

```bash
npm install
npm test
# fill in .env (see .env.example), then:
node --env-file=.env src/index.js
```

## Sample event

```json
{ "eventType": "AIRPORT_TRAFFIC", "airport": "DEL", "totalAircraft": 42, "arriving": 9, "departing": 7,
  "onGround": 18, "observedAt": "…", "source": "adsb.lol" }
```

`phase` is estimated from altitude and climb rate. The feed carries no schedules or delay information.

Coverage comes from volunteer receivers, so counts can be low or vary between polls.

## Fallback data

If the live feed fails or returns fewer than 5 aircraft for an airport, the connector publishes stand-in traffic for that airport, marked `source: "fallback"` and `simulated: true`.
