// What a history line says, as words with the pyramids and cards it names among them, for the
// history to draw and the Undo list to say.

// A pyramid named in a line: in words ("their small pyramid"), after whose it is where a line says so
// beside its picture too ("Bob's").
export type PieceMention = { pieceId: number; words: string; whose?: string }
// A card named in a line, for a title that draws its cards there.
export type CardMention = { cardId: number; words: string }
export type Part = string | PieceMention | CardMention
export type Phrase = Part | readonly Part[]

const isParts = (phrase: Phrase): phrase is readonly Part[] => Array.isArray(phrase)

export function partsOf(phrase: Phrase): readonly Part[] {
    return isParts(phrase) ? phrase : [phrase]
}

export function wordsOf(phrase: Phrase): string {
    return partsOf(phrase)
        .map((part) => {
            if (typeof part === 'string') return part
            return 'whose' in part ? `${part.whose} ${part.words}` : part.words
        })
        .join('')
}

// A template of phrases, kept apart as its parts: say`destroyed ${piece}`.
export function say(texts: TemplateStringsArray, ...phrases: readonly Phrase[]): readonly Part[] {
    return texts
        .flatMap((text, index) => [text, ...partsOf(phrases[index] ?? '')])
        .filter((part) => part !== '')
}

// "A", "A and B", or "A, B, and C".
export function listed(phrases: readonly Phrase[]): readonly Part[] {
    return phrases.flatMap((phrase, index) => {
        const last = index === phrases.length - 1
        const before = index === 0 ? '' : !last ? ', ' : phrases.length === 2 ? ' and ' : ', and '
        return [before, ...partsOf(phrase)]
    })
}
