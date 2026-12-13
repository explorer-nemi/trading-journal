import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
  Bar, BarChart, Cell,
} from 'recharts';
import { useApp } from '../store';
import { Bars, ExitTrack, Icon, Range, Stat, chartColors, money, nice, pct, tone } from '../ui';
import { computeStats, groupBy, inRange, instrumentOf, sum } from '../rules';
import { OiStrip } from './OiPage';
import { NewsStrip } from './NewsPage';

export default function Dashboard() {
  const { trades, evals, limits, days, saveDay, today, profile, theme } = useApp();
  const [range, setRange] = useState('30d');
  const C = chartColors(theme);

  const todays = trades.filter((t) => t.date === today).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  const lossCount = todays.filter((t) => t.grossPnl < 0).length;
  const plan = days.find((d) => d.date === today);
  const noTrade = !!plan?.noTrade;
  const todos = plan?.todos || [];
  const locked = lossCount >= limits.maxLossTrades;

  let state = { cls: 'go', title: 'Trading allowed', body: `${lossCount} of ${limits.maxLossTrades} losing trades used. Wait for 5 min confirmation at a strong level.` };
  if (noTrade) state = { cls: 'rest', title: 'No-trade day', body: 'You marked today as a rest day. Close the charts.' };
  else if (locked) state = { cls: 'stop', title: 'Stop trading for today', body: `${lossCount} losing trades. Rule 5: no more entries today.` };
  else if (!todays.length) state = { cls: 'go', title: 'Ready when you are', body: 'Wait for 5 min confirmation at a strong support or resistance. Always place the SL.' };

  const ranged = useMemo(() => inRange(trades, range, today), [trades, range, today]);
  const s = useMemo(() => computeStats(ranged, evals), [ranged, evals]);
  const all = useMemo(() => computeStats(trades, evals), [trades, evals]);
  const byInstrument = useMemo(() => groupBy(ranged, instrumentOf), [ranged]);
  const todayNet = sum(todays, 'netPnl');
  const todayGross = sum(todays, 'grossPnl');
  const capital = Number(profile?.startingCapital) || 0;
  const completed = todos.filter((t) => t.done).length;
  const toggleTodo = (i) => saveDay(today, { todos: todos.map((t, j) => (j === i ? { ...t, done: !t.done } : t)) });
  const chartData = s.curve.map((point) => ({ ...point, label: point.date?.slice(5) || point.date }));
  const instrumentData = byInstrument.slice(0, 5).map((r) => ({ name: r.key, pnl: r.net, trades: r.n }));
  const best = s.best || 0;
  const winWidth = Math.max(0, Math.min(100, (s.winRate || 0) * 100));

  return (
    <div className="dashboard-v2">
      <header className="dash-welcome">
        <div className="dash-title">
          <div className="eyebrow"><span className="eyebrow-dot" /> TRADING WORKSPACE <span className="eyebrow-line" /></div>
          <h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, {profile?.displayName || 'Trader'}<span className="wave"> ✦</span></h1>
          <p>Your edge is built one disciplined trade at a time.</p>
        </div>
        <div className="dash-actions">
          <label className="glass-toggle">
            <input type="checkbox" checked={noTrade} onChange={(e) => saveDay(today, { noTrade: e.target.checked })} />
            <span className="toggle-track"><i /></span>
            <span>No-trade day</span>
          </label>
          <Link to="/trade/new" className="btn dash-primary"><Icon n="plus" size={16} /> New trade</Link>
        </div>
      </header>

      <section className={`glass-card risk-card risk-${state.cls}`}>
        <div className="risk-orb"><span className="risk-orb-core"><Icon n={state.cls === 'stop' ? 'lock' : state.cls === 'rest' ? 'moon' : 'pulse'} size={22} /></span></div>
        <div className="risk-copy">
          <div className="risk-label">DAILY RISK MONITOR <span className="status-live"><i /> LIVE</span></div>
          <h2>{state.title}</h2>
          <p>{state.body}</p>
          <div className="risk-progress"><span style={{ width: `${Math.min(100, (lossCount / Math.max(1, limits.maxLossTrades)) * 100)}%` }} /></div>
          <small>{lossCount} / {limits.maxLossTrades} losing trades used today</small>
        </div>
        <div className="risk-today">
          <div><span>Today's net P&amp;L</span><strong className={tone(todayNet)}>{money(todayNet, true)}</strong></div>
          <div className="risk-mini-grid">
            <span><small>Trades</small><b>{todays.length}</b></span>
            <span><small>Gross P&amp;L</small><b className={tone(todayGross)}>{money(todayGross, true)}</b></span>
          </div>
        </div>
      </section>

      <section className="dash-section oi-section">
        <div className="dash-section-head"><div><span className="eyebrow">MARKET PULSE</span><h2>NIFTY open interest</h2></div><Link to="/oi" className="dash-text-link">Explore OI <Icon n="chevR" size={14} /></Link></div>
        <OiStrip />
      </section>

      <section className="dash-section">
        <div className="dash-section-head performance-head">
          <div><span className="eyebrow">YOUR NUMBERS, AT A GLANCE</span><h2>Performance overview</h2></div>
          <Range value={range} onChange={setRange} />
        </div>
        <div className="glass-kpis">
          <article className="glass-stat stat-balance">
            <div className="stat-icon"><Icon n="chart" size={17} /></div>
            <span className="stat-caption">{capital ? 'PORTFOLIO BALANCE' : 'NET P&L · ALL TIME'}</span>
            <strong>{money(capital ? capital + all.net : all.net, !capital)}</strong>
            <small>{capital ? 'Starting capital + net returns' : 'After fees and charges'}</small>
            <div className="stat-spark"><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
          </article>
          <article className="glass-stat">
            <div className="stat-icon cyan"><Icon n="pulse" size={17} /></div>
            <span className="stat-caption">TODAY'S P&amp;L</span>
            <strong className={tone(todayNet)}>{money(todayNet, true)}</strong>
            <small>{todays.length} trades logged today</small>
            <div className="stat-foot"><span className={tone(todayNet)}>{todayNet >= 0 ? 'Positive session' : 'Negative session'}</span><span className="stat-foot-dot" /></div>
          </article>
          <article className="glass-stat">
            <div className="stat-icon violet"><Icon n="chart" size={17} /></div>
            <span className="stat-caption">WIN RATE</span>
            <strong>{pct(s.n ? s.winRate : null)}</strong>
            <small>{s.n} trades in selected period</small>
            <div className="stat-meter"><i style={{ width: `${winWidth}%` }} /></div>
          </article>
          <article className="glass-stat">
            <div className="stat-icon pink"><Icon n="pulse" size={17} /></div>
            <span className="stat-caption">PROFIT FACTOR</span>
            <strong>{s.profitFactor === Infinity ? '∞' : s.n ? s.profitFactor.toFixed(2) : '–'}</strong>
            <small>Gross wins ÷ gross losses</small>
            <div className="stat-foot"><span>Best trade</span><b className="gain">{money(best, true)}</b></div>
          </article>
        </div>
      </section>

      <div className="dash-main-grid">
        <section className="glass-card chart-card">
          <div className="card-heading">
            <div><span className="eyebrow">ACCOUNT GROWTH</span><h2>Equity curve</h2><p>Track your cumulative net performance</p></div>
            <div className={`chart-total ${tone(s.net)}`}>{money(s.net, true)}<small>NET RETURN</small></div>
          </div>
          {chartData.length > 1 ? (
            <div className="chart dash-chart">
              <ResponsiveContainer width="100%" height={270}>
                <AreaChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashEquityFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7c5cff" stopOpacity={0.42} />
                      <stop offset="58%" stopColor="#28d9ef" stopOpacity={0.12} />
                      <stop offset="100%" stopColor="#28d9ef" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashEquityStroke" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#24d8e9" />
                      <stop offset="100%" stopColor="#a65cff" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={C.grid} vertical={false} strokeDasharray="3 6" />
                  <XAxis dataKey="label" tick={{ fill: C.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: C.tick, fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
                  <Tooltip contentStyle={{ background: 'rgba(13,19,39,.94)', border: '1px solid rgba(143,158,214,.28)', borderRadius: 14, color: '#edf2ff', backdropFilter: 'blur(18px)' }} formatter={(v) => money(v, true)} />
                  <Area type="monotone" dataKey="dd" name="Drawdown" stroke="#ff6b91" strokeWidth={1.5} strokeDasharray="5 4" fill="#ff6b91" fillOpacity={0.06} />
                  <Area type="monotone" dataKey="cum" name="Net P&L" stroke="url(#dashEquityStroke)" strokeWidth={3} fill="url(#dashEquityFill)" activeDot={{ r: 5, fill: '#b45cff', stroke: '#fff', strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="chart-empty"><div className="empty-chart-icon"><Icon n="chart" size={25} /></div><strong>Your equity curve starts here</strong><span>Log trades across different days to see your performance trend.</span><Link to="/trade/new" className="dash-text-link">Add your first trade <Icon n="chevR" size={14} /></Link></div>}
          <div className="chart-legend"><span><i className="legend-equity" /> Net P&amp;L</span><span><i className="legend-drawdown" /> Drawdown</span><span className="chart-note">Selected period · {s.n} trades</span></div>
        </section>

        <section className="glass-card instrument-card">
          <div className="card-heading"><div><span className="eyebrow">WHERE YOU TRADE</span><h2>By instrument</h2><p>Net performance breakdown</p></div><span className="round-icon"><Icon n="pulse" /></span></div>
          {instrumentData.length ? (
            <>
              <div className="instrument-chart">
                <ResponsiveContainer width="100%" height={190}>
                  <BarChart data={instrumentData} layout="vertical" margin={{ top: 4, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke={C.grid} horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" width={78} tick={{ fill: C.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'rgba(13,19,39,.94)', border: '1px solid rgba(143,158,214,.28)', borderRadius: 12, color: '#edf2ff' }} formatter={(v) => money(v, true)} />
                    <Bar dataKey="pnl" radius={[0, 7, 7, 0]} barSize={15}>
                      {instrumentData.map((r, i) => <Cell key={r.name} fill={r.pnl >= 0 ? '#31d6b0' : '#ff668e'} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="instrument-list">{instrumentData.map((r) => <div key={r.name}><span>{r.name}<small>{r.trades} trades</small></span><b className={tone(r.pnl)}>{money(r.pnl, true)}</b></div>)}</div>
            </>
          ) : <div className="chart-empty compact"><div className="empty-chart-icon"><Icon n="chart" /></div><strong>No instrument data yet</strong><span>Your instrument results appear after you log a trade.</span></div>}
        </section>
      </div>

      <div className="dash-lower-grid">
        <section className="glass-card">
          <div className="card-heading"><div><span className="eyebrow">STAY CONSISTENT</span><h2>Today's checklist</h2><p>{completed} of {todos.length} tasks completed</p></div><Link to="/planner" className="dash-text-link">Planner <Icon n="chevR" size={14} /></Link></div>
          {todos.length ? <><div className="task-progress"><i style={{ width: `${todos.length ? completed / todos.length * 100 : 0}%` }} /></div><ul className="dash-todos">{todos.map((t, i) => <li key={t._id || i}><label><input type="checkbox" checked={!!t.done} onChange={() => toggleTodo(i)} /><span className="custom-check"><Icon n="check" size={12} /></span><span className={t.done ? 'done' : ''}>{t.text}</span></label></li>)}</ul></> : <div className="empty-inline">No checklist items yet. Build your pre-market routine in Planner.</div>}
        </section>
        <section className="glass-card">
          <div className="card-heading"><div><span className="eyebrow">RECENT ACTIVITY</span><h2>Latest trades</h2><p>Your most recent executions</p></div><Link to="/trades" className="dash-text-link">View all <Icon n="chevR" size={14} /></Link></div>
          {trades.length ? <div className="recent-trades">{trades.slice(0, 5).map((t) => <Link to={`/trade/${t._id}`} key={t._id} className="recent-trade"><span className="trade-symbol">{(t.symbol || '?').slice(0, 2)}</span><span className="trade-info"><b>{t.symbol}</b><small>{nice(t.date)} · {t.session === 'day' ? 'Day' : 'Afternoon'}</small></span><strong className={tone(t.grossPnl)}>{money(t.grossPnl, true)}</strong><Icon n="chevR" size={15} /></Link>)}</div> : <div className="empty-inline">No trades logged yet. <Link to="/trade/new" className="dash-text-link">Log your first trade</Link>.</div>}
        </section>
      </div>

      <div className="dash-news"><NewsStrip /></div>
    </div>
  );
}
