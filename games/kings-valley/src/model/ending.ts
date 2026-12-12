import * as Type from 'typebox'

export enum EndReason {
    // The winner's king reached the valley.
    Valley = 'Valley',
    // The loser's king could not move at the start of its player's turn.
    Trapped = 'Trapped'
}

export type GameEnding = Type.Static<typeof GameEnding>
export const GameEnding = Type.Object({
    reason: Type.Enum(EndReason),
    winnerId: Type.String()
})
