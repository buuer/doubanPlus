import { describe, expect, it, vi } from 'vitest'
import {
  publishChromeItem,
  refreshAccessToken,
  uploadChromePackage,
} from '../scripts/publish-chrome.mjs'

function mockResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response
}

describe('Chrome Web Store API v2 publisher', () => {
  it('refreshes OAuth access token using refresh_token grant', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockResponse(200, { access_token: 'ya29.token' }))

    const token = await refreshAccessToken(
      { clientId: 'cid', clientSecret: 'csec', refreshToken: 'rtok' },
      fetchMock as unknown as typeof fetch
    )

    expect(token).toBe('ya29.token')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://oauth2.googleapis.com/token',
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('uploads package and polls fetchStatus when uploadState is IN_PROGRESS', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockResponse(200, { uploadState: 'IN_PROGRESS' }))
      .mockResolvedValueOnce(mockResponse(200, { lastAsyncUploadState: 'IN_PROGRESS' }))
      .mockResolvedValueOnce(mockResponse(200, { lastAsyncUploadState: 'SUCCEEDED' }))
    const sleep = vi.fn(async () => {})

    const res = await uploadChromePackage({
      publisherId: 'pub-123',
      extensionId: 'immcnbkcmdmhnaklnemeeaadpfphcfmd',
      accessToken: 'tok',
      zipBuffer: new Uint8Array([80, 75, 3, 4]),
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep,
    })

    expect(res).toEqual({ lastAsyncUploadState: 'SUCCEEDED' })
    expect(sleep).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://chromewebstore.googleapis.com/upload/v2/publishers/pub-123/items/immcnbkcmdmhnaklnemeeaadpfphcfmd:upload'
    )
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://chromewebstore.googleapis.com/v2/publishers/pub-123/items/immcnbkcmdmhnaklnemeeaadpfphcfmd:fetchStatus'
    )
  })

  it('publishes uploaded package with DEFAULT_PUBLISH', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockResponse(200, { state: 'PENDING_REVIEW' }))

    const res = await publishChromeItem({
      publisherId: 'pub-123',
      extensionId: 'immcnbkcmdmhnaklnemeeaadpfphcfmd',
      accessToken: 'tok',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    expect(res).toEqual({ state: 'PENDING_REVIEW' })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://chromewebstore.googleapis.com/v2/publishers/pub-123/items/immcnbkcmdmhnaklnemeeaadpfphcfmd:publish',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ publishType: 'DEFAULT_PUBLISH' }),
      })
    )
  })

  it('throws descriptive error when API returns HTTP error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockResponse(400, { error: { code: 400, message: 'INVALID_PACKAGE' } }))

    await expect(
      uploadChromePackage({
        publisherId: 'pub-123',
        extensionId: 'ext-1',
        accessToken: 'tok',
        zipBuffer: new Uint8Array([1, 2]),
        fetchImpl: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toThrow('Chrome Web Store upload failed (400)')
  })
})
