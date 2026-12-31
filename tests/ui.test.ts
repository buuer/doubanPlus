import { describe, expect, it, vi } from 'vitest'
import {
  enhanceImdbLink,
  formatVotesCount,
  removeDownloadSection,
  renderCastrateWarning,
  renderDownloadSection,
  renderImdbRating,
  renderMpaaRating,
} from '../src/content/ui'

describe('DOM UI enhancements across movie and TV layouts', () => {
  it('renders castrate warning on movies (v:runtime) and TV shows (单集片长)', () => {
    document.body.innerHTML = `
      <div id="info">
        <span class="pl">片长:</span> <span property="v:runtime">142分钟</span><br>
      </div>
    `
    renderCastrateWarning(true, document)
    renderCastrateWarning(true, document)
    expect(document.querySelectorAll('.castrateNode')).toHaveLength(1)

    document.body.innerHTML = `
      <div id="info">
        <span class="pl">集数:</span> 6<br>
        <span class="pl">单集片长:</span> 60分钟 / 55分钟(中国大陆)<br>
        <span class="pl">IMDb:</span> tt7366338<br>
      </div>
    `
    renderCastrateWarning(true, document)
    const warning = document.querySelector('.castrateNode')
    expect(warning?.textContent).toContain('删减预警')
    expect(warning?.nextSibling?.nodeName).toBe('BR')
  })

  it('enhances plain text, whitespace-padded, and legacy IMDb链接 entries cleanly', () => {
    document.body.innerHTML = `
      <div id="info">
        <span class="pl">IMDb:</span>\n  tt0111161 \n<br>
      </div>
    `
    const link1 = enhanceImdbLink(document)
    expect(link1?.href).toBe('https://www.imdb.com/title/tt0111161')
    expect(link1?.rel).toBe('noopener noreferrer nofollow')
    expect(enhanceImdbLink(document)).toBe(link1)

    document.body.innerHTML = `
      <div id="info">
        <span class="pl">IMDb链接:</span>
        <a href="https://www.imdb.com/title/tt0903747" target="_blank">tt0903747</a><br>
      </div>
    `
    const legacyLink = enhanceImdbLink(document)
    expect(legacyLink?.href).toBe('https://www.imdb.com/title/tt0903747')
  })

  it('formats large vote counts across movie and TV rating structures', () => {
    document.body.innerHTML = `
      <div id="interest_sectl">
        <div class="rating_sum"><span property="v:votes">1234567</span></div>
      </div>
    `
    formatVotesCount(document)
    expect(document.querySelector('[property="v:votes"]')?.textContent).toBe('1,234,567')

    document.body.innerHTML = `
      <div class="rating_people"><span>98765</span>人评价</div>
    `
    formatVotesCount(document)
    expect(document.querySelector('.rating_people span')?.textContent).toBe('98,765')
  })

  it('renders IMDb rating and MPAA/TV-MA info in #info', () => {
    document.body.innerHTML = `
      <div id="info">
        <span class="pl">IMDb:</span> tt0903747<br>
      </div>
    `
    enhanceImdbLink(document)
    renderImdbRating({ ratingValue: '9.5', ratingCount: '2,234,567' }, document)
    renderMpaaRating(
      'tt0903747',
      { label: 'TV-MA', description: '为了成年观众制作，可能不适合年龄低于 16 岁的儿童' },
      document
    )

    expect(document.querySelector('.imdbRatingDom')?.textContent).toBe('9.5 ★2,234,567人评价')
    const mpaaLink = document.querySelector<HTMLAnchorElement>('.MPAADom a')
    expect(mpaaLink?.href).toBe('https://www.imdb.com/title/tt0903747/parentalguide')
    expect(mpaaLink?.textContent).toBe('TV-MA')
  })

  it('mounts download section in diverse aside layouts and supports hide/remove toggle', () => {
    // TV show layout without #subject-doulist, only .gray_ad streaming block
    document.body.innerHTML = `
      <div class="aside">
        <div class="gray_ad">在哪儿看这部电视剧</div>
        <div class="other-block"></div>
      </div>
    `
    const onHide = vi.fn()

    renderDownloadSection(
      {
        doubanInfo: {
          imdbId: '',
          isTvShow: true,
          title: '漫长的季节',
        },
        searchLinks: [
          {
            id: 'thepiratebay',
            name: 'ThePirateBay',
            group: 'resource',
            link: 'https://thepiratebay.org/search.php?q=${imdbId}',
          },
          { line: true },
          {
            id: 'subhd',
            name: 'SubHD',
            group: 'subtitle',
            link: 'https://subhd.tv/search/${searchTitle}',
          },
          { line: true },
        ],
        onHide,
      },
      document
    )

    const section = document.querySelector('.asideDownloadEL')
    expect(section).not.toBeNull()
    expect(document.querySelector('.gray_ad')?.nextElementSibling).toBe(section)
    expect(document.getElementById('douban-plus-style')).not.toBeNull()

    const links = section?.querySelectorAll('a')
    expect(links).toHaveLength(1)
    expect(links?.[0]?.textContent).toBe('SubHD')
    expect(section?.querySelectorAll('.douban-plus-divider')).toHaveLength(0)

    const hideBtn = section?.querySelector<HTMLButtonElement>('.douban-plus-hide-btn')
    expect(hideBtn).not.toBeNull()
    hideBtn?.click()
    expect(onHide).toHaveBeenCalledTimes(1)

    removeDownloadSection(document)
    expect(document.querySelector('.asideDownloadEL')).toBeNull()
  })
})
