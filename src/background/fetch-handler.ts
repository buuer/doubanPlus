import type { FetchTextResponse } from '../shared/messages'

const ALLOWED_FETCH_HOSTS = new Set(['www.imdb.com'])
const FETCH_TIMEOUT_MS = 15_000

export function isAllowedFetchUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:' && ALLOWED_FETCH_HOSTS.has(parsed.hostname)
  } catch {
    return false
  }
}

export async function handleFetchText(
  url: string,
  fetchImpl: typeof fetch = fetch
): Promise<FetchTextResponse> {
  if (!isAllowedFetchUrl(url)) {
    return { ok: false, error: `Blocked fetch to disallowed URL: ${url}` }
  }

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'Accept-Language': 'en-US,en;q=0.9',
      },
    })

    if (!response.ok) {
      return {
        ok: false,
        error: `Request failed with status ${response.status} ${response.statusText}`.trim(),
      }
    }

    const data = await response.text()
    return { ok: true, data }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}
