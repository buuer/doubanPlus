import { createElement, createExternalLink, insertAfter, removeElement } from '../shared/dom'
import { type DoubanInfo, findInfoLabel, getInfoLineSiblings, isValidImdbId } from './douban'
import type { ImdbInfo, MpaaInfo } from './imdb'
import { type SearchLinkItem, isSearchLinkDivider, resolveSearchLinkUrl } from './search-links'

const IMDB_TITLE_BASE_URL = 'https://www.imdb.com/title/'
const STYLE_ELEMENT_ID = 'douban-plus-style'

const SCOPED_CSS = `
.asideDownloadEL {
  margin-bottom: 32px;
}
.asideDownloadEL .douban-plus-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 12px;
  font-size: 16px;
  font-weight: 400;
  color: #007722;
}
.asideDownloadEL .douban-plus-header i {
  font-style: normal;
}
.asideDownloadEL .douban-plus-hide-btn {
  border: none;
  background: transparent;
  color: #999;
  font-size: 12px;
  cursor: pointer;
  padding: 0 4px;
  line-height: 1.4;
}
.asideDownloadEL .douban-plus-hide-btn:hover {
  color: #37a;
  text-decoration: underline;
}
.asideDownloadEL .douban-plus-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.asideDownloadEL .douban-plus-links a {
  display: inline-block;
  padding: 2px 10px;
  background: #f5f5f5;
  border-radius: 2px;
  color: #37a;
  text-decoration: none;
  font-size: 13px;
  line-height: 1.6;
}
.asideDownloadEL .douban-plus-links a:hover {
  background: #e8e8e8;
  color: #37a;
}
.asideDownloadEL .douban-plus-divider {
  flex-basis: 100%;
  height: 0;
  margin: 2px 0;
  border-bottom: 1px dashed #ddd;
}
`.trim()

function ensureScopedStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ELEMENT_ID)) return
  const styleEl = createElement(
    {
      tag: 'style',
      attrs: { id: STYLE_ELEMENT_ID },
      children: SCOPED_CSS,
    },
    doc
  )
  ;(doc.head ?? doc.documentElement).appendChild(styleEl)
}

export function renderCastrateWarning(isCastrate: boolean, doc: Document = document): void {
  if (!isCastrate) return

  removeElement('.castrateNode', doc)

  const warningNode = createElement(
    {
      tag: 'span',
      attrs: { class: 'castrateNode', style: 'color: red;' },
      children: ' ✂ 删减预警 ',
    },
    doc
  )

  const runtimeEl = doc.querySelector('[property="v:runtime"]')
  if (runtimeEl) {
    insertAfter(warningNode, runtimeEl, doc)
    return
  }

  const infoNode = doc.getElementById('info')
  if (!infoNode) return

  const runtimeLabel = findInfoLabel(infoNode, ['片长', '单集片长'])
  if (!runtimeLabel) return

  const siblings = getInfoLineSiblings(runtimeLabel)
  const anchor = [...siblings].reverse().find((node) => (node.textContent ?? '').trim() !== '')
  if (anchor?.parentNode) {
    anchor.parentNode.insertBefore(warningNode, anchor.nextSibling)
  } else {
    insertAfter(warningNode, runtimeLabel, doc)
  }
}

export function enhanceImdbLink(doc: Document = document): HTMLAnchorElement | null {
  const infoNode = doc.getElementById('info')
  if (!infoNode) return null

  const imdbLabel = findInfoLabel(infoNode, ['IMDb', 'IMDb链接'])
  if (!imdbLabel) return null

  const siblings = getInfoLineSiblings(imdbLabel)

  for (const sibling of siblings) {
    if (sibling.nodeType === Node.ELEMENT_NODE) {
      const el = sibling as Element
      const existingAnchor =
        el instanceof HTMLAnchorElement
          ? el
          : el.querySelector<HTMLAnchorElement>('a[href*="imdb.com/title/"]')
      if (existingAnchor?.href.includes('imdb.com/title/')) {
        return existingAnchor
      }
    }
  }

  for (const sibling of siblings) {
    const text = sibling.textContent ?? ''
    const match = text.match(/\b(tt\d+)\b/i)
    const imdbId = match?.[1]
    if (!imdbId || !isValidImdbId(imdbId)) continue

    const imdbLink = createExternalLink(
      {
        href: `${IMDB_TITLE_BASE_URL}${imdbId}`,
        text: imdbId,
        attrs: { style: 'margin-left: 5px;' },
      },
      doc
    )

    sibling.parentNode?.replaceChild(imdbLink, sibling)
    return imdbLink
  }

  return null
}

export function formatVotesCount(doc: Document = document): void {
  const votesEl =
    doc.querySelector('.rating_sum [property="v:votes"]') ??
    doc.querySelector('#interest_sectl [property="v:votes"]') ??
    doc.querySelector('.rating_people span')

  if (!votesEl) return

  const rawText = votesEl.textContent?.trim() ?? ''
  if (!/^\d{4,}$/.test(rawText)) return

  votesEl.textContent = Number(rawText).toLocaleString('en-US')
}

export function renderImdbRating(
  imdbInfo: Pick<ImdbInfo, 'ratingValue' | 'ratingCount'>,
  doc: Document = document
): void {
  if (!imdbInfo.ratingValue) return

  removeElement('.imdbRatingDom', doc)

  const children: Array<Node | string> = [
    createElement(
      {
        tag: 'span',
        attrs: { style: 'color: #ffac2d; margin: 0 5px;' },
        children: `${imdbInfo.ratingValue} ★`,
      },
      doc
    ),
  ]

  if (imdbInfo.ratingCount) {
    children.push(
      createElement(
        {
          tag: 'span',
          children: `${imdbInfo.ratingCount}人评价`,
        },
        doc
      )
    )
  }

  const ratingDom = createElement(
    {
      tag: 'span',
      attrs: { class: 'imdbRatingDom' },
      children,
    },
    doc
  )

  const targetLink =
    doc.querySelector('#info a[href*="imdb.com/title/"]') ??
    doc.querySelector("a[href^='https://www.imdb.com']")

  insertAfter(ratingDom, targetLink, doc)
}

export function renderMpaaRating(
  imdbId: string,
  mpaa: MpaaInfo | null,
  doc: Document = document
): void {
  if (!mpaa || !imdbId) return

  const infoNode = doc.querySelector('#info')
  if (!infoNode) return

  removeElement('.MPAADom', doc)

  const mpaaDom = createElement(
    {
      tag: 'div',
      attrs: { class: 'MPAADom' },
      children: [
        createElement({ tag: 'span', attrs: { class: 'pl' }, children: 'MPAA评级:' }, doc),
        createExternalLink(
          {
            href: `${IMDB_TITLE_BASE_URL}${imdbId}/parentalguide`,
            text: mpaa.label,
            attrs: { title: mpaa.description, style: 'margin-left: 5px;' },
          },
          doc
        ),
      ],
    },
    doc
  )

  infoNode.appendChild(mpaaDom)
}

export function removeDownloadSection(doc: Document = document): void {
  removeElement('.asideDownloadEL', doc)
}

export interface RenderDownloadSectionOptions {
  doubanInfo: Pick<DoubanInfo, 'imdbId' | 'isTvShow' | 'title'>
  searchLinks: readonly SearchLinkItem[]
  onHide?: () => void
}

function mountDownloadSection(section: HTMLElement, doc: Document): void {
  const doulist = doc.querySelector('#subject-doulist')
  if (doulist) {
    insertAfter(section, doulist, doc)
    return
  }

  const tags = doc.querySelector('.aside .tags')
  if (tags) {
    insertAfter(section, tags, doc)
    return
  }

  const grayAd = doc.querySelector('.aside .gray_ad')
  if (grayAd) {
    insertAfter(section, grayAd, doc)
    return
  }

  const aside = doc.querySelector('.aside')
  if (aside) {
    aside.appendChild(section)
  }
}

export function renderDownloadSection(
  { doubanInfo, searchLinks, onHide }: RenderDownloadSectionOptions,
  doc: Document = document
): void {
  if (searchLinks.length === 0) return

  const linkNodes: HTMLElement[] = []
  for (const item of searchLinks) {
    if (isSearchLinkDivider(item)) {
      const lastNode = linkNodes.at(-1)
      if (lastNode && !lastNode.classList.contains('douban-plus-divider')) {
        linkNodes.push(
          createElement(
            {
              tag: 'div',
              attrs: { class: 'douban-plus-divider' },
            },
            doc
          )
        )
      }
      continue
    }

    const resolvedUrl = resolveSearchLinkUrl(item.link, {
      title: doubanInfo.title,
      imdbId: doubanInfo.imdbId,
    })
    if (!resolvedUrl) continue

    linkNodes.push(createExternalLink({ href: resolvedUrl, text: item.name }, doc))
  }

  while (linkNodes.at(-1)?.classList.contains('douban-plus-divider')) {
    linkNodes.pop()
  }

  if (linkNodes.length === 0) return

  ensureScopedStyles(doc)
  removeDownloadSection(doc)

  const hideButton = onHide
    ? createElement(
        {
          tag: 'button',
          attrs: {
            type: 'button',
            class: 'douban-plus-hide-btn',
            title: '隐藏下载链接（可在扩展图标中重新开启）',
          },
          children: '隐藏',
        },
        doc
      )
    : null

  if (hideButton && onHide) {
    hideButton.addEventListener('click', () => {
      onHide()
    })
  }

  const section = createElement(
    {
      tag: 'div',
      attrs: { class: 'asideDownloadEL' },
      children: [
        createElement(
          {
            tag: 'h2',
            attrs: { class: 'douban-plus-header' },
            children: [
              createElement(
                {
                  tag: 'span',
                  children: [
                    createElement({ tag: 'i', children: '下载链接' }, doc),
                    createElement({ tag: 'span', children: ' · · · · · ·' }, doc),
                  ],
                },
                doc
              ),
              hideButton,
            ],
          },
          doc
        ),
        createElement(
          {
            tag: 'div',
            attrs: { class: 'tags-body douban-plus-links' },
            children: linkNodes,
          },
          doc
        ),
      ],
    },
    doc
  )

  mountDownloadSection(section, doc)
}
