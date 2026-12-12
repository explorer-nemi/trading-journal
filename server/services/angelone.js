import { networkInterfaces } from 'node:os';

const API_BASE = 'https://apiconnect.angelone.in';
const MASTER_URL = 'https://margincalculator.angelone.in/OpenAPI_File/files/OpenAPIScripMaster.json';
const QUOTE_PATH = '/rest/secure/angelbroking/market/v1/quote';
const MASTER_CACHE_MS = 8 * 60 * 60_000;
const RESULT_CACHE_MS = 25_000;
const MAX_TOKENS = 50;
const REQUEST_GAP_MS = 1_050;

let masterCache;
let publicIpCache;
let lastQuoteAt = 0;
let quoteQueue = Promise.resolve();
const resultCache = new Map();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function istMidnight(now) {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return Date.parse(`${date}T00:00:00+05:30`);
}

function parseExpiry(value) {
  const normalized = String(value || '').trim().toUpperCase();
  const iso = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const parts = normalized.match(/^(\d{1,2})-?([A-Z]{3})-?(\d{4})$/);
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  if (iso) return Date.parse(`${iso[1]}-${iso[2]}-${iso[3]}T00:00:00+05:30`);
  if (!parts) return NaN;

  const month = months.indexOf(parts[2]);
  if (month < 0) return NaN;
  return Date.parse(`${parts[3]}-${String(month + 1).padStart(2, '0')}-${parts[1].padStart(2, '0')}T00:00:00+05:30`);
}

function expiryKey(value) {
  const normalized = String(value || '').trim().toUpperCase();
  const iso = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return `${iso[3]}${months[Number(iso[2]) - 1] || ''}${iso[1]}`;
  }
  const parts = normalized.match(/^(\d{1,2})-?([A-Z]{3})-?(\d{4})$/);
  return parts ? `${parts[1].padStart(2, '0')}${parts[2]}${parts[3]}` : '';
}

function displayExpiry(key) {
  const day = key.slice(0, 2);
  const month = key.slice(2, 5);
  const year = key.slice(5);
  return `${day}-${month[0]}${month.slice(1).toLowerCase()}-${year}`;
}

function getLocalNetworkIdentity() {
  for (const addresses of Object.values(networkInterfaces())) {
    const address = addresses?.find((item) =>
      (item.family === 'IPv4' || item.family === 4) &&
      !item.internal &&
      item.mac &&
      item.mac !== '00:00:00:00:00:00'
    );
    if (address) return { ip: address.address, mac: address.mac };
  }
  return {};
}

function requireCredentials() {
  if (!process.env.ANGELONE_API_KEY || !process.env.ANGELONE_ACCESS_TOKEN) {
    throw new Error('Angel One is selected but ANGELONE_API_KEY or ANGELONE_ACCESS_TOKEN is missing from server/.env');
  }
}

async function getPublicIp() {
  if (process.env.ANGELONE_PUBLIC_IP) return process.env.ANGELONE_PUBLIC_IP;
  if (publicIpCache) return publicIpCache;

  const response = await fetch('https://api.ipify.org?format=json', {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Could not determine public IP (HTTP ${response.status}); set ANGELONE_PUBLIC_IP`);
  const data = await response.json();
  if (!data.ip) throw new Error('Could not determine public IP; set ANGELONE_PUBLIC_IP');
  publicIpCache = data.ip;
  return publicIpCache;
}

function authHeaders({ localIp, publicIp, mac }) {
  requireCredentials();
  const apiKey = process.env.ANGELONE_API_KEY;
  const accessToken = process.env.ANGELONE_ACCESS_TOKEN;

  const network = getLocalNetworkIdentity();
  const clientLocalIp = process.env.ANGELONE_LOCAL_IP || localIp || network.ip;
  const clientMac = process.env.ANGELONE_MAC_ADDRESS || mac || network.mac;
  if (!clientLocalIp || !clientMac) {
    throw new Error('Could not determine this PC network identity; set ANGELONE_LOCAL_IP and ANGELONE_MAC_ADDRESS');
  }

  return {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-UserType': 'USER',
    'X-SourceID': 'WEB',
    'X-PrivateKey': apiKey,
    'X-ClientLocalIP': clientLocalIp,
    'X-ClientPublicIP': publicIp,
    'X-MACAddress': clientMac,
  };
}

async function getInstrumentMaster() {
  if (masterCache && Date.now() - masterCache.at < MASTER_CACHE_MS) return masterCache.data;

  const response = await fetch(MASTER_URL, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Angel One instrument list responded ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error('Unexpected Angel One instrument list response');
  masterCache = { data, at: Date.now() };
  return data;
}

function quote(payload, headers) {
  const task = quoteQueue.then(async () => {
    const wait = REQUEST_GAP_MS - (Date.now() - lastQuoteAt);
    if (wait > 0) await sleep(wait);
    const response = await fetch(API_BASE + QUOTE_PATH, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    lastQuoteAt = Date.now();

    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`Angel One market quote responded ${response.status}`);
    if (!data || data.status !== true) {
      throw new Error(`Angel One market quote failed: ${data?.errorcode || data?.message || 'unexpected response'}`);
    }
    return data.data;
  });
  quoteQueue = task.catch(() => {});
  return task;
}

function fetchedQuotes(data) {
  if (!Array.isArray(data?.fetched)) throw new Error('Unexpected Angel One quote response');
  return data.fetched;
}

function selectContracts(master, { expiry, nearDays = 1, now = new Date() } = {}) {
  if (!Array.isArray(master)) throw new Error('Unexpected Angel One instrument list response');
  const today = istMidnight(now);
  const contracts = master
    .filter((item) =>
      item.name?.toUpperCase() === 'NIFTY' &&
      item.exch_seg === 'NFO' &&
      item.instrumenttype === 'OPTIDX' &&
      (item.optiontype === 'CE' || item.optiontype === 'PE')
    )
    .map((item) => ({
      ...item,
      expiryKey: expiryKey(item.expiry),
      expiryMs: parseExpiry(item.expiry),
      strike: Number(item.strike) / 100,
    }))
    .filter((item) => item.expiryKey && item.expiryMs >= today && Number.isFinite(item.strike));

  const uniqueExpiries = [...new Map(
    contracts.map((item) => [item.expiryKey, item.expiryMs])
  )].sort((a, b) => a[1] - b[1]);
  if (!uniqueExpiries.length) throw new Error('Angel One has no active NIFTY option expiries');

  const suggested = (uniqueExpiries.find(([, ms]) => Math.round((ms - today) / 864e5) > nearDays) || uniqueExpiries[0])[0];
  const requested = expiryKey(expiry);
  const selected = uniqueExpiries.some(([key]) => key === requested) ? requested : suggested;
  return { today, contracts, uniqueExpiries, suggested, selected };
}

export function summariseAngel({ master, spot, quoteRows }, { expiry, win = 12, nearDays = 1, now = new Date() } = {}) {
  if (!Array.isArray(quoteRows) || !Number.isFinite(Number(spot))) {
    throw new Error('Incomplete Angel One option-chain data');
  }

  const { today, contracts, uniqueExpiries, suggested, selected } = selectContracts(master, { expiry, nearDays, now });
  const selectedContracts = contracts.filter((item) => item.expiryKey === selected);
  const strikes = [...new Set(selectedContracts.map((item) => item.strike))].sort((a, b) => a - b);
  if (!strikes.length) throw new Error('Angel One returned no NIFTY contracts for the selected expiry');

  const atmIndex = strikes.reduce((best, strike, index) =>
    Math.abs(strike - Number(spot)) < Math.abs(strikes[best] - Number(spot)) ? index : best, 0);
  const rowStart = Math.max(0, atmIndex - win);
  const rowEnd = Math.min(strikes.length, atmIndex + win + 1);
  const quoteStrikes = strikes.filter((strike, index) =>
    index >= rowStart && index < rowEnd || Math.abs(strike - Number(spot)) <= 1000
  );
  const selectedByStrike = new Map();
  for (const item of selectedContracts) {
    if (!quoteStrikes.includes(item.strike)) continue;
    const current = selectedByStrike.get(item.strike) || {};
    current[item.optiontype] = item;
    selectedByStrike.set(item.strike, current);
  }

  const quoteByToken = new Map(quoteRows.map((row) => [String(row.symbolToken || row.symboltoken), row]));
  const all = quoteStrikes.map((strike) => {
    const pair = selectedByStrike.get(strike) || {};
    const ce = pair.CE ? quoteByToken.get(String(pair.CE.token || pair.CE.symboltoken)) : null;
    const pe = pair.PE ? quoteByToken.get(String(pair.PE.token || pair.PE.symboltoken)) : null;
    if (pair.CE && !ce) throw new Error(`Angel One did not return the NIFTY ${strike} CE quote`);
    if (pair.PE && !pe) throw new Error(`Angel One did not return the NIFTY ${strike} PE quote`);
    const ceOI = ce ? Number(ce.opnInterest ?? ce.openInterest) : 0;
    const peOI = pe ? Number(pe.opnInterest ?? pe.openInterest) : 0;
    if (!Number.isFinite(ceOI) || !Number.isFinite(peOI)) {
      throw new Error(`Angel One returned invalid open interest for NIFTY ${strike}`);
    }
    return {
      strike,
      ceOI,
      ceChg: null,
      ceLtp: Number.isFinite(Number(ce?.ltp)) ? Number(ce.ltp) : null,
      ceIv: null,
      peOI,
      peChg: null,
      peLtp: Number.isFinite(Number(pe?.ltp)) ? Number(pe.ltp) : null,
      peIv: null,
    };
  });
  if (!all.length) throw new Error('Angel One returned no NIFTY quotes around spot');

  const near = all.filter((row) => Math.abs(row.strike - Number(spot)) <= 1000);
  const pool = near.length ? near : all;
  const totalCE = pool.reduce((sum, row) => sum + row.ceOI, 0);
  const totalPE = pool.reduce((sum, row) => sum + row.peOI, 0);
  const resistance = pool.reduce((best, row) => row.ceOI > best.ceOI ? row : best).strike;
  const support = pool.reduce((best, row) => row.peOI > best.peOI ? row : best).strike;
  const expiryRows = uniqueExpiries.map(([key, ms]) => ({
    date: displayExpiry(key),
    dte: Math.round((ms - today) / 864e5),
  }));
  const nearest = expiryRows[0];
  const selectedDate = displayExpiry(selected);
  const displayRows = all.filter((row) => {
    const index = strikes.indexOf(row.strike);
    return index >= rowStart && index < rowEnd;
  });

  return {
    symbol: 'NIFTY',
    sourceLabel: 'Angel One SmartAPI',
    spot: Number(spot),
    asOf: now.toISOString(),
    expiries: expiryRows,
    selectedExpiry: selectedDate,
    suggestedExpiry: displayExpiry(suggested),
    nearestExpiry: nearest?.date,
    expiryNear: nearest ? nearest.dte <= nearDays : false,
    totalCE,
    totalPE,
    pcr: totalCE ? +(totalPE / totalCE).toFixed(2) : null,
    pcrLabel: 'PCR (near ATM)',
    oiChangeAvailable: false,
    atm: strikes[atmIndex],
    support,
    resistance,
    rows: displayRows,
  };
}

export async function getNiftyOI(opts = {}) {
  const key = `${opts.expiry || ''}:${opts.win || 12}:${opts.nearDays ?? 1}`;
  const cached = resultCache.get(key);
  if (cached && Date.now() - cached.at < RESULT_CACHE_MS) {
    return { ...cached.data, fetchedAt: new Date(cached.at).toISOString(), stale: false, error: null };
  }

  try {
    requireCredentials();
    const master = await getInstrumentMaster();
    const network = getLocalNetworkIdentity();
    const publicIp = await getPublicIp();
    const headers = authHeaders({ localIp: network.ip, publicIp, mac: network.mac });
    const index = master.find((item) =>
      item.name?.toUpperCase() === 'NIFTY' &&
      item.exch_seg === 'NSE' &&
      item.instrumenttype === 'AMXIDX'
    );
    if (!index?.token) throw new Error('Angel One instrument list has no NIFTY index token');
    const spotData = await quote({ mode: 'LTP', exchangeTokens: { NSE: [String(index.token)] } }, headers);
    const spotRow = fetchedQuotes(spotData).find((row) => String(row.symbolToken || row.symboltoken) === String(index.token));
    if (!spotRow || !Number.isFinite(Number(spotRow.ltp))) throw new Error('Angel One did not return the NIFTY spot quote');

    const { selected, contracts } = selectContracts(master, opts);
    const selectedContracts = contracts.filter((item) => item.expiryKey === selected);
    if (!selectedContracts.length) throw new Error('Angel One returned no NIFTY contracts for the selected expiry');
    const strikes = [...new Set(selectedContracts.map((item) => item.strike))].sort((a, b) => a - b);
    const atmIndex = strikes.reduce((best, strike, index) =>
      Math.abs(strike - Number(spotRow.ltp)) < Math.abs(strikes[best] - Number(spotRow.ltp)) ? index : best, 0);
    const win = Math.max(0, Number(opts.win ?? 12));
    const rowStart = Math.max(0, atmIndex - win);
    const rowEnd = Math.min(strikes.length, atmIndex + win + 1);
    const strikeSet = new Set(strikes.filter((strike, index) =>
      index >= rowStart && index < rowEnd || Math.abs(strike - Number(spotRow.ltp)) <= 1000
    ));
    const tokenByStrike = new Map();
    for (const contract of selectedContracts) {
      const strike = contract.strike;
      if (!strikeSet.has(strike)) continue;
      const pair = tokenByStrike.get(strike) || {};
      pair[contract.optiontype] = contract.token || contract.symboltoken;
      tokenByStrike.set(strike, pair);
    }
    const tokens = [...tokenByStrike.values()].flatMap((pair) => [pair.CE, pair.PE]).filter(Boolean).map(String);
    if (!tokens.length) throw new Error('Angel One has no NIFTY option tokens for the selected expiry');

    const quoteRows = [];
    for (let i = 0; i < tokens.length; i += MAX_TOKENS) {
      const data = await quote({
        mode: 'FULL',
        exchangeTokens: { NFO: tokens.slice(i, i + MAX_TOKENS) },
      }, headers);
      quoteRows.push(...fetchedQuotes(data));
    }

    const data = summariseAngel({ master, spot: Number(spotRow.ltp), quoteRows }, opts);
    const at = Date.now();
    resultCache.set(key, { data, at });
    return { ...data, fetchedAt: new Date(at).toISOString(), stale: false, error: null };
  } catch (error) {
    if (cached) {
      return {
        ...cached.data,
        fetchedAt: new Date(cached.at).toISOString(),
        stale: true,
        error: error.message,
      };
    }
    throw error;
  }
}
