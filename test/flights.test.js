import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPosition, summarise, fallbackTraffic } from '../src/flights.js';

const at = '2026-01-01T00:00:00.000Z';
const ac = (extra) => ({ hex: 'abc', lat: 28.5, lon: 77.1, ...extra });

test('classifies phases and counts them', () => {
  const list = [
    ac({ alt_baro: 'ground' }),
    ac({ alt_baro: 3000, baro_rate: -800 }),
    ac({ alt_baro: 5000, baro_rate: 1500 }),
    ac({ alt_baro: 36000, baro_rate: 0 }),
  ].map((a) => toPosition(a, 'DEL', at));
  assert.deepEqual(list.map((p) => p.phase), ['ON_GROUND', 'ARRIVING', 'DEPARTING', 'IN_AREA']);
  const s = summarise('DEL', list, at);
  assert.equal(s.totalAircraft, 4);
  assert.equal(s.arriving, 1);
});

test('drops aircraft without a position', () => {
  assert.equal(toPosition({ hex: 'abc' }, 'DEL', at), null);
});

test('fallback traffic always has data and is flagged', () => {
  const list = fallbackTraffic('DEL', at);
  assert.ok(list.length >= 14);
  assert.ok(list.every((e) => e.simulated));
  assert.equal(summarise('DEL', list, at, 'fallback').simulated, true);
});
