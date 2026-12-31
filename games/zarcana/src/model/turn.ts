import * as Type from 'typebox'
import { Coordinate } from '@tabletop/card-territory'
import { PieceId } from './board.js'
import { CardId } from './cards.js'
import { Power } from './powers.js'

// A card whose power is being used. Played from the hand or turned over by the Fool, any of the
// player's pyramids may use it; activated on the board, one of theirs on that card.
export type Frame = Type.Static<typeof Frame>
export const Frame = Type.Object({
    cardId: CardId,
    // What the card does: its own power, what the World or the Doppelganger took on, or, once the
    // Magician has drawn his card, the wild power.
    power: Type.Enum(Power),
    // The space of the territory activated; none for a card from the hand or the Fool.
    x: Type.Optional(Coordinate),
    y: Type.Optional(Coordinate),
    // The card the World or the Doppelganger copies.
    copied: Type.Optional(CardId),
    // How many times the power has been used.
    used: Type.Integer({ minimum: 0, maximum: 2 }),
    // The pyramid using the power: the same one for a second use.
    minionId: Type.Optional(PieceId),
    // A card the Fool turned over must be played if any pyramid can use it.
    forced: Type.Optional(Type.Boolean())
})

export function isFromHand(frame: Frame): boolean {
    return frame.x === undefined || frame.y === undefined
}

// Cards being drawn one at a time, each seen before the next: as the turn's option, up to
// three, or by the High Priestess, up to two before the turn she grants.
export type Drawing = Type.Static<typeof Drawing>
export const Drawing = Type.Object({
    drawn: Type.Integer({ minimum: 0 }),
    priestess: Type.Boolean()
})

const OPTION_DRAWS = 3
export const HIGH_PRIESTESS_DRAWS = 2

export function drawsAllowed(drawing: Drawing | undefined): number {
    return drawing?.priestess ? HIGH_PRIESTESS_DRAWS : OPTION_DRAWS
}

// What the turn under way has come to; the turn manager holds whose it is.
export type Turn = Type.Static<typeof Turn>
export const Turn = Type.Object({
    frames: Type.Array(Frame),
    // Turns the High Priestess has granted after this one's option.
    extraTurns: Type.Integer({ minimum: 0 }),
    // Cards that gave the High Priestess's extra turn, which cannot be used again this turn.
    barred: Type.Array(CardId),
    // Cards being drawn one at a time.
    drawing: Type.Optional(Drawing),
    // The end was called in this turn, so it is not yet the caller's last.
    callsEnd: Type.Optional(Type.Literal(true))
})

export function newTurn(): Turn {
    return { frames: [], extraTurns: 0, barred: [] }
}

// The Emperor's demand: the player attacked chooses which cards to hand over.
export type Tribute = Type.Static<typeof Tribute>
export const Tribute = Type.Object({
    fromPlayerId: Type.String(),
    toPlayerId: Type.String(),
    count: Type.Integer({ minimum: 1, maximum: 3 })
})
