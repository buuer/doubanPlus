export interface FetchTextRequest {
  type: 'FETCH_TEXT'
  url: string
}

export type ExtensionRequest = FetchTextRequest

export type FetchTextResponse = { ok: true; data: string } | { ok: false; error: string }

export function isFetchTextRequest(value: unknown): value is FetchTextRequest {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<string, unknown>).type === 'FETCH_TEXT' &&
    typeof (value as Record<string, unknown>).url === 'string'
  )
}
