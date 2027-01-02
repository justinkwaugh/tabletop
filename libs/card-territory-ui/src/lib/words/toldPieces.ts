import type { CoinFace } from '../board/icons.js'
import type { TurnTold } from '../history/lastTold.js'
import { lineBreaks } from './lineBreaks.js'
import { type CardMention, type Part, partsOf, type Phrase, type PieceMention } from './phrase.js'

export type ToldBit =
    | { kind: 'name'; words: string }
    | { kind: 'coin'; face: CoinFace }
    | { kind: 'words'; phrase: Phrase }

type Picture = Exclude<ToldBit, { kind: 'words' }> | PieceMention | CardMention

// Stands for the pictures and the name in the sentence, a letter each, as it is broken into pieces.
const FIRST_PICTURE = 0xe000
const PICTURES = /([-])/

// A turn told in a sentence ("Alice played Strength, then added …"), in the pieces a line may end
// between (lineBreaks), a drawn pyramid, card or coin never parted from the words it goes with.
export function toldPieces(name: string, { steps, shortened }: TurnTold): ToldBit[][] {
    const pictures: Picture[] = []
    const draw = (picture: Picture) => {
        pictures.push(picture)
        return String.fromCharCode(FIRST_PICTURE + pictures.length - 1)
    }
    const told = steps.map(({ step, coins }) => {
        const faces = coins.map((face) => draw({ kind: 'coin', face }))
        const words = partsOf(step).map((part) => (typeof part === 'string' ? part : draw(part)))
        return [...faces, ...words].join('')
    })
    const [first = '', ...rest] = told
    const sentence = `${draw({ kind: 'name', words: name })} ${first}${shortened ? ' …' : rest.length > 0 ? ',' : ''}`
    const after = rest.map((words) => `then ${words}`).join(', ')
    return lineBreaks(`${sentence} ${after}`).map((piece) => bitsOf(piece, pictures))
}

function bitsOf(piece: string, pictures: readonly Picture[]): ToldBit[] {
    const bits: ToldBit[] = []
    let parts: Part[] = []
    const close = () => {
        if (parts.length > 0) bits.push({ kind: 'words', phrase: parts })
        parts = []
    }
    for (const text of piece.split(PICTURES)) {
        if (text === '') continue
        const picture = PICTURES.test(text)
            ? pictures[text.charCodeAt(0) - FIRST_PICTURE]
            : undefined
        if (picture === undefined) parts.push(text)
        else if ('kind' in picture) {
            close()
            bits.push(picture)
        } else parts.push(picture)
    }
    close()
    return bits
}
