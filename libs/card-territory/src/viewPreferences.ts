import * as Type from 'typebox'

// The coins on the cards drawn smaller or larger than their settled size (1): the view menu's
// slider runs from `min` to `max` in steps of `step`. Past `max` three large pyramids on a card
// may crowd one another and reach off it.
export const COIN_SIZE_RANGE = { min: 0.75, max: 1.4, step: 0.05 } as const

// How large a lone coin may be drawn, for a title whose cards have one each (Zarcana): until its
// edge reaches the widest major arcana's numerals (XVIII's and XIX's) at the top of the art.
export const ONE_COIN_SIZE_MAX = 1.5

// The coin size a title's preferences hold, up to its own largest.
export function coinSizePreference(max: number = COIN_SIZE_RANGE.max) {
    return Type.Number({ minimum: COIN_SIZE_RANGE.min, maximum: max })
}

// How much larger than their settled size (1) the cards' numbers may be drawn: the view menu's
// slider runs from `min` to `max` in steps of `step`.
export const NUMBER_SIZE_RANGE = { min: 1, max: 2.5, step: 0.05 } as const

// How a player likes the table drawn, the same for every card-territory title: titles spread
// these into their own preferences, with any of their own beside them.
export const TABLE_VIEW_PREFERENCES = {
    // Looked at from straight above instead of from the near side of the table.
    flatBoard: Type.Boolean(),
    // Square tiles in place of tall cards, for a more compact board.
    squareCards: Type.Boolean(),
    // The table seen from a quarter round, its long way across the screen turned upright.
    turnedBoard: Type.Boolean(),
    // Plain faces with the powers' icons in place of the art.
    plainFaces: Type.Boolean(),
    // The plain faces, or those of a title with its own deck, dark, their drawing pale and a pale
    // line round their edge.
    darkFaces: Type.Boolean(),
    // How large the cards' corner numbers, and the tarot's numerals, are drawn
    // (NUMBER_SIZE_RANGE).
    numberSize: Type.Number({
        minimum: NUMBER_SIZE_RANGE.min,
        maximum: NUMBER_SIZE_RANGE.max
    }),
    // The numbers at a card's foot upright, rather than turned as a playing card's.
    uprightIndices: Type.Boolean(),
    // The turns since the viewer's own marked on the board in each colour.
    recentTurns: Type.Boolean(),
    // The discard pile looked through in its own order, the newest first, rather than by suit.
    discardsInOrder: Type.Boolean()
}

export const TableViewPreferences = Type.Object(TABLE_VIEW_PREFERENCES)
export type TableViewValues = Type.Static<typeof TableViewPreferences>

export const TABLE_VIEW_DEFAULTS: TableViewValues = {
    flatBoard: false,
    squareCards: false,
    turnedBoard: false,
    plainFaces: false,
    darkFaces: false,
    numberSize: 1,
    uprightIndices: false,
    recentTurns: true,
    discardsInOrder: false
}

// How a player likes the tarot cards drawn, for the titles played with them (Zarcana),
// whose cards carry the powers' coins: spread beside the table's view.
export const TAROT_VIEW_PREFERENCES = {
    // A name banner in the style of the art's own on the pip cards, whose art has none.
    pipNames: Type.Boolean(),
    // The minor cards' numbers in their corners on the art, as a playing card's index, so a
    // card's value reads at a glance without knowing the deck.
    cornerIndices: Type.Boolean(),
    // Those numbers in Roman numerals, as the art numbers its majors, in place of figures.
    romanIndices: Type.Boolean(),
    // The numerals of the majors and pips drawn larger, over those the art prints.
    largeNumerals: Type.Boolean(),
    // With them, numerals on the aces and royalty, whose art has none, for what they are worth.
    namedNumerals: Type.Boolean(),
    // The majors' numerals before their names in the banner, as on a square tile, on tall cards too.
    bannerNumerals: Type.Boolean(),
    // On the plain faces, the card washed in its suit's colour (the majors' plum).
    colorWash: Type.Boolean(),
    // The coins on the cards drawn smaller or larger than their settled size (COIN_SIZE_RANGE).
    coinSize: coinSizePreference()
}

export const TarotViewPreferences = Type.Object(TAROT_VIEW_PREFERENCES)
export type TarotViewValues = Type.Static<typeof TarotViewPreferences>

export const TAROT_VIEW_DEFAULTS: TarotViewValues = {
    pipNames: false,
    cornerIndices: false,
    romanIndices: false,
    largeNumerals: false,
    namedNumerals: true,
    bannerNumerals: false,
    colorWash: false,
    coinSize: 1
}

// How a player likes to choose the minion using a power, for the titles whose powers minions use
// (Zarcana): spread beside the table's view.
export const MINION_PREFERENCES = {
    // A power's targets offered at once, every pyramid and space the viewer's minions reach, the
    // minion acting picked for them; otherwise the minion is chosen first.
    autoMinions: Type.Boolean()
}

export type MinionValues = { autoMinions: boolean }

export const MINION_DEFAULTS: MinionValues = { autoMinions: false }
