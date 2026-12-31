import { describe, expect, it, vi } from 'vitest'
import { getDefaultEnabledSiteIds } from '../src/content/search-links'
import {
  SETTINGS_STORAGE_KEY,
  createDefaultSettings,
  getSettings,
  normalizeSettings,
  updateSettings,
} from '../src/shared/settings'

describe('user settings', () => {
  it('defaults showDownloadLinks to true and enables default 2+2 sites', () => {
    const defaults = createDefaultSettings()
    expect(defaults.showDownloadLinks).toBe(true)
    expect(defaults.enabledSiteIds).toEqual(getDefaultEnabledSiteIds())

    expect(normalizeSettings(undefined)).toEqual(defaults)
    expect(normalizeSettings(null)).toEqual(defaults)
    expect(normalizeSettings({ showDownloadLinks: 'yes' })).toEqual(defaults)
    expect(
      normalizeSettings({
        showDownloadLinks: false,
        enabledSiteIds: ['nyaa', 'unknown-site', 'nyaa', 'subhd'],
      })
    ).toEqual({
      showDownloadLinks: false,
      enabledSiteIds: ['nyaa', 'subhd'],
    })
  })

  it('reads and updates both master toggle and per-site selection cleanly', async () => {
    let saved: unknown
    const read = vi.fn(async () => saved)
    const write = vi.fn(async (_key: string, value: unknown) => {
      saved = value
    })

    expect(await getSettings(read)).toEqual(createDefaultSettings())

    const updatedSites = await updateSettings(
      { enabledSiteIds: ['thepiratebay', 'nyaa', 'zimuku'] },
      { read, write }
    )
    expect(updatedSites).toEqual({
      showDownloadLinks: true,
      enabledSiteIds: ['thepiratebay', 'nyaa', 'zimuku'],
    })
    expect(write).toHaveBeenCalledWith(SETTINGS_STORAGE_KEY, updatedSites)

    const disabled = await updateSettings({ showDownloadLinks: false }, { read, write })
    expect(disabled).toEqual({
      showDownloadLinks: false,
      enabledSiteIds: ['thepiratebay', 'nyaa', 'zimuku'],
    })
  })
})
