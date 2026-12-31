import { sendMessage } from '../shared/browser'
import type { FetchTextRequest, FetchTextResponse } from '../shared/messages'

export async function fetchTextViaBackground(url: string): Promise<string> {
  const request: FetchTextRequest = { type: 'FETCH_TEXT', url }
  const response = await sendMessage<FetchTextResponse | undefined>(request)

  if (!response) {
    throw new Error(`Empty response from background while fetching ${url}`)
  }

  if (!response.ok) {
    throw new Error(response.error)
  }

  return response.data
}
