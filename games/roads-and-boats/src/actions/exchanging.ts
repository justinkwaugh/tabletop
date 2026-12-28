import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { TransporterKind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    closeExchange,
    exchangeProblem,
    exchangeWaitsFor,
    findExchange,
    makeExchange
} from '../model/exchange.js'
import { Exchange, Handover, type HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { PlaceId } from '../model/land.js'
import { acceptOrder, isPaused } from '../model/order.js'
import { MOST_PARTS } from '../model/payment.js'
import { Phase } from '../model/phases.js'
import { PlayerAction, actingPlayer, assertNoProblem, actInPhase } from './shared.js'

export type ExchangeDetails = Type.Static<typeof ExchangeDetails>
export const ExchangeDetails = Type.Object({
    exchange: Exchange,
    kind: Type.Enum(TransporterKind),
    otherKind: Type.Enum(TransporterKind),
    place: PlaceId
})

function detailsOf(state: HydratedRoadsAndBoatsGameState, exchange: Exchange): ExchangeDetails {
    const { kind, place } = state.transporter(exchange.transporterId)
    const { kind: otherKind } = state.transporter(exchange.otherId)
    return { exchange, kind, otherKind, place }
}

function assertInOrder(state: HydratedRoadsAndBoatsGameState, exchange: Exchange) {
    const ahead = exchangeWaitsFor(state, exchange)
    assert(ahead.length === 0, 'Somebody comes first in the order of play')
}

export type OfferExchange = Type.Static<typeof OfferExchange>
export const OfferExchange = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.OfferExchange),
            transporterId: Type.String(),
            otherId: Type.String(),
            handovers: Type.Array(Handover, { maxItems: MOST_PARTS }),
            metadata: Type.Optional(ExchangeDetails)
        })
    ])
)

const OfferExchangeValidator = Compile(OfferExchange)

export function isOfferExchange(action?: GameAction): action is OfferExchange {
    return action?.type === ActionType.OfferExchange
}

export class HydratedOfferExchange
    extends HydratableAction<typeof OfferExchange>
    implements OfferExchange
{
    declare type: ActionType.OfferExchange
    declare playerId: string
    declare transporterId: string
    declare otherId: string
    declare handovers: Handover[]
    declare metadata?: ExchangeDetails

    constructor(data: OfferExchange) {
        super(data, OfferExchangeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = actInPhase(
            state,
            this.playerId,
            Phase.Production,
            Phase.Movement,
            Phase.Building
        )
        const { transporterId, otherId, handovers } = this
        const toId = state.transporter(otherId).playerId
        const asked = state.exchanges.some(
            (open) => open.transporterId === transporterId && open.otherId === otherId
        )
        assert(!asked, 'You have asked already')
        const terms = { fromId: this.playerId, toId, transporterId, otherId, handovers }
        assertNoProblem(exchangeProblem(state, terms))
        const exchange = { id: player.nextOfferId(), ...terms }
        assertInOrder(state, exchange)
        state.exchanges.push(exchange)
        this.metadata = detailsOf(state, exchange)
        // What the other player does next can depend on being asked, so Undo cannot pass it.
        if (!state.activePlayerIds.includes(toId)) this.simultaneousGroupId = undefined
    }
}

const ANSWER = {
    exchangeId: Type.String(),
    metadata: Type.Optional(ExchangeDetails)
}

export type WithdrawExchange = Type.Static<typeof WithdrawExchange>
export const WithdrawExchange = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.WithdrawExchange), ...ANSWER })
    ])
)

const WithdrawExchangeValidator = Compile(WithdrawExchange)

export function isWithdrawExchange(action?: GameAction): action is WithdrawExchange {
    return action?.type === ActionType.WithdrawExchange
}

export class HydratedWithdrawExchange
    extends HydratableAction<typeof WithdrawExchange>
    implements WithdrawExchange
{
    declare type: ActionType.WithdrawExchange
    declare playerId: string
    declare exchangeId: string
    declare metadata?: ExchangeDetails

    constructor(data: WithdrawExchange) {
        super(data, WithdrawExchangeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Working)
        const exchange = findExchange(state, this.exchangeId)
        assert(exchange.fromId === this.playerId, 'You did not ask for that')
        this.metadata = detailsOf(state, exchange)
        closeExchange(state, exchange.id)
    }
}

export type AcceptExchange = Type.Static<typeof AcceptExchange>
export const AcceptExchange = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.AcceptExchange), ...ANSWER })
    ])
)

const AcceptExchangeValidator = Compile(AcceptExchange)

export function isAcceptExchange(action?: GameAction): action is AcceptExchange {
    return action?.type === ActionType.AcceptExchange
}

export class HydratedAcceptExchange
    extends HydratableAction<typeof AcceptExchange>
    implements AcceptExchange
{
    declare type: ActionType.AcceptExchange
    declare playerId: string
    declare exchangeId: string
    declare metadata?: ExchangeDetails

    constructor(data: AcceptExchange) {
        super(data, AcceptExchangeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const exchange = askedExchange(state, this)
        assert(!isPaused(state, this.playerId), 'The order of play is about to be set')
        assertNoProblem(exchangeProblem(state, exchange))
        assertInOrder(state, exchange)
        this.metadata = detailsOf(state, exchange)
        makeExchange(state, exchange)
        closeExchange(state, exchange.id)
        const player = state.getPlayerState(this.playerId)
        player.stopWaiting()
        // The goods have come in this order of play, so it stands.
        if (player.phase === Phase.Movement) acceptOrder(state, player)
        this.simultaneousGroupId = undefined
    }
}

export type DeclineExchange = Type.Static<typeof DeclineExchange>
export const DeclineExchange = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.DeclineExchange), ...ANSWER })
    ])
)

const DeclineExchangeValidator = Compile(DeclineExchange)

export function isDeclineExchange(action?: GameAction): action is DeclineExchange {
    return action?.type === ActionType.DeclineExchange
}

export class HydratedDeclineExchange
    extends HydratableAction<typeof DeclineExchange>
    implements DeclineExchange
{
    declare type: ActionType.DeclineExchange
    declare playerId: string
    declare exchangeId: string
    declare metadata?: ExchangeDetails

    constructor(data: DeclineExchange) {
        super(data, DeclineExchangeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const exchange = askedExchange(state, this)
        this.metadata = detailsOf(state, exchange)
        closeExchange(state, exchange.id)
        this.simultaneousGroupId = undefined
    }
}

function askedExchange(
    state: HydratedRoadsAndBoatsGameState,
    { playerId, exchangeId }: { playerId: string; exchangeId: string }
): Exchange {
    actingPlayer(state, playerId, MachineState.Working)
    const exchange = findExchange(state, exchangeId)
    assert(exchange.toId === playerId, 'You are not asked that')
    return exchange
}
