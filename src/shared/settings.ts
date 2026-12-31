import { getAllSites, getDefaultEnabledSiteIds } from '../content/search-links'
import { getStorage, onLocalStorageChanged, setStorage } from './browser'

export interface UserSettings {
  showDownloadLinks: boolean
  enabledSiteIds: string[]
}

export const SETTINGS_STORAGE_KEY = 'doubanPlusSettings'

export function createDefaultSettings(): UserSettings {
  return {
    showDownloadLinks: true,
    enabledSiteIds: getDefaultEnabledSiteIds(),
  }
}

export function normalizeSettings(raw: unknown): UserSettings {
  const defaults = createDefaultSettings()
  if (typeof raw !== 'object' || raw === null) {
    return defaults
  }

  const record = raw as Record<string, unknown>
  const validSiteIds = new Set(getAllSites().map((site) => site.id))

  let enabledSiteIds = defaults.enabledSiteIds
  if (Array.isArray(record.enabledSiteIds)) {
    enabledSiteIds = [
      ...new Set(
        record.enabledSiteIds.filter(
          (id): id is string => typeof id === 'string' && validSiteIds.has(id)
        )
      ),
    ]
  }

  return {
    showDownloadLinks:
      typeof record.showDownloadLinks === 'boolean'
        ? record.showDownloadLinks
        : defaults.showDownloadLinks,
    enabledSiteIds,
  }
}

export async function getSettings(
  read: (key: string) => Promise<unknown> = getStorage
): Promise<UserSettings> {
  try {
    const stored = await read(SETTINGS_STORAGE_KEY)
    return normalizeSettings(stored)
  } catch {
    return createDefaultSettings()
  }
}

export async function updateSettings(
  patch: Partial<UserSettings>,
  deps: {
    read?: (key: string) => Promise<unknown>
    write?: (key: string, value: UserSettings) => Promise<void>
  } = {}
): Promise<UserSettings> {
  const current = await getSettings(deps.read ?? getStorage)
  const next = normalizeSettings({ ...current, ...patch })
  await (deps.write ?? setStorage)(SETTINGS_STORAGE_KEY, next)
  return next
}

export function subscribeSettings(handler: (settings: UserSettings) => void): () => void {
  return onLocalStorageChanged(SETTINGS_STORAGE_KEY, (newValue) => {
    handler(normalizeSettings(newValue))
  })
}
