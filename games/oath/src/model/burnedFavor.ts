import * as Type from 'typebox'

/**
 * Vow of Renewal — burned favor a player took instead of the bank, summed over one action: `own`
 * when it was the taker's own favor they burned (a cost or toll they paid), not another's or a
 * banner's (a Campaign's victory burning the defender's).
 */
export type BurnedFavorTaken = Type.Static<typeof BurnedFavorTaken>
export const BurnedFavorTaken = Type.Object({
    playerId: Type.String(),
    count: Type.Integer({ minimum: 1 }),
    own: Type.Boolean()
})

/**
 * Vow of Renewal — the metadata of every action whose rules can burn favor: who took the burned
 * favor instead of the bank, one entry per player and whether it was their own, so the History can
 * say so. Public, as the burn is.
 */
export type BurnedFavorRecord = Type.Static<typeof BurnedFavorRecord>
export const BurnedFavorRecord = Type.Object({
    burnedFavorTaken: Type.Optional(Type.Array(BurnedFavorTaken, { minItems: 1, maxItems: 16 }))
})
