import * as Type from 'typebox'

export enum EndReason {
    Valley = 'Valley',
    Trapped = 'Trapped'
}

export type GameEnding = Type.Static<typeof GameEnding>
export const GameEnding = Type.Object({
    reason: Type.Enum(EndReason),
    winnerId: Type.String()
})
