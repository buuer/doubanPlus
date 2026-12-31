import { describe, expect, it, vi } from 'vitest'
import {
  getImdbInfo,
  getMpaaInfo,
  parseImdbHtmlFallback,
  parseImdbJsonLd,
  parseImdbNextData,
  parseImdbPage,
} from '../src/content/imdb'

describe('imdb parser and cache', () => {
  it('extracts rating and contentRating from JSON-LD', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@type": "TVSeries",
              "name": "Breaking Bad",
              "contentRating": "TV-MA",
              "aggregateRating": {
                "@type": "AggregateRating",
                "ratingCount": 2234567,
                "ratingValue": 9.5
              }
            }
          </script>
        </head>
      </html>
    `

    expect(parseImdbJsonLd(html)).toEqual({
      ratingValue: '9.5',
      ratingCount: '2,234,567',
      parentalguide: 'TV-MA',
    })
  })

  it('extracts rating and certificate from __NEXT_DATA__ when JSON-LD is absent', () => {
    const html = `
      <script id="__NEXT_DATA__" type="application/json">
        {
          "props": {
            "pageProps": {
              "aboveTheFoldData": {
                "ratingsSummary": { "aggregateRating": 9.3, "voteCount": 890123 },
                "certificate": { "rating": "TV-MA" }
              }
            }
          }
        }
      </script>
    `
    expect(parseImdbNextData(html)).toEqual({
      ratingValue: '9.3',
      ratingCount: '890,123',
      parentalguide: 'TV-MA',
    })
    expect(parseImdbPage(html)).toEqual({
      ratingValue: '9.3',
      ratingCount: '890,123',
      parentalguide: 'TV-MA',
    })
  })

  it('falls back to legacy v2 and new HTML selectors when structured scripts are missing', () => {
    const legacyV2 = `
      <div class="styleguide-v2">
        <span itemprop="ratingValue">8.8</span>
        <span itemprop="ratingCount">1,234,567</span>
        <div class="subtext"> PG-13 </div>
      </div>
    `
    expect(parseImdbHtmlFallback(legacyV2)).toEqual({
      ratingValue: '8.8',
      ratingCount: '1,234,567',
      parentalguide: 'PG-13',
    })

    const newHtml = `
      <div data-testid="hero-rating-bar__aggregate-rating__score"><span>8.6</span></div><div></div><div>2.1M</div>
      <a href="/title/tt0816692/parentalguide">PG-13</a>
    `
    expect(parseImdbPage(newHtml)).toEqual({
      ratingValue: '8.6',
      ratingCount: '2.1M',
      parentalguide: 'PG-13',
    })
  })

  it('maps MPAA and TV-MA ratings case-insensitively', () => {
    expect(getMpaaInfo('r')?.label).toBe('R 限制级')
    expect(getMpaaInfo('PG-13')?.label).toBe('PG-13 家长需特别注意')
    expect(getMpaaInfo('TV-MA')?.description).toContain('成年观众')
    expect(getMpaaInfo('Not Rated')).toBeNull()
    expect(getMpaaInfo('')).toBeNull()
  })

  it('returns cached data when fresh (including legacy updateAt field)', async () => {
    const now = () => 1_700_000_000_000
    const fetchText = vi.fn()
    const readCache = vi.fn().mockResolvedValue({
      imdbId: 'tt0111161',
      ratingValue: '9.3',
      ratingCount: '2.9M',
      parentalguide: 'R',
      updateAt: now() - 1000,
    })

    const info = await getImdbInfo('tt0111161', { fetchText, readCache, now })
    expect(fetchText).not.toHaveBeenCalled()
    expect(info?.ratingValue).toBe('9.3')
    expect(info?.parentalguide).toBe('R')
  })

  it('fetches and caches items even when MPAA rating is absent', async () => {
    const now = () => 1_700_000_000_000
    const fetchText = vi.fn().mockResolvedValue(`
      <script type="application/ld+json">
        {"aggregateRating":{"ratingValue":8.1,"ratingCount":42000}}
      </script>
    `)
    const readCache = vi.fn().mockResolvedValue(undefined)
    const writeCache = vi.fn().mockResolvedValue(undefined)

    const info = await getImdbInfo('tt1234567', { fetchText, readCache, writeCache, now })
    expect(fetchText).toHaveBeenCalledWith('https://www.imdb.com/title/tt1234567/')
    expect(info).toEqual({
      imdbId: 'tt1234567',
      ratingValue: '8.1',
      ratingCount: '42,000',
      parentalguide: '',
      updatedAt: now(),
    })
    expect(writeCache).toHaveBeenCalledWith('IMDb-tt1234567', info)
  })

  it('returns null without fetching when IMDb ID is invalid', async () => {
    const fetchText = vi.fn()
    expect(await getImdbInfo('', { fetchText })).toBeNull()
    expect(fetchText).not.toHaveBeenCalled()
  })
})
