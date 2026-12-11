import * as Type from 'typebox'

export enum EndReason {
    // The player to move had no amazon that could move.
    Blocked = 'Blocked',
    // No region held both sides' amazons, and the game was called on territory.
    Sealed = 'Sealed'
}

// How the turn that ended the game ended it, with each side's sealed territory then.
export type GameEnding = Type.Static<typeof GameEnding>
export const GameEnding = Type.Object({
    reason: Type.Enum(EndReason),
    winnerId: Type.String(),
    white: Type.Integer({ minimum: 0 }),
    black: Type.Integer({ minimum: 0 })
})
