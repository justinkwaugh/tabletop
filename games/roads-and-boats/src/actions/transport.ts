import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, assertExists, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'

import { Goods } from '../components/goods.js'
import { Terrain } from '../components/terrain.js'
import { MOST_STEPS, TransporterKind, isBoat } from '../components/transporters.js'
import { MachineState } from '../definition/states.js'
import { board, boardProblem, unload, unloadProblem } from '../model/carrying.js'
import { groundOfBerths, groundOfTransfer } from '../model/conflicts.js'
import {
    dropGoods,
    dropProblem,
    flightProblem,
    fly,
    landPlane,
    landProblem
} from '../model/flight.js'
import { isEndangered, sinks } from '../model/flood.js'
import { groundOfTrip, journeyProblem, takeJourney } from '../model/journey.js'
import { PlaceId, tileOf } from '../model/land.js'
import { HolderId, isPlaceHolder } from '../model/payment.js'
import { Phase } from '../model/phases.js'
import { Fare, rideTrain, trainProblem } from '../model/rails.js'
import { ShowReport, holdShow, isShowAt } from '../model/shows.js'
import { plain } from '../model/stacks.js'
import { TileId } from '../model/tiles.js'
import { transfer, transferProblem } from '../model/transfer.js'
import { Position, isAloft, type Transporter } from '../model/transporter.js'
import {
    PlayerAction,
    actingPlayer,
    assertNobodyProduces,
    assertNoProblem,
    assertUncontested,
    actInPhase
} from './shared.js'

// With the land as it is now: a later flood or irrigation changes it.
export function tripDetails(
    state: HydratedRoadsAndBoatsGameState,
    transporter: Transporter,
    to: PlaceId
) {
    const { id, kind, place, cargo, flock = [] } = transporter
    const passenger = state.passengerOf(id)
    return {
        kind,
        from: place,
        ground: state.land().terrain(tileOf(to)),
        load: plain([...cargo, ...flock]),
        ...(passenger ? { passenger: passenger.kind } : {})
    }
}

export function showDetails(state: HydratedRoadsAndBoatsGameState, transporter: Transporter) {
    const show = holdShow(state, transporter)
    return show ? { show } : {}
}

export type MoveGoodsDetails = Type.Static<typeof MoveGoodsDetails>
export const MoveGoodsDetails = Type.Object({
    kind: Type.Enum(TransporterKind),
    place: PlaceId,
    otherKind: Type.Optional(Type.Enum(TransporterKind))
})

export type MoveGoods = Type.Static<typeof MoveGoods>
export const MoveGoods = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.MoveGoods),
            transporterId: Type.String(),
            from: HolderId,
            to: HolderId,
            goods: Goods,
            metadata: Type.Optional(MoveGoodsDetails)
        })
    ])
)

const MoveGoodsValidator = Compile(MoveGoods)

export function isMoveGoods(action?: GameAction): action is MoveGoods {
    return action?.type === ActionType.MoveGoods
}

export class HydratedMoveGoods extends HydratableAction<typeof MoveGoods> implements MoveGoods {
    declare type: ActionType.MoveGoods
    declare playerId: string
    declare transporterId: string
    declare from: HolderId
    declare to: HolderId
    declare goods: Goods
    declare metadata?: MoveGoodsDetails

    constructor(data: MoveGoods) {
        super(data, MoveGoodsValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        this.assertMayHandle(state)
        assertNoProblem(transferProblem(state, this))
        const { kind, place } = state.transporter(this.transporterId)
        if (state.machineState === MachineState.Working) {
            assertUncontested(state, this.playerId, groundOfTransfer(state, this))
        }
        const other = [this.from, this.to].find(
            (holder) => !isPlaceHolder(holder) && holder !== this.transporterId
        )
        this.metadata = {
            kind,
            place,
            ...(other ? { otherKind: state.transporter(other).kind } : {})
        }
        transfer(state, this)
    }

    // At home a player can still load what they bought in the wonder phase, before anyone else can
    // (&Cetera, Trade).
    private assertMayHandle(state: HydratedRoadsAndBoatsGameState) {
        if (state.machineState === MachineState.Working) {
            actInPhase(state, this.playerId, Phase.Production, Phase.Movement, Phase.Building)
            return
        }
        const { home } = actingPlayer(
            state,
            this.playerId,
            MachineState.Trading,
            MachineState.BuildingWonder,
            MachineState.Fleeing
        )
        const { place } = state.transporter(this.transporterId)
        if (state.machineState === MachineState.Fleeing) {
            assert(sinks(state, place), 'Only where the land sinks')
            return
        }
        assert(home !== undefined && tileOf(home) === tileOf(place), 'Only at home')
    }
}

export type TripDetails = Type.Static<typeof TripDetails>
export const TripDetails = Type.Object({
    kind: Type.Enum(TransporterKind),
    from: PlaceId,
    ground: Type.Enum(Terrain),
    load: Goods,
    passenger: Type.Optional(Type.Enum(TransporterKind)),
    show: Type.Optional(ShowReport)
})

export type Move = Type.Static<typeof Move>
export const Move = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Move),
            transporterId: Type.String(),
            path: Type.Array(Position, { maxItems: MOST_STEPS }),
            geese: Type.Integer({ minimum: 0 }),
            geeseTo: Type.Optional(PlaceId),
            metadata: Type.Optional(TripDetails)
        })
    ])
)

const MoveValidator = Compile(Move)

export function isMove(action?: GameAction): action is Move {
    return action?.type === ActionType.Move
}

export class HydratedMove extends HydratableAction<typeof Move> implements Move {
    declare type: ActionType.Move
    declare playerId: string
    declare transporterId: string
    declare path: Position[]
    declare geese: number
    declare geeseTo?: PlaceId
    declare metadata?: TripDetails

    constructor(data: Move) {
        super(data, MoveValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Movement)
        assertNoProblem(journeyProblem(state, this.playerId, this))
        const transporter = state.transporter(this.transporterId)
        const { place } = this.path[this.path.length - 1]
        const touched = groundOfTrip(state, transporter, place, this.geese)
        assertNobodyProduces(state, this.playerId, [tileOf(transporter.place), tileOf(place)])
        assertUncontested(state, this.playerId, touched)
        const details = tripDetails(state, transporter, place)
        takeJourney(state, this)
        this.metadata = { ...details, ...showDetails(state, transporter) }
    }
}

export type Fly = Type.Static<typeof Fly>
export const Fly = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Fly),
            transporterId: Type.String(),
            to: TileId,
            geese: Type.Integer({ minimum: 0 }),
            metadata: Type.Optional(TripDetails)
        })
    ])
)

const FlyValidator = Compile(Fly)

export function isFly(action?: GameAction): action is Fly {
    return action?.type === ActionType.Fly
}

export class HydratedFly extends HydratableAction<typeof Fly> implements Fly {
    declare type: ActionType.Fly
    declare playerId: string
    declare transporterId: string
    declare to: TileId
    declare geese: number
    declare metadata?: TripDetails

    constructor(data: Fly) {
        super(data, FlyValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Movement)
        assertNoProblem(flightProblem(state, this.playerId, this))
        const plane = state.transporter(this.transporterId)
        if (!isAloft(plane)) assertUncontested(state, this.playerId, [tileOf(plane.place)])
        this.metadata = tripDetails(state, plane, state.land().banks(this.to)[0])
        fly(state, this)
    }
}

export type DropGoods = Type.Static<typeof DropGoods>
export const DropGoods = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DropGoods),
            transporterId: Type.String(),
            to: PlaceId,
            goods: Goods,
            geese: Type.Integer({ minimum: 0 })
        })
    ])
)

const DropGoodsValidator = Compile(DropGoods)

export function isDropGoods(action?: GameAction): action is DropGoods {
    return action?.type === ActionType.DropGoods
}

export class HydratedDropGoods extends HydratableAction<typeof DropGoods> implements DropGoods {
    declare type: ActionType.DropGoods
    declare playerId: string
    declare transporterId: string
    declare to: PlaceId
    declare goods: Goods
    declare geese: number

    constructor(data: DropGoods) {
        super(data, DropGoodsValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Movement)
        assertNoProblem(dropProblem(state, this.playerId, this))
        assertUncontested(state, this.playerId, [tileOf(this.to)])
        dropGoods(state, this)
    }
}

export type LandPlane = Type.Static<typeof LandPlane>
export const LandPlane = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.LandPlane),
            transporterId: Type.String(),
            to: PlaceId,
            metadata: Type.Optional(TripDetails)
        })
    ])
)

const LandPlaneValidator = Compile(LandPlane)

export function isLandPlane(action?: GameAction): action is LandPlane {
    return action?.type === ActionType.LandPlane
}

export class HydratedLandPlane extends HydratableAction<typeof LandPlane> implements LandPlane {
    declare type: ActionType.LandPlane
    declare playerId: string
    declare transporterId: string
    declare to: PlaceId
    declare metadata?: TripDetails

    constructor(data: LandPlane) {
        super(data, LandPlaneValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Movement)
        assertNoProblem(landProblem(state, this.playerId, this))
        const plane = state.transporter(this.transporterId)
        const start = isAloft(plane) ? [] : [tileOf(plane.place)]
        assertUncontested(state, this.playerId, [...start, tileOf(this.to)])
        this.metadata = tripDetails(state, plane, this.to)
        landPlane(state, this)
    }
}

export type TakeTrain = Type.Static<typeof TakeTrain>
export const TakeTrain = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.TakeTrain),
            transporterId: Type.String(),
            to: Position,
            fare: Fare,
            geese: Type.Integer({ minimum: 0 }),
            geeseTo: Type.Optional(PlaceId),
            metadata: Type.Optional(TripDetails)
        })
    ])
)

const TakeTrainValidator = Compile(TakeTrain)

export function isTakeTrain(action?: GameAction): action is TakeTrain {
    return action?.type === ActionType.TakeTrain
}

export class HydratedTakeTrain extends HydratableAction<typeof TakeTrain> implements TakeTrain {
    declare type: ActionType.TakeTrain
    declare playerId: string
    declare transporterId: string
    declare to: Position
    declare fare: Fare
    declare geese: number
    declare geeseTo?: PlaceId
    declare metadata?: TripDetails

    constructor(data: TakeTrain) {
        super(data, TakeTrainValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Movement)
        assertNoProblem(trainProblem(state, this.playerId, this))
        const transporter = state.transporter(this.transporterId)
        assertUncontested(state, this.playerId, [tileOf(transporter.place), tileOf(this.to.place)])
        const details = tripDetails(state, transporter, this.to.place)
        rideTrain(state, this)
        this.metadata = { ...details, ...showDetails(state, transporter) }
    }
}

export type CarryDetails = Type.Static<typeof CarryDetails>
export const CarryDetails = Type.Object({
    kind: Type.Enum(TransporterKind),
    carrier: Type.Enum(TransporterKind),
    place: PlaceId,
    show: Type.Optional(ShowReport)
})

export type Board = Type.Static<typeof Board>
export const Board = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Board),
            transporterId: Type.String(),
            carrierId: Type.String(),
            metadata: Type.Optional(CarryDetails)
        })
    ])
)

const BoardValidator = Compile(Board)

export function isBoard(action?: GameAction): action is Board {
    return action?.type === ActionType.Board
}

export class HydratedBoard extends HydratableAction<typeof Board> implements Board {
    declare type: ActionType.Board
    declare playerId: string
    declare transporterId: string
    declare carrierId: string
    declare metadata?: CarryDetails

    constructor(data: Board) {
        super(data, BoardValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const passenger = state.transporter(this.transporterId)
        const carrier = state.transporter(this.carrierId)
        this.assertMayBoard(state, passenger, carrier)
        assert(carrier.playerId === this.playerId, 'That is not your transporter')
        assertNoProblem(boardProblem(state, passenger, carrier))
        board(state, passenger, carrier)
        this.metadata = { kind: passenger.kind, carrier: carrier.kind, place: carrier.place }
    }

    private assertMayBoard(
        state: HydratedRoadsAndBoatsGameState,
        passenger: Transporter,
        carrier: Transporter
    ) {
        if (state.machineState !== MachineState.Fleeing) {
            actInPhase(state, this.playerId, Phase.Production, Phase.Movement, Phase.Building)
            const berths = groundOfBerths(state, [passenger, carrier], false)
            assertUncontested(state, this.playerId, berths)
            return
        }
        actingPlayer(state, this.playerId, MachineState.Fleeing)
        assert(isEndangered(state, passenger), 'It is safe where it is')
        assert(isBoat(carrier.kind), 'Only a boat is safe there')
    }
}

export type Unload = Type.Static<typeof Unload>
export const Unload = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Unload),
            transporterId: Type.String(),
            at: Position,
            metadata: Type.Optional(CarryDetails)
        })
    ])
)

const UnloadValidator = Compile(Unload)

export function isUnload(action?: GameAction): action is Unload {
    return action?.type === ActionType.Unload
}

export class HydratedUnload extends HydratableAction<typeof Unload> implements Unload {
    declare type: ActionType.Unload
    declare playerId: string
    declare transporterId: string
    declare at: Position
    declare metadata?: CarryDetails

    constructor(data: Unload) {
        super(data, UnloadValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Movement)
        const passenger = state.transporter(this.transporterId)
        assertNoProblem(unloadProblem(state, this.playerId, passenger, this.at))
        assertExists(passenger.aboard, 'It is being carried')
        const carrier = state.transporter(passenger.aboard)
        const { place } = carrier
        const tiles = [tileOf(this.at.place)]
        if (isShowAt(state, passenger, this.at.place))
            assertUncontested(state, this.playerId, tiles)
        else assertNobodyProduces(state, this.playerId, tiles)
        unload(passenger, this.at)
        this.metadata = {
            kind: passenger.kind,
            carrier: carrier.kind,
            place,
            ...showDetails(state, passenger)
        }
    }
}
