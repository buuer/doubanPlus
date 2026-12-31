import localConfig from '../config.json'

export type SiteGroup = 'resource' | 'subtitle'

export interface SiteConfigEntry {
  id: string
  name: string
  group: SiteGroup
  defaultEnabled: boolean
  link: string
}

export interface SearchLinkEntry {
  id: string
  name: string
  group: SiteGroup
  link: string
}

export interface SearchLinkDivider {
  line: true
}

export type SearchLinkItem = SearchLinkEntry | SearchLinkDivider

function isValidHttpUrlTemplate(template: string): boolean {
  return /^https?:\/\//i.test(template.trim())
}

function isValidGroup(value: unknown): value is SiteGroup {
  return value === 'resource' || value === 'subtitle'
}

export function isSearchLinkDivider(item: SearchLinkItem): item is SearchLinkDivider {
  return 'line' in item && item.line === true
}

export function parseSiteConfig(raw: unknown): SiteConfigEntry[] {
  if (!Array.isArray(raw)) return []

  const seenIds = new Set<string>()
  const validItems: SiteConfigEntry[] = []

  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const record = item as Record<string, unknown>

    if (
      typeof record.id === 'string' &&
      record.id.trim() !== '' &&
      !seenIds.has(record.id.trim()) &&
      typeof record.name === 'string' &&
      record.name.trim() !== '' &&
      isValidGroup(record.group) &&
      typeof record.defaultEnabled === 'boolean' &&
      typeof record.link === 'string' &&
      isValidHttpUrlTemplate(record.link)
    ) {
      const id = record.id.trim()
      seenIds.add(id)
      validItems.push({
        id,
        name: record.name.trim(),
        group: record.group,
        defaultEnabled: record.defaultEnabled,
        link: record.link.trim(),
      })
    }
  }

  return validItems
}

const ALL_SITES: readonly SiteConfigEntry[] = parseSiteConfig(localConfig)

export function getAllSites(): readonly SiteConfigEntry[] {
  return ALL_SITES
}

export function getDefaultEnabledSiteIds(): string[] {
  return ALL_SITES.filter((site) => site.defaultEnabled).map((site) => site.id)
}

export function getEnabledSearchLinks(enabledSiteIds: readonly string[]): SearchLinkItem[] {
  const enabledSet = new Set(enabledSiteIds)
  const resources = ALL_SITES.filter((site) => site.group === 'resource' && enabledSet.has(site.id))
  const subtitles = ALL_SITES.filter((site) => site.group === 'subtitle' && enabledSet.has(site.id))

  const result: SearchLinkItem[] = [...resources]
  if (resources.length > 0 && subtitles.length > 0) {
    result.push({ line: true })
  }
  result.push(...subtitles)
  return result
}

export function normalizeSearchTitle(title: string): string {
  return title
    .replace(/(?:\s*第[一二三四五六七八九十百\d]+季|\s*Season\s+\d+)/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function resolveSearchLinkUrl(
  template: string,
  params: { title: string; imdbId: string }
): string | null {
  if (template.includes('${imdbId}') && !params.imdbId) {
    return null
  }

  const searchTitle = normalizeSearchTitle(params.title)
  return template
    .replaceAll('${searchTitle}', encodeURIComponent(searchTitle))
    .replaceAll('${imdbId}', encodeURIComponent(params.imdbId))
    .replaceAll('${title}', encodeURIComponent(params.title.trim()))
}
