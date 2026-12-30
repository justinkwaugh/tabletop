import { DIMENSIONS } from '../components/dimensions.js'
import { StationKind, StationType, kindOf, ownSupply } from '../components/stations.js'
import { indicatorLimit } from './access.js'
import {
    FactoryLayout,
    FloorKind,
    clearCells,
    floorRect,
    indicatorId,
    indicatorRect,
    stationRect,
    type Factory,
    type PlacedStation
} from './factory.js'
import type { HydratedHorselessGameState } from './gameState.js'
import { SIDES, cellKey, cellsBeside, cellsOf, type Placement, type Rect } from './geometry.js'
import { builtFactory, draftLayout, stationIdPrefix, type BuildOrder } from './order.js'
import { BuildStatus, type HydratedHorselessPlayerState } from './playerState.js'

export enum BuildFault {
    OffFloor = 'offFloor',
    Overlap = 'overlap',
    Unreachable = 'unreachable',
    MainlineAlone = 'mainlineAlone',
    DealerAlone = 'dealerAlone',
    MarketingAlone = 'marketingAlone',
    ZoneWithoutMainline = 'zoneWithoutMainline',
    Duplicate = 'duplicate',
    NoIndicator = 'noIndicator',
    IndicatorAstray = 'indicatorAstray',
    NoAccess = 'noAccess',
    SoldOut = 'soldOut',
    FirstDepartments = 'firstDepartments',
    ExpansionMissing = 'expansionMissing',
    ExpansionMisplaced = 'expansionMisplaced',
    NoExpansionLeft = 'noExpansionLeft',
    WrongId = 'wrongId'
}

export type BuildProblem = { fault: BuildFault; pieces: string[]; type?: StationType }

export function expansionProblem(
    factory: Factory,
    placement: Placement
): BuildFault.ExpansionMisplaced | undefined {
    const layout = new FactoryLayout(factory)
    const expansion = { kind: FloorKind.Expansion, ...placement }
    const rect = floorRect(expansion)
    const cells = cellsOf(rect).map(cellKey)
    const isAttached = SIDES.some((side) =>
        cellsBeside(rect, side).some((cell) => layout.floor.has(cellKey(cell)))
    )
    const isMisplaced =
        !isAttached ||
        cells.some((cell) => layout.floor.has(cell) || layout.clear.has(cell)) ||
        clearCells(expansion).some((cell) => layout.floor.has(cellKey(cell)))
    return isMisplaced ? BuildFault.ExpansionMisplaced : undefined
}

/** The ordered stations of a type beyond what is left of it, the newest first to go. */
function beyondSupply(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    stations: readonly PlacedStation[],
    type: StationType
): string[] {
    const own = ownSupply(type)
    const left = own === undefined ? state.supplyLeft(type) : own - player.countOf(type)
    return stations
        .filter((station) => station.type === type)
        .slice(Math.max(0, left))
        .map(({ id }) => id)
}

function supplyProblems(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    { stations }: BuildOrder
): BuildProblem[] {
    return [...new Set(stations.map(({ type }) => type))].flatMap((type) => {
        const pieces = beyondSupply(state, player, stations, type)
        return pieces.length > 0 ? [{ fault: BuildFault.SoldOut, pieces, type }] : []
    })
}

function placementProblems(layout: FactoryLayout): BuildProblem[] {
    const problems: BuildProblem[] = []
    const report = (fault: BuildFault, pieces: string[]) => {
        if (pieces.length > 0) problems.push({ fault, pieces })
    }
    const piecesWhere = (test: (rect: Rect) => boolean) =>
        layout.pieces.filter(({ rect }) => test(rect)).map(({ id }) => id)
    report(
        BuildFault.OffFloor,
        piecesWhere((rect) => cellsOf(rect).some((cell) => !layout.isOpen(cell)))
    )
    report(
        BuildFault.Overlap,
        piecesWhere((rect) => cellsOf(rect).some((cell) => layout.piecesAt(cell).length > 1))
    )
    report(BuildFault.Unreachable, layout.unreachable())
    const lonely = (kind: StationKind, needs: StationKind) =>
        layout
            .stationsOf(kind)
            .filter(({ id }) => layout.stationsBeside(id, needs).length === 0)
            .map(({ id }) => id)
    report(BuildFault.MainlineAlone, lonely(StationKind.Mainline, StationKind.Dealer))
    report(BuildFault.DealerAlone, lonely(StationKind.Dealer, StationKind.Mainline))
    report(
        BuildFault.MarketingAlone,
        lonely(StationKind.Department, StationKind.Dealer).filter(
            (id) => layout.station(id)?.type === StationType.Marketing
        )
    )
    return problems
}

function technologyProblems(layout: FactoryLayout): BuildProblem[] {
    const problems: BuildProblem[] = []
    for (const { stations, indicators, mainlineIds } of layout.zones) {
        if (mainlineIds.length === 0) {
            problems.push({
                fault: BuildFault.ZoneWithoutMainline,
                pieces: [...stations.map(({ id }) => id), ...indicators.map(indicatorId)]
            })
        }
        for (const type of new Set(stations.map((station) => station.type))) {
            const copies = stations.filter((station) => station.type === type)
            if (copies.length > 1) {
                problems.push({
                    fault: BuildFault.Duplicate,
                    pieces: copies.map(({ id }) => id),
                    type
                })
            }
        }
    }
    const { indicators } = layout.factory
    const bare = layout
        .stationsOf(StationKind.Technology)
        .filter(({ id }) => !indicators.some(({ stationId }) => stationId === id))
    if (bare.length > 0) {
        problems.push({ fault: BuildFault.NoIndicator, pieces: bare.map(({ id }) => id) })
    }
    const astray = indicators.filter((indicator) => {
        const target = layout.station(indicator.stationId)
        if (!target || kindOf(target.type) !== StationKind.Technology) return true
        const rect = stationRect(target)
        const [cell] = cellsOf(indicatorRect(indicator))
        return !SIDES.some((side) =>
            cellsBeside(rect, side).some((beside) => cellKey(beside) === cellKey(cell))
        )
    })
    if (astray.length > 0) {
        problems.push({ fault: BuildFault.IndicatorAstray, pieces: astray.map(indicatorId) })
    }
    return problems
}

function accessProblems(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    order: BuildOrder,
    layout: FactoryLayout
): BuildProblem[] {
    const pieces = [...new Set(order.indicators.map(({ stationId }) => stationId))].flatMap(
        (stationId) => {
            const station = layout.station(stationId)
            if (!station) return []
            return DIMENSIONS.flatMap((dimension) => {
                const matches = (indicator: { stationId: string; dimension: string }) =>
                    indicator.stationId === stationId && indicator.dimension === dimension
                const added = order.indicators.filter(matches)
                const standing = player.factory.indicators.filter(matches).length
                const limit = indicatorLimit(state, player.playerId, station.type, dimension)
                return added.slice(Math.max(0, limit - standing)).map(indicatorId)
            })
        }
    )
    return pieces.length > 0 ? [{ fault: BuildFault.NoAccess, pieces }] : []
}

function idProblems(order: BuildOrder, year: number): BuildProblem[] {
    const ids = order.stations.map(({ id }) => id)
    const prefix = stationIdPrefix(year)
    const isProper = ids.every((id) => {
        const number = id.slice(prefix.length)
        return id.startsWith(prefix) && /^[1-9]\d{0,3}$/.test(number)
    })
    return isProper && new Set(ids).size === ids.length
        ? []
        : [{ fault: BuildFault.WrongId, pieces: ids }]
}

function isFirstOrder({ stations, indicators, expansion }: BuildOrder): boolean {
    const types = stations.map(({ type }) => type)
    return (
        types.length === 2 &&
        types.includes(StationType.Research) &&
        types.includes(StationType.Planning) &&
        indicators.length === 0 &&
        expansion === undefined
    )
}

function expansionProblems(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    { expansion }: BuildOrder
): BuildProblem[] {
    if (state.expansionsLeft() === 0) {
        return expansion ? [{ fault: BuildFault.NoExpansionLeft, pieces: [] }] : []
    }
    if (!expansion) return [{ fault: BuildFault.ExpansionMissing, pieces: [] }]
    const fault = expansionProblem(player.factory, expansion)
    return fault ? [{ fault, pieces: [] }] : []
}

/** What is wrong with the stations of an order, all of them placed together. */
export function stationProblems(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    order: BuildOrder
): BuildProblem[] {
    const layout = draftLayout(player.factory, order)
    return [
        ...idProblems(order, state.year),
        ...placementProblems(layout),
        ...technologyProblems(layout),
        ...accessProblems(state, player, order, layout),
        ...supplyProblems(state, player, order)
    ]
}

export function buildProblems(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    order: BuildOrder
): BuildProblem[] {
    const problems = stationProblems(state, player, order)
    if (state.year > 0) return [...problems, ...expansionProblems(state, player, order)]
    return isFirstOrder(order)
        ? problems
        : [...problems, { fault: BuildFault.FirstDepartments, pieces: [] }]
}

/** What a submitted plan needs that players ahead have taken since. */
export function missingStations(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState
): StationType[] {
    if (!player.order) throw Error('Only a submitted plan can miss something')
    return supplyProblems(state, player, player.order).flatMap(({ type }) => type ?? [])
}

/** The next in engineering order whose factory of this year is not final yet. */
export function nextToBuild(
    state: HydratedHorselessGameState
): HydratedHorselessPlayerState | undefined {
    return state.inEngineeringOrder().find(({ building }) => building !== BuildStatus.Built)
}

export function openBuilding(state: HydratedHorselessGameState) {
    for (const player of state.players) {
        player.building = BuildStatus.Planning
        player.order = undefined
    }
}

/** Whom the game waits for: everyone still planning, or in hotseat only the next of them. */
export function planners(state: HydratedHorselessGameState): string[] {
    const planning = state
        .inEngineeringOrder()
        .filter(
            ({ building }) => building === BuildStatus.Planning || building === BuildStatus.Returned
        )
        .map(({ playerId }) => playerId)
    return state.oneAtATime ? planning.slice(0, 1) : planning
}

export function finishBuild(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    order: BuildOrder
) {
    player.factory = builtFactory(player.factory, order)
    player.building = BuildStatus.Built
    player.order = undefined
}
