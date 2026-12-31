import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))

const ICONS = {
  16: 'images/16.png',
  48: 'images/48.png',
  128: 'images/128.png',
}

/**
 * @param {'chrome' | 'firefox'} target
 */
export function createManifest(target) {
  const baseManifest = {
    manifest_version: 3,
    name: 'douban Plus',
    version: pkg.version,
    description: '豆瓣电影 资源下载, IMDB评分, MPAA 分级',
    icons: ICONS,
    action: {
      default_icon: ICONS,
      default_popup: 'popup.html',
    },
    content_scripts: [
      {
        matches: ['*://movie.douban.com/subject/*'],
        js: ['content.js'],
        run_at: 'document_idle',
      },
    ],
    permissions: ['storage'],
    host_permissions: ['*://www.imdb.com/*'],
  }

  if (target === 'firefox') {
    return {
      ...baseManifest,
      background: {
        scripts: ['background.js'],
      },
      browser_specific_settings: {
        gecko: {
          id: '{c3cd7c00-d6c1-4509-b6bb-d767fd51ab56}',
          strict_min_version: '140.0',
          data_collection_permissions: {
            required: ['none'],
          },
        },
        gecko_android: {
          strict_min_version: '142.0',
        },
      },
    }
  }

  return {
    ...baseManifest,
    minimum_chrome_version: '109',
    background: {
      service_worker: 'background.js',
    },
  }
}
