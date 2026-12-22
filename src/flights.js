export const AIRPORTS = {
  DEL: { lat: 28.5562, lon: 77.1 },
  BOM: { lat: 19.0896, lon: 72.8656 },
  HYD: { lat: 17.2403, lon: 78.4294 },
  BLR: { lat: 13.1986, lon: 77.7066 },
  GOX: { lat: 15.7443, lon: 73.8606 },
};

const num = (v) => (Number.isFinite(v) ? v : null);

/** Rough flight phase relative to the airport, from altitude and climb rate. */
export function phaseOf(onGround, altitudeFt, verticalRateFpm) {
  if (onGround) return 'ON_GROUND';
  if (altitudeFt !== null && altitudeFt < 12000) {
    if (verticalRateFpm !== null && verticalRateFpm <= -300) return 'ARRIVING';
    if (verticalRateFpm !== null && verticalRateFpm >= 300) return 'DEPARTING';
  }
  return 'IN_AREA';
}

export function toPosition(a, airport, observedAt, source = 'adsb.lol') {
  if (!a.hex || a.lat === undefined || a.lon === undefined) return null;
  const onGround = a.alt_baro === 'ground';
  const altitudeFt = onGround ? 0 : num(a.alt_baro);
  const verticalRateFpm = num(a.baro_rate ?? a.geom_rate);
  return {
    eventType: 'AIRCRAFT_POSITION',
    airport,
    icao24: a.hex,
    callsign: a.flight?.trim() || null,
    registration: a.r || null,
    aircraftType: a.t || null,
    phase: phaseOf(onGround, altitudeFt, verticalRateFpm),
    altitudeFt,
    groundSpeedKt: num(a.gs),
    verticalRateFpm,
    distanceKm: Number.isFinite(a.dst) ? Math.round(a.dst * 1.852 * 10) / 10 : null,
    lat: a.lat,
    lon: a.lon,
    observedAt,
    source,
    simulated: false,
  };
}

export function summarise(airport, positions, observedAt, source = 'adsb.lol') {
  const count = (p) => positions.filter((e) => e.phase === p).length;
  return {
    eventType: 'AIRPORT_TRAFFIC',
    airport,
    totalAircraft: positions.length,
    arriving: count('ARRIVING'),
    departing: count('DEPARTING'),
    onGround: count('ON_GROUND'),
    observedAt,
    source,
    simulated: positions.some((e) => e.simulated),
  };
}

const CARRIERS = ['IGO', 'AIC', 'AKJ', 'SEJ', 'AXB'];
const TYPES = ['A20N', 'A21N', 'B38M', 'A320', 'B789', 'AT76'];

/** Stand-in traffic for when the live feed is down or too thin. Always flagged simulated. */
export function fallbackTraffic(airport, observedAt, random = Math.random) {
  const int = (min, max) => min + Math.floor(random() * (max - min + 1));
  const { lat, lon } = AIRPORTS[airport];
  const count = int(14, 30);
  return Array.from({ length: count }, (_, i) => {
    const roll = random();
    const phase = roll < 0.35 ? 'ARRIVING' : roll < 0.6 ? 'DEPARTING' : roll < 0.85 ? 'ON_GROUND' : 'IN_AREA';
    const onGround = phase === 'ON_GROUND';
    const distanceKm = onGround ? int(0, 3) : int(5, 55);
    const carrier = CARRIERS[i % CARRIERS.length];
    return {
      eventType: 'AIRCRAFT_POSITION',
      airport,
      icao24: `sim-${airport}-${i}`,
      callsign: `${carrier}${200 + i * 37}`,
      registration: null,
      aircraftType: TYPES[i % TYPES.length],
      phase,
      altitudeFt: onGround ? 0 : phase === 'IN_AREA' ? int(20000, 36000) : int(1500, 11000),
      groundSpeedKt: onGround ? int(0, 20) : int(150, 450),
      verticalRateFpm: phase === 'ARRIVING' ? -int(500, 1800) : phase === 'DEPARTING' ? int(800, 2500) : 0,
      distanceKm,
      lat: Math.round((lat + (random() - 0.5) * distanceKm * 0.012) * 1e5) / 1e5,
      lon: Math.round((lon + (random() - 0.5) * distanceKm * 0.012) * 1e5) / 1e5,
      observedAt,
      source: 'fallback',
      simulated: true,
    };
  });
}
