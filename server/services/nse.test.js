import test from 'node:test';
import assert from 'node:assert/strict';
import { blackScholesGreeks, summarise } from './nse.js';

const now = new Date('2026-12-12T10:00:00+05:30');

test('Black-Scholes call and put Greeks are finite for valid NIFTY inputs', () => {
  const call = blackScholesGreeks({ spot: 26000, strike: 26000, iv: 12, expiry: '31-Dec-2026', now, type: 'CE' });
  const put = blackScholesGreeks({ spot: 26000, strike: 26000, iv: 12, expiry: '31-Dec-2026', now, type: 'PE' });
  assert.ok(call && put);
  assert.ok(call.delta > 0 && call.delta < 1);
  assert.ok(put.delta < 0 && put.delta > -1);
  assert.ok(call.gamma > 0 && put.gamma > 0);
  assert.ok(call.vega > 0 && put.vega > 0);
  assert.ok(Number.isFinite(call.theta) && Number.isFinite(put.theta));
});

test('Greeks are null when IV is missing or expiry has passed', () => {
  assert.equal(blackScholesGreeks({ spot: 26000, strike: 26000, iv: null, expiry: '31-Dec-2026', now, type: 'CE' }), null);
  assert.equal(blackScholesGreeks({ spot: 26000, strike: 26000, iv: 12, expiry: '10-Dec-2026', now, type: 'CE' }), null);
});

test('NSE summary stays NIFTY-only and exposes OI change and Greek fields', () => {
  const raw = { records: {
    underlyingValue: 26000,
    timestamp: '12-Dec-2026 10:00:00',
    expiryDates: ['31-Dec-2026'],
    data: [
      { strikePrice: 26000, expiryDate: '31-Dec-2026',
        CE: { openInterest: 100, changeinOpenInterest: 10, lastPrice: 120, impliedVolatility: 12 },
        PE: { openInterest: 110, changeinOpenInterest: -5, lastPrice: 115, impliedVolatility: 13 } },
    ],
  } };
  const result = summarise(raw, { now, nearDays: 0 });
  assert.equal(result.symbol, 'NIFTY');
  assert.equal(result.sourceLabel, 'NSE India');
  assert.equal(result.rows[0].ceChg, 10);
  assert.equal(result.rows[0].peChg, -5);
  assert.ok(result.rows[0].ceGreeks);
  assert.ok(result.rows[0].peGreeks);
});
