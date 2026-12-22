// Input connector: live aircraft positions (adsb.lol) around each airport.
import { env, envNum, log, createPublisher, startHealth, onShutdown, sleep } from './common.js';
import { AIRPORTS, toPosition, summarise, fallbackTraffic } from './flights.js';

const TOPIC_POSITIONS = env('TOPIC_POSITIONS', 'airport.flights.positions');
const TOPIC_SUMMARY = env('TOPIC_SUMMARY', 'airport.flights.summary');
const POLL_SEC = envNum('POLL_SEC', 30);
const RADIUS_NM = envNum('RADIUS_NM', 30);
const API = env('FLIGHTS_API_URL', 'https://api.adsb.lol/v2');
const SOURCE = new URL(API).hostname.replace(/^(api|opendata)\./, '');
const MIN_AIRCRAFT = envNum('MIN_AIRCRAFT', 5);
const codes = env('AIRPORTS', 'DEL,BOM,HYD,BLR').split(',').map((s) => s.trim().toUpperCase()).filter((c) => AIRPORTS[c]);
if (!codes.length) throw new Error(`AIRPORTS must contain at least one of ${Object.keys(AIRPORTS).join(', ')}`);

const out = await createPublisher('airport-flights-input', [TOPIC_POSITIONS, TOPIC_SUMMARY]);
let produced = 0, lastError = null, lastPollAt = null, busy = false;

async function liveTraffic(code, observedAt) {
  const { lat, lon } = AIRPORTS[code];
  const res = await fetch(`${API}/lat/${lat}/lon/${lon}/dist/${RADIUS_NM}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`flight API returned HTTP ${res.status}`);
  const body = await res.json();
  return (body.ac || body.aircraft || []).map((a) => toPosition(a, code, observedAt, SOURCE)).filter(Boolean);
}

async function pollAirport(code) {
  const observedAt = new Date().toISOString();
  let positions = [];
  let apiError = null;
  try {
    positions = await liveTraffic(code, observedAt);
  } catch (e) {
    apiError = String(e);
    log('warn', 'live flight feed unavailable', { airport: code, err: apiError });
  }
  let source = SOURCE;
  if (positions.length < MIN_AIRCRAFT) {
    log('warn', 'using fallback flight data', { airport: code, liveAircraft: positions.length, minimum: MIN_AIRCRAFT });
    positions = fallbackTraffic(code, observedAt);
    source = 'fallback';
  }
  const summary = summarise(code, positions, observedAt, source);
  await out.publish(TOPIC_POSITIONS, positions, (e) => e.icao24);
  await out.publish(TOPIC_SUMMARY, [summary], (e) => e.airport);
  produced += positions.length + 1;
  log('info', 'AIRPORT TRAFFIC', summary);
  return apiError;
}

async function poll() {
  if (busy) return;
  busy = true;
  let error = null;
  for (const code of codes) {
    try { error = (await pollAirport(code)) || error; } catch (e) { error = String(e); log('error', 'poll failed', { airport: code, err: error }); }
    await sleep(1000); // be gentle with the public API
  }
  lastError = error;
  lastPollAt = new Date().toISOString();
  busy = false;
}

startHealth(() => ({ airports: codes, produced, lastPollAt, lastError }));
log('info', 'flights input started', { airports: codes, POLL_SEC, RADIUS_NM });
await poll();
const timer = setInterval(poll, POLL_SEC * 1000);
onShutdown(async () => { clearInterval(timer); await out.close(); });
