import { describe, expect, it, vi } from 'vitest'
import {
  detectCastrate,
  detectTvShow,
  extractDoubanId,
  extractImdbIdFromElement,
  extractImdbIdFromHtml,
  extractTitle,
  fetchFirstSeasonImdbId,
  getDoubanInfo,
  isValidImdbId,
} from '../src/content/douban'

describe('douban parser across movie and TV layouts', () => {
  it('validates IMDb IDs strictly', () => {
    expect(isValidImdbId('tt0111161')).toBe(true)
    expect(isValidImdbId(' tt12345678 ')).toBe(true)
    expect(isValidImdbId('')).toBe(false)
    expect(isValidImdbId('nm0000151')).toBe(false)
    expect(isValidImdbId('tt123/extra')).toBe(false)
  })

  it('extracts douban subject ID from pathname', () => {
    expect(extractDoubanId('/subject/1292052/')).toBe('1292052')
    expect(extractDoubanId('/subject/1292052')).toBe('1292052')
    expect(extractDoubanId('/chart')).toBe('')
  })

  it('extracts IMDb ID from modern, legacy IMDb链接, and wrapped element layouts', () => {
    const modern = '<span class="pl">IMDb:</span> tt0111161<br>'
    const legacy =
      '<span class="pl">IMDb链接:</span>\n  <a href="http://www.imdb.com/title/tt0903747" target="_blank">tt0903747</a><br>'
    const fullWidthColon = '<span class="pl">IMDb：</span> <span>tt7366338</span><br>'
    const missing = '<span class="pl">语言:</span> 英语<br>'

    expect(extractImdbIdFromHtml(modern)).toBe('tt0111161')
    expect(extractImdbIdFromHtml(legacy)).toBe('tt0903747')
    expect(extractImdbIdFromHtml(fullWidthColon)).toBe('tt7366338')
    expect(extractImdbIdFromHtml(missing)).toBe('')

    document.body.innerHTML = `<div id="info">${legacy}</div>`
    const info = document.getElementById('info')
    expect(info && extractImdbIdFromElement(info)).toBe('tt0903747')
  })

  it('detects mainland cut warning for movies (v:runtime), legacy movies (片长), and TV shows (单集片长)', () => {
    document.body.innerHTML = `
      <div id="info">
        <span class="pl">制片国家/地区:</span> 美国<br>
        <span class="pl">片长:</span> <span property="v:runtime" content="142">142分钟</span> / 138分钟(中国大陆)<br>
      </div>
    `
    expect(detectCastrate(document)).toBe(true)

    document.body.innerHTML = `
      <div id="info">
        <span class="pl">制片国家/地区:</span> 英国 / 美国<br>
        <span class="pl">集数:</span> 6<br>
        <span class="pl">单集片长:</span> 60分钟 / 55分钟(中国大陆)<br>
      </div>
    `
    expect(detectCastrate(document)).toBe(true)

    document.body.innerHTML = `
      <div id="info">
        <span class="pl">制片国家/地区:</span> 美国<br>
        <span class="pl">片长:</span> 110分钟 / 104分钟(中国大陆)<br>
      </div>
    `
    expect(detectCastrate(document)).toBe(true)

    document.body.innerHTML = `
      <div id="info">
        <span class="pl">制片国家/地区:</span> 中国大陆<br>
        <span class="pl">集数:</span> 12<br>
        <span class="pl">单集片长:</span> 65分钟<br>
      </div>
    `
    expect(detectCastrate(document)).toBe(false)
  })

  it('detects TV shows across multi-season, single-season, mini-series, and JSON-LD layouts', () => {
    document.body.innerHTML = '<select id="season"><option value="1">1</option></select>'
    expect(detectTvShow(document)).toBe(true)

    document.body.innerHTML = '<div class="episode_list"></div>'
    expect(detectTvShow(document)).toBe(true)

    document.body.innerHTML = `
      <div id="info">
        <span class="pl">首播:</span> 2023-04-22(中国大陆)<br>
        <span class="pl">集数:</span> 12<br>
        <span class="pl">单集片长:</span> 65分钟<br>
      </div>
    `
    expect(detectTvShow(document)).toBe(true)

    document.body.innerHTML = `
      <script type="application/ld+json">{"@type":"TVSeries","name":"Frieren"}</script>
      <div id="info"><span class="pl">语言:</span> 日语<br></div>
    `
    expect(detectTvShow(document)).toBe(true)

    document.body.innerHTML = `
      <div id="info">
        <span class="pl">片长:</span> <span property="v:runtime">142分钟</span><br>
      </div>
    `
    expect(detectTvShow(document)).toBe(false)
  })

  it('extracts title from v:itemreviewed or fallback #content h1 without year', () => {
    document.body.innerHTML = `
      <div id="content">
        <h1><span>切尔诺贝利 Chernobyl</span><span class="year">(2019)</span></h1>
      </div>
    `
    expect(extractTitle(document)).toBe('切尔诺贝利 Chernobyl')
  })

  it('resolves first season IMDb ID cleanly for multi-season TV shows', async () => {
    document.body.innerHTML = `
      <select id="season">
        <option value="10002" selected>2</option>
        <option value="10001">1</option>
      </select>
    `

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => '<div id="info"><span class="pl">IMDb:</span> tt0903747<br></div>',
    })

    const result = await fetchFirstSeasonImdbId(
      { doubanId: '10002', imdbId: 'tt9999999' },
      document,
      fetchMock as unknown as typeof fetch
    )

    expect(fetchMock).toHaveBeenCalledWith('https://movie.douban.com/subject/10001/')
    expect(result).toBe('tt0903747')
  })

  it('handles unreleased / minimal TV pages without crashing', () => {
    document.body.innerHTML = `
      <div id="content">
        <h1><span property="v:itemreviewed">未播新剧</span></h1>
        <div id="info">
          <span class="pl">季数:</span> 1<br>
          <span class="pl">语言:</span> 汉语普通话<br>
        </div>
      </div>
    `
    const info = getDoubanInfo(document, '/subject/39999999/')
    expect(info).not.toBeNull()
    expect(info?.isTvShow).toBe(true)
    expect(info?.imdbId).toBe('')
    expect(info?.isCastrate).toBe(false)
  })
})
