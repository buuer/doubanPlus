export type DomChild = string | Node | null | undefined | false

export interface CreateElementOptions<K extends keyof HTMLElementTagNameMap> {
  tag: K
  attrs?: Record<string, string | undefined>
  children?: DomChild | DomChild[]
}

export function createElement<K extends keyof HTMLElementTagNameMap>(
  options: CreateElementOptions<K>,
  doc: Document = document
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(options.tag)

  if (options.attrs) {
    for (const [key, value] of Object.entries(options.attrs)) {
      if (value !== undefined) {
        el.setAttribute(key, value)
      }
    }
  }

  if (options.children !== undefined) {
    const items = Array.isArray(options.children) ? options.children : [options.children]
    for (const child of items) {
      if (child === null || child === undefined || child === false) continue
      if (typeof child === 'string') {
        el.appendChild(doc.createTextNode(child))
      } else {
        el.appendChild(child)
      }
    }
  }

  return el
}

export interface CreateExternalLinkOptions {
  href: string
  text?: string
  attrs?: Record<string, string | undefined>
}

export function createExternalLink(
  options: CreateExternalLinkOptions,
  doc: Document = document
): HTMLAnchorElement {
  return createElement(
    {
      tag: 'a',
      attrs: {
        href: options.href,
        target: '_blank',
        rel: 'noopener noreferrer nofollow',
        ...options.attrs,
      },
      children: options.text ?? options.href,
    },
    doc
  )
}

export function insertAfter(
  newNode: Node,
  target: string | Element | null,
  doc: Document = document
): boolean {
  const targetEl = typeof target === 'string' ? doc.querySelector(target) : target
  if (!targetEl?.parentNode) return false

  targetEl.parentNode.insertBefore(newNode, targetEl.nextSibling)
  return true
}

export function removeElement(selector: string, root: ParentNode = document): void {
  root.querySelector(selector)?.remove()
}

export function openExternalLink(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer')
}
