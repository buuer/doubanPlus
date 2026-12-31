export interface DoubanInfo {
  doubanId: string
  imdbId: string
  isTvShow: boolean
  title: string
  isCastrate: boolean
  getFirstSeasonImdbId: () => Promise<string>
}

const IMDB_ID_PATTERN = /^tt\d+$/i
const IMDB_ID_INLINE_PATTERN = /\b(tt\d+)\b/i
const TV_INFO_LABELS = new Set(['集数', '单集片长', '首播', '季数'])
const RUNTIME_INFO_LABELS = ['片长', '单集片长']
const IMDB_INFO_LABELS = ['IMDb', 'IMDb链接']

export function isValidImdbId(id: string): boolean {
  return IMDB_ID_PATTERN.test(id.trim())
}

export function normalizeInfoLabel(raw: string): string {
  return raw.replace(/[:：\s]+/g, '').trim()
}

export function findInfoLabel(infoRoot: ParentNode, labels: readonly string[]): HTMLElement | null {
  const targetSet = new Set(labels.map((label) => label.toLowerCase()))
  const spans = Array.from(infoRoot.querySelectorAll<HTMLElement>('span.pl'))

  for (const span of spans) {
    const normalized = normalizeInfoLabel(span.textContent ?? '').toLowerCase()
    if (targetSet.has(normalized)) {
      return span
    }
  }
  return null
}

function isInfoLineBoundary(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false
  const el = node as Element
  return el.tagName === 'BR' || el.matches('span.pl')
}

export function getInfoLineSiblings(labelNode: Element): ChildNode[] {
  const siblings: ChildNode[] = []
  for (let current = labelNode.nextSibling; current; current = current.nextSibling) {
    if (isInfoLineBoundary(current)) break
    siblings.push(current)
  }
  return siblings
}

export function extractDoubanId(pathname: string): string {
  const match = pathname.match(/\/subject\/(\d+)(?:\/|$)/)
  return match?.[1] ?? ''
}

export function extractImdbIdFromHtml(html: string): string {
  const hrefMatch = html.match(/imdb\.com\/title\/(tt\d+)/i)
  if (hrefMatch?.[1]) return hrefMatch[1].trim()

  const labelMatch = html.match(
    /class=["']pl["'][^>]*>\s*IMDb(?:链接)?\s*[:：]\s*<\/span>\s*(?:<[^>]+>\s*)*?(tt\d+)/i
  )
  return labelMatch?.[1]?.trim() ?? ''
}

export function extractImdbIdFromElement(infoNode: Element): string {
  const imdbLabel = findInfoLabel(infoNode, IMDB_INFO_LABELS)
  if (imdbLabel) {
    for (const sibling of getInfoLineSiblings(imdbLabel)) {
      if (sibling.nodeType === Node.ELEMENT_NODE) {
        const el = sibling as Element
        const anchor = el.tagName === 'A' ? el : el.querySelector('a[href*="imdb.com/title/"]')
        const hrefMatch = anchor?.getAttribute('href')?.match(/\/title\/(tt\d+)/i)
        if (hrefMatch?.[1]) return hrefMatch[1]
      }
      const textMatch = sibling.textContent?.match(IMDB_ID_INLINE_PATTERN)
      if (textMatch?.[1]) return textMatch[1]
    }
  }

  return extractImdbIdFromHtml(infoNode.innerHTML)
}

function hasTvSeriesJsonLd(doc: Document): boolean {
  const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))
  for (const script of scripts) {
    const raw = script.textContent?.trim()
    if (!raw) continue
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      if (parsed['@type'] === 'TVSeries') return true
    } catch {
      // Ignore invalid JSON-LD blocks
    }
  }
  return false
}

export function detectTvShow(doc: Document = document): boolean {
  if (doc.querySelector('#season') || doc.querySelector('.episode_list')) {
    return true
  }

  const infoNode = doc.getElementById('info')
  if (infoNode) {
    const labels = Array.from(infoNode.querySelectorAll('span.pl'))
    for (const span of labels) {
      if (TV_INFO_LABELS.has(normalizeInfoLabel(span.textContent ?? ''))) {
        return true
      }
    }
  }

  return hasTvSeriesJsonLd(doc)
}

export function extractTitle(doc: Document = document): string {
  const reviewed = doc.querySelector('[property="v:itemreviewed"]')?.textContent?.trim()
  if (reviewed) return reviewed

  const h1 = doc.querySelector('#content h1')
  if (!h1) return ''

  const clone = h1.cloneNode(true) as HTMLElement
  clone.querySelector('.year')?.remove()
  return clone.textContent?.trim() ?? ''
}

export function collectRuntimeLineText(runtimeNode: Element): string {
  const before: string[] = []
  for (let prev = runtimeNode.previousSibling; prev; prev = prev.previousSibling) {
    if (isInfoLineBoundary(prev)) break
    before.unshift(prev.textContent ?? '')
  }

  const after: string[] = []
  for (let next = runtimeNode.nextSibling; next; next = next.nextSibling) {
    if (isInfoLineBoundary(next)) break
    after.push(next.textContent ?? '')
  }

  return [...before, runtimeNode.textContent ?? '', ...after].join('')
}

export function detectCastrate(root: ParentNode = document): boolean {
  const runtimeNode = root.querySelector('[property="v:runtime"]')
  if (runtimeNode) {
    return collectRuntimeLineText(runtimeNode).includes('中国大陆')
  }

  const runtimeLabel = findInfoLabel(root, RUNTIME_INFO_LABELS)
  if (!runtimeLabel) return false

  const lineText = getInfoLineSiblings(runtimeLabel)
    .map((node) => node.textContent ?? '')
    .join('')
  return lineText.includes('中国大陆')
}

export async function fetchFirstSeasonImdbId(
  params: { doubanId: string; imdbId: string },
  doc: Document = document,
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  const seasonSelect = doc.getElementById('season')
  if (!(seasonSelect instanceof HTMLSelectElement)) {
    return params.imdbId
  }

  const options = Array.from(seasonSelect.options)
  const firstSeasonOption =
    options.find((opt) => /^(?:第\s*)?1(?:\s*季)?$/.test(opt.textContent?.trim() ?? '')) ??
    options[0]

  const firstSeasonId = firstSeasonOption?.value?.trim()
  if (!firstSeasonId || firstSeasonId === params.doubanId) {
    return params.imdbId
  }

  try {
    const response = await fetchImpl(`https://movie.douban.com/subject/${firstSeasonId}/`)
    if (!response.ok) return params.imdbId
    const html = await response.text()
    return extractImdbIdFromHtml(html) || params.imdbId
  } catch {
    return params.imdbId
  }
}

export function getDoubanInfo(
  doc: Document = document,
  pathname: string = window.location.pathname
): DoubanInfo | null {
  const infoNode = doc.getElementById('info')
  if (!infoNode) return null

  const doubanId = extractDoubanId(pathname)
  const imdbId = extractImdbIdFromElement(infoNode)
  const isTvShow = detectTvShow(doc)
  const title = extractTitle(doc)
  const isCastrate = detectCastrate(infoNode)

  return {
    doubanId,
    imdbId,
    isTvShow,
    title,
    isCastrate,
    getFirstSeasonImdbId: () => fetchFirstSeasonImdbId({ doubanId, imdbId }, doc),
  }
}
