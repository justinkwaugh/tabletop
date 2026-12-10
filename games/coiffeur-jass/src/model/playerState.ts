import { assert, assertExists, Color, Hydratable, PlayerState, Visibility } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { CardIdSchema } from '../components/cards.js'
import { ContractSchema, Declaration, type Contract } from '../components/contracts.js'

// A filled cell of the player's column on the score sheet.
export type SlateCell = Type.Static<typeof SlateCell>
export const SlateCell = Type.Object({
    contract: ContractSchema,
    declaration: Declaration,
    written: Type.Integer({ minimum: 0 })
})

export type CoiffeurJassPlayerState = Type.Static<typeof CoiffeurJassPlayerState>
export const CoiffeurJassPlayerState = Type.Object({
    ...PlayerState.properties,
    hand: Visibility.protect(Type.Array(CardIdSchema), { policy: Visibility.Policy.Owner }),
    handCount: Type.Integer({ minimum: 0 }),
    slate: Type.Array(SlateCell),
    sticks: Type.Integer({ minimum: 0 }),
    potatoes: Type.Integer({ minimum: 0 })
})

export const CoiffeurJassProjectedPlayerState =
    Visibility.createProjectionSchema(CoiffeurJassPlayerState)
export type CoiffeurJassProjectedPlayerState = Type.Static<typeof CoiffeurJassProjectedPlayerState>
const CoiffeurJassProjectedPlayerStateValidator = Compile(CoiffeurJassProjectedPlayerState)

export function newPlayerState(playerId: string, color: Color): CoiffeurJassPlayerState {
    return { playerId, color, hand: [], handCount: 0, slate: [], sticks: 0, potatoes: 0 }
}

// Sticks and potatoes cancel each other.
export function netScore(player: Pick<CoiffeurJassPlayerState, 'sticks' | 'potatoes'>): number {
    return player.sticks - player.potatoes
}

export class HydratedCoiffeurJassPlayerState
    extends Hydratable<typeof CoiffeurJassProjectedPlayerState>
    implements CoiffeurJassProjectedPlayerState
{
    declare playerId: string
    declare color: Color
    declare hand?: string[]
    declare handCount: number
    declare slate: SlateCell[]
    declare sticks: number
    declare potatoes: number

    constructor(data: CoiffeurJassProjectedPlayerState) {
        super(data, CoiffeurJassProjectedPlayerStateValidator)
    }

    knownHand(): string[] {
        assertExists(this.hand, `Player ${this.playerId}'s hand is hidden`)
        return this.hand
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

    clearHand() {
        this.hand = []
        this.handCount = 0
    }

    hasPlayed(contract: Contract): boolean {
        return this.slate.some((cell) => cell.contract === contract)
    }

    score(): number {
        return netScore(this)
    }
}
