import { assert, assertExists, Color, Hydratable, PlayerState, Visibility } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { CardIdSchema } from '../components/cards.js'

// A hand laid face up in an ouverte misär (see `ViraVisibilityPolicies`).
export const ShownHandPolicy = 'vira.shownHand'

export type ViraPlayerState = Type.Static<typeof ViraPlayerState>
export const ViraPlayerState = Type.Object({
    ...PlayerState.properties,
    hand: Visibility.protect(Type.Array(CardIdSchema), {
        policy: Visibility.Policy.anyOf(Visibility.Policy.Owner, ShownHandPolicy)
    }),
    handCount: Type.Integer({ minimum: 0 }),
    discards: Visibility.protect(Type.Array(CardIdSchema), { policy: Visibility.Policy.Owner }),
    discardCount: Type.Integer({ minimum: 0 }),
    // Pinnar won less pinnar lost, the antes into the pool included.
    balance: Type.Integer()
})

export const ViraProjectedPlayerState = Visibility.createProjectionSchema(ViraPlayerState)
export type ViraProjectedPlayerState = Type.Static<typeof ViraProjectedPlayerState>
const ViraProjectedPlayerStateValidator = Compile(ViraProjectedPlayerState)

export function newPlayerState(playerId: string, color: Color): ViraPlayerState {
    return {
        playerId,
        color,
        hand: [],
        handCount: 0,
        discards: [],
        discardCount: 0,
        balance: 0
    }
}

export class HydratedViraPlayerState
    extends Hydratable<typeof ViraProjectedPlayerState>
    implements ViraProjectedPlayerState
{
    declare playerId: string
    declare color: Color
    declare hand?: string[]
    declare handCount: number
    declare discards?: string[]
    declare discardCount: number
    declare balance: number

    constructor(data: ViraProjectedPlayerState) {
        super(data, ViraProjectedPlayerStateValidator)
    }

    knownHand(): string[] {
        assertExists(this.hand, `Player ${this.playerId}'s hand is hidden`)
        return this.hand
    }

    holds(cardIds: readonly string[]): boolean {
        const hand = this.knownHand()
        return (
            new Set(cardIds).size === cardIds.length &&
            cardIds.every((cardId) => hand.includes(cardId))
        )
    }

    takeIntoHand(cardIds: readonly string[]) {
        this.knownHand().push(...cardIds)
        this.handCount += cardIds.length
    }

    removeFromHand(cardId: string) {
        const hand = this.knownHand()
        const index = hand.indexOf(cardId)
        assert(index >= 0, `Player ${this.playerId} has no ${cardId} in hand`)
        hand.splice(index, 1)
        this.handCount -= 1
    }

    discard(cardIds: readonly string[]) {
        assert(this.holds(cardIds), `Player ${this.playerId} cannot discard those cards`)
        for (const cardId of cardIds) {
            this.removeFromHand(cardId)
        }
        assertExists(this.discards, `Player ${this.playerId}'s discards are hidden`)
        this.discards.push(...cardIds)
        this.discardCount += cardIds.length
    }

    clearCards() {
        this.hand = []
        this.handCount = 0
        this.discards = []
        this.discardCount = 0
    }
}
