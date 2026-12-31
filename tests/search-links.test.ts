import { describe, expect, it } from 'vitest'
import {
  getAllSites,
  getDefaultEnabledSiteIds,
  getEnabledSearchLinks,
  isSearchLinkDivider,
  normalizeSearchTitle,
  parseSiteConfig,
  resolveSearchLinkUrl,
} from '../src/content/search-links'

describe('local search links config and templating', () => {
  it('enables exactly 2 default resource sites and 2 default subtitle sites', () => {
    const allSites = getAllSites()
    const defaultIds = getDefaultEnabledSiteIds()
    const defaultSites = allSites.filter((site) => defaultIds.includes(site.id))

    const defaultResources = defaultSites.filter((site) => site.group === 'resource')
    const defaultSubtitles = defaultSites.filter((site) => site.group === 'subtitle')

    expect(defaultResources).toHaveLength(2)
    expect(defaultSubtitles).toHaveLength(2)
    expect(allSites.length).toBeGreaterThan(defaultSites.length)

    const links = getEnabledSearchLinks(defaultIds)
    expect(links.some(isSearchLinkDivider)).toBe(true)
    expect(links.filter((item) => !isSearchLinkDivider(item))).toHaveLength(4)
  })

  it('omits divider when only one site group is enabled', () => {
    const onlySubtitles = getEnabledSearchLinks(['zimuku', 'subhd'])
    expect(onlySubtitles.some(isSearchLinkDivider)).toBe(false)
    expect(onlySubtitles).toHaveLength(2)

    expect(getEnabledSearchLinks([])).toEqual([])
  })

  it('validates site config entries and blocks unsafe URL schemes', () => {
    const parsed = parseSiteConfig([
      {
        id: 'site-a',
        name: 'Site A',
        group: 'resource',
        defaultEnabled: true,
        link: 'https://example.com/search?q=${searchTitle}',
      },
      {
        id: 'site-a',
        name: 'Duplicate',
        group: 'resource',
        defaultEnabled: false,
        link: 'https://example.com/dup',
      },
      {
        id: 'xss',
        name: 'Bad XSS',
        group: 'subtitle',
        defaultEnabled: true,
        link: 'javascript:alert(1)',
      },
      {
        id: 'bad-group',
        name: 'Bad Group',
        group: 'other',
        defaultEnabled: true,
        link: 'https://example.com',
      },
      null,
    ])

    expect(parsed).toEqual([
      {
        id: 'site-a',
        name: 'Site A',
        group: 'resource',
        defaultEnabled: true,
        link: 'https://example.com/search?q=${searchTitle}',
      },
    ])
  })

  it('strips Chinese and English season suffixes non-greedily', () => {
    expect(normalizeSearchTitle('绝命毒师 第五季 Breaking Bad Season 5')).toBe(
      '绝命毒师 Breaking Bad'
    )
    expect(normalizeSearchTitle('Friends Season 10')).toBe('Friends')
    expect(normalizeSearchTitle('漫长的季节')).toBe('漫长的季节')
  })

  it('resolves template placeholders with URI encoding and skips missing imdbId', () => {
    expect(
      resolveSearchLinkUrl('https://sub.example.com/?q=${searchTitle}', {
        title: 'A & B 第一季',
        imdbId: '',
      })
    ).toBe('https://sub.example.com/?q=A%20%26%20B')

    expect(
      resolveSearchLinkUrl('https://tpb.example.com/?q=${imdbId}', {
        title: 'No IMDb Film',
        imdbId: '',
      })
    ).toBeNull()

    expect(
      resolveSearchLinkUrl('https://tpb.example.com/?q=${imdbId}', {
        title: 'Film',
        imdbId: 'tt0111161',
      })
    ).toBe('https://tpb.example.com/?q=tt0111161')
  })
})
