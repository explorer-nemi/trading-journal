import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { Icon } from '../ui';

const SECTORS = [
  'ALL',
  'MACRO / RBI',
  'INDEX / FLOWS',
  'BANKING',
  'IT / TECH',
  'AUTO / EV',
  'PHARMA',
  'COMMODITIES',
  'EARNINGS'
];

function timeAgo(iso) {
  if (!iso) return '';
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function importanceClass(importance) {
  return `importance-${['low', 'medium', 'high'].includes(importance) ? importance : 'low'}`;
}

function dateInIndia(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

// Compact top-movers panel for the Dashboard
export function NewsStrip() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.news()
      .then((d) => { if (active) setItems(Array.isArray(d) ? d.slice(0, 4) : []); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <section className="panel">
      <div className="row between">
        <div className="strip-title"><Icon n="news" size={18} /> Market &amp; sector news</div>
        <Link to="/news" className="link">See all</Link>
      </div>
      {loading && items.length === 0 ? (
        <p className="mute small">Loading latest Business Standard &amp; Mint headlines…</p>
      ) : items.length === 0 ? (
        <p className="mute small">No market headlines available right now.</p>
      ) : (
        <div className="news-mini-list">
          {items.map((item) => (
            <a
              key={item.id}
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className={`mini news-mini ${importanceClass(item.importance)}`}
            >
              <span>
                <strong>{item.title}</strong>
                <small>
                  <span className="news-tag sm">{item.sector}</span> · {item.source} · {item.importance || 'low'} importance · {timeAgo(item.pubDate)}
                </small>
              </span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

export default function NewsPage() {
  const [news, setNews] = useState([]);
  const [section, setSection] = useState('latest');
  const [selectedSector, setSelectedSector] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [importanceFilter, setImportanceFilter] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNews = useCallback(async (force = false) => {
    setLoading(true);
    setError('');
    try {
      const data = section === 'latest' ? await api.newsLatest(force) : await api.news(force);
      setNews(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Could not fetch the selected news feed.');
    } finally {
      setLoading(false);
    }
  }, [section]);

  useEffect(() => {
    loadNews(false);
  }, [loadNews]);

  const filteredNews = news.filter((item) => {
    const importanceOk = importanceFilter === 'ALL' || item.importance === importanceFilter;
    const dateOk = !selectedDate || dateInIndia(item.pubDate) === selectedDate;
    if (!importanceOk || !dateOk) return false;
    if (section === 'latest') return true;
    const sectorOk = selectedSector === 'ALL' || item.sector === selectedSector;
    const sourceOk = sourceFilter === 'ALL' || item.source === sourceFilter;
    return sectorOk && sourceOk;
  });

  return (
    <>
      <header className="head">
        <div>
          <h1>{section === 'latest' ? 'Business Standard Latest' : 'Market & sector news'}</h1>
          <p className="mute">
            {section === 'latest'
              ? 'Latest headlines from Business Standard, across all topics'
              : 'Live high-impact headlines from Business Standard & Mint'}
          </p>
        </div>
        <div className="row gap wrap">
          <div className="chips" role="group" aria-label="News section">
            {[
              { id: 'latest', label: 'Latest' },
              { id: 'market', label: 'Market & sectors' }
            ].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className={section === id ? 'on' : ''}
                onClick={() => setSection(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {section === 'market' && (
            <div className="chips" role="group" aria-label="News source">
              {['ALL', 'Business Standard', 'Mint'].map((src) => (
                <button
                  key={src}
                  type="button"
                  className={sourceFilter === src ? 'on' : ''}
                  onClick={() => setSourceFilter(src)}
                >
                  {src === 'ALL' ? 'All sources' : src}
                </button>
              ))}
            </div>
          )}
          <button className="btn" onClick={() => loadNews(true)} disabled={loading}>
            <Icon n="refresh" size={16} /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      {section === 'market' && (
        <div className="news-sectors" role="group" aria-label="Sector filter">
          {SECTORS.map((sec) => (
            <button
              key={sec}
              type="button"
              className={'chip' + (selectedSector === sec ? ' on' : '')}
              onClick={() => setSelectedSector(sec)}
            >
              {sec}
            </button>
          ))}
        </div>
      )}

      <div className="news-filter-bar">
        <div className="chips news-importance-filter" role="group" aria-label="Filter by importance">
          {[
            { value: 'ALL', label: 'All importance' },
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' },
            { value: 'high', label: 'High / major' }
          ].map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className={'chip' + (value !== 'ALL' ? ` importance-${value}` : '') + (importanceFilter === value ? ' on' : '')}
              aria-pressed={importanceFilter === value}
              onClick={() => setImportanceFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="news-date-filter">
          <span>Published date</span>
          <input
            type="date"
            value={selectedDate}
            max={dateInIndia(new Date().toISOString())}
            onChange={(event) => setSelectedDate(event.target.value)}
          />
        </label>
        {(importanceFilter !== 'ALL' || selectedDate || selectedSector !== 'ALL' || sourceFilter !== 'ALL') && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setImportanceFilter('ALL');
              setSelectedDate('');
              setSelectedSector('ALL');
              setSourceFilter('ALL');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="news-importance-legend" aria-label="Importance color legend">
        <strong>Importance:</strong>
        <span className="importance-low">Low · routine news</span>
        <span className="importance-medium">Medium · notable event</span>
        <span className="importance-high">High · major market event</span>
      </div>

      {error && <div className="banner stop">{error}</div>}

      {loading && news.length === 0 && <p className="mute">Fetching live headlines…</p>}

      {!loading && filteredNews.length === 0 && !error && (
        <div className="panel">
          <p className="mute">
            {section === 'latest'
              ? 'No latest Business Standard headlines are available right now.'
              : `No high-impact headlines found for ${selectedSector} right now.`}
          </p>
        </div>
      )}

      {!loading && filteredNews.length > 0 && (
        <p className="mute small news-result-count" aria-live="polite">
          Showing {filteredNews.length} {filteredNews.length === 1 ? 'headline' : 'headlines'}
        </p>
      )}

      <div className="news-list">
        {filteredNews.map((item) => (
          <a
            key={item.id}
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className={`panel news-card ${importanceClass(item.importance)}`}
          >
            <div className="news-meta">
              <span className="news-tag">{item.sector}</span>
              <span className="news-src">{item.source}</span>
              <span className={`importance-badge ${importanceClass(item.importance)}`}>
                {(item.importance || 'low').toUpperCase()} IMPORTANCE
              </span>
              <span className="mute small">
                · {timeAgo(item.pubDate)} ({new Date(item.pubDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})
              </span>
            </div>
            <h2 className="news-title">{item.title}</h2>
            {item.snippet && <p className="mute small news-snip">{item.snippet}…</p>}
          </a>
        ))}
      </div>
    </>
  );
}
