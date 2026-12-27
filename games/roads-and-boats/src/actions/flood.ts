import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, assertExists } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { FloodReport, flee, fleeProblem, homeMoveProblem, sinkLand } from '../model/flood.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { PlaceId } from '../model/land.js'
import { Position } from '../model/transporter.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'
import { TripDetails, showDetails, tripDetails } from './transport.js'

export type Flee = Type.Static<typeof Flee>
export const Flee = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Flee),
            transporterId: Type.String(),
            to: Position,
            metadata: Type.Optional(TripDetails)
        })
    ])
)

const FleeValidator = Compile(Flee)

export function isFlee(action?: GameAction): action is Flee {
    return action?.type === ActionType.Flee
}

export class HydratedFlee extends HydratableAction<typeof Flee> implements Flee {
    declare type: ActionType.Flee
    declare playerId: string
    declare transporterId: string
    declare to: Position
    declare metadata?: TripDetails

    constructor(data: Flee) {
        super(data, FleeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Fleeing)
        const transporter = state.transporter(this.transporterId)
        assertNoProblem(fleeProblem(state, this.playerId, transporter, this.to))
        const details = tripDetails(state, transporter, this.to.place)
        flee(state, transporter, this.to)
        this.metadata = { ...details, ...showDetails(state, transporter) }
    }
}

export type HomeMoveDetails = Type.Static<typeof HomeMoveDetails>
export const HomeMoveDetails = Type.Object({ from: PlaceId })

export type MoveHome = Type.Static<typeof MoveHome>
export const MoveHome = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.MoveHome),
            to: PlaceId,
            metadata: Type.Optional(HomeMoveDetails)
        })
    ])
)

const MoveHomeValidator = Compile(MoveHome)

export function isMoveHome(action?: GameAction): action is MoveHome {
    return action?.type === ActionType.MoveHome
}

export class HydratedMoveHome extends HydratableAction<typeof MoveHome> implements MoveHome {
    declare type: ActionType.MoveHome
    declare playerId: string
    declare to: PlaceId
    declare metadata?: HomeMoveDetails

    constructor(data: MoveHome) {
        super(data, MoveHomeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.Fleeing)
        assertNoProblem(homeMoveProblem(state, this.playerId, this.to))
        assertExists(player.home, 'The home that moves stands somewhere')
        this.metadata = { from: player.home }
        player.home = this.to
    }
}

export type FinishFleeing = Type.Static<typeof FinishFleeing>
export const FinishFleeing = Type.Evaluate(
    Type.Intersect([PlayerAction, Type.Object({ type: Type.Literal(ActionType.FinishFleeing) })])
)

const FinishFleeingValidator = Compile(FinishFleeing)

export function isFinishFleeing(action?: GameAction): action is FinishFleeing {
    return action?.type === ActionType.FinishFleeing
}

export class HydratedFinishFleeing
    extends HydratableAction<typeof FinishFleeing>
    implements FinishFleeing
{
    declare type: ActionType.FinishFleeing
    declare playerId: string

    constructor(data: FinishFleeing) {
        super(data, FinishFleeingValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.Fleeing)
        state.sinking = state.sinking?.filter((playerId) => playerId !== this.playerId)
    }
}

export type SinkLand = Type.Static<typeof SinkLand>
export const SinkLand = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.SinkLand),
            metadata: Type.Optional(FloodReport)
        })
    ])
)

const SinkLandValidator = Compile(SinkLand)

export function isSinkLand(action?: GameAction): action is SinkLand {
    return action?.type === ActionType.SinkLand
}

export class HydratedSinkLand extends HydratableAction<typeof SinkLand> implements SinkLand {
    declare type: ActionType.SinkLand
    declare metadata?: FloodReport

    constructor(data: SinkLand) {
        super(data, SinkLandValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        this.metadata = sinkLand(state)
    }
}
