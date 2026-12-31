import * as Type from 'typebox'
import { assertExists } from '@tabletop/common'

// A pass over a gök without the low guards it called for, shown only if the passer pays for it.
export type ThiefPass = Type.Static<typeof ThiefPass>
export const ThiefPass = Type.Object({
    playerId: Type.String(),
    needed: Type.Integer({ minimum: 1, maximum: 2 }),
    held: Type.Integer({ minimum: 0, maximum: 4 })
})

export type ThiefPenalty = Type.Static<typeof ThiefPenalty>
export const ThiefPenalty = Type.Object({
    thiefId: Type.String(),
    partnerId: Type.String(),
    pinnar: Type.Integer({ minimum: 1 })
})

// The Sydgöken tournament rule of 2022 (Gallardo).
export const ThiefPenaltyPinnar = 3

export function thiefPasses(
    passes: readonly { playerId: string; needed: number; held?: number }[]
): ThiefPass[] {
    return passes.flatMap(({ playerId, needed, held }) => {
        assertExists(held, `The low guards ${playerId} held are hidden`)
        return held < needed ? [{ playerId, needed, held }] : []
    })
}

// When a gök is won, a thief pays the other opponent, unless both were thieves. An opponent who
// passed before the gök was bid needed nothing, so counts as honest (a ruling).
export function thiefPenalty(
    thieves: readonly ThiefPass[],
    opponentIds: readonly string[]
): ThiefPenalty | undefined {
    const [thief, ...others] = thieves
    if (thief === undefined || others.length > 0) {
        return undefined
    }
    const partnerId = opponentIds.find((playerId) => playerId !== thief.playerId)
    assertExists(partnerId, 'A thief has a partner')
    return { thiefId: thief.playerId, partnerId, pinnar: ThiefPenaltyPinnar }
}
