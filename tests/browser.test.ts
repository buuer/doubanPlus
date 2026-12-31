import { afterEach, describe, expect, it, vi } from 'vitest'
import { getStorage, onMessage, sendMessage, setStorage } from '../src/shared/browser'

const originalBrowser = globalThis.browser
const originalChrome = globalThis.chrome

afterEach(() => {
  globalThis.browser = originalBrowser
  globalThis.chrome = originalChrome
})

describe('cross-browser WebExtension API adapter', () => {
  it('uses Promise-based browser namespace on Firefox', async () => {
    const listeners: Array<(...args: unknown[]) => unknown> = []
    const store = new Map<string, unknown>()

    globalThis.chrome = undefined
    globalThis.browser = {
      runtime: {
        id: 'firefox-ext',
        sendMessage: vi.fn(async (msg) => ({ echo: msg })),
        onMessage: {
          addListener: (fn: unknown) => listeners.push(fn as (...args: unknown[]) => unknown),
          removeListener: vi.fn(),
        },
      },
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store.get(key) })),
          set: vi.fn(async (items: Record<string, unknown>) => {
            for (const [k, v] of Object.entries(items)) store.set(k, v)
          }),
        },
      },
    } as unknown as typeof globalThis.browser

    await setStorage('k', { a: 1 })
    expect(await getStorage<{ a: number }>('k')).toEqual({ a: 1 })
    expect(await sendMessage({ type: 'PING' })).toEqual({ echo: { type: 'PING' } })

    onMessage(async () => ({ ok: true }))
    const listenerResult = listeners[0]?.({}, {}, vi.fn())
    expect(listenerResult).toBeInstanceOf(Promise)
    expect(await listenerResult).toEqual({ ok: true })
  })

  it('uses callback-based chrome namespace and returns true for async handlers on Chrome', async () => {
    const listeners: Array<(...args: unknown[]) => unknown> = []
    const store = new Map<string, unknown>()

    globalThis.browser = undefined
    globalThis.chrome = {
      runtime: {
        id: 'chrome-ext',
        lastError: undefined,
        sendMessage: vi.fn((msg, cb) => cb({ echo: msg })),
        onMessage: {
          addListener: (fn: unknown) => listeners.push(fn as (...args: unknown[]) => unknown),
          removeListener: vi.fn(),
        },
      },
      storage: {
        local: {
          get: vi.fn((key: string, cb) => cb({ [key]: store.get(key) })),
          set: vi.fn((items: Record<string, unknown>, cb) => {
            for (const [k, v] of Object.entries(items)) store.set(k, v)
            cb()
          }),
        },
      },
    } as unknown as typeof globalThis.chrome

    await setStorage('k', { b: 2 })
    expect(await getStorage<{ b: number }>('k')).toEqual({ b: 2 })
    expect(await sendMessage({ type: 'PING' })).toEqual({ echo: { type: 'PING' } })

    onMessage(async () => ({ ok: true, data: 'hello' }))
    const sendResponse = vi.fn()
    const keepAlive = listeners[0]?.({}, {}, sendResponse)
    expect(keepAlive).toBe(true)

    await Promise.resolve()
    expect(sendResponse).toHaveBeenCalledWith({ ok: true, data: 'hello' })
  })
})
