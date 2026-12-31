import { getStorage, setStorage } from '../shared/browser'
import { isValidImdbId } from './douban'
import { fetchTextViaBackground } from './fetcher'

export interface ImdbRatingData {
  ratingValue: string
  ratingCount: string
  parentalguide: string
}

export interface ImdbInfo extends ImdbRatingData {
  imdbId: string
  updatedAt: number
}

export interface MpaaInfo {
  label: string
  description: string
}

interface LegacyCachedImdbInfo extends Partial<ImdbInfo> {
  updateAt?: number
}

const IMDB_CACHE_TTL_MS = 24 * 60 * 60 * 1000

const MPAA_MAP: Readonly<Record<string, MpaaInfo>> = {
  G: {
    label: 'G 一般观众',
    description: '所有年龄皆可观赏。电影中不含或仅含少量会让家长在让儿童观赏时感到被冒犯的内容。',
  },
  PG: {
    label: 'PG 建议家长指导',
    description:
      '有些内容可能不适合儿童。由于影片包含部分家长可能认为不适合儿童的内容，因此建议家长在可同时进行指导。',
  },
  'PG-13': {
    label: 'PG-13 家长需特别注意',
    description: '由于影片包含部分家长可能认为不适合13岁以下观看的内容，因此建议家长需特别注意。',
  },
  R: {
    label: 'R 限制级',
    description: '未满十八岁必须由家长或成年监护人陪同才能入场观看。',
  },
  'NC-17': {
    label: 'NC-17 17岁或以下不得观赏',
    description: '电影的内容仅适合成人观赏，十七岁及以下的观众不得入场观看。',
  },
  'TV-Y': {
    label: 'TV-Y',
    description: '适合所有儿童观看',
  },
  'TV-Y7': {
    label: 'TV-Y7',
    description: '为了 7 岁以上的幼童设计',
  },
  'TV-G': {
    label: 'TV-G',
    description: '大多数的家长会认为此节目适合所有年龄',
  },
  'TV-PG': {
    label: 'TV-PG',
    description: '可能会让部分家长感到不适合8岁以下儿童观看，但大部分内容适合儿童观看',
  },
  'TV-14': {
    label: 'TV-14',
    description: '包含家长可能认为不适合年龄低于 14 岁儿童的内容',
  },
  'TV-MA': {
    label: 'TV-MA',
    description: '为了成年观众制作，可能不适合年龄低于 16 岁的儿童',
  },
}

export function getMpaaInfo(rating?: string): MpaaInfo | null {
  if (!rating) return null
  return MPAA_MAP[rating.trim().toUpperCase()] ?? null
}

function formatRatingCount(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toLocaleString('en-US')
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (/^\d{4,}$/.test(trimmed)) {
      return Number(trimmed).toLocaleString('en-US')
    }
    return trimmed
  }
  return ''
}

function formatRatingValue(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }
  if (typeof value === 'string') {
    return value.trim()
  }
  return ''
}

export function parseImdbJsonLd(html: string): Partial<ImdbRatingData> {
  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi

  for (const match of html.matchAll(scriptRegex)) {
    const rawJson = match[1]?.trim()
    if (!rawJson) continue

    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>
      const aggregateRating = parsed.aggregateRating as Record<string, unknown> | undefined
      const ratingValue = formatRatingValue(aggregateRating?.ratingValue)
      const ratingCount = formatRatingCount(aggregateRating?.ratingCount)
      const parentalguide =
        typeof parsed.contentRating === 'string' ? parsed.contentRating.trim() : ''

      if (ratingValue || ratingCount || parentalguide) {
        return { ratingValue, ratingCount, parentalguide }
      }
    } catch {
      // Ignore malformed JSON-LD blocks and continue checking others
    }
  }

  return {}
}

export function parseImdbNextData(html: string): Partial<ImdbRatingData> {
  const match = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)
  const rawJson = match?.[1]?.trim()
  if (!rawJson) return {}

  try {
    const parsed = JSON.parse(rawJson) as {
      props?: {
        pageProps?: {
          aboveTheFoldData?: {
            ratingsSummary?: {
              aggregateRating?: unknown
              voteCount?: unknown
            }
            certificate?: {
              rating?: unknown
            }
          }
        }
      }
    }
    const above = parsed.props?.pageProps?.aboveTheFoldData
    if (!above) return {}

    return {
      ratingValue: formatRatingValue(above.ratingsSummary?.aggregateRating),
      ratingCount: formatRatingCount(above.ratingsSummary?.voteCount),
      parentalguide:
        typeof above.certificate?.rating === 'string' ? above.certificate.rating.trim() : '',
    }
  } catch {
    return {}
  }
}

function safeMatch(text: string, regex: RegExp, groupIndex = 1): string {
  const matched = text.match(regex)
  return matched?.[groupIndex]?.trim() ?? ''
}

export function parseImdbHtmlFallback(html: string): ImdbRatingData {
  if (/styleguide-v2/.test(html)) {
    return {
      ratingValue: safeMatch(html, /ratingValue.*?>(.+?)<\/span>/),
      ratingCount: safeMatch(html, /ratingCount.*?>(.+?)<\/span>/),
      parentalguide: safeMatch(html, /subtext.*?>\s*?(.*?)\s*?</),
    }
  }

  return {
    ratingValue: safeMatch(html, /hero-rating-bar__aggregate-rating__score".*?>.*?>(.*?)</),
    ratingCount: safeMatch(
      html,
      /hero-rating-bar__aggregate-rating__score".*?>.*?\/div>.*?\/div>.*?>(.*?)</
    ),
    parentalguide: safeMatch(html, /parentalguide.*?>(.+?)<\/a/),
  }
}

export function parseImdbPage(html: string): ImdbRatingData {
  const jsonLd = parseImdbJsonLd(html)
  const nextData = parseImdbNextData(html)
  const fallback = parseImdbHtmlFallback(html)

  return {
    ratingValue: jsonLd.ratingValue || nextData.ratingValue || fallback.ratingValue,
    ratingCount: jsonLd.ratingCount || nextData.ratingCount || fallback.ratingCount,
    parentalguide: jsonLd.parentalguide || nextData.parentalguide || fallback.parentalguide,
  }
}

export async function getImdbInfo(
  imdbId: string,
  deps: {
    fetchText?: (url: string) => Promise<string>
    readCache?: (key: string) => Promise<LegacyCachedImdbInfo | undefined>
    writeCache?: (key: string, value: ImdbInfo) => Promise<void>
    now?: () => number
  } = {}
): Promise<ImdbInfo | null> {
  if (!isValidImdbId(imdbId)) return null

  const normalizedId = imdbId.trim()
  const storageKey = `IMDb-${normalizedId}`
  const now = deps.now ?? Date.now
  const readCache = deps.readCache ?? ((key) => getStorage<LegacyCachedImdbInfo>(key))
  const writeCache = deps.writeCache ?? ((key, val) => setStorage(key, val))
  const fetchText = deps.fetchText ?? fetchTextViaBackground

  try {
    const cached = await readCache(storageKey)
    const timestamp = cached?.updatedAt ?? cached?.updateAt ?? 0
    if (cached?.ratingValue && timestamp > now() - IMDB_CACHE_TTL_MS) {
      return {
        imdbId: normalizedId,
        ratingValue: cached.ratingValue,
        ratingCount: cached.ratingCount ?? '',
        parentalguide: cached.parentalguide ?? '',
        updatedAt: timestamp,
      }
    }
  } catch {
    // Proceed with network fetch if cache read fails
  }

  const html = await fetchText(`https://www.imdb.com/title/${normalizedId}/`)
  const parsed = parseImdbPage(html)

  const imdbInfo: ImdbInfo = {
    imdbId: normalizedId,
    updatedAt: now(),
    ...parsed,
  }

  if (imdbInfo.ratingValue) {
    try {
      await writeCache(storageKey, imdbInfo)
    } catch {
      // Cache write failure should not block rendering
    }
  }

  return imdbInfo
}
