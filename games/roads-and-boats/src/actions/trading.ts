import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, assertExists, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'

import { Goods } from '../components/goods.js'
import { MachineState } from '../definition/states.js'
import { TradeOffer } from '../model/gameState.js'
import { bargainProblem, closeOffer, findOffer, strikeBargain } from '../model/trade.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type OfferTrade = Type.Static<typeof OfferTrade>
export const OfferTrade = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.OfferTrade),
            toId: Type.String(),
            give: Goods,
            take: Goods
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
    declare give: Goods
    declare take: Goods

    constructor(data: OfferTrade) {
        super(data, OfferTradeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Trading)
        assert(state.trading?.includes(this.playerId), 'You are done trading')
        const bargain = {
            fromId: this.playerId,
            toId: this.toId,
            give: this.give,
            take: this.take
        }
        assertNoProblem(bargainProblem(state, bargain))
        const id = state.getPlayerState(this.playerId).nextOfferId()
        state.offers.push({ id, ...bargain })
        // What a player who was done does next depends on the offer, so Undo cannot pass it.
        if (!state.activePlayerIds.includes(this.toId)) this.simultaneousGroupId = undefined
    }
}

export type TradeDetails = Type.Static<typeof TradeDetails>
export const TradeDetails = Type.Object({ offer: TradeOffer })

export type WithdrawTrade = Type.Static<typeof WithdrawTrade>
export const WithdrawTrade = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.WithdrawTrade),
            offerId: Type.String(),
            metadata: Type.Optional(TradeDetails)
        })
    ])
)

const WithdrawTradeValidator = Compile(WithdrawTrade)

export function isWithdrawTrade(action?: GameAction): action is WithdrawTrade {
    return action?.type === ActionType.WithdrawTrade
}

export class HydratedWithdrawTrade
    extends HydratableAction<typeof WithdrawTrade>
    implements WithdrawTrade
{
    declare type: ActionType.WithdrawTrade
    declare playerId: string
    declare offerId: string
    declare metadata?: TradeDetails

    constructor(data: WithdrawTrade) {
        super(data, WithdrawTradeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Trading)
        const offer = findOffer(state, this.offerId)
        assert(offer.fromId === this.playerId, 'That is not your offer')
        closeOffer(state, offer.id)
        this.metadata = { offer }
    }
}

export type AcceptTrade = Type.Static<typeof AcceptTrade>
export const AcceptTrade = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AcceptTrade),
            offerId: Type.String(),
            metadata: Type.Optional(TradeDetails)
        })
    ])
)

const AcceptTradeValidator = Compile(AcceptTrade)

export function isAcceptTrade(action?: GameAction): action is AcceptTrade {
    return action?.type === ActionType.AcceptTrade
}

export class HydratedAcceptTrade
    extends HydratableAction<typeof AcceptTrade>
    implements AcceptTrade
{
    declare type: ActionType.AcceptTrade
    declare playerId: string
    declare offerId: string
    declare metadata?: TradeDetails

    constructor(data: AcceptTrade) {
        super(data, AcceptTradeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Trading)
        const offer = findOffer(state, this.offerId)
        assert(offer.toId === this.playerId, 'That offer is not for you')
        assertNoProblem(bargainProblem(state, offer))
        strikeBargain(state, offer)
        closeOffer(state, offer.id)
        this.metadata = { offer }
        this.simultaneousGroupId = undefined
        // What has come in can be loaded or traded on.
        assertExists(state.trading, 'The trading has begun')
        if (!state.trading.includes(this.playerId)) state.trading.push(this.playerId)
    }
}

export type DeclineTrade = Type.Static<typeof DeclineTrade>
export const DeclineTrade = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DeclineTrade),
            offerId: Type.String(),
            metadata: Type.Optional(TradeDetails)
        })
    ])
)

const DeclineTradeValidator = Compile(DeclineTrade)

export function isDeclineTrade(action?: GameAction): action is DeclineTrade {
    return action?.type === ActionType.DeclineTrade
}

export class HydratedDeclineTrade
    extends HydratableAction<typeof DeclineTrade>
    implements DeclineTrade
{
    declare type: ActionType.DeclineTrade
    declare playerId: string
    declare offerId: string
    declare metadata?: TradeDetails

    constructor(data: DeclineTrade) {
        super(data, DeclineTradeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Trading)
        const offer = findOffer(state, this.offerId)
        assert(offer.toId === this.playerId, 'That offer is not for you')
        closeOffer(state, offer.id)
        this.metadata = { offer }
        this.simultaneousGroupId = undefined
    }
}

export type FinishTrading = Type.Static<typeof FinishTrading>
export const FinishTrading = Type.Evaluate(
    Type.Intersect([PlayerAction, Type.Object({ type: Type.Literal(ActionType.FinishTrading) })])
)

const FinishTradingValidator = Compile(FinishTrading)

export function isFinishTrading(action?: GameAction): action is FinishTrading {
    return action?.type === ActionType.FinishTrading
}

export class HydratedFinishTrading
    extends HydratableAction<typeof FinishTrading>
    implements FinishTrading
{
    declare type: ActionType.FinishTrading
    declare playerId: string

    constructor(data: FinishTrading) {
        super(data, FinishTradingValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Trading)
        assertExists(state.trading, 'The trading has begun')
        state.offers = state.offers.filter(({ toId }) => toId !== this.playerId)
        state.trading = state.trading.filter((playerId) => playerId !== this.playerId)
    }
}
