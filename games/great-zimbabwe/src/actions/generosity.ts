import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { GodId } from '../components/gods.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import {
    PlaquePayout,
    ajaOpen,
    canGive,
    distributeGift,
    endGenerosity,
    generosityOf,
    givingPlayers,
    largestGift,
    minimumGift,
    startNextGift,
    stockShare
} from '../model/generosity.js'
import { PlayerAction } from './shared.js'

export function giverId(state: HydratedZimbabweGameState): string | undefined {
    if (state.machineState !== MachineState.Generosity || !state.generosity) return undefined
    return state.turnManager.currentTurn()?.playerId
}

function passTurnOn(state: HydratedZimbabweGameState) {
    state.turnManager.endTurn(state.actionCount)
    startNextGift(state)
}

export type BidMetadata = Type.Static<typeof BidMetadata>
export const BidMetadata = Type.Object({
    fromStock: Type.Integer({ minimum: 0 }),
    // What each plaque in the queue received.
    received: Type.Array(
        Type.Object({ playerId: Type.Optional(Type.String()), cattle: Type.Integer() })
    )
})

export type Bid = Type.Static<typeof Bid>
export const Bid = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Bid),
            playerId: Type.String(),
            amount: Type.Integer({ minimum: 1 }),
            toAja: Type.Optional(Type.Literal(true)),
            metadata: Type.Optional(BidMetadata)
        })
    ])
)

export const BidValidator = Compile(Bid)

export function isBid(action?: GameAction): action is Bid {
    return action?.type === ActionType.Bid
}

export class HydratedBid extends HydratableAction<typeof Bid> implements Bid {
    declare type: ActionType.Bid
    declare playerId: string
    declare amount: number
    declare toAja?: true
    declare metadata?: BidMetadata

    constructor(data: Bid) {
        super(data, BidValidator)
    }

    // A gift is paid in full, even by a player who has given before this round.
    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        assert(giverId(state) === this.playerId, 'It is not your turn to give')
        const generosity = generosityOf(state)
        assert(this.amount >= minimumGift(generosity), 'A gift must top the last one')
        assert(this.amount <= largestGift(state, this.playerId), 'You do not have that many cattle')
        const fromStock = stockShare(state, this.playerId, this.amount)
        state.getPlayerState(this.playerId).cattle -= this.amount - fromStock
        const received = this.toAja ? this.layOnAja(state) : distributeGift(generosity, this.amount)
        generosity.highestGift = this.amount
        if (!generosity.givers.includes(this.playerId)) generosity.givers.push(this.playerId)
        this.metadata = {
            fromStock,
            received: generosity.plaques.map((plaque, index) => ({
                ...(plaque.playerId !== undefined ? { playerId: plaque.playerId } : {}),
                cattle: received[index]
            }))
        }
        passTurnOn(state)
    }

    // A gift on Aja's card leaves the plaques, and the place the next gift starts from, alone.
    private layOnAja(state: HydratedZimbabweGameState): number[] {
        assert(ajaOpen(state, this.playerId), 'A gift cannot go to Aja now')
        const generosity = generosityOf(state)
        const aja = state.adoredGod(GodId.Aja)
        assertExists(aja, 'A player adores Aja')
        aja.cattle += this.amount
        generosity.ajaUsed = true
        return generosity.plaques.map(() => 0)
    }

    static canBid(state: HydratedZimbabweGameState, playerId: string): boolean {
        return giverId(state) === playerId && canGive(state, playerId)
    }
}

export type PassBidMetadata = Type.Static<typeof PassBidMetadata>
export const PassBidMetadata = Type.Object({
    // The place on the order of play track the player took.
    place: Type.Integer({ minimum: 1 }),
    // Set when the player had not the cattle for a gift, so the pass was no choice.
    forced: Type.Optional(Type.Literal(true)),
    // Set when the last pass ends the phase: the order of play, and what each plaque paid out.
    playOrder: Type.Optional(Type.Array(Type.String())),
    payouts: Type.Optional(Type.Array(PlaquePayout))
})

export type PassBid = Type.Static<typeof PassBid>
export const PassBid = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PassBid),
            playerId: Type.String(),
            metadata: Type.Optional(PassBidMetadata)
        })
    ])
)

export const PassBidValidator = Compile(PassBid)

export function isPassBid(action?: GameAction): action is PassBid {
    return action?.type === ActionType.PassBid
}

export class HydratedPassBid extends HydratableAction<typeof PassBid> implements PassBid {
    declare type: ActionType.PassBid
    declare playerId: string
    declare metadata?: PassBidMetadata

    constructor(data: PassBid) {
        super(data, PassBidValidator)
    }

    // A player who passes takes the last place still open on the order of play track.
    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        assert(giverId(state) === this.playerId, 'It is not your turn to give')
        const generosity = generosityOf(state)
        this.metadata = {
            place: givingPlayers(generosity).length,
            ...(canGive(state, this.playerId) ? {} : { forced: true })
        }
        generosity.passed.push(this.playerId)
        if (givingPlayers(generosity).length > 1) {
            passTurnOn(state)
            return
        }
        state.turnManager.endTurn(state.actionCount)
        this.metadata.payouts = endGenerosity(state)
        this.metadata.playOrder = [...state.turnManager.turnOrder]
    }
}
