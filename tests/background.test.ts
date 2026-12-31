import { describe, expect, it, vi } from 'vitest'
import { handleFetchText, isAllowedFetchUrl } from '../src/background/fetch-handler'

describe('background fetch handler', () => {
  it('allows only HTTPS requests to www.imdb.com', () => {
    expect(isAllowedFetchUrl('https://www.imdb.com/title/tt0111161/')).toBe(true)

    expect(
      isAllowedFetchUrl('https://raw.githubusercontent.com/buuer/doubanPlus/master/src/config.json')
    ).toBe(false)
    expect(isAllowedFetchUrl('http://www.imdb.com/title/tt0111161/')).toBe(false)
    expect(isAllowedFetchUrl('https://evil.example.com/payload')).toBe(false)
    expect(isAllowedFetchUrl('file:///etc/passwd')).toBe(false)
    expect(isAllowedFetchUrl('not-a-url')).toBe(false)
  })

  it('returns fetched text on success and structured errors on failure', async () => {
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => '<html>ok</html>',
    })

    const okResult = await handleFetchText(
      'https://www.imdb.com/title/tt0111161/',
      okFetch as unknown as typeof fetch
    )
    expect(okResult).toEqual({ ok: true, data: '<html>ok</html>' })

    const notFoundFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    })
    const errResult = await handleFetchText(
      'https://www.imdb.com/title/tt0000000/',
      notFoundFetch as unknown as typeof fetch
    )
    expect(errResult).toEqual({ ok: false, error: 'Request failed with status 404 Not Found' })

    const blockedResult = await handleFetchText('https://example.com/')
    expect(blockedResult.ok).toBe(false)
  })
})
