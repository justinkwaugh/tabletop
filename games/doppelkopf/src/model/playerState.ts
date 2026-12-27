import { assert, assertExists, Color, Hydratable, PlayerState, Visibility } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { CardIdSchema } from '../components/cards.js'
import { ReservationSchema, type Reservation } from '../components/gameKinds.js'

// TSR 4.1.2
export enum Said {
    Gesund = 'gesund',
    Vorbehalt = 'vorbehalt'
}

export type DoppelkopfPlayerState = Type.Static<typeof DoppelkopfPlayerState>
export const DoppelkopfPlayerState = Type.Object({
    ...PlayerState.properties,
    hand: Visibility.protect(Type.Array(CardIdSchema), { policy: Visibility.Policy.Owner }),
    handCount: Type.Integer({ minimum: 0 }),
    // Everyone answers the reservation round at once, so the table sees only who has answered.
    spoken: Type.Optional(Type.Literal(true)),
    said: Visibility.protect(Type.Optional(Type.Enum(Said)), { policy: Visibility.Policy.Owner }),
    reservation: Visibility.protect(Type.Optional(ReservationSchema), {
        policy: Visibility.Policy.Owner
    }),
    // The cards an Armut player has passed, until someone takes them.
    armutCards: Visibility.protect(Type.Optional(Type.Array(CardIdSchema)), {
        policy: Visibility.Policy.Owner
    }),
    score: Type.Integer()
})

export const DoppelkopfProjectedPlayerState =
    Visibility.createProjectionSchema(DoppelkopfPlayerState)
export type DoppelkopfProjectedPlayerState = Type.Static<typeof DoppelkopfProjectedPlayerState>
const DoppelkopfProjectedPlayerStateValidator = Compile(DoppelkopfProjectedPlayerState)

export function newPlayerState(playerId: string, color: Color): DoppelkopfPlayerState {
    return { playerId, color, hand: [], handCount: 0, score: 0 }
}

export class HydratedDoppelkopfPlayerState
    extends Hydratable<typeof DoppelkopfProjectedPlayerState>
    implements DoppelkopfProjectedPlayerState
{
    declare playerId: string
    declare color: Color
    declare hand?: string[]
    declare handCount: number
    declare spoken?: true
    declare said?: Said
    declare reservation?: Reservation
    declare armutCards?: string[]
    declare score: number

    constructor(data: DoppelkopfProjectedPlayerState) {
        super(data, DoppelkopfProjectedPlayerStateValidator)
    }

    knownHand(): string[] {
        assertExists(this.hand, `Player ${this.playerId}'s hand is hidden`)
        return this.hand
    }

    deal(cardIds: readonly string[]) {
        this.hand = [...cardIds]
        this.handCount = cardIds.length
        delete this.spoken
        delete this.said
        delete this.reservation
        delete this.armutCards
    }

    reserve(reservation: Reservation | undefined) {
        this.spoken = true
        if (reservation === undefined) {
            this.said = Said.Gesund
            return
        }
        this.said = Said.Vorbehalt
        this.reservation = reservation
    }

    addToHand(cardIds: readonly string[]) {
        this.knownHand().push(...cardIds)
        this.handCount += cardIds.length
    }

    passArmut(cardIds: readonly string[]) {
        cardIds.forEach((cardId) => this.removeFromHand(cardId))
        this.armutCards = [...cardIds]
    }

    removeFromHand(cardId: string) {
        const hand = this.knownHand()
        const index = hand.indexOf(cardId)
        assert(index >= 0, `Player ${this.playerId} has no ${cardId} in hand`)
        hand.splice(index, 1)
        this.handCount -= 1
    }
}
