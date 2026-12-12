import test from 'node:test';
import assert from 'node:assert/strict';
import { summariseAngel } from './angelone.js';

const now = new Date('2026-12-09T10:00:00+05:30');
const master = [
  ['2400000', 'CE', 'ce24000'],
  ['2400000', 'PE', 'pe24000'],
  ['2500000', 'CE', 'ce25000'],
  ['2500000', 'PE', 'pe25000'],
  ['2600000', 'CE', 'ce26000'],
  ['2600000', 'PE', 'pe26000'],
].map(([strike, optiontype, token]) => ({
  name: 'NIFTY',
  exch_seg: 'NFO',
  instrumenttype: 'OPTIDX',
  expiry: '17DEC2026',
  strike,
  optiontype,
  token,
}));

const quoteRows = [
  { symbolToken: 'ce24000', opnInterest: '100', ltp: 10 },
  { symbolToken: 'pe24000', opnInterest: '50', ltp: 8 },
  { symbolToken: 'ce25000', opnInterest: '200', ltp: 7 },
  { symbolToken: 'pe25000', opnInterest: '500', ltp: 6 },
  { symbolToken: 'ce26000', opnInterest: '600', ltp: 5 },
  { symbolToken: 'pe26000', opnInterest: '300', ltp: 4 },
];

test('summarises Angel One NIFTY option quotes into the UI shape', () => {
  const result = summariseAngel({ master, spot: 25025, quoteRows }, { win: 1, nearDays: 1, now });

  assert.equal(result.sourceLabel, 'Angel One SmartAPI');
  assert.equal(result.spot, 25025);
  assert.equal(result.atm, 25000);
  assert.equal(result.selectedExpiry, '17-Dec-2026');
  assert.equal(result.support, 25000);
  assert.equal(result.resistance, 26000);
  assert.equal(result.pcr, 1);
  assert.equal(result.oiChangeAvailable, false);
  assert.deepEqual(result.rows.map((row) => row.strike), [24000, 25000, 26000]);
  assert.equal(result.rows[1].ceOI, 200);
  assert.equal(result.rows[1].peLtp, 6);
  assert.equal(result.rows[1].ceChg, null);
});

test('rejects incomplete quote data instead of presenting it as valid OI', () => {
  assert.throws(
    () => summariseAngel({ master, spot: 25025, quoteRows: [] }, { win: 1, nearDays: 1, now }),
    /did not return the NIFTY 24000 CE quote/
  );
});
