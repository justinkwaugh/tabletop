import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PlanStanding,
    PrngState,
    Visibility,
    assertExists,
    type RandomState
} from '@tabletop/common'
import { BuildingType, SchoolSite } from '../components/buildings.js'
import { Goods, mergeGoods } from '../components/goods.js'
import { Ore } from '../components/mines.js'
import { Module } from '../components/modules.js'
import {
    CHEAP_BRICKS,
    FIRST_BRICK_COST,
    IRRIGATION_BRICK,
    NEUTRAL_BRICKS,
    rowOfBrick
} from '../components/wonder.js'
import { STARTING_GOODS } from '../components/setup.js'
import { MachineState } from '../definition/states.js'
import { MapLayout, findScenario, homesOn, layoutOf } from '../maps/catalog.js'
import type { HomeSites, Scenario } from '../maps/scenario.js'
import { BridgeId, LaneId, PlaceId, landOf, tileOf, type Land, type RailId } from './land.js'
import { HolderId } from './payment.js'
import { Phase } from './phases.js'
import { HydratedRoadsAndBoatsPlayerState, RoadsAndBoatsPlayerState } from './playerState.js'
import { Stack, addStacks, plain, takeGoods } from './stacks.js'
import { EdgeId, TileId, type Tile } from './tiles.js'
import { Transporter, isAloft } from './transporter.js'

export type Building = Type.Static<typeof Building>
export const Building = Type.Object({
    id: Type.String(),
    type: Type.Enum(BuildingType),
    place: PlaceId,
    ore: Type.Optional(Ore),
    batchesMade: Type.Integer(),
    strengthened: Type.Optional(Type.Boolean()),
    school: Type.Optional(Type.Enum(SchoolSite))
})

export type Wall = Type.Static<typeof Wall>
export const Wall = Type.Object({
    edge: EdgeId,
    // Nobody owns a wall that was broken down.
    ownerId: Type.Optional(Type.String()),
    strength: Type.Integer({ minimum: 1 })
})

export type Show = Type.Static<typeof Show>
export const Show = Type.Object({
    hostId: Type.String(),
    playerId: Type.String(),
    works: Type.Integer()
})

export type OrderCall = Type.Static<typeof OrderCall>
export const OrderCall = Type.Object({
    callerId: Type.String(),
    phase: Type.Enum(Phase)
})

export type OrderSetting = Type.Static<typeof OrderSetting>
export const OrderSetting = Type.Object({
    callerId: Type.String(),
    phase: Type.Enum(Phase),
    asked: Type.Array(Type.String()),
    leaving: Type.Array(Type.String()),
    slots: Type.Array(Type.Union([Type.String(), Type.Null()]))
})

export type TradeOffer = Type.Static<typeof TradeOffer>
export const TradeOffer = Type.Object({
    id: Type.String(),
    fromId: Type.String(),
    toId: Type.String(),
    give: Goods,
    take: Goods
})

export type Handover = Type.Static<typeof Handover>
export const Handover = Type.Object({ from: HolderId, to: HolderId, goods: Goods })

export type Exchange = Type.Static<typeof Exchange>
export const Exchange = Type.Object({
    id: Type.String(),
    fromId: Type.String(),
    toId: Type.String(),
    transporterId: Type.String(),
    otherId: Type.String(),
    handovers: Type.Array(Handover)
})

export type IdleManager = Type.Static<typeof IdleManager>
export const IdleManager = Type.Object({ tile: TileId, playerId: Type.String() })

export type Firing = Type.Static<typeof Firing>
export const Firing = Type.Object({
    plantId: Type.String(),
    asked: Type.Array(Type.String())
})

export type Lot = Type.Static<typeof Lot>
export const Lot = Type.Object({
    id: Type.String(),
    goods: Goods,
    position: Type.Integer(),
    price: Type.Integer(),
    bidderId: Type.Optional(Type.String())
})

export type RoadsAndBoatsGameState = Type.Static<typeof RoadsAndBoatsGameState>
export const RoadsAndBoatsGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(RoadsAndBoatsPlayerState),
            machineState: Type.Enum(MachineState),
            modules: Type.Array(Type.Enum(Module)),
            // Set where one screen is shared: nobody plays until everybody ahead of them is done.
            oneAtATime: Type.Optional(Type.Literal(true)),
            turn: Type.Integer(),
            map: Type.String(),
            // Only for a map that was made for this game. The designers' maps are known by name.
            layout: Type.Optional(MapLayout),
            roads: Type.Array(LaneId),
            powerLines: Type.Array(LaneId),
            bridges: Type.Array(BridgeId),
            walls: Type.Array(Wall),
            buildings: Type.Array(Building),
            ground: Type.Record(PlaceId, Type.Array(Stack)),
            transporters: Type.Array(Transporter),
            // Bricks of the wonder in the order they were laid, null for a neutral one.
            wonder: Type.Array(Type.Union([Type.String(), Type.Null()])),
            // Who may still save something from land that is about to sink, first to last.
            sinking: Type.Optional(Type.Array(Type.String())),
            // Who may still give up boats that a sea left behind as it dried up, first to last.
            stranded: Type.Optional(Type.Array(Type.String())),
            trading: Type.Optional(Type.Array(Type.String())),
            temple: Type.Array(Type.String()),
            calls: Type.Array(OrderCall),
            setting: Type.Optional(OrderSetting),
            firing: Type.Array(Firing),
            fired: Type.Array(Type.String()),
            managed: Type.Array(TileId),
            idleManagers: Type.Array(IdleManager),
            bred: Type.Array(TileId),
            shows: Type.Array(Show),
            offers: Type.Array(TradeOffer),
            exchanges: Type.Array(Exchange),
            lots: Type.Array(Lot)
        })
    ])
)

export function lastNeutralBrickOn(map: string): number {
    return findScenario(map)?.neutralBricks ?? NEUTRAL_BRICKS
}

export const RoadsAndBoatsGameStateValidator = Compile(RoadsAndBoatsGameState)

export const RoadsAndBoatsProjectedState = Type.Evaluate(
    Type.Intersect([
        Visibility.createProjectionSchema(RoadsAndBoatsGameState),
        // Set only in the position a player plans in, which is never the game itself: there nobody
        // stands in the way of the planner, and nobody else plays on.
        Type.Object({ planner: Type.Optional(Type.String()) })
    ])
)
export type RoadsAndBoatsProjectedState = Type.Static<typeof RoadsAndBoatsProjectedState>
const RoadsAndBoatsProjectedStateValidator = Compile(RoadsAndBoatsProjectedState)

export class HydratedRoadsAndBoatsGameState
    extends HydratableGameState<
        typeof RoadsAndBoatsProjectedState,
        HydratedRoadsAndBoatsPlayerState
    >
    implements RoadsAndBoatsProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedRoadsAndBoatsPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare modules: Module[]
    declare oneAtATime?: true
    declare planner?: string
    declare turn: number
    declare map: string
    declare layout?: MapLayout
    declare roads: LaneId[]
    declare powerLines: LaneId[]
    declare bridges: BridgeId[]
    declare walls: Wall[]
    declare buildings: Building[]
    declare ground: Record<PlaceId, Stack[]>
    declare transporters: Transporter[]
    declare wonder: (string | null)[]
    declare sinking?: string[]
    declare stranded?: string[]
    declare trading?: string[]
    declare temple: string[]
    declare calls: OrderCall[]
    declare setting?: OrderSetting
    declare firing: Firing[]
    declare fired: string[]
    declare managed: TileId[]
    declare idleManagers: IdleManager[]
    declare bred: TileId[]
    declare shows: Show[]
    declare offers: TradeOffer[]
    declare exchanges: Exchange[]
    declare lots: Lot[]

    constructor(data: RoadsAndBoatsProjectedState) {
        super(data, RoadsAndBoatsProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedRoadsAndBoatsPlayerState(player))
    }

    get solo(): boolean {
        return this.players.length === 1
    }

    get playsTogether(): boolean {
        return !this.solo && !this.oneAtATime
    }

    override isActivePlayer(playerId: string): boolean {
        return super.isActivePlayer(playerId) || this.isWaitingWithPlan(playerId)
    }

    private isWaitingWithPlan(playerId: string): boolean {
        return (
            this.machineState === MachineState.Working &&
            this.findPlayerState(playerId)?.plansAhead === PlanStanding.Waits
        )
    }

    plays(module: Module): boolean {
        return this.modules.includes(module)
    }

    get scenario(): Scenario | undefined {
        return this.layout ? undefined : findScenario(this.map)
    }

    private get laid(): MapLayout {
        if (this.layout) return this.layout
        assertExists(this.scenario, `There is no map ${this.map}`)
        return layoutOf(this.scenario)
    }

    get tiles(): readonly Tile[] {
        return this.laid.tiles
    }

    get rails(): readonly RailId[] {
        return this.laid.rails
    }

    get homes(): HomeSites {
        return this.scenario ? homesOn(this.scenario, this.players.length) : {}
    }

    get startingGoods(): Goods {
        return mergeGoods(STARTING_GOODS, this.scenario?.extra ?? [])
    }

    get lastNeutralBrick(): number {
        return lastNeutralBrickOn(this.map)
    }

    get neutralBricks(): number {
        const neutral = this.wonder.filter((brick) => brick === null).length
        return this.solo ? neutral - CHEAP_BRICKS : neutral
    }

    get irrigated(): boolean {
        return this.wonder.length >= IRRIGATION_BRICK && this.sinking === undefined
    }

    // The bands of the wonder alternate, blue first: the polders start under water.
    get flooded(): boolean {
        if (this.wonder.length === 0) return true
        return rowOfBrick(this.wonder.length - 1) % 2 === 0
    }

    get firstBrickCost(): number {
        const { cheap, dear } = FIRST_BRICK_COST
        return this.wonder.length < CHEAP_BRICKS ? cheap : dear
    }

    land(): Land {
        return this.landWhen(this.irrigated)
    }

    landWhen(irrigated: boolean): Land {
        const { tiles, flooded, scenario } = this
        return landOf(tiles, { irrigated, flooded }, scenario?.irrigation)
    }

    inOrder(): HydratedRoadsAndBoatsPlayerState[] {
        return this.turnManager.turnOrder.map((playerId) => this.getPlayerState(playerId))
    }

    position(playerId: string): number {
        return this.turnManager.turnOrder.indexOf(playerId)
    }

    transporter(id: string): Transporter {
        const transporter = this.transporters.find((candidate) => candidate.id === id)
        assertExists(transporter, `There is no transporter ${id}`)
        return transporter
    }

    transportersOf(playerId: string): Transporter[] {
        return this.transporters.filter((transporter) => transporter.playerId === playerId)
    }

    // One in the air is over a tile, not on it.
    transportersOn(tile: TileId): Transporter[] {
        return this.transporters.filter(
            (transporter) => tileOf(transporter.place) === tile && !isAloft(transporter)
        )
    }

    passengerOf(id: string): Transporter | undefined {
        return this.transporters.find(({ aboard }) => aboard === id)
    }

    lot(id: string): Lot {
        const lot = this.lots.find((candidate) => candidate.id === id)
        assertExists(lot, 'There is no such lot')
        return lot
    }

    building(id: string): Building {
        const building = this.buildings.find((candidate) => candidate.id === id)
        assertExists(building, `There is no building ${id}`)
        return building
    }

    buildingsOn(tile: TileId): Building[] {
        return this.buildings.filter(({ place }) => tileOf(place) === tile)
    }

    wall(edge: EdgeId): Wall | undefined {
        return this.walls.find((wall) => wall.edge === edge)
    }

    goodsAt(place: PlaceId): readonly Stack[] {
        return this.ground[place] ?? []
    }

    goodsOn(tile: TileId): Goods {
        return plain(
            Object.entries(this.ground).flatMap(([place, stacks]) =>
                tileOf(place) === tile ? stacks : []
            )
        )
    }

    drop(place: PlaceId, goods: readonly Stack[]) {
        if (goods.length === 0) return
        const stacks = this.ground[place] ?? []
        addStacks(stacks, goods)
        this.ground[place] = stacks
    }

    pickUp(place: PlaceId, goods: Goods, rank?: (stack: Stack) => number): Stack[] {
        const stacks = this.ground[place] ?? []
        const taken = takeGoods(stacks, goods, rank)
        if (stacks.length === 0) delete this.ground[place]
        else this.ground[place] = stacks
        return taken
    }
}
