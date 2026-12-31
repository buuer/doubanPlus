import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const CWS_API_BASE = 'https://chromewebstore.googleapis.com'
const DEFAULT_EXTENSION_ID = 'immcnbkcmdmhnaklnemeeaadpfphcfmd'
const MAX_POLL_ATTEMPTS = 24
const POLL_INTERVAL_MS = 5_000

/**
 * @param {Response} response
 */
async function readJsonSafe(response) {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { raw: text }
  }
}

/**
 * @param {{ clientId: string; clientSecret: string; refreshToken: string }} creds
 * @param {typeof fetch} [fetchImpl]
 */
export async function refreshAccessToken(creds, fetchImpl = fetch) {
  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    refresh_token: creds.refreshToken,
    grant_type: 'refresh_token',
  })

  const response = await fetchImpl(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  const data = await readJsonSafe(response)

  if (!response.ok || typeof data.access_token !== 'string') {
    throw new Error(
      `Failed to refresh Google OAuth access token (${response.status}): ${JSON.stringify(data)}`
    )
  }

  return data.access_token
}

/**
 * @param {{
 *   publisherId: string
 *   extensionId: string
 *   accessToken: string
 *   zipBuffer: Uint8Array
 *   fetchImpl?: typeof fetch
 *   sleep?: (ms: number) => Promise<void>
 * }} options
 */
export async function uploadChromePackage({
  publisherId,
  extensionId,
  accessToken,
  zipBuffer,
  fetchImpl = fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  const resource = `publishers/${encodeURIComponent(publisherId)}/items/${encodeURIComponent(extensionId)}`
  const uploadUrl = `${CWS_API_BASE}/upload/v2/${resource}:upload`

  const uploadRes = await fetchImpl(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/zip',
    },
    body: zipBuffer,
  })
  const uploadData = await readJsonSafe(uploadRes)

  if (!uploadRes.ok) {
    throw new Error(
      `Chrome Web Store upload failed (${uploadRes.status}): ${JSON.stringify(uploadData)}`
    )
  }

  if (uploadData.uploadState === 'SUCCEEDED') {
    return uploadData
  }

  if (uploadData.uploadState !== 'IN_PROGRESS') {
    throw new Error(`Unexpected Chrome Web Store uploadState: ${JSON.stringify(uploadData)}`)
  }

  const statusUrl = `${CWS_API_BASE}/v2/${resource}:fetchStatus`
  for (let attempt = 1; attempt <= MAX_POLL_ATTEMPTS; attempt++) {
    await sleep(POLL_INTERVAL_MS)
    const statusRes = await fetchImpl(statusUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const statusData = await readJsonSafe(statusRes)

    if (!statusRes.ok) {
      throw new Error(
        `Chrome Web Store fetchStatus failed (${statusRes.status}): ${JSON.stringify(statusData)}`
      )
    }

    if (statusData.lastAsyncUploadState === 'SUCCEEDED') {
      return statusData
    }
    if (statusData.lastAsyncUploadState === 'FAILED') {
      throw new Error(`Chrome Web Store async upload failed: ${JSON.stringify(statusData)}`)
    }
  }

  throw new Error('Timed out waiting for Chrome Web Store async upload to complete')
}

/**
 * @param {{
 *   publisherId: string
 *   extensionId: string
 *   accessToken: string
 *   publishType?: 'DEFAULT_PUBLISH' | 'STAGED_PUBLISH'
 *   fetchImpl?: typeof fetch
 * }} options
 */
export async function publishChromeItem({
  publisherId,
  extensionId,
  accessToken,
  publishType = 'DEFAULT_PUBLISH',
  fetchImpl = fetch,
}) {
  const resource = `publishers/${encodeURIComponent(publisherId)}/items/${encodeURIComponent(extensionId)}`
  const publishUrl = `${CWS_API_BASE}/v2/${resource}:publish`

  const response = await fetchImpl(publishUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ publishType }),
  })
  const data = await readJsonSafe(response)

  if (!response.ok) {
    throw new Error(`Chrome Web Store publish failed (${response.status}): ${JSON.stringify(data)}`)
  }

  return data
}

async function main() {
  const publisherId = process.env.CHROME_PUBLISHER_ID?.trim()
  const extensionId = process.env.CHROME_EXTENSION_ID?.trim() || DEFAULT_EXTENSION_ID
  const clientId = process.env.CHROME_CLIENT_ID?.trim()
  const clientSecret = process.env.CHROME_CLIENT_SECRET?.trim()
  const refreshToken = process.env.CHROME_REFRESH_TOKEN?.trim()

  const missing = [
    ['CHROME_PUBLISHER_ID', publisherId],
    ['CHROME_CLIENT_ID', clientId],
    ['CHROME_CLIENT_SECRET', clientSecret],
    ['CHROME_REFRESH_TOKEN', refreshToken],
  ]
    .filter(([, val]) => !val)
    .map(([name]) => name)

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
  }

  const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))
  const zipPath =
    process.env.CHROME_ZIP_PATH?.trim() ||
    resolve(process.cwd(), `web-ext-artifacts/chrome/douban_plus-${pkg.version}.zip`)
  const zipBuffer = readFileSync(zipPath)

  console.log('[chrome] Refreshing OAuth access token...')
  const accessToken = await refreshAccessToken({ clientId, clientSecret, refreshToken })

  console.log(`[chrome] Uploading ${zipPath} for item ${extensionId}...`)
  const uploadResult = await uploadChromePackage({
    publisherId,
    extensionId,
    accessToken,
    zipBuffer,
  })
  console.log(`[chrome] Upload succeeded (crxVersion=${uploadResult.crxVersion ?? pkg.version})`)

  console.log(`[chrome] Submitting item ${extensionId} for publishing...`)
  const publishResult = await publishChromeItem({ publisherId, extensionId, accessToken })
  console.log(`[chrome] Publish submitted (state=${publishResult.state ?? 'UNKNOWN'})`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
