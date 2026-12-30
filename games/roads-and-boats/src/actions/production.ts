import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'

import { BuildingType } from '../components/buildings.js'
import { Goods } from '../components/goods.js'
import { Subject } from '../components/research.js'
import { TransporterKind } from '../components/transporters.js'
import { MachineState } from '../definition/states.js'
import { crewAt } from '../model/access.js'
import { openSubjects, researchCost } from '../model/choices.js'
import { costProblem } from '../model/construction.js'
import {
    addTransporter,
    nameOfNext,
    breedProblem,
    make,
    makeProblem,
    retire,
    upgradesOf
} from '../model/fleet.js'
import { PlaceId, tileOf } from '../model/land.js'
import { managerProblem, mustAnnounce } from '../model/managers.js'
import { HolderId, Payment, pay } from '../model/payment.js'
import { Phase } from '../model/phases.js'
import { produce, produceProblem } from '../model/production.js'
import { Good } from '../components/goods.js'
import { TileId } from '../model/tiles.js'
import { Position } from '../model/transporter.js'
import { firePlant, fuelFor, leavePlant, plantsAskedNow } from '../model/turn.js'
import {
    PlayerAction,
    actingPlayer,
    assertMayProduce,
    assertNoProblem,
    actInPhase
} from './shared.js'

function assertAsked(
    state: HydratedRoadsAndBoatsGameState,
    { plantId, playerId }: { plantId: string; playerId: string }
) {
    const isAsked = plantsAskedNow(state).some(
        (asked) => asked.plantId === plantId && asked.playerId === playerId
    )
    assert(isAsked, 'You are not asked about that power plant')
}

export type PlantDetails = Type.Static<typeof PlantDetails>
export const PlantDetails = Type.Object({ place: PlaceId })

export type FirePlant = Type.Static<typeof FirePlant>
export const FirePlant = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.FirePlant),
            plantId: Type.String(),
            from: HolderId,
            good: Type.Enum(Good),
            metadata: Type.Optional(PlantDetails)
        })
    ])
)

const FirePlantValidator = Compile(FirePlant)

export function isFirePlant(action?: GameAction): action is FirePlant {
    return action?.type === ActionType.FirePlant
}

export class HydratedFirePlant extends HydratableAction<typeof FirePlant> implements FirePlant {
    declare type: ActionType.FirePlant
    declare playerId: string
    declare plantId: string
    declare from: HolderId
    declare good: Good
    declare metadata?: PlantDetails

    constructor(data: FirePlant) {
        super(data, FirePlantValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.FiringPlants)
        assertAsked(state, this)
        const plant = state.building(this.plantId)
        const fuel = fuelFor(state, this.playerId, plant).some(
            ({ from, good }) => from === this.from && good === this.good
        )
        assert(fuel, 'That wood is not there')
        firePlant(state, this.plantId, this)
        this.metadata = { place: plant.place }
    }
}

export type LeavePlant = Type.Static<typeof LeavePlant>
export const LeavePlant = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.LeavePlant),
            plantId: Type.String(),
            metadata: Type.Optional(PlantDetails)
        })
    ])
)

const LeavePlantValidator = Compile(LeavePlant)

export function isLeavePlant(action?: GameAction): action is LeavePlant {
    return action?.type === ActionType.LeavePlant
}

export class HydratedLeavePlant extends HydratableAction<typeof LeavePlant> implements LeavePlant {
    declare type: ActionType.LeavePlant
    declare playerId: string
    declare plantId: string
    declare metadata?: PlantDetails

    constructor(data: LeavePlant) {
        super(data, LeavePlantValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.FiringPlants)
        assertAsked(state, this)
        leavePlant(state, this.plantId, this.playerId)
        this.metadata = { place: state.building(this.plantId).place }
    }
}

export type ProduceDetails = Type.Static<typeof ProduceDetails>
export const ProduceDetails = Type.Object({
    building: Type.Enum(BuildingType),
    place: PlaceId,
    made: Goods
})

export type Produce = Type.Static<typeof Produce>
export const Produce = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Produce),
            buildingId: Type.String(),
            good: Type.Enum(Good),
            payment: Payment,
            to: HolderId,
            metadata: Type.Optional(ProduceDetails)
        })
    ])
)

const ProduceValidator = Compile(Produce)

export function isProduce(action?: GameAction): action is Produce {
    return action?.type === ActionType.Produce
}

export class HydratedProduce extends HydratableAction<typeof Produce> implements Produce {
    declare type: ActionType.Produce
    declare playerId: string
    declare buildingId: string
    declare good: Good
    declare payment: Payment
    declare to: HolderId
    declare metadata?: ProduceDetails

    constructor(data: Produce) {
        super(data, ProduceValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Production)
        const { type, place } = state.building(this.buildingId)
        assertNoProblem(produceProblem(state, this))
        assertMayProduce(state, this.playerId, [tileOf(place)])
        this.metadata = { building: type, place, made: produce(state, this) }
    }
}

export type MakeDetails = Type.Static<typeof MakeDetails>
export const MakeDetails = Type.Object({
    building: Type.Enum(BuildingType),
    place: PlaceId,
    transporterId: Type.String(),
    kind: Type.Enum(TransporterKind),
    retired: Type.Optional(Type.Enum(TransporterKind))
})

export type MakeTransporter = Type.Static<typeof MakeTransporter>
export const MakeTransporter = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.MakeTransporter),
            buildingId: Type.String(),
            payment: Payment,
            donkeyId: Type.Optional(Type.String()),
            at: Type.Optional(Position),
            retireId: Type.Optional(Type.String()),
            leaveAt: Type.Optional(Position),
            scrapped: Type.Optional(Type.Literal(true)),
            // Which one of the factory's this turn it is, from the second on. A plan knows it by
            // that, also when the one before it is not made after all.
            nth: Type.Optional(Type.Integer({ minimum: 2 })),
            metadata: Type.Optional(MakeDetails)
        })
    ])
)

const MakeTransporterValidator = Compile(MakeTransporter)

export function isMakeTransporter(action?: GameAction): action is MakeTransporter {
    return action?.type === ActionType.MakeTransporter
}

export class HydratedMakeTransporter
    extends HydratableAction<typeof MakeTransporter>
    implements MakeTransporter
{
    declare type: ActionType.MakeTransporter
    declare playerId: string
    declare buildingId: string
    declare payment: Payment
    declare donkeyId?: string
    declare at?: Position
    declare retireId?: string
    declare leaveAt?: Position
    declare scrapped?: true
    declare nth?: number
    declare metadata?: MakeDetails

    constructor(data: MakeTransporter) {
        super(data, MakeTransporterValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Production)
        const { type, place } = state.building(this.buildingId)
        assertNoProblem(makeProblem(state, this))
        const retired = this.retireId ? state.transporter(this.retireId) : undefined
        assertMayProduce(state, this.playerId, [
            tileOf(place),
            ...(retired ? [tileOf(retired.place)] : [])
        ])
        const { id, kind } = make(state, this)
        this.metadata = {
            building: type,
            place,
            transporterId: id,
            kind,
            ...(retired ? { retired: retired.kind } : {})
        }
    }
}

export type Research = Type.Static<typeof Research>
export const Research = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Research),
            place: PlaceId,
            subject: Type.Enum(Subject),
            payment: Payment
        })
    ])
)

const ResearchValidator = Compile(Research)

export function isResearch(action?: GameAction): action is Research {
    return action?.type === ActionType.Research
}

export class HydratedResearch extends HydratableAction<typeof Research> implements Research {
    declare type: ActionType.Research
    declare playerId: string
    declare place: PlaceId
    declare subject: Subject
    declare payment: Payment

    constructor(data: Research) {
        super(data, ResearchValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = actInPhase(state, this.playerId, Phase.Production)
        assert(openSubjects(state, this.playerId).includes(this.subject), 'That is known already')
        const cost = researchCost(state, this.playerId)
        assertNoProblem(
            costProblem(state, this.playerId, this.place, cost, this.payment, state.land(), crewAt)
        )
        assertMayProduce(state, this.playerId, [tileOf(this.place)])
        pay(state, this.payment)
        player.learn(this.subject)
    }
}

export type UpgradeDetails = Type.Static<typeof UpgradeDetails>
export const UpgradeDetails = Type.Object({ from: Type.Enum(BuildingType), place: PlaceId })

export type UpgradeFactory = Type.Static<typeof UpgradeFactory>
export const UpgradeFactory = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.UpgradeFactory),
            buildingId: Type.String(),
            to: Type.Enum(BuildingType),
            metadata: Type.Optional(UpgradeDetails)
        })
    ])
)

const UpgradeFactoryValidator = Compile(UpgradeFactory)

export function isUpgradeFactory(action?: GameAction): action is UpgradeFactory {
    return action?.type === ActionType.UpgradeFactory
}

export class HydratedUpgradeFactory
    extends HydratableAction<typeof UpgradeFactory>
    implements UpgradeFactory
{
    declare type: ActionType.UpgradeFactory
    declare playerId: string
    declare buildingId: string
    declare to: BuildingType
    declare metadata?: UpgradeDetails

    constructor(data: UpgradeFactory) {
        super(data, UpgradeFactoryValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Production)
        const building = state.building(this.buildingId)
        const offered = upgradesOf(state, this.playerId).some(
            (upgrade) => upgrade.building.id === this.buildingId && upgrade.to === this.to
        )
        assert(offered, 'That factory cannot be turned into that')
        assertMayProduce(state, this.playerId, [tileOf(building.place)])
        this.metadata = { from: building.type, place: building.place }
        building.type = this.to
        // Every kind of factory has a capacity of its own (designer, forum thread 2958905).
        building.batchesMade = 0
    }
}

export type BreedDetails = Type.Static<typeof BreedDetails>
export const BreedDetails = Type.Object({
    transporterId: Type.String(),
    retired: Type.Optional(Type.Enum(TransporterKind))
})

export type BreedDonkeys = Type.Static<typeof BreedDonkeys>
export const BreedDonkeys = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BreedDonkeys),
            tile: TileId,
            retireId: Type.Optional(Type.String()),
            leaveAt: Type.Optional(Position),
            metadata: Type.Optional(BreedDetails)
        })
    ])
)

const BreedDonkeysValidator = Compile(BreedDonkeys)

export function isBreedDonkeys(action?: GameAction): action is BreedDonkeys {
    return action?.type === ActionType.BreedDonkeys
}

export class HydratedBreedDonkeys
    extends HydratableAction<typeof BreedDonkeys>
    implements BreedDonkeys
{
    declare type: ActionType.BreedDonkeys
    declare playerId: string
    declare tile: TileId
    declare retireId?: string
    declare leaveAt?: Position
    declare metadata?: BreedDetails

    constructor(data: BreedDonkeys) {
        super(data, BreedDonkeysValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Production)
        assertNoProblem(breedProblem(state, this.playerId, this.tile, this))
        const retired = this.retireId ? state.transporter(this.retireId) : undefined
        assertMayProduce(state, this.playerId, [
            this.tile,
            ...(retired ? [tileOf(retired.place)] : [])
        ])
        const [{ place }] = state.transportersOn(this.tile)
        retire(state, this)
        const id = nameOfNext(state, this.playerId, this.tile)
        addTransporter(state, this.playerId, TransporterKind.Donkey, { place }, id)
        state.bred.push(this.tile)
        this.metadata = { transporterId: id, ...(retired ? { retired: retired.kind } : {}) }
    }
}

export type UseManager = Type.Static<typeof UseManager>
export const UseManager = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.UseManager), tile: TileId })
    ])
)

const UseManagerValidator = Compile(UseManager)

export function isUseManager(action?: GameAction): action is UseManager {
    return action?.type === ActionType.UseManager
}

export class HydratedUseManager extends HydratableAction<typeof UseManager> implements UseManager {
    declare type: ActionType.UseManager
    declare playerId: string
    declare tile: TileId

    constructor(data: UseManager) {
        super(data, UseManagerValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Production)
        assertNoProblem(managerProblem(state, this.playerId, this.tile))
        state.managed.push(this.tile)
    }
}

export type LeaveManager = Type.Static<typeof LeaveManager>
export const LeaveManager = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.LeaveManager), tile: TileId })
    ])
)

const LeaveManagerValidator = Compile(LeaveManager)

export function isLeaveManager(action?: GameAction): action is LeaveManager {
    return action?.type === ActionType.LeaveManager
}

export class HydratedLeaveManager
    extends HydratableAction<typeof LeaveManager>
    implements LeaveManager
{
    declare type: ActionType.LeaveManager
    declare playerId: string
    declare tile: TileId

    constructor(data: LeaveManager) {
        super(data, LeaveManagerValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Production)
        assert(mustAnnounce(state, this.playerId, [this.tile]), 'Nobody waits for your manager')
        state.idleManagers.push({ tile: this.tile, playerId: this.playerId })
    }
}
