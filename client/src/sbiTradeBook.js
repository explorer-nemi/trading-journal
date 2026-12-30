const ORDER_BOOK_RE = /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})\s+(NSE|BSE)\s+([A-Z][A-Z0-9&.-]*)\s+(Market|Limit)\s+(OPTIDX|EQ|FUTSTK|FUTIDX|OPTSTK)\s+(BUY|SELL)\s+(INTRADAY|CARRYFORWARD)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(MKT|\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(Day|IOC|GTC)\s+(Executed|Cancelled|Rejected)\s+(\d{10,})/g;
const TRADE_BOOK_RE = /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})\s+(NSE|BSE)\s+([A-Z][A-Z0-9&.-]*)\s+(OPTIDX|EQ|FUTSTK|FUTIDX|OPTSTK)\s+(BUY|SELL)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(Market|Limit)\s+(?:\d+\s+)?(INTRADAY|CARRYFORWARD)\s+(\d{8,})\s+(\d{4,})/g;

function parseDateTime(day, month, year, hour, minute, second) {
  return {
    date: `${year}-${month}-${day}`,
    time: `${hour}:${minute}:${second}`,
  };
}

function parseOrderBookOrders(text) {
  const orders = [];
  const matcher = new RegExp(ORDER_BOOK_RE.source, 'g');
  let match;
  while ((match = matcher.exec(text)) !== null) {
    const [, day, month, year, hour, minute, second, exch, symbol, , instrType, side, product,
      qty, , ltp, price, , , status, orderNumber] = match;
    if (status !== 'Executed') continue;
    const { date, time } = parseDateTime(day, month, year, hour, minute, second);
    const fillPrice = price === 'MKT' ? Number(ltp) : Number(price);
    if (!Number.isFinite(fillPrice)) continue;
    orders.push({
      date, time, exch, symbol, instrType, side, product,
      qty: Number(qty), fillPrice, orderNumber, exchangeTradeId: '',
    });
  }
  return orders;
}

function parseTradeBookOrders(text) {
  const orders = [];
  const matcher = new RegExp(TRADE_BOOK_RE.source, 'g');
  let match;
  while ((match = matcher.exec(text)) !== null) {
    const [, day, month, year, hour, minute, second, exch, symbol, instrType, side,
      qty, fillPrice, , product, orderNumber, exchangeTradeId] = match;
    const { date, time } = parseDateTime(day, month, year, hour, minute, second);
    orders.push({
      date, time, exch, symbol, instrType, side, product,
      qty: Number(qty), fillPrice: Number(fillPrice), orderNumber, exchangeTradeId,
    });
  }
  return orders;
}

function orderReference(order) {
  return order.exchangeTradeId
    ? `${order.orderNumber}:${order.exchangeTradeId}`
    : order.orderNumber;
}

function makeTrade(entry, exit, qty) {
  const entryHour = Number(entry.time.slice(0, 2));
  const index = entry.symbol === 'NIFTY' || entry.symbol === 'SENSEX';
  const missingContractDetails = entry.instrType === 'OPTIDX'
    ? ' The report does not include option type, strike, or expiry.'
    : '';
  return {
    date: entry.date,
    session: entryHour >= 12 ? 'afternoon' : 'day',
    segment: entry.instrType === 'EQ' ? 'equity' : 'fno',
    underlying: index ? entry.symbol : '',
    optionType: '',
    strike: null,
    expiry: '',
    symbol: entry.symbol,
    direction: entry.side === 'BUY' ? 'long' : 'short',
    qty,
    entryPrice: entry.fillPrice,
    exitPrice: exit.fillPrice,
    stopLoss: null,
    target: null,
    fees: 0,
    strategy: 'SBI Order Book Import',
    outcome: '',
    analysis: `Imported from SBI PDF (orders ${orderReference(entry)} / ${orderReference(exit)}).${missingContractDetails}`,
  };
}

function pairOrders(orders) {
  orders.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const open = new Map();
  const trades = [];
  for (const order of orders) {
    const key = `${order.exch}:${order.symbol}:${order.instrType}:${order.product}`;
    const opposite = order.side === 'BUY' ? 'SELL' : 'BUY';
    const pending = open.get(`${key}:${opposite}`) || [];
    let remaining = order.qty;

    while (pending.length && remaining > 0) {
      const lot = pending[0];
      const qty = Math.min(remaining, lot.qty);
      trades.push(lot.order.time < order.time
        ? makeTrade(lot.order, order, qty)
        : makeTrade(order, lot.order, qty));
      remaining -= qty;
      lot.qty -= qty;
      if (lot.qty === 0) pending.shift();
    }

    if (remaining > 0) {
      const list = open.get(`${key}:${order.side}`) || [];
      list.push({ order, qty: remaining });
      open.set(`${key}:${order.side}`, list);
    }
  }

  const unmatchedOrders = [...open.values()].reduce((count, lots) => count + lots.length, 0);
  return { trades, unmatchedOrders };
}

export function parseSbiOrderBookText(text) {
  const orders = parseOrderBookOrders(text);
  const parsedOrders = orders.length ? orders : parseTradeBookOrders(text);
  if (!parsedOrders.length) {
    throw new Error('No executed SBI trades found. Select an SBI Order Book or Trade Book PDF.');
  }

  const result = pairOrders(parsedOrders);
  if (!result.trades.length) {
    throw new Error('No completed BUY/SELL pairs found in this SBI PDF.');
  }
  return { ...result, orderCount: parsedOrders.length };
}
