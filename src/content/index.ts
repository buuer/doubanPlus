import {
  type UserSettings,
  getSettings,
  subscribeSettings,
  updateSettings,
} from '../shared/settings'
import { type DoubanInfo, getDoubanInfo, isValidImdbId } from './douban'
import { getImdbInfo, getMpaaInfo } from './imdb'
import { getEnabledSearchLinks } from './search-links'
import {
  enhanceImdbLink,
  formatVotesCount,
  removeDownloadSection,
  renderCastrateWarning,
  renderDownloadSection,
  renderImdbRating,
  renderMpaaRating,
} from './ui'

function syncDownloadSection(doubanInfo: DoubanInfo, settings: UserSettings): void {
  if (!settings.showDownloadLinks) {
    removeDownloadSection()
    return
  }

  const searchLinks = getEnabledSearchLinks(settings.enabledSiteIds)
  if (searchLinks.length === 0) {
    removeDownloadSection()
    return
  }

  renderDownloadSection({
    doubanInfo,
    searchLinks,
    onHide: () => {
      removeDownloadSection()
      void updateSettings({ showDownloadLinks: false })
    },
  })
}

async function main(): Promise<void> {
  const doubanInfo = getDoubanInfo()
  if (!doubanInfo) return

  renderCastrateWarning(doubanInfo.isCastrate)
  enhanceImdbLink()
  formatVotesCount()

  const settings = await getSettings()
  syncDownloadSection(doubanInfo, settings)

  subscribeSettings((nextSettings) => {
    syncDownloadSection(doubanInfo, nextSettings)
  })

  if (isValidImdbId(doubanInfo.imdbId)) {
    try {
      const imdbInfo = await getImdbInfo(doubanInfo.imdbId)
      if (imdbInfo) {
        renderImdbRating(imdbInfo)
        renderMpaaRating(imdbInfo.imdbId, getMpaaInfo(imdbInfo.parentalguide))
      }
    } catch (error: unknown) {
      console.error('[doubanPlus] Failed to load IMDb info:', error)
    }
  }
}

void main().catch((error: unknown) => {
  console.error('[doubanPlus] Unexpected error:', error)
})
