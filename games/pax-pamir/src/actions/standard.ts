import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    assert,
    assertExists,
    remove,
    type MachineContext
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { cardDefinition, hasImpact, isTopple } from '../components/cards.js'
import { asCapability, asHeadline } from '../components/khyberKnives.js'
import { Impact, UNIT_OF_MODE } from '../components/modes.js'
import { RupeeReason } from '../model/effects.js'
import { clearWeather, report } from '../model/headlines.js'
import {
    augmentProblem,
    buyProblem,
    discardProblem,
    discardsFree,
    playProblem,
    spendAction,
    tollsIn
} from '../model/limits.js'
import { purchasePayments, slotOf } from '../model/market.js'
import { TaskKind } from '../model/tasks.js'
import { Side } from '../model/pieces.js'
import { EffectsMetadata, PlayerAction, affairsOf, assertNoProblem } from './shared.js'

export type DiscardCard = Type.Static<typeof DiscardCard>
export const DiscardCard = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DiscardCard),
            playerId: Type.String(),
            cardId: Type.Integer(),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const DiscardCardValidator = Compile(DiscardCard)

export function isDiscardCard(action?: GameAction): action is DiscardCard {
    return action?.type === ActionType.DiscardCard
}

// Rule E2: discarding with both of a turn's actions earns a rupee.
export class HydratedDiscardCard
    extends HydratableAction<typeof DiscardCard>
    implements DiscardCard
{
    declare type: ActionType.DiscardCard
    declare playerId: string
    declare cardId: number
    declare metadata?: EffectsMetadata

    constructor(data: DiscardCard) {
        super(data, DiscardCardValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(discardProblem(state, this.playerId))
        const player = state.getPlayerState(this.playerId)
        assert(player.hand.includes(this.cardId), 'That card is not in your hand')
        remove(player.hand, this.cardId)
        state.discards.push(this.cardId)
        spendAction(state, discardsFree(state, this.playerId))
        state.turn.discards += 1
        if (state.turn.discards % 2 === 0) {
            state.tasks.push({ kind: TaskKind.Rupee, playerId: this.playerId })
        }
        this.metadata = { effects: affairsOf(state, context).settle() }
    }
}

export type BuyCardMetadata = Type.Static<typeof BuyCardMetadata>
export const BuyCardMetadata = Type.Object({
    price: Type.Integer(),
    collected: Type.Integer(),
    row: Type.Integer(),
    column: Type.Integer(),
    effects: EffectsMetadata.properties.effects
})

export type BuyCard = Type.Static<typeof BuyCard>
export const BuyCard = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuyCard),
            playerId: Type.String(),
            cardId: Type.Integer(),
            // The tableau card a Capability gives a star; without one it is kept for its power.
            augments: Type.Optional(Type.Integer()),
            // Whether a Headline comes to nothing.
            sabotaged: Type.Optional(Type.Literal(true)),
            metadata: Type.Optional(BuyCardMetadata)
        })
    ])
)

const BuyCardValidator = Compile(BuyCard)

export function isBuyCard(action?: GameAction): action is BuyCard {
    return action?.type === ActionType.BuyCard
}

// Rule E3: a rupee on every card to the left, and the rupees on the card itself come with it.
export class HydratedBuyCard extends HydratableAction<typeof BuyCard> implements BuyCard {
    declare type: ActionType.BuyCard
    declare playerId: string
    declare cardId: number
    declare augments?: number
    declare sabotaged?: true
    declare metadata?: BuyCardMetadata

    constructor(data: BuyCard) {
        super(data, BuyCardValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(buyProblem(state, this.playerId, this.cardId))
        const player = state.getPlayerState(this.playerId)
        const slot = slotOf(state.market, this.cardId)
        assertExists(slot, 'That card is not in the market')
        const affairs = affairsOf(state, context)
        const payments = purchasePayments(state.market, state.regime, slot)
        affairs.payMarket(player, payments)
        const price = payments.reduce((sum, { amount }) => sum + amount, 0)
        state.market[slot.row][slot.column] = null
        player.rupees += slot.card.rupees
        spendAction(state)
        const headline = asHeadline(this.cardId)
        const capability = asCapability(this.cardId)
        assert(!this.sabotaged || headline !== undefined, 'Only a Headline can be sabotaged')
        assert(
            this.augments === undefined || capability !== undefined,
            'Only a Capability gives a card a star'
        )
        if (isTopple(this.cardId)) {
            state.topple = this.cardId
        } else if (headline !== undefined) {
            clearWeather(affairs)
            if (this.sabotaged) state.discards.push(headline)
            else report(affairs, headline, this.playerId)
        } else if (capability !== undefined) {
            if (this.augments === undefined) {
                const kept = (player.capabilities ??= [])
                kept.push({ cardId: capability, awake: false })
            } else {
                assertNoProblem(augmentProblem(player, this.augments))
                const host = state.tableauCard(this.augments)
                host.augments = [...(host.augments ?? []), capability]
                // Rule J7.2.2: one unit of the card's own kind comes with the star.
                state.tasks.push({
                    kind: TaskKind.Place,
                    playerId: this.playerId,
                    unit: UNIT_OF_MODE[cardDefinition(this.augments).mode],
                    count: 1,
                    cardId: this.augments
                })
            }
        } else {
            player.hand.push(this.cardId)
        }
        affairs.settle()
        this.metadata = {
            price,
            collected: slot.card.rupees,
            column: slot.column,
            row: slot.row,
            effects: affairs.effects
        }
    }
}

export type PlayCard = Type.Static<typeof PlayCard>
export const PlayCard = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlayCard),
            playerId: Type.String(),
            cardId: Type.Integer(),
            side: Type.Enum(Side),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const PlayCardValidator = Compile(PlayCard)

export function isPlayCard(action?: GameAction): action is PlayCard {
    return action?.type === ActionType.PlayCard
}

// Rule E4: the toll, the card, its impacts and then its units.
export class HydratedPlayCard extends HydratableAction<typeof PlayCard> implements PlayCard {
    declare type: ActionType.PlayCard
    declare playerId: string
    declare cardId: number
    declare side: Side
    declare metadata?: EffectsMetadata

    constructor(data: PlayCard) {
        super(data, PlayCardValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(playProblem(state, this.playerId, this.cardId))
        const player = state.getPlayerState(this.playerId)
        const card = cardDefinition(this.cardId)
        const affairs = affairsOf(state, context)
        for (const toll of tollsIn(state, this.playerId, card.region)) {
            affairs.giveRupees(this.playerId, -toll.amount, RupeeReason.Toll)
            affairs.giveRupees(toll.playerId, toll.amount, RupeeReason.Toll)
        }
        remove(player.hand, this.cardId)
        const placed = { cardId: this.cardId, spies: [] }
        if (this.side === Side.Left) player.tableau.unshift(placed)
        else player.tableau.push(placed)
        spendAction(state)
        if (card.regime !== undefined) affairs.setRegime(card.regime)
        if (hasImpact(this.cardId, Impact.Leveraged)) {
            affairs.giveRupees(this.playerId, card.rank, RupeeReason.Leveraged)
        }
        // The units join the new empire, so the loyalty changes first; what the change costs is
        // settled before they are placed.
        if (card.patriot !== undefined) affairs.changeLoyalty(player, card.patriot)
        state.tasks.push(...affairs.unitTasks(player, this.cardId))
        this.metadata = { effects: affairs.settle() }
    }
}
