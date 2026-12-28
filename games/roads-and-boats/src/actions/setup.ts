import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'

import { Good, Goods } from '../components/goods.js'
import { MachineState } from '../definition/states.js'
import { addToLot, bidOn, bidProblem, isFillingLots } from '../model/auction.js'
import { homeProblem, settleHome } from '../model/homes.js'
import { PlaceId } from '../model/land.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type AddToLot = Type.Static<typeof AddToLot>
export const AddToLot = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AddToLot),
            lotId: Type.String(),
            good: Type.Enum(Good)
        })
    ])
)

const AddToLotValidator = Compile(AddToLot)

export function isAddToLot(action?: GameAction): action is AddToLot {
    return action?.type === ActionType.AddToLot
}

export class HydratedAddToLot extends HydratableAction<typeof AddToLot> implements AddToLot {
    declare type: ActionType.AddToLot
    declare playerId: string
    declare lotId: string
    declare good: Good

    constructor(data: AddToLot) {
        super(data, AddToLotValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Auctioning)
        assert(isFillingLots(state), 'The lots are complete')
        addToLot(state, this.lotId, this.good)
    }
}

export type BidDetails = Type.Static<typeof BidDetails>
export const BidDetails = Type.Object({ goods: Goods, outbidId: Type.Optional(Type.String()) })

export type Bid = Type.Static<typeof Bid>
export const Bid = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Bid),
            lotId: Type.String(),
            price: Type.Integer({ minimum: 0 }),
            metadata: Type.Optional(BidDetails)
        })
    ])
)

const BidValidator = Compile(Bid)

export function isBid(action?: GameAction): action is Bid {
    return action?.type === ActionType.Bid
}

export class HydratedBid extends HydratableAction<typeof Bid> implements Bid {
    declare type: ActionType.Bid
    declare playerId: string
    declare lotId: string
    declare price: number
    declare metadata?: BidDetails

    constructor(data: Bid) {
        super(data, BidValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Auctioning)
        assert(!isFillingLots(state), 'The lots are not complete')
        assertNoProblem(bidProblem(state, this.lotId, this.price))
        const { goods, bidderId } = state.lot(this.lotId)
        bidOn(state, this.lotId, this.playerId, this.price)
        this.metadata = { goods, ...(bidderId === undefined ? {} : { outbidId: bidderId }) }
    }
}

export type ChooseHome = Type.Static<typeof ChooseHome>
export const ChooseHome = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.ChooseHome), place: PlaceId })
    ])
)

const ChooseHomeValidator = Compile(ChooseHome)

export function isChooseHome(action?: GameAction): action is ChooseHome {
    return action?.type === ActionType.ChooseHome
}

export class HydratedChooseHome extends HydratableAction<typeof ChooseHome> implements ChooseHome {
    declare type: ActionType.ChooseHome
    declare playerId: string
    declare place: PlaceId

    constructor(data: ChooseHome) {
        super(data, ChooseHomeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.ChoosingHomes)
        assertNoProblem(homeProblem(state, this.place))
        settleHome(state, this.playerId, this.place)
    }
}
