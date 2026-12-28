import type { GameAction } from '@tabletop/common'
import {
    edgeOfLane,
    edgeTiles,
    isAcceptExchange,
    isAloft,
    isBoard,
    isBombBuilding,
    isBreakWall,
    isBreedDonkeys,
    isBuild,
    isBuildBridge,
    isBuildPowerLine,
    isBuildRoad,
    isBuildWall,
    isChooseHome,
    isDigShaft,
    isDropGoods,
    isEndPhase,
    isFlee,
    isFly,
    isGiveUpBoats,
    isLandPlane,
    isLeaveManager,
    isMakeTransporter,
    isMove,
    isMoveGoods,
    isMoveHome,
    isProduce,
    isResearch,
    isSinkLand,
    isSkipPhase,
    isStartTurn,
    isStrengthen,
    isTakeTrain,
    isUnload,
    isUpgradeFactory,
    isUseManager,
    sinkingTiles,
    tileOf,
    type BridgeId,
    type EdgeId,
    type HydratedRoadsAndBoatsGameState,
    type LaneId,
    type Made,
    type PlaceId,
    type TileId,
    type Wasted
} from '@tabletop/roads-and-boats'

type State = HydratedRoadsAndBoatsGameState

// Where on the map an action was, and the pieces it was about.
export type Trace = {
    readonly tiles: readonly TileId[]
    readonly transporters: readonly string[]
    readonly buildings: readonly string[]
    readonly roads: readonly LaneId[]
    readonly powerLines: readonly LaneId[]
    readonly bridges: readonly BridgeId[]
    readonly walls: readonly EdgeId[]
}

const NOWHERE: Trace = {
    tiles: [],
    transporters: [],
    buildings: [],
    roads: [],
    powerLines: [],
    bridges: [],
    walls: []
}

export function traceOf(action: GameAction, before: State): Trace {
    return {
        ...NOWHERE,
        ...(ofTheTurn(action, before) ??
            ofProduction(action) ??
            ofMovement(action) ??
            ofBuilding(action) ??
            ofTheSea(action, before))
    }
}

export function joinedTrace(traces: readonly Trace[]): Trace {
    const all = <Key extends keyof Trace>(key: Key) => [
        ...new Set(traces.flatMap((trace) => trace[key]))
    ]
    return {
        tiles: all('tiles'),
        transporters: all('transporters'),
        buildings: all('buildings'),
        roads: all('roads'),
        powerLines: all('powerLines'),
        bridges: all('bridges'),
        walls: all('walls')
    }
}

function at(...places: (PlaceId | undefined)[]): Pick<Trace, 'tiles'> {
    return { tiles: places.flatMap((place) => (place === undefined ? [] : [tileOf(place)])) }
}

function runsAt(
    made: readonly Made[],
    wasted: readonly Wasted[]
): Pick<Trace, 'tiles' | 'buildings'> {
    return {
        ...at(...[...made, ...wasted].map(({ place }) => place)),
        buildings: made.map(({ buildingId }) => buildingId)
    }
}

function ofTheTurn(action: GameAction, before: State): Partial<Trace> | undefined {
    if (isChooseHome(action)) return at(action.place)
    if (isStartTurn(action) && action.metadata) {
        const { output, unattended, wasted, burned, bred } = action.metadata
        const runs = runsAt([...output, ...unattended], wasted)
        const plants = at(...burned.map(({ place }) => place))
        return { ...runs, tiles: [...runs.tiles, ...plants.tiles, ...bred] }
    }
    if (isEndPhase(action) && action.metadata?.crashed !== undefined) {
        const lost = before.transporters.filter(
            (one) => one.playerId === action.playerId && isAloft(one)
        )
        return { ...at(...lost.map(({ place }) => place)), transporters: lost.map(({ id }) => id) }
    }
    if ((isEndPhase(action) || isSkipPhase(action)) && action.metadata) {
        return runsAt(action.metadata.made, action.metadata.wasted)
    }
    return undefined
}

function ofProduction(action: GameAction): Partial<Trace> | undefined {
    if (isProduce(action) || isUpgradeFactory(action)) {
        return { ...at(action.metadata?.place), buildings: [action.buildingId] }
    }
    if (isMakeTransporter(action) && action.metadata) {
        const { place, transporterId } = action.metadata
        return { ...at(place), transporters: [transporterId] }
    }
    if (isBreedDonkeys(action)) {
        const made = action.metadata?.transporterId
        return { tiles: [action.tile], transporters: made === undefined ? [] : [made] }
    }
    if (isResearch(action)) return at(action.place)
    if (isUseManager(action) || isLeaveManager(action)) return { tiles: [action.tile] }
    return undefined
}

function ofMovement(action: GameAction): Partial<Trace> | undefined {
    if (isMoveGoods(action)) {
        return { ...at(action.metadata?.place), transporters: [action.transporterId] }
    }
    if (isDropGoods(action)) return { ...at(action.to), transporters: [action.transporterId] }
    if (isBoard(action) || isUnload(action)) {
        const to = isUnload(action) ? action.at.place : undefined
        return { ...at(action.metadata?.place, to), transporters: [action.transporterId] }
    }
    if (isAcceptExchange(action) && action.metadata) {
        const { exchange, place } = action.metadata
        return { ...at(place), transporters: [exchange.transporterId, exchange.otherId] }
    }
    const journey = journeyOf(action)
    return journey && { tiles: journey.tiles, transporters: [journey.transporterId] }
}

export type Journey = { readonly transporterId: string; readonly tiles: readonly TileId[] }

// Every tile a transporter came by under its own power, the one it left included.
export function journeyOf(action: GameAction): Journey | undefined {
    const by = (transporterId: string, from: PlaceId | undefined, tiles: TileId[]): Journey => ({
        transporterId,
        tiles: [...at(from).tiles, ...tiles]
    })
    if (isMove(action)) {
        const { transporterId, metadata, path } = action
        return by(
            transporterId,
            metadata?.from,
            path.map(({ place }) => tileOf(place))
        )
    }
    if (isTakeTrain(action) || isFlee(action)) {
        return by(action.transporterId, action.metadata?.from, [tileOf(action.to.place)])
    }
    if (isFly(action)) return by(action.transporterId, action.metadata?.from, [action.to])
    if (isLandPlane(action)) {
        return by(action.transporterId, action.metadata?.from, [tileOf(action.to)])
    }
    return undefined
}

function ofBuilding(action: GameAction): Partial<Trace> | undefined {
    if (isBuild(action)) {
        const id = action.metadata?.buildingId
        return { ...at(action.place), buildings: id === undefined ? [] : [id] }
    }
    if (isDigShaft(action) || isStrengthen(action)) {
        return { ...at(action.metadata?.place), buildings: [action.buildingId] }
    }
    if (isBuildRoad(action)) {
        return { tiles: edgeTiles(edgeOfLane(action.lane)), roads: [action.lane] }
    }
    if (isBuildPowerLine(action)) {
        return { tiles: edgeTiles(edgeOfLane(action.lane)), powerLines: [action.lane] }
    }
    if (isBuildBridge(action)) return { ...at(action.bridge), bridges: [action.bridge] }
    if (isBuildWall(action) || isBreakWall(action)) {
        return { tiles: edgeTiles(action.edge), walls: [action.edge] }
    }
    if (isBombBuilding(action)) return at(action.metadata?.place)
    return undefined
}

function ofTheSea(action: GameAction, before: State): Partial<Trace> | undefined {
    if (isMoveHome(action)) return at(action.metadata?.from, action.to)
    if (isGiveUpBoats(action)) {
        const places = action.metadata?.boats.map(({ place }) => place) ?? []
        return { ...at(...places), transporters: action.transporterIds }
    }
    if (isSinkLand(action)) return { tiles: sinkingTiles(before) }
    return undefined
}
