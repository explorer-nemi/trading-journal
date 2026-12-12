import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useOi } from '../oi';
import { useApp } from '../store';
import { Icon, Stat } from '../ui';
import { marketOpen } from '../rules';

const lakh = (n) => (n == null ? '–' : n >= 1e5 ? (n / 1e5).toFixed(2) + 'L' : n.toLocaleString('en-IN'));
const inr = (n) => n?.toLocaleString('en-IN', { maximumFractionDigits: 2 });

// Compact strip for the dashboard
export function OiStrip() {
  const { limits } = useApp();
  const { data, error, loading } = useOi(undefined, limits.expiryNearDays);
  return (
    <Link to="/oi" className="panel oi-strip">
      <div className="strip-title"><Icon n="pulse" /> Nifty 50 live OI {data?.stale && <em className="warn-t">stale</em>}</div>
      {data ? (
        <div className="strip-grid">
          <Stat label="Spot" value={inr(data.spot)} />
          <Stat label={data.pcrLabel || 'PCR'} value={data.pcr ?? '–'} />
          <Stat label="Support" value={data.support} sub="most put OI" cls="gain" />
          <Stat label="Resistance" value={data.resistance} sub="most call OI" cls="loss" />
        </div>
      ) : (
        <p className="mute">{loading ? 'Loading live data…' : error || 'Feed unavailable'}</p>
      )}
    </Link>
  );
}

export default function OiPage() {
  const { limits } = useApp();
  const [expiry, setExpiry] = useState();
  const { data, error, loading, reload } = useOi(expiry, limits.expiryNearDays);
  const open = marketOpen();
  const maxOI = data ? Math.max(...data.rows.flatMap((r) => [r.ceOI, r.peOI]), 1) : 1;
  const sel = data?.expiries.find((e) => e.date === data.selectedExpiry);

  return (
    <>
      <header className="head">
        <div>
          <h1>Nifty 50 open interest</h1>
          <p className="mute">{open ? 'Market open: refreshes every 30 seconds' : 'Market closed: showing the last session'}{data?.asOf && ` · ${data.sourceLabel || 'NSE'} time ${data.asOf}`}</p>
        </div>
        <button className="btn" onClick={reload}><Icon n="refresh" size={16} /> Refresh</button>
      </header>

      {error && (
        <div className="banner stop">
          <strong>{data ? 'Showing older data.' : 'Live OI feed unavailable.'}</strong> {error}
          {!data && <span> Check the selected data source and its network or API configuration.</span>}
        </div>
      )}
      {data?.stale && !error && <div className="banner warn">NSE did not respond, showing the last good snapshot.</div>}
      {data?.expiryNear && data.selectedExpiry === data.nearestExpiry && (
        <div className="banner warn">Rule 4: the nearest expiry is very close. Take the next expiry ({data.suggestedExpiry}).</div>
      )}

      {loading && !data && <p className="mute">Loading…</p>}
      {data && (
        <>
          <section className="kpis">
            <Stat label="Nifty spot" value={inr(data.spot)} sub={`ATM ${data.atm}`} />
            <Stat label={data.pcrLabel || 'PCR (put/call OI)'} value={data.pcr ?? '–'} sub={data.pcr > 1.2 ? 'More put OI than calls' : data.pcr < 0.8 ? 'More call OI than puts' : 'Fairly balanced'} />
            <Stat label="Support" value={data.support} sub="highest put OI nearby" cls="gain" />
            <Stat label="Resistance" value={data.resistance} sub="highest call OI nearby" cls="loss" />
          </section>

          <section className="panel">
            <div className="row between wrap">
              <h2>Strikes around the money</h2>
              <label className="inline">Expiry
                <select value={data.selectedExpiry} onChange={(e) => setExpiry(e.target.value)}>
                  {data.expiries.map((e) => (
                    <option key={e.date} value={e.date}>{e.date} · {e.dte}d{e.date === data.suggestedExpiry ? ' · suggested' : ''}</option>
                  ))}
                </select>
              </label>
            </div>
            {sel && <p className="mute small">Open interest is the number of contracts still open. Big call OI often acts as resistance, big put OI as support. This is context for your 5 min confirmation, not a signal.</p>}
            <div className="oi-table" role="table">
              {data.oiChangeAvailable === false && <p className="mute small">This data source does not provide daily OI change.</p>}
              <div className="oi-row oi-h" role="row"><span>Call OI</span><span>Chg</span><span>Strike</span><span>Chg</span><span>Put OI</span></div>
              {data.rows.map((r) => (
                <div key={r.strike} className={'oi-row' + (r.strike === data.atm ? ' atm' : '')} role="row">
                  <span className="bar ce"><i style={{ width: (r.ceOI / maxOI) * 100 + '%' }} /><b>{lakh(r.ceOI)}</b></span>
                  <span className={r.ceChg == null ? 'mute' : r.ceChg >= 0 ? 'gain' : 'loss'}>{lakh(r.ceChg)}</span>
                  <strong className={'k' + (r.strike === data.resistance ? ' res' : '') + (r.strike === data.support ? ' sup' : '')}>{r.strike}</strong>
                  <span className={r.peChg == null ? 'mute' : r.peChg >= 0 ? 'gain' : 'loss'}>{lakh(r.peChg)}</span>
                  <span className="bar pe"><i style={{ width: (r.peOI / maxOI) * 100 + '%' }} /><b>{lakh(r.peOI)}</b></span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="row between wrap">
              <h2>Option Greeks · NIFTY</h2>
              <span className="pill">IV-based estimates</span>
            </div>
            <p className="mute small">Delta, Gamma, Theta and Vega are calculated using Black–Scholes from NSE implied volatility. They are estimates, not exchange-published values. Theta is per calendar day; Vega is per 1 volatility point. Assumed annual risk-free rate: {((data.riskFreeRate ?? 0.065) * 100).toFixed(2)}%.</p>
            <div className="greeks-scroll">
              <table className="greeks-table">
                <thead><tr><th>Strike</th><th colSpan="4">CALL (CE)</th><th colSpan="4">PUT (PE)</th></tr>
                  <tr><th></th><th>Delta</th><th>Gamma</th><th>Theta</th><th>Vega</th><th>Delta</th><th>Gamma</th><th>Theta</th><th>Vega</th></tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={`g-${r.strike}`} className={r.strike === data.atm ? 'atm' : ''}>
                      <th>{r.strike}</th>
                      {[r.ceGreeks, r.peGreeks].flatMap((g, side) => (
                        <React.Fragment key={`${r.strike}-${side}`}>
                          <td>{g?.delta?.toFixed(4) ?? '–'}</td>
                          <td>{g?.gamma?.toFixed(6) ?? '–'}</td>
                          <td>{g?.theta?.toFixed(4) ?? '–'}</td>
                          <td>{g?.vega?.toFixed(4) ?? '–'}</td>
                        </React.Fragment>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mute small">Greeks are unavailable when IV is missing or the selected contract has expired. Use them as analytical context, not as a standalone trading signal.</p>
          </section>
        </>
      )}
    </>
  );
}
