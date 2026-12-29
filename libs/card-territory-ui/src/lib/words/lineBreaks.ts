// A label said in the run of a prompt, after the name of the card: "add a small red pyramid".
export const uncapitalized = (words: string) => words.charAt(0).toLowerCase() + words.slice(1)

// The words that start a piece of a prompt: what comes before one can end a line.
const STARTERS = new Set([
    'anywhere',
    'beside',
    'for',
    'from',
    'in',
    'into',
    'near',
    'off',
    'on',
    'or',
    'then',
    'where',
    'with'
])

// A prompt in the pieces a line may end between, so that evening its lines out breaks it where
// it is read: "grow a pyramid, | or a territory | into a card | from hand", never "grow a |
// pyramid". A piece ends at punctuation, or before a bracket, a word that starts one or "a minion
// targets", but not after a lone word ("Play or activate a card").
export function lineBreaks(text: string): string[] {
    const words = text.split(/\s+/).filter((word) => word.length > 0)
    const pieces: string[][] = []
    for (const [index, word] of words.entries()) {
        const piece = pieces.at(-1)
        const before = piece?.at(-1)
        const starts =
            index < words.length - 1 &&
            (STARTERS.has(word) ||
                /^(a|your) minion (targets|stands)/.test(words.slice(index).join(' ')))
        if (
            piece === undefined ||
            before === undefined ||
            /[,;:.?]$/.test(before) ||
            word.startsWith('(') ||
            (starts && piece.length > 1)
        ) {
            pieces.push([word])
        } else {
            piece.push(word)
        }
    }
    return pieces.map((piece) => piece.join(' '))
}
