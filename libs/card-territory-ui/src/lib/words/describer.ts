import type { GameAction } from '@tabletop/common'
import { type Facing, type PyramidSize, sizeName } from '@tabletop/card-territory'
import { listed, type Phrase, type PieceMention, say, wordsOf } from './phrase.js'

// How the history and the waiting panel name colours and the way pyramids point, the same in
// every card-territory title (CardTableSession's describer).
export type Describer = {
    // A colour by its player's name, with the colour where a player has two: "Alice (red)".
    factionName: (factionId: number) => string
    // The same as an owner: "Alice's", or "Alice's red".
    possessive: (factionId: number) => string
    // A player by name, for those an ending names: "Bob".
    playerName: (playerId: string) => string
    // Whether two colours are one player's.
    samePlayer: (a: number, b: number) => boolean
    colorOf: (factionId: number) => string
    // The colour an action was taken for, if a player took it.
    actorOf: (action: GameAction) => number | undefined
    // Which way a facing points on the table as it is seen, for words like "right".
    tableFacing: (facing: Facing) => Facing
}

// What a pyramid's id says of it: its colour and its size.
export type PieceWords = {
    factionOf: (pieceId: number) => number
    sizeOf: (pieceId: number) => PyramidSize
}

const FACING_WORDS: Record<string, string> = {
    up: 'upright',
    north: 'to point away',
    east: 'to point right',
    south: 'to point towards you',
    west: 'to point left'
}

// Which way a pyramid was turned, as seen across the table: "to point right", "upright".
export function facingWords(facing: Facing, names: Describer): string {
    return FACING_WORDS[names.tableFacing(facing)] ?? ''
}

// A pyramid as the colour acting would speak of it: "their small pyramid", "their red small
// pyramid" (the player's other colour), or "Bob's small pyramid".
export function mentionPiece(
    pieceId: number,
    actor: number,
    names: Describer,
    pieces: PieceWords
): PieceMention {
    const owner = pieces.factionOf(pieceId)
    const size = sizeName(pieces.sizeOf(pieceId))
    if (owner === actor) return { pieceId, words: `their ${size} pyramid` }
    if (names.samePlayer(owner, actor)) {
        return { pieceId, words: `their ${names.colorOf(owner)} ${size} pyramid` }
    }
    return { pieceId, words: `${size} pyramid`, whose: names.possessive(owner) }
}

// A pyramid that came onto the board: "a small pyramid".
export function mentionNew(pieceId: number, pieces: PieceWords): PieceMention {
    return { pieceId, words: `a ${sizeName(pieces.sizeOf(pieceId))} pyramid` }
}

// What a pyramid became, by its size alone: "medium".
export function mentionSize(pieceId: number, pieces: PieceWords): PieceMention {
    return { pieceId, words: sizeName(pieces.sizeOf(pieceId)) }
}

export function spacesWord(count: number): string {
    return `${count} ${count === 1 ? 'space' : 'spaces'}`
}

// "A", "A and B", or "A, B, and C".
export function andList(items: readonly string[]): string {
    return wordsOf(listed(items))
}

const onCard = (on?: string) => (on === undefined ? '' : ` on ${on}`)

// What a turn's steps did, in the history and the waiting panel, the same words for the same
// deed in every title, after the name of who did it. `on` is the card it happened on, by name, where
// the action recorded one.
export const DID = {
    activated: (card?: string) => `activated ${card ?? 'a card'}`,
    played: (card: string) => `played ${card}`,
    drew: (count: number) => `drew ${count}`,
    // Cards put down for all to see, and how many came back: "discarded The Sun, drawing 2".
    discarded: (cards: readonly Phrase[], drawn = 0) =>
        say`discarded ${listed(cards)}${drawn === 0 ? '' : `, drawing ${drawn}`}`,
    passed: 'passed',
    turnedOver: (card?: string) =>
        card === undefined
            ? 'turned over nothing: the deck was empty'
            : `turned over ${card} and played it`,
    added: (piece: Phrase, on?: string) => say`added ${piece}${onCard(on)}`,
    laid: (card: string, fromDrawPile = false) =>
        fromDrawPile ? `laid ${card} from the deck` : `laid ${card}`,
    moved: (piece: Phrase, spaces?: number, onto?: string) =>
        say`moved ${piece}${spaces === undefined ? '' : ` ${spacesWord(spaces)}`}${onto ? ` onto ${onto}` : ''}`,
    grew: (piece: Phrase, to?: Phrase, on?: string) =>
        say`grew ${piece}${to === undefined ? '' : say` to ${to}`}${onCard(on)}`,
    shrank: (piece: Phrase, to: Phrase, on?: string) => say`shrank ${piece} to ${to}${onCard(on)}`,
    destroyed: (thing: Phrase, on?: string) => say`destroyed ${thing}${onCard(on)}`,
    turned: (piece: Phrase, facing: string) =>
        say`turned ${piece}${facing === '' ? '' : ` ${facing}`}`,
    replaced: (piece: Phrase, on?: string) =>
        say`replaced ${piece}${onCard(on)} with one of their own`,
    sent: (thing: Phrase, to?: string) =>
        to === undefined ? say`sent ${thing} across the board` : say`sent ${thing} to ${to}`,
    traded: (withName?: string) =>
        withName === undefined ? 'traded hands' : `traded hands with ${withName}`,
    took: (cards: readonly string[]) => `took ${andList(cards)} from the discard pile`,
    copied: (card?: string) =>
        card === undefined ? "copied another major arcana's powers" : `copied ${card}`,
    // Pyramids taken off besides the one named: "; Bob's small pyramid was lost to the void".
    lost: (pieces: readonly Phrase[], where: string): Phrase =>
        pieces.length === 0
            ? ''
            : say`; ${listed(pieces)} ${pieces.length === 1 ? 'was' : 'were'} ${where}`
}
