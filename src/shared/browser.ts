export interface MessageSender {
  id?: string
  url?: string
}

export interface StorageChange {
  oldValue?: unknown
  newValue?: unknown
}

type StorageChangeListener = (changes: Record<string, StorageChange>, areaName: string) => void

type MessageListener = (
  message: unknown,
  sender: MessageSender,
  sendResponse: (response?: unknown) => void
) => boolean | Promise<unknown> | undefined

interface WebExtRuntime {
  id?: string
  lastError?: { message?: string }
  sendMessage: {
    (message: unknown): Promise<unknown>
    (message: unknown, callback: (response: unknown) => void): void
  }
  onMessage: {
    addListener: (listener: MessageListener) => void
    removeListener: (listener: MessageListener) => void
  }
}

interface WebExtStorageArea {
  get: {
    (keys: string): Promise<Record<string, unknown>>
    (keys: string, callback: (items: Record<string, unknown>) => void): void
  }
  set: {
    (items: Record<string, unknown>): Promise<void>
    (items: Record<string, unknown>, callback: () => void): void
  }
}

interface WebExtAPI {
  runtime: WebExtRuntime
  storage: {
    local: WebExtStorageArea
    onChanged?: {
      addListener: (listener: StorageChangeListener) => void
      removeListener: (listener: StorageChangeListener) => void
    }
  }
}

declare global {
  // eslint-disable-next-line no-var
  var browser: WebExtAPI | undefined
  // eslint-disable-next-line no-var
  var chrome: WebExtAPI | undefined
}

function isFirefoxBrowserApi(): boolean {
  return (
    typeof globalThis.browser !== 'undefined' && typeof globalThis.browser.runtime !== 'undefined'
  )
}

function getApi(): WebExtAPI {
  if (isFirefoxBrowserApi() && globalThis.browser) {
    return globalThis.browser
  }
  if (typeof globalThis.chrome !== 'undefined' && globalThis.chrome.runtime) {
    return globalThis.chrome
  }
  throw new Error('WebExtension API is not available in this environment')
}

export function getRuntimeId(): string | undefined {
  try {
    return getApi().runtime.id
  } catch {
    return undefined
  }
}

export function sendMessage<TResponse>(message: unknown): Promise<TResponse> {
  const api = getApi()

  if (isFirefoxBrowserApi()) {
    return api.runtime.sendMessage(message) as Promise<TResponse>
  }

  return new Promise<TResponse>((resolve, reject) => {
    api.runtime.sendMessage(message, (response) => {
      const lastError = api.runtime.lastError
      if (lastError) {
        reject(new Error(lastError.message ?? 'Unknown chrome.runtime.sendMessage error'))
        return
      }
      resolve(response as TResponse)
    })
  })
}

export type AsyncMessageHandler = (
  message: unknown,
  sender: MessageSender
) => Promise<unknown> | unknown

export function onMessage(handler: AsyncMessageHandler): () => void {
  const api = getApi()
  const usePromiseReturn = isFirefoxBrowserApi()

  const listener: MessageListener = (message, sender, sendResponse) => {
    const result = handler(message, sender)

    if (result instanceof Promise) {
      if (usePromiseReturn) {
        return result
      }

      result
        .then((resolved) => {
          sendResponse(resolved)
        })
        .catch((error: unknown) => {
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          })
        })
      return true
    }

    if (result !== undefined) {
      if (usePromiseReturn) {
        return Promise.resolve(result)
      }
      sendResponse(result)
    }

    return undefined
  }

  api.runtime.onMessage.addListener(listener)
  return () => api.runtime.onMessage.removeListener(listener)
}

export async function getStorage<T>(key: string): Promise<T | undefined> {
  const api = getApi()

  if (isFirefoxBrowserApi()) {
    const items = await api.storage.local.get(key)
    return items[key] as T | undefined
  }

  return new Promise<T | undefined>((resolve, reject) => {
    api.storage.local.get(key, (items) => {
      const lastError = api.runtime.lastError
      if (lastError) {
        reject(new Error(lastError.message ?? 'Unknown chrome.storage.local.get error'))
        return
      }
      resolve(items[key] as T | undefined)
    })
  })
}

export async function setStorage<T>(key: string, value: T): Promise<void> {
  const api = getApi()

  if (isFirefoxBrowserApi()) {
    await api.storage.local.set({ [key]: value })
    return
  }

  return new Promise<void>((resolve, reject) => {
    api.storage.local.set({ [key]: value }, () => {
      const lastError = api.runtime.lastError
      if (lastError) {
        reject(new Error(lastError.message ?? 'Unknown chrome.storage.local.set error'))
        return
      }
      resolve()
    })
  })
}

export function onLocalStorageChanged(
  key: string,
  handler: (newValue: unknown, oldValue: unknown) => void
): () => void {
  let api: WebExtAPI
  try {
    api = getApi()
  } catch {
    return () => {}
  }

  const onChanged = api.storage.onChanged
  if (!onChanged) return () => {}

  const listener: StorageChangeListener = (changes, areaName) => {
    if (areaName !== 'local') return
    const change = changes[key]
    if (!change) return
    handler(change.newValue, change.oldValue)
  }

  onChanged.addListener(listener)
  return () => onChanged.removeListener(listener)
}
