import { type SiteConfigEntry, getAllSites } from '../content/search-links'
import { getSettings, updateSettings } from '../shared/settings'

function createSiteChip(
  site: SiteConfigEntry,
  enabled: boolean,
  onToggle: (siteId: string, nextEnabled: boolean) => void
): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'chip'
  btn.dataset.siteId = site.id
  btn.setAttribute('aria-pressed', String(enabled))

  const check = document.createElement('span')
  check.className = 'chip-check'
  check.textContent = '✓'

  const label = document.createElement('span')
  label.textContent = site.name

  btn.append(check, label)
  btn.addEventListener('click', () => {
    const isPressed = btn.getAttribute('aria-pressed') === 'true'
    const nextEnabled = !isPressed
    btn.setAttribute('aria-pressed', String(nextEnabled))
    onToggle(site.id, nextEnabled)
  })

  return btn
}

async function initPopup(): Promise<void> {
  const toggle = document.getElementById('toggle-download-links')
  const sitesPanel = document.getElementById('sites-panel')
  const resourceContainer = document.getElementById('resource-sites')
  const subtitleContainer = document.getElementById('subtitle-sites')

  if (
    !(toggle instanceof HTMLInputElement) ||
    !sitesPanel ||
    !resourceContainer ||
    !subtitleContainer
  ) {
    return
  }

  const settings = await getSettings()
  const enabledIds = new Set(settings.enabledSiteIds)

  const syncPanelState = (show: boolean) => {
    sitesPanel.classList.toggle('is-disabled', !show)
  }

  toggle.checked = settings.showDownloadLinks
  syncPanelState(settings.showDownloadLinks)

  toggle.addEventListener('change', () => {
    syncPanelState(toggle.checked)
    void updateSettings({ showDownloadLinks: toggle.checked })
  })

  const handleSiteToggle = (siteId: string, nextEnabled: boolean) => {
    if (nextEnabled) {
      enabledIds.add(siteId)
    } else {
      enabledIds.delete(siteId)
    }
    void updateSettings({ enabledSiteIds: [...enabledIds] })
  }

  for (const site of getAllSites()) {
    const chip = createSiteChip(site, enabledIds.has(site.id), handleSiteToggle)
    if (site.group === 'resource') {
      resourceContainer.appendChild(chip)
    } else {
      subtitleContainer.appendChild(chip)
    }
  }
}

void initPopup()
