import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { TradeOffer, type HydratedAntiquityGameState } from '../model/gameState.js'
import { GoodCounts, removeGoods } from '../components/goods.js'
import {
    acceptProblem,
    findOffer,
    hasMarket,
    marketToMan,
    offerProblem,
    returnOffer,
    settleOffer
} from '../model/trade.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type AnsweredOffer = Type.Static<typeof AnsweredOffer>
export const AnsweredOffer = Type.Object({ offer: TradeOffer })

export type OfferTrade = Type.Static<typeof OfferTrade>
export const OfferTrade = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.OfferTrade),
            toId: Type.String(),
            give: GoodCounts,
            take: GoodCounts
        })
    ])
)

const OfferTradeValidator = Compile(OfferTrade)

export function isOfferTrade(action?: GameAction): action is OfferTrade {
    return action?.type === ActionType.OfferTrade
}

export class HydratedOfferTrade extends HydratableAction<typeof OfferTrade> implements OfferTrade {
    declare type: ActionType.OfferTrade
    declare playerId: string
    declare toId: string
    declare give: GoodCounts
    declare take: GoodCounts

    constructor(data: OfferTrade) {
        super(data, OfferTradeValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        assertNoProblem(offerProblem(state, player, this))
        const market = hasMarket(player)
        removeGoods(player.startPlan().estate.goods, this.give)
        state.offers.push({
            id: player.nextOfferId(),
            fromId: this.playerId,
            toId: this.toId,
            give: { ...this.give },
            take: { ...this.take },
            market
        })
        if (!state.activePlayerIds.includes(this.toId)) this.askBack(state)
    }

    // What the other player does next depends on the offer, so the offer leaves the group: Undo
    // could not play their moves again without it.
    private askBack(state: HydratedAntiquityGameState) {
        state.setActive(this.toId)
        this.simultaneousGroupId = undefined
    }
}

export type WithdrawOffer = Type.Static<typeof WithdrawOffer>
export const WithdrawOffer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.WithdrawOffer),
            offerId: Type.String()
        })
    ])
)

const WithdrawOfferValidator = Compile(WithdrawOffer)

export function isWithdrawOffer(action?: GameAction): action is WithdrawOffer {
    return action?.type === ActionType.WithdrawOffer
}

export class HydratedWithdrawOffer
    extends HydratableAction<typeof WithdrawOffer>
    implements WithdrawOffer
{
    declare type: ActionType.WithdrawOffer
    declare playerId: string
    declare offerId: string

    constructor(data: WithdrawOffer) {
        super(data, WithdrawOfferValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        actingPlayer(state, this.playerId, MachineState.BuildingCities)
        const offer = findOffer(state, this.offerId)
        assert(offer.fromId === this.playerId, 'That is not your offer')
        returnOffer(state, offer)
    }
}

export type AcceptOffer = Type.Static<typeof AcceptOffer>
export const AcceptOffer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AcceptOffer),
            offerId: Type.String(),
            metadata: Type.Optional(AnsweredOffer)
        })
    ])
)

const AcceptOfferValidator = Compile(AcceptOffer)

export function isAcceptOffer(action?: GameAction): action is AcceptOffer {
    return action?.type === ActionType.AcceptOffer
}

export class HydratedAcceptOffer
    extends HydratableAction<typeof AcceptOffer>
    implements AcceptOffer
{
    declare type: ActionType.AcceptOffer
    declare playerId: string
    declare offerId: string
    declare metadata?: AnsweredOffer

    constructor(data: AcceptOffer) {
        super(data, AcceptOfferValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        const offer = findOffer(state, this.offerId)
        assertNoProblem(acceptProblem(state, player, offer))
        const market = marketToMan(state, player, offer)
        if (market) player.startPlan().estate.building(market.id).manned = true
        settleOffer(state, offer)
        state.setActive(offer.fromId)
        this.metadata = { offer }
        // Neither side can take back a deal the other relies on.
        this.revealsInfo = true
    }
}

export type DeclineOffer = Type.Static<typeof DeclineOffer>
export const DeclineOffer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DeclineOffer),
            offerId: Type.String(),
            metadata: Type.Optional(AnsweredOffer)
        })
    ])
)

const DeclineOfferValidator = Compile(DeclineOffer)

export function isDeclineOffer(action?: GameAction): action is DeclineOffer {
    return action?.type === ActionType.DeclineOffer
}

export class HydratedDeclineOffer
    extends HydratableAction<typeof DeclineOffer>
    implements DeclineOffer
{
    declare type: ActionType.DeclineOffer
    declare playerId: string
    declare offerId: string
    declare metadata?: AnsweredOffer

    constructor(data: DeclineOffer) {
        super(data, DeclineOfferValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        actingPlayer(state, this.playerId, MachineState.BuildingCities)
        const offer = findOffer(state, this.offerId)
        assert(offer.toId === this.playerId, 'That offer is not made to you')
        returnOffer(state, offer)
        state.setActive(offer.fromId)
        this.metadata = { offer }
    }
}

export type FinishCities = Type.Static<typeof FinishCities>
export const FinishCities = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.FinishCities)
        })
    ])
)

const FinishCitiesValidator = Compile(FinishCities)

export function isFinishCities(action?: GameAction): action is FinishCities {
    return action?.type === ActionType.FinishCities
}

export class HydratedFinishCities
    extends HydratableAction<typeof FinishCities>
    implements FinishCities
{
    declare type: ActionType.FinishCities
    declare playerId: string

    constructor(data: FinishCities) {
        super(data, FinishCitiesValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        actingPlayer(state, this.playerId, MachineState.BuildingCities)
        state.setIdle(this.playerId)
        const refused = state.offers.filter(({ toId }) => toId === this.playerId)
        for (const offer of refused) {
            returnOffer(state, offer)
            state.setActive(offer.fromId)
        }
        if (refused.length > 0) this.simultaneousGroupId = undefined
    }
}
