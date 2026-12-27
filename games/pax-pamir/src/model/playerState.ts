import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Hydratable, PlayerState, Visibility, assertExists, type Color } from '@tabletop/common'
import { cardDefinition } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import { Capability } from '../components/khyberKnives.js'
import { Mode } from '../components/modes.js'
import { BASE_HAND_SIZE, BASE_TABLEAU_SIZE, loyaltyCard } from '../components/setup.js'
import { SpyPost } from './pieces.js'

export type Spy = Type.Static<typeof Spy>
export const Spy = Type.Object({
    playerId: Type.String(),
    post: Type.Enum(SpyPost)
})

export type TableauCard = Type.Static<typeof TableauCard>
export const TableauCard = Type.Object({
    cardId: Type.Integer(),
    spies: Type.Array(Spy),
    // Capability cards tucked behind it, for one star each.
    augments: Type.Optional(Type.Array(Type.Integer()))
})

// The stars a card has in a tableau.
export function rankOf({ cardId, augments }: TableauCard): number {
    return cardDefinition(cardId).rank + (augments?.length ?? 0)
}

export type KeptCapability = Type.Static<typeof KeptCapability>
export const KeptCapability = Type.Object({
    cardId: Type.Enum(Capability),
    // Whether its condition has been met; it stays awake from then on.
    awake: Type.Boolean()
})

// What a player has told a capability to do without being asked, or to ask them about.
export enum StandingOrder {
    None = 'none',
    // Ask when a plan touches the player's own cards or units.
    Mine = 'mine',
    Always = 'always',
    // Pay for Koh-i-Noor just before the next Topple counts.
    Pay = 'pay'
}

export type CapabilityOrder = Type.Static<typeof CapabilityOrder>
export const CapabilityOrder = Type.Object({
    capability: Type.Enum(Capability),
    order: Type.Enum(StandingOrder)
})

export type PaxPlayerState = Type.Static<typeof PaxPlayerState>
export const PaxPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            rupees: Type.Integer({ minimum: 0 }),
            hand: Type.Array(Type.Integer()),
            tableau: Type.Array(TableauCard),
            // The Loyalty card dealt at the start and the empire chosen from it, until all are shown.
            dealt: Visibility.protect(Type.Optional(Type.Integer()), {
                policy: Visibility.Policy.Owner
            }),
            chosenEmpire: Visibility.protect(Type.Optional(Type.Enum(Empire)), {
                policy: Visibility.Policy.Owner
            }),
            loyalty: Type.Optional(Type.Enum(Empire)),
            // The Loyalty card still tucked behind the player card.
            loyaltyCard: Type.Optional(Type.Integer()),
            prizes: Type.Array(Type.Integer()),
            gifts: Type.Array(Type.Integer()),
            points: Type.Integer({ minimum: 0 }),
            // Badal tokens, in games that use them.
            badal: Type.Optional(Type.Integer({ minimum: 0 })),
            capabilities: Type.Optional(Type.Array(KeptCapability)),
            // The owners of the cubes in the player's Dungeon.
            prisoners: Type.Optional(Type.Array(Type.String())),
            // One for each capability that has any, for the player's eyes alone.
            orders: Visibility.protect(Type.Optional(Type.Array(CapabilityOrder)), {
                policy: Visibility.Policy.Owner
            })
        })
    ])
)

export const PaxProjectedPlayerState = Visibility.createProjectionSchema(PaxPlayerState)
export type PaxProjectedPlayerState = Type.Static<typeof PaxProjectedPlayerState>
const PaxProjectedPlayerStateValidator = Compile(PaxProjectedPlayerState)

export class HydratedPaxPlayerState
    extends Hydratable<typeof PaxProjectedPlayerState>
    implements PaxProjectedPlayerState
{
    declare playerId: string
    declare color: Color
    declare rupees: number
    declare hand: number[]
    declare tableau: TableauCard[]
    declare dealt?: number
    declare chosenEmpire?: Empire
    declare loyalty?: Empire
    declare loyaltyCard?: number
    declare prizes: number[]
    declare gifts: number[]
    declare points: number
    declare badal?: number
    declare capabilities?: KeptCapability[]
    declare prisoners?: string[]
    declare orders?: CapabilityOrder[]

    constructor(data: PaxProjectedPlayerState) {
        super(data, PaxProjectedPlayerStateValidator)
    }

    empire(): Empire {
        assertExists(this.loyalty, 'Loyalties have not been declared')
        return this.loyalty
    }

    // The empires on the Loyalty card dealt to the player, for as long as they may choose.
    loyaltyChoices(): Empire[] {
        return this.dealt === undefined
            ? []
            : loyaltyCard(this.dealt).sides.map(({ empire }) => empire)
    }

    stars(mode: Mode): number {
        return this.tableau.reduce(
            (sum, card) => (cardDefinition(card.cardId).mode === mode ? sum + rankOf(card) : sum),
            0
        )
    }

    // Whether the player has a capability that is awake.
    commands(capability: Capability): boolean {
        return (this.capabilities ?? []).some(({ cardId, awake }) => awake && cardId === capability)
    }

    orderFor(capability: Capability): StandingOrder {
        const given = this.orders?.find((each) => each.capability === capability)
        return given?.order ?? StandingOrder.None
    }

    giveOrder(capability: Capability, order: StandingOrder) {
        const others = (this.orders ?? []).filter((each) => each.capability !== capability)
        this.orders = [...others, { capability, order }]
    }

    // Infinite for a player without a limit.
    handSize(): number {
        if (this.commands(Capability.Harem)) return Infinity
        return BASE_HAND_SIZE + this.stars(Mode.Intelligence)
    }

    hasRoomInHand(): boolean {
        return this.hand.length < this.handSize()
    }

    tableauSize(): number {
        if (this.commands(Capability.PoliticalMachine)) return Infinity
        return BASE_TABLEAU_SIZE + this.stars(Mode.Political)
    }

    taxShelter(): number {
        return this.stars(Mode.Economic)
    }

    taxableRupees(): number {
        return Math.max(0, this.rupees - this.taxShelter())
    }

    tableauCard(cardId: number): TableauCard | undefined {
        return this.tableau.find((card) => card.cardId === cardId)
    }

    patriots(): number[] {
        return this.tableau
            .filter(({ cardId }) => cardDefinition(cardId).patriot !== undefined)
            .map(({ cardId }) => cardId)
    }
}
