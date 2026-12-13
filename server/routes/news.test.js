import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyImportance, formatLatestArticles } from './news.js';

test('major policy and market-moving news is high importance', () => {
  assert.equal(classifyImportance('RBI cuts repo rate by 25 bps'), 'high');
  assert.equal(classifyImportance('Markets plunge after inflation data'), 'high');
});

test('company events are medium importance', () => {
  assert.equal(classifyImportance('Company announces quarterly results'), 'medium');
  assert.equal(classifyImportance('Company launches a new product'), 'medium');
  assert.equal(classifyImportance('Company wins a major order'), 'medium');
});

test('routine news defaults to low importance', () => {
  assert.equal(classifyImportance('Airport issues low visibility alert'), 'low');
});

test('Business Standard Latest keeps non-market headlines', () => {
  const articles = formatLatestArticles([
    {
      article_id: 123,
      heading1: 'City museum announces a new weekend exhibition',
      article_url: '/culture/news/city-museum-weekend-exhibition.html',
      published_date: 1797156000,
      sub_heading: 'A new public exhibition opens this weekend.'
    }
  ]);

  assert.equal(articles.length, 1);
  assert.equal(articles[0].link, 'https://www.business-standard.com/culture/news/city-museum-weekend-exhibition.html');
  assert.equal(articles[0].pubDate, new Date(1797156000 * 1000).toISOString());
  assert.equal(articles[0].sector, 'LATEST');
  assert.equal(articles[0].importance, 'low');
});
