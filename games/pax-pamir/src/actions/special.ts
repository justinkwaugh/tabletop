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
import { cardDefinition } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import { Mode, SpecialAction } from '../components/modes.js'
import { EffectKind } from '../model/effects.js'
import { spendSpecial, specialProblem } from '../model/limits.js'
import { paymentsOf, rightmostDue, slotOf } from '../model/market.js'
import { SpyPost } from '../model/pieces.js'
import {
    ASSASSINATION_COST,
    assassinationProblem,
    bribeCost,
    bribeProblem,
    giftProblem,
    hasSpyOn
} from '../model/specials.js'
import { taxBase } from '../model/tax.js'
import { TaskKind } from '../model/tasks.js'
import {
    TravelLeg,
    moveSpy,
    postsFor,
    sameSpyPlace,
    tableauRing,
    travelDistance
} from '../model/travel.js'
import { Destination } from '../model/affairs.js'
import { EffectsMetadata, PlayerAction, affairsOf, assertNoProblem } from './shared.js'
import { Side } from './standard.js'

export type Taking = Type.Static<typeof Taking>
export const Taking = Type.Object({
    // From a market card or from a player.
    cardId: Type.Optional(Type.Integer()),
    playerId: Type.Optional(Type.String()),
    rupees: Type.Integer({ minimum: 1 })
})

function takenIn(takings: readonly Taking[]): number {
    return takings.reduce((sum, taking) => sum + taking.rupees, 0)
}

export function collectTakings(
    state: HydratedPaxGameState,
    playerId: string,
    takings: readonly Taking[]
) {
    const player = state.getPlayerState(playerId)
    for (const taking of takings) {
        if (taking.playerId !== undefined) {
            state.getPlayerState(taking.playerId).rupees -= taking.rupees
        } else {
            assertExists(taking.cardId, 'Say where the rupees come from')
            const slot = slotOf(state.market, taking.cardId)
            assertExists(slot, 'That card is not in the market')
            assert(slot.card.rupees >= taking.rupees, 'That card does not hold so many rupees')
            slot.card.rupees -= taking.rupees
        }
        player.rupees += taking.rupees
    }
}

// Rule E7.5: the card has to outrank every other political card of its owner's.
export function wouldCoup(state: HydratedPaxGameState, targetId: number): boolean {
    const card = cardDefinition(targetId)
    if (card.mode !== Mode.Political) return false
    const others = state.ownerOf(targetId)?.tableau.filter(({ cardId }) => cardId !== targetId)
    return (others ?? []).every(({ cardId }) => {
        const other = cardDefinition(cardId)
        return other.mode !== Mode.Political || other.rank < card.rank
    })
}

export type Travel = Type.Static<typeof Travel>
export const Travel = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Travel),
            playerId: Type.String(),
            cardId: Type.Integer(),
            legs: Type.Array(TravelLeg)
        })
    ])
)

const TravelValidator = Compile(Travel)

export function isTravel(action?: GameAction): action is Travel {
    return action?.type === ActionType.Travel
}

export class HydratedTravel extends HydratableAction<typeof Travel> implements Travel {
    declare type: ActionType.Travel
    declare playerId: string
    declare cardId: number
    declare legs: TravelLeg[]

    constructor(data: Travel) {
        super(data, TravelValidator)
    }

    apply(state: HydratedPaxGameState) {
        assertNoProblem(specialProblem(state, this.playerId, this.cardId, SpecialAction.Travel))
        const ring = tableauRing(state)
        let steps = cardDefinition(this.cardId).rank
        for (const leg of this.legs) {
            const distance = travelDistance(ring, leg.from.cardId, leg.to.cardId)
            assertExists(distance, 'A spy travels between cards in tableaus')
            assert(!sameSpyPlace(leg.from, leg.to), 'That spy is there already')
            assert(
                postsFor(state, this.playerId, leg.to.cardId).includes(leg.to.post),
                'You cannot place a spy there'
            )
            steps -= distance
            assert(steps >= 0, 'Your spies cannot travel that far')
            moveSpy(state, this.playerId, leg)
        }
        spendSpecial(state, this.cardId, SpecialAction.Travel)
    }
}

export type SpyRemoval = Type.Static<typeof SpyRemoval>
export const SpyRemoval = Type.Object({
    cardId: Type.Integer(),
    playerId: Type.String(),
    post: Type.Enum(SpyPost)
})

export type CounterEspionage = Type.Static<typeof CounterEspionage>
export const CounterEspionage = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.CounterEspionage),
            playerId: Type.String(),
            cardId: Type.Integer(),
            removed: Type.Array(SpyRemoval)
        })
    ])
)

const CounterEspionageValidator = Compile(CounterEspionage)

export function isCounterEspionage(action?: GameAction): action is CounterEspionage {
    return action?.type === ActionType.CounterEspionage
}

export class HydratedCounterEspionage
    extends HydratableAction<typeof CounterEspionage>
    implements CounterEspionage
{
    declare type: ActionType.CounterEspionage
    declare playerId: string
    declare cardId: number
    declare removed: SpyRemoval[]

    constructor(data: CounterEspionage) {
        super(data, CounterEspionageValidator)
    }

    apply(state: HydratedPaxGameState) {
        assertNoProblem(
            specialProblem(state, this.playerId, this.cardId, SpecialAction.CounterEspionage)
        )
        assert(
            this.removed.length <= cardDefinition(this.cardId).rank,
            'That is more spies than the card can remove'
        )
        for (const spy of this.removed) {
            assert(spy.playerId !== this.playerId, 'You remove the spies of other players')
            assert(hasSpyOn(state, this.playerId, spy.cardId), 'You need a spy on that card')
            state.removeSpy(spy.cardId, spy.playerId, spy.post)
        }
        spendSpecial(state, this.cardId, SpecialAction.CounterEspionage)
    }
}

export type BribeMetadata = Type.Static<typeof BribeMetadata>
export const BribeMetadata = Type.Object({
    victimId: Type.String(),
    cost: Type.Integer(),
    effects: EffectsMetadata.properties.effects
})

export type Bribe = Type.Static<typeof Bribe>
export const Bribe = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Bribe),
            playerId: Type.String(),
            cardId: Type.Integer(),
            targetId: Type.Integer(),
            side: Type.Enum(Side),
            // The market card that takes the last rupee, where two stand level for it.
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(BribeMetadata)
        })
    ])
)

const BribeValidator = Compile(Bribe)

export function isBribe(action?: GameAction): action is Bribe {
    return action?.type === ActionType.Bribe
}

export class HydratedBribe extends HydratableAction<typeof Bribe> implements Bribe {
    declare type: ActionType.Bribe
    declare playerId: string
    declare cardId: number
    declare targetId: number
    declare side: Side
    declare payeeId?: number
    declare metadata?: BribeMetadata

    constructor(data: Bribe) {
        super(data, BribeValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(specialProblem(state, this.playerId, this.cardId, SpecialAction.Bribe))
        assertNoProblem(bribeProblem(state, this.playerId, this.targetId))
        const player = state.getPlayerState(this.playerId)
        const victim = state.ownerOf(this.targetId)
        assertExists(victim, 'That card is not in a tableau')
        const target = cardDefinition(this.targetId)
        const coup = wouldCoup(state, this.targetId)
        const affairs = affairsOf(state, context)
        affairs.payMarket(
            player,
            paymentsOf(rightmostDue(state.market, bribeCost(this.targetId)), this.payeeId)
        )
        spendSpecial(state, this.cardId, SpecialAction.Bribe)

        const { spies } = state.tableauCard(this.targetId)
        remove(victim.tableau, state.tableauCard(this.targetId))
        const taken = {
            cardId: this.targetId,
            spies: spies.map((spy) =>
                spy.playerId === this.playerId
                    ? { playerId: spy.playerId, post: SpyPost.Card }
                    : { playerId: spy.playerId, post: spy.post }
            )
        }
        if (this.side === Side.Left) player.tableau.unshift(taken)
        else player.tableau.push(taken)

        const tribes = coup ? state.tribes(target.region, victim.playerId) : 0
        if (target.patriot !== undefined) affairs.changeLoyalty(player, target.patriot)
        affairs.checkDefaultLoyalty(victim)
        if (tribes > 0) {
            state.addTribes(target.region, victim.playerId, -tribes)
            affairs.effects.push({
                kind: EffectKind.Coup,
                playerId: this.playerId,
                victimId: victim.playerId,
                region: target.region,
                count: tribes
            })
            state.tasks.push(affairs.tribesTask(player, this.targetId, tribes))
        }
        this.metadata = {
            victimId: victim.playerId,
            cost: bribeCost(this.targetId),
            effects: affairs.settle()
        }
    }
}

export type AssassinateMetadata = Type.Static<typeof AssassinateMetadata>
export const AssassinateMetadata = Type.Object({
    victimId: Type.String(),
    effects: EffectsMetadata.properties.effects
})

export type Assassinate = Type.Static<typeof Assassinate>
export const Assassinate = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Assassinate),
            playerId: Type.String(),
            cardId: Type.Integer(),
            targetId: Type.Integer(),
            takePrize: Type.Boolean(),
            // The market card that takes the last rupee, where two stand level for it.
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(AssassinateMetadata)
        })
    ])
)

const AssassinateValidator = Compile(Assassinate)

export function isAssassinate(action?: GameAction): action is Assassinate {
    return action?.type === ActionType.Assassinate
}

// Rule E8: the card is discarded, whether or not the assassin then keeps it as a Loyalty Prize.
export class HydratedAssassinate
    extends HydratableAction<typeof Assassinate>
    implements Assassinate
{
    declare type: ActionType.Assassinate
    declare playerId: string
    declare cardId: number
    declare targetId: number
    declare takePrize: boolean
    declare payeeId?: number
    declare metadata?: AssassinateMetadata

    constructor(data: Assassinate) {
        super(data, AssassinateValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(
            specialProblem(state, this.playerId, this.cardId, SpecialAction.Assassinate)
        )
        assertNoProblem(assassinationProblem(state, this.playerId, this.targetId))
        const player = state.getPlayerState(this.playerId)
        const victim = state.ownerOf(this.targetId)
        assertExists(victim, 'That card is not in a tableau')
        const { prize } = cardDefinition(this.targetId)
        assert(!this.takePrize || prize !== undefined, 'That card is no Loyalty Prize')
        const affairs = affairsOf(state, context)
        affairs.payMarket(
            player,
            paymentsOf(rightmostDue(state.market, ASSASSINATION_COST), this.payeeId)
        )
        spendSpecial(state, this.cardId, SpecialAction.Assassinate)
        if (this.takePrize && prize !== undefined) {
            player.prizes.push(this.targetId)
            affairs.changeLoyalty(player, prize)
        }
        // Taking the prize of another empire may have cost the player this very card.
        if (victim.tableauCard(this.targetId) !== undefined) {
            affairs.removeFromTableau(
                victim,
                this.targetId,
                this.takePrize ? Destination.Prize : Destination.Discards
            )
        } else {
            remove(state.discards, this.targetId)
        }
        this.metadata = { victimId: victim.playerId, effects: affairs.settle() }
    }
}

export type Commerce = Type.Static<typeof Commerce>
export const Commerce = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Commerce),
            playerId: Type.String(),
            cardId: Type.Integer(),
            takings: Type.Array(Taking)
        })
    ])
)

const CommerceValidator = Compile(Commerce)

export function isCommerce(action?: GameAction): action is Commerce {
    return action?.type === ActionType.Commerce
}

export class HydratedCommerce extends HydratableAction<typeof Commerce> implements Commerce {
    declare type: ActionType.Commerce
    declare playerId: string
    declare cardId: number
    declare takings: Taking[]

    constructor(data: Commerce) {
        super(data, CommerceValidator)
    }

    apply(state: HydratedPaxGameState) {
        assertNoProblem(specialProblem(state, this.playerId, this.cardId, SpecialAction.Commerce))
        assert(
            takenIn(this.takings) <= cardDefinition(this.cardId).rank,
            'That is more rupees than the card can take'
        )
        assert(
            this.takings.every((taking) => taking.playerId === undefined),
            'Commerce takes rupees from the market'
        )
        collectTakings(state, this.playerId, this.takings)
        spendSpecial(state, this.cardId, SpecialAction.Commerce)
    }
}

export type BuyGiftMetadata = Type.Static<typeof BuyGiftMetadata>
export const BuyGiftMetadata = Type.Object({
    empire: Type.Enum(Empire),
    effects: EffectsMetadata.properties.effects
})

export type BuyGift = Type.Static<typeof BuyGift>
export const BuyGift = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuyGift),
            playerId: Type.String(),
            cardId: Type.Integer(),
            gift: Type.Integer(),
            // The market card that takes the last rupee, where two stand level for it.
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(BuyGiftMetadata)
        })
    ])
)

const BuyGiftValidator = Compile(BuyGift)

export function isBuyGift(action?: GameAction): action is BuyGift {
    return action?.type === ActionType.BuyGift
}

export class HydratedBuyGift extends HydratableAction<typeof BuyGift> implements BuyGift {
    declare type: ActionType.BuyGift
    declare playerId: string
    declare cardId: number
    declare gift: number
    declare payeeId?: number
    declare metadata?: BuyGiftMetadata

    constructor(data: BuyGift) {
        super(data, BuyGiftValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(specialProblem(state, this.playerId, this.cardId, SpecialAction.Gift))
        assertNoProblem(giftProblem(state, this.playerId, this.gift))
        const player = state.getPlayerState(this.playerId)
        const affairs = affairsOf(state, context)
        affairs.payMarket(player, paymentsOf(rightmostDue(state.market, this.gift), this.payeeId))
        spendSpecial(state, this.cardId, SpecialAction.Gift)
        state.tasks.push({ kind: TaskKind.PlaceGift, playerId: this.playerId, gift: this.gift })
        const empire = player.empire()
        this.metadata = { empire, effects: affairs.settle() }
    }
}

export type GiveRupees = Type.Static<typeof GiveRupees>
export const GiveRupees = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.GiveRupees),
            playerId: Type.String(),
            cardId: Type.Integer(),
            receiverId: Type.String(),
            rupees: Type.Integer({ minimum: 1 })
        })
    ])
)

const GiveRupeesValidator = Compile(GiveRupees)

export function isGiveRupees(action?: GameAction): action is GiveRupees {
    return action?.type === ActionType.GiveRupees
}

// Rule E10.4: instead of a gift, up to the card's rank in rupees to another player.
export class HydratedGiveRupees extends HydratableAction<typeof GiveRupees> implements GiveRupees {
    declare type: ActionType.GiveRupees
    declare playerId: string
    declare cardId: number
    declare receiverId: string
    declare rupees: number

    constructor(data: GiveRupees) {
        super(data, GiveRupeesValidator)
    }

    apply(state: HydratedPaxGameState) {
        assertNoProblem(specialProblem(state, this.playerId, this.cardId, SpecialAction.Gift))
        const player = state.getPlayerState(this.playerId)
        assert(this.receiverId !== this.playerId, 'You give rupees to another player')
        assert(
            this.rupees <= cardDefinition(this.cardId).rank,
            'That is more rupees than the card can give'
        )
        assert(player.rupees >= this.rupees, 'You do not have that many rupees')
        player.rupees -= this.rupees
        state.getPlayerState(this.receiverId).rupees += this.rupees
        spendSpecial(state, this.cardId, SpecialAction.Gift)
    }
}

export type Tax = Type.Static<typeof Tax>
export const Tax = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Tax),
            playerId: Type.String(),
            cardId: Type.Integer(),
            takings: Type.Array(Taking)
        })
    ])
)

const TaxValidator = Compile(Tax)

export function isTax(action?: GameAction): action is Tax {
    return action?.type === ActionType.Tax
}

export class HydratedTax extends HydratableAction<typeof Tax> implements Tax {
    declare type: ActionType.Tax
    declare playerId: string
    declare cardId: number
    declare takings: Taking[]

    constructor(data: Tax) {
        super(data, TaxValidator)
    }

    apply(state: HydratedPaxGameState) {
        assertNoProblem(specialProblem(state, this.playerId, this.cardId, SpecialAction.Tax))
        const card = cardDefinition(this.cardId)
        assert(takenIn(this.takings) <= card.rank, 'That is more rupees than the card can take')
        assert(
            this.takings.every(
                ({ playerId, cardId }) => (playerId === undefined) !== (cardId === undefined)
            ),
            'Each rupee comes from a player or from a card'
        )
        const base = taxBase(state, this.playerId, card.region)
        for (const { playerId, cardId } of this.takings) {
            const source =
                playerId !== undefined
                    ? base.players.find((entry) => entry.playerId === playerId)
                    : base.cards.find((entry) => entry.cardId === cardId)
            assertExists(source, 'Nothing can be taxed there')
            const asked = this.takings.filter(
                (taking) => taking.playerId === playerId && taking.cardId === cardId
            )
            assert(takenIn(asked) <= source.rupees, 'That is more than can be taxed there')
        }
        collectTakings(state, this.playerId, this.takings)
        spendSpecial(state, this.cardId, SpecialAction.Tax)
    }
}
