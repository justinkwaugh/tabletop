import emojiRegex from 'emoji-regex'

export function textSplit(text: string): string[] {
    const splitText = text.trim().split('\n')
    for (let i = 0; i < splitText.length; i++) {
        if (splitText[i].length === 0) {
            splitText[i] = '\u00A0'
        }
    }

    return splitText
}

/** A line's runs of text and its emoji, each saying whether it is an emoji. */
export function getSpansForText(text: string): [string, boolean][] {
    const spans: [string, boolean][] = []
    const matches = text.matchAll(emojiRegex())
    let lastMatchIndex = 0
    for (const match of matches) {
        const emoji = match[0]
        const index = match.index
        const before = text.slice(lastMatchIndex, index)
        if (before.length > 0) {
            spans.push([before, false])
        }
        spans.push([emoji, true])
        lastMatchIndex = index + emoji.length
    }

    const after = text.slice(lastMatchIndex)
    if (after.length > 0) {
        spans.push([after, false])
    }

    return spans
}
