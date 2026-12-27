import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { KingdomId } from '../components/kingdoms.js'
import { Terrain, type HexId } from '../components/map.js'
import { ActionType } from '../definition/actions.js'
import { EndReason, Waterwork, type HydratedUrGameState } from '../model/gameState.js'
import {
    collectHarvests,
    distributeHarvest,
    forcedToDistribute,
    harvestsOf,
    pendingHarvest,
    raisePrices,
    removableWaterworks,
    storeHarvest
} from '../model/harvest.js'
import { endGame, endReasons, endRound, Phase, startSettlement } from '../model/rounds.js'
import {
    FlowStop,
    allocationProblem,
    applyAllocation,
    deciderOf,
    flowWater,
    pendingFrame,
    startRain
} from '../model/water.js'

const PlayerAction = Type.Omit(GameAction, ['playerId'])

const Forward = Type.Object({ hexId: Type.String(), amount: Type.Integer({ minimum: 1 }) })
const Allocation = Type.Object({
    irrigate: Type.Array(Type.String()),
    forward: Type.Array(Forward)
})

const FlowStep = Type.Union([
    Type.Object({
        kind: Type.Literal('forced'),
        hexId: Type.String(),
        allocation: Allocation
    }),
    Type.Object({
        kind: Type.Literal('reservoir'),
        hexId: Type.String(),
        amount: Type.Integer({ minimum: 0 })
    }),
    Type.Object({
        kind: Type.Literal('returned'),
        hexId: Type.String(),
        amount: Type.Integer({ minimum: 0 }),
        toHexId: Type.Optional(Type.String())
    })
])

export type FlowWaterMetadata = Type.Static<typeof FlowWaterMetadata>
export const FlowWaterMetadata = Type.Object({
    started: Type.Boolean(),
    steps: Type.Array(FlowStep),
    stop: Type.Enum(FlowStop),
    outflow: Type.Optional(Type.Integer({ minimum: 0 }))
})

export type FlowWater = Type.Static<typeof FlowWater>
export const FlowWater = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.FlowWater),
            metadata: Type.Optional(FlowWaterMetadata)
        })
    ])
)

export const FlowWaterValidator = Compile(FlowWater)

export function isFlowWater(action?: GameAction): action is FlowWater {
    return action?.type === ActionType.FlowWater
}

export class HydratedFlowWater extends HydratableAction<typeof FlowWater> implements FlowWater {
    declare type: ActionType.FlowWater
    declare metadata?: FlowWaterMetadata

    constructor(data: FlowWater) {
        super(data, FlowWaterValidator)
    }

    // The rainy season: water flows down the rivers until a monarch must divide it.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const started = state.rain === undefined
        if (started) {
            state.phases.endPhase(state.actionCount)
            state.phases.startPhase(Phase.Rain, state.actionCount)
            state.rain = startRain(state)
        }
        const { stop, steps } = flowWater(state)
        const outflow = state.rain?.outflow
        this.metadata = {
            started,
            steps,
            stop,
            ...(outflow !== undefined ? { outflow } : {})
        }
    }
}

// The waterwork that divided the water, as it stood: it may be given up later.
export type DistributeWaterMetadata = Type.Static<typeof DistributeWaterMetadata>
export const DistributeWaterMetadata = Type.Object({ waterwork: Waterwork })

export type DistributeWater = Type.Static<typeof DistributeWater>
export const DistributeWater = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DistributeWater),
            playerId: Type.String(),
            hexId: Type.String(),
            irrigate: Type.Array(Type.String()),
            forward: Type.Array(Forward),
            metadata: Type.Optional(DistributeWaterMetadata)
        })
    ])
)

export const DistributeWaterValidator = Compile(DistributeWater)

export function isDistributeWater(action?: GameAction): action is DistributeWater {
    return action?.type === ActionType.DistributeWater
}

export class HydratedDistributeWater
    extends HydratableAction<typeof DistributeWater>
    implements DistributeWater
{
    declare type: ActionType.DistributeWater
    declare playerId: string
    declare hexId: HexId
    declare irrigate: HexId[]
    declare forward: { hexId: HexId; amount: number }[]
    declare metadata?: DistributeWaterMetadata

    constructor(data: DistributeWater) {
        super(data, DistributeWaterValidator)
    }

    // Dividing the water: the monarch owning the waterwork places its water.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const { frame, index } = pendingFrame(state)
        assert(frame.hexId === this.hexId, 'The water waits at another waterwork')
        assert(deciderOf(state, frame) === this.playerId, 'Another monarch divides this water')
        const allocation = { irrigate: this.irrigate, forward: this.forward }
        const problem = allocationProblem(state, frame, allocation)
        assert(problem === undefined, problem ?? '')
        const waterwork = state.waterworkAt(frame.hexId)
        assertExists(waterwork, 'A waterwork holds the water')
        this.metadata = { waterwork: { ...waterwork } }
        applyAllocation(state, index, allocation)
    }
}

const Share = Type.Object({ playerId: Type.String(), amount: Type.Integer({ minimum: 0 }) })

export type CollectHarvestsMetadata = Type.Static<typeof CollectHarvestsMetadata>
export const CollectHarvestsMetadata = Type.Object({
    owners: Type.Array(
        Type.Object({
            playerId: Type.String(),
            hexId: Type.String(),
            amount: Type.Integer({ minimum: 0 })
        })
    ),
    harvests: Type.Array(
        Type.Object({ kingdomId: Type.Enum(KingdomId), amount: Type.Integer({ minimum: 0 }) })
    ),
    // Revolting states always distribute.
    distributed: Type.Array(
        Type.Object({
            kingdomId: Type.Enum(KingdomId),
            shares: Type.Array(Share),
            toTreasury: Type.Integer({ minimum: 0 })
        })
    )
})

export type CollectHarvests = Type.Static<typeof CollectHarvests>
export const CollectHarvests = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.CollectHarvests),
            metadata: Type.Optional(CollectHarvestsMetadata)
        })
    ])
)

export const CollectHarvestsValidator = Compile(CollectHarvests)

export function isCollectHarvests(action?: GameAction): action is CollectHarvests {
    return action?.type === ActionType.CollectHarvests
}

export class HydratedCollectHarvests
    extends HydratableAction<typeof CollectHarvests>
    implements CollectHarvests
{
    declare type: ActionType.CollectHarvests
    declare metadata?: CollectHarvestsMetadata

    constructor(data: CollectHarvests) {
        super(data, CollectHarvestsValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const { harvests, owners } = collectHarvests(state)
        state.harvests = harvests
        const distributed = harvests
            .filter((harvest) => forcedToDistribute(state, harvest.kingdomId))
            .map((harvest) => ({
                kingdomId: harvest.kingdomId,
                ...distributeHarvest(state, harvest)
            }))
        this.metadata = {
            owners,
            harvests: harvests.map(({ kingdomId, amount }) => ({ kingdomId, amount })),
            distributed
        }
    }
}

export type UseHarvestMetadata = Type.Static<typeof UseHarvestMetadata>
export const UseHarvestMetadata = Type.Object({
    kingdomId: Type.Enum(KingdomId),
    amount: Type.Integer({ minimum: 0 }),
    shares: Type.Array(Share),
    toTreasury: Type.Integer({ minimum: 0 })
})

export type UseHarvest = Type.Static<typeof UseHarvest>
export const UseHarvest = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.UseHarvest),
            playerId: Type.String(),
            store: Type.Boolean(),
            // The waterwork removed for storing.
            removeHexId: Type.Optional(Type.String()),
            metadata: Type.Optional(UseHarvestMetadata)
        })
    ])
)

export const UseHarvestValidator = Compile(UseHarvest)

export function isUseHarvest(action?: GameAction): action is UseHarvest {
    return action?.type === ActionType.UseHarvest
}

export function harvestDeciderId(state: HydratedUrGameState): string | undefined {
    const harvest = pendingHarvest(state)
    return harvest ? state.kingdom(harvest.kingdomId).monarchId : undefined
}

export class HydratedUseHarvest extends HydratableAction<typeof UseHarvest> implements UseHarvest {
    declare type: ActionType.UseHarvest
    declare playerId: string
    declare store: boolean
    declare removeHexId?: HexId
    declare metadata?: UseHarvestMetadata

    constructor(data: UseHarvest) {
        super(data, UseHarvestValidator)
    }

    // Storing or distributing the harvests, in the order of development.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const harvest = pendingHarvest(state)
        assertExists(harvest, 'A harvest awaits its monarch')
        assert(harvestDeciderId(state) === this.playerId, 'Another monarch decides this harvest')
        const { kingdomId, amount } = harvest
        if (!this.store) {
            assert(this.removeHexId === undefined, 'Only storing removes a waterwork')
            this.metadata = { kingdomId, amount, ...distributeHarvest(state, harvest) }
            return
        }
        const removable = removableWaterworks(state, kingdomId)
        if (removable.length > 0) {
            assert(
                removable.some((waterwork) => waterwork.hexId === this.removeHexId),
                'Remove one of the waterworks with the lowest number'
            )
        } else {
            assert(this.removeHexId === undefined, 'There is no waterwork to remove')
        }
        storeHarvest(state, harvest, this.removeHexId)
        this.metadata = { kingdomId, amount, shares: [], toTreasury: amount }
    }
}

export type RaisePricesMetadata = Type.Static<typeof RaisePricesMetadata>
export const RaisePricesMetadata = Type.Object({
    rises: Type.Array(
        Type.Object({
            type: Type.Enum(Terrain),
            regions: Type.Integer({ minimum: 0 }),
            from: Type.Integer({ minimum: 0 }),
            to: Type.Integer({ minimum: 0 })
        })
    ),
    endReasons: Type.Array(Type.Enum(EndReason))
})

export type RaisePrices = Type.Static<typeof RaisePrices>
export const RaisePrices = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.RaisePrices),
            metadata: Type.Optional(RaisePricesMetadata)
        })
    ])
)

export const RaisePricesValidator = Compile(RaisePrices)

export function isRaisePrices(action?: GameAction): action is RaisePrices {
    return action?.type === ActionType.RaisePrices
}

export class HydratedRaisePrices
    extends HydratableAction<typeof RaisePrices>
    implements RaisePrices
{
    declare type: ActionType.RaisePrices
    declare metadata?: RaisePricesMetadata

    constructor(data: RaisePrices) {
        super(data, RaisePricesValidator)
    }

    // Irrigated regions raise land prices; then the game ends after a revolution or an
    // invasion, or the next round begins.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(
            harvestsOf(state).every((harvest) => harvest.decided),
            'Harvests are undecided'
        )
        const rises = raisePrices(state)
        const reasons = endReasons(state)
        endRound(state)
        if (reasons.length > 0) {
            endGame(state, reasons)
        } else {
            startSettlement(state)
        }
        this.metadata = { rises, endReasons: reasons }
    }
}
