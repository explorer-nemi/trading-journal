import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSbiOrderBookText } from './sbiTradeBook.js';

test('parses SBI Trade Book rows and pairs executions in time order', () => {
  const text = `
30/12/2026
13:06:59
NSE NIFTY OPTIDX SELL 65 38.35 Market 0 INTRADAY 26123000302337 3653931 NL 0 0 0 0
30/12/2026
12:54:28
NSE NIFTY OPTIDX BUY 65 32.85 Market 0 INTRADAY 26123000292469 3510314 NL 0 0 0 0`;

  const result = parseSbiOrderBookText(text);
  assert.equal(result.orderCount, 2);
  assert.equal(result.unmatchedOrders, 0);
  assert.equal(result.trades.length, 1);
  assert.deepEqual(
    {
      date: result.trades[0].date,
      session: result.trades[0].session,
      direction: result.trades[0].direction,
      qty: result.trades[0].qty,
      entryPrice: result.trades[0].entryPrice,
      exitPrice: result.trades[0].exitPrice,
      symbol: result.trades[0].symbol,
      optionType: result.trades[0].optionType,
      strike: result.trades[0].strike,
    },
    {
      date: '2026-12-30',
      session: 'afternoon',
      direction: 'long',
      qty: 65,
      entryPrice: 32.85,
      exitPrice: 38.35,
      symbol: 'NIFTY',
      optionType: '',
      strike: null,
    },
  );
  assert.match(result.trades[0].analysis, /26123000292469:3510314 \/ 26123000302337:3653931/);
  assert.match(result.trades[0].analysis, /does not include option type, strike, or expiry/);
});

test('matches partial quantities and reports unmatched executions', () => {
  const text = `
30/12/2026 09:45:22 NSE NIFTY OPTIDX BUY 40 39.85 Market 0 INTRADAY 26123000080407 911655 NL
30/12/2026 09:48:31 NSE NIFTY OPTIDX SELL 25 36.60 Market 0 INTRADAY 26123000085012 999770 NL`;

  const result = parseSbiOrderBookText(text);
  assert.equal(result.trades.length, 1);
  assert.equal(result.trades[0].qty, 25);
  assert.equal(result.unmatchedOrders, 1);
});

test('parses all 20 executions in the supplied SBI Trade Book example', () => {
  const rows = [
    ['13:06:59', 'SELL', '38.35', '26123000302337', '3653931'],
    ['12:54:28', 'BUY', '32.85', '26123000292469', '3510314'],
    ['12:42:26', 'SELL', '33.25', '26123000282188', '2726148'],
    ['12:24:46', 'BUY', '37.05', '26123000265898', '2547751'],
    ['12:10:33', 'SELL', '42.85', '26123000251509', '2790003'],
    ['11:57:26', 'BUY', '37.65', '26123000240276', '2625593'],
    ['11:53:52', 'SELL', '44.9', '26123000237078', '2205277'],
    ['11:51:04', 'BUY', '41.6', '26123000234465', '2181149'],
    ['11:48:08', 'SELL', '34', '26123000226538', '2143043'],
    ['11:19:01', 'BUY', '29.6', '26123000204770', '1901450'],
    ['11:17:36', 'SELL', '40.25', '26123000202995', '2077944'],
    ['11:14:38', 'BUY', '37.2', '26123000199318', '1983578'],
    ['11:13:30', 'SELL', '32.6', '26123000197927', '1801212'],
    ['10:58:47', 'BUY', '42.5', '26123000181671', '1502533'],
    ['10:56:42', 'SELL', '23.95', '26123000179090', '1886464'],
    ['10:26:08', 'BUY', '35.3', '26123000143086', '1453225'],
    ['09:59:21', 'SELL', '32.95', '26123000099777', '1243650'],
    ['09:51:07', 'BUY', '35.95', '26123000088933', '1073680'],
    ['09:48:31', 'SELL', '36.6', '26123000085012', '999770'],
    ['09:45:22', 'BUY', '39.85', '26123000080407', '911655'],
  ];
  const text = rows.map(([time, side, price, order, trade]) =>
    `30/12/2026 ${time} NSE NIFTY OPTIDX ${side} 65 ${price} Market 0 INTRADAY ${order} ${trade} NL`,
  ).join('\n');

  const result = parseSbiOrderBookText(text);
  assert.equal(result.orderCount, 20);
  assert.equal(result.trades.length, 10);
  assert.equal(result.unmatchedOrders, 0);
});

test('still parses the existing SBI Order Book layout', () => {
  const text = '30/12/2026 09:45:22 NSE NIFTY Market OPTIDX BUY INTRADAY 65 0 39.85 MKT 0 Day Executed 26123000080407 ' +
    '30/12/2026 09:48:31 NSE NIFTY Market OPTIDX SELL INTRADAY 65 0 36.60 MKT 0 Day Executed 26123000085012';
  const result = parseSbiOrderBookText(text);
  assert.equal(result.trades.length, 1);
  assert.equal(result.trades[0].entryPrice, 39.85);
  assert.equal(result.trades[0].exitPrice, 36.6);
});
