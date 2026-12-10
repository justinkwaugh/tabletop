import { termAlternation } from '../presentation/termAlternation.js'

export type ColoredPrivateName = { name: string; color: string }

export type PrivateSwatchPart = { text: string; color?: string }

export type PrivateSwatchParts = (text: string) => PrivateSwatchPart[]

/**
 * Splits text where it names a private, so each name can lead with its card's colour. The
 * longest name wins where one contains another, as a full name holds its short name.
 */
export function privateSwatchParts(names: readonly ColoredPrivateName[]): PrivateSwatchParts {
    const pattern = termAlternation(names.map(({ name }) => name))
    if (!pattern) return (text) => (text ? [{ text }] : [])
    const colors = new Map(names.map(({ name, color }) => [name, color]))
    const matcher = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, 'gu')
    return (text) => {
        const parts: PrivateSwatchPart[] = []
        let from = 0
        for (const match of text.matchAll(matcher)) {
            if (match.index > from) parts.push({ text: text.slice(from, match.index) })
            parts.push({ text: match[0], color: colors.get(match[0]) })
            from = match.index + match[0].length
        }
        if (from < text.length) parts.push({ text: text.slice(from) })
        return parts
    }
}

/** The name's first word, which keeps to the swatch's line, and the rest. */
export function leadingWord(name: string): [lead: string, rest: string] {
    const space = name.indexOf(' ')
    return space < 0 ? [name, ''] : [name.slice(0, space), name.slice(space)]
}
