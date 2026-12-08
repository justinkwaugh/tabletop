import { expect } from 'vitest'

export function count(html: string, text: string): number {
    return html.split(text).length - 1
}

export function plainText(markup: string): string {
    return markup
        .replace(/<title>.*?<\/title>|<!--.*?-->|<[^>]+>/gs, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

export function pieceMarkup(html: string, piece: string): string {
    const start = html.indexOf(`data-world="${piece}"`)
    expect(start, piece).toBeGreaterThan(-1)
    const end = html.indexOf('data-world=', start + 1)
    return html.slice(start, end === -1 ? undefined : end)
}

export function buttonNamed(markup: string, name: string): string {
    const tags = markup.match(/<button[^>]*>/g) ?? []
    const named = tags.filter((tag) => tag.includes(`aria-label="${name}"`))
    expect(named).toHaveLength(1)
    return named[0]
}
