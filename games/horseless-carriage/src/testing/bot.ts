import { assertExists, shuffle, type Prng } from '@tabletop/common'
import { QUADRANTS } from '../components/board.js'
import { DIMENSIONS } from '../components/dimensions.js'
import {
    DEALERS,
    MAINLINES,
    STATIONS,
    StationKind,
    StationType,
    TECHNOLOGIES,
    Zone,
    kindOf
} from '../components/stations.js'
import { totalVehicles } from '../components/vehicles.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { hasAccess, indicatorLimit } from '../model/access.js'
import { expansionProblem, stationProblems } from '../model/building.js'
import { WindowSize, brochuresOf } from '../model/dealers.js'
import { handOf } from '../model/demand.js'
import { floorRect, mainlineZones, stationRect, type FactoryLayout } from '../model/factory.js'
import { focusTrack } from '../model/focus.js'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import {
    ROTATIONS,
    SIDES,
    cellKey,
    cellsBeside,
    cellsOf,
    footprint,
    type Placement,
    type Rect
} from '../model/geometry.js'
import {
    draftFactory,
    draftLayout,
    emptyOrder,
    nextStationId,
    type BuildOrder
} from '../model/order.js'
import type { HydratedHorselessPlayerState } from '../model/playerState.js'
import { ASSEMBLY, researchMoves, type ResearchMove } from '../model/research.js'
import {
    canSatisfy,
    nicheCells,
    priceIn,
    proceeds,
    saleOptions,
    salesIn,
    stockOf
} from '../model/selling.js'
import type { Move } from './table.js'

function pick<T>(items: readonly T[], random: Prng): T {
    const item = items[random.randInt(items.length)]
    assertExists(item, 'There is something to choose from')
    return item
}

type Workshop = {
    state: HydratedHorselessGameState
    player: HydratedHorselessPlayerState
    random: Prng
}

function isSound({ state, player }: Workshop, order: BuildOrder): boolean {
    return stationProblems(state, player, order).length === 0
}

/** Every way to put a piece against a rectangle, from outside. */
function placementsAgainst(rect: Rect, type: StationType): Placement[] {
    return ROTATIONS.flatMap((rotation) => {
        const { width, height } = footprint(STATIONS[type], {
            x: 0,
            y: 0,
            rotation,
            mirrored: false
        })
        const around = {
            x: rect.x - width,
            y: rect.y - height,
            width: rect.width + width + 1,
            height: rect.height + height + 1
        }
        return cellsOf(around).map(({ x, y }) => ({ x, y, rotation, mirrored: false }))
    })
}

/** The cells from which a technology would join a zone that has a mainline. */
function zoneCells({ zones, factory }: FactoryLayout, zone: Zone): Set<string> {
    const joined = zones.filter((made) => made.zone === zone && made.mainlineIds.length > 0)
    const sides = factory.stations.flatMap((station) => {
        if (kindOf(station.type) !== StationKind.Mainline) return []
        const letters = mainlineZones(station)
        return SIDES.filter((side) => letters[side] === zone).flatMap((side) =>
            cellsBeside(stationRect(station), side)
        )
    })
    const around = joined
        .flatMap(({ stations }) => stations.map(stationRect))
        .flatMap((rect) => SIDES.flatMap((side) => cellsBeside(rect, side)))
    return new Set([...sides, ...around].map(cellKey))
}

/** Every way to put a piece on free floor against something that already stands there. */
function freeSpots(shop: Workshop, layout: FactoryLayout, type: StationType): Placement[] {
    const station = STATIONS[type]
    const wanted = station.kind === StationKind.Technology && zoneCells(layout, station.zone)
    const taken = new Set([...layout.floor].filter((key) => !isFreeKey(layout, key)))
    return shop.player.factory.floors.flatMap((floor) =>
        cellsOf(floorRect(floor)).flatMap((cell) => {
            if (!layout.isFree(cell)) return []
            return ROTATIONS.flatMap((rotation) => {
                const placement = { ...cell, rotation, mirrored: false }
                const rect = footprint(station, placement)
                const cells = cellsOf(rect)
                if (!cells.every((covered) => layout.isFree(covered))) return []
                const isUseful = wanted
                    ? cells.some((covered) => wanted.has(cellKey(covered)))
                    : SIDES.some((side) =>
                          cellsBeside(rect, side).some((beside) => taken.has(cellKey(beside)))
                      )
                return isUseful ? [placement] : []
            })
        })
    )
}

function isFreeKey(layout: FactoryLayout, key: string): boolean {
    const [x, y] = key.split(',').map(Number)
    return layout.isFree({ x, y })
}

const SAMPLES = 14
const EMPTY_SPACE_WORTH = 0.1

const ROOM_TO_GROW = 5

function freeAround(layout: FactoryLayout, zone: Zone): number {
    return [...zoneCells(layout, zone)].filter((key) => isFreeKey(layout, key)).length
}

/** How well the factory would do, in rough dollars a year. */
function worth(shop: Workshop, order: BuildOrder): number {
    const { state, player } = shop
    const layout = draftLayout(player.factory, order)
    const dealers = brochuresOf(state, player, layout).map((brochure) => {
        const { specs, makes, window } = brochure
        const lacking = DIMENSIONS.reduce(
            (sum, dimension) => sum + Math.max(0, state.minimums[dimension] - specs[dimension]),
            0
        )
        const quality = DIMENSIONS.reduce((sum, dimension) => {
            const { bottom, left } = state.tracks
            const isActive = dimension === bottom || dimension === left
            const useful = Math.min(specs[dimension], state.minimums[dimension] + 3)
            return sum + useful * (isActive ? 3 : 2)
        }, 0)
        const demand = nicheCells()
            .filter((niche) => canSatisfy(state, brochure, niche))
            .map((niche) => totalVehicles(salesIn(state, makes, niche)))
            .reduce((sum, count) => sum + count, 0)
        const sales = Math.min(demand, totalVehicles(makes)) * 4
        return sales + quality - lacking * 4 + 6 + (window === WindowSize.Small ? 0 : 1.5)
    })
    const room = layout.zones
        .filter(({ mainlineIds }) => mainlineIds.length > 0)
        .map(({ zone }) => freeAround(layout, zone))
        .reduce((sum, cells) => sum + Math.min(cells, ROOM_TO_GROW), 0)
    const used = layout.pieces.reduce((sum, { rect }) => sum + rect.width * rect.height, 0)
    return dealers.reduce((sum, value) => sum + value, 0) + room - used * EMPTY_SPACE_WORTH
}

function best(shop: Workshop, orders: readonly BuildOrder[]): BuildOrder | undefined {
    return orders
        .map((order) => ({ order, value: worth(shop, order) }))
        .toSorted((a, b) => b.value - a.value)[0]?.order
}

function samples<T>(items: readonly T[], random: Prng, count = SAMPLES): T[] {
    return Array.from({ length: Math.min(count, items.length) }, () => pick(items, random))
}

function withStation(shop: Workshop, order: BuildOrder, type: StationType): BuildOrder | undefined {
    const id = nextStationId(order, shop.state.year)
    const layout = draftLayout(shop.player.factory, order)
    const drafts = samples(freeSpots(shop, layout, type), shop.random).flatMap((placement) => {
        const draft = { ...order, stations: [...order.stations, { ...placement, id, type }] }
        const isTechnology = kindOf(type) === StationKind.Technology
        const equipped = isTechnology ? withIndicators(shop, draft, id) : draft
        return equipped && isSound(shop, equipped) ? [equipped] : []
    })
    return best(shop, drafts)
}

function withIndicators(
    shop: Workshop,
    order: BuildOrder,
    stationId: string
): BuildOrder | undefined {
    const { state, player, random } = shop
    const layout = draftLayout(player.factory, order)
    const station = layout.station(stationId)
    const details = station && STATIONS[station.type]
    if (!station || details?.kind !== StationKind.Technology) return undefined
    const free = SIDES.flatMap((side) => cellsBeside(stationRect(station), side)).filter((cell) =>
        layout.isFree(cell)
    )
    let draft = order
    for (const dimension of new Set(details.slots.map((slot) => slot.dimension))) {
        const standing = layout.factory.indicators.filter(
            (indicator) => indicator.stationId === stationId && indicator.dimension === dimension
        ).length
        const limit = indicatorLimit(state, player.playerId, station.type, dimension)
        for (let count = standing; count < limit && free.length > 0; count++) {
            const [cell] = free.splice(random.randInt(free.length), 1)
            draft = {
                ...draft,
                indicators: [...draft.indicators, { ...cell, dimension, stationId }]
            }
        }
    }
    return draft === order ? undefined : draft
}

function withLine(shop: Workshop, order: BuildOrder): BuildOrder | undefined {
    const { state, player, random } = shop
    const lines = MAINLINES.filter((type) => state.supplyLeft(type) > 0)
    const dealers = DEALERS.filter((type) => player.countOf(type) === 0)
    const layout = draftLayout(player.factory, order)
    const isBusy = brochuresOf(state, player, layout).some(({ meetsMinimums }) => !meetsMinimums)
    if (isBusy || lines.length === 0 || dealers.length === 0) return undefined
    const spots = new Map(lines.map((line) => [line, freeSpots(shop, layout, line)]))
    const drafts = Array.from({ length: SAMPLES * 4 }, () => pick(lines, random)).flatMap(
        (line) => {
            const [placement] = samples(spots.get(line) ?? [], random, 1)
            if (!placement) return []
            const first = {
                ...order,
                stations: [
                    ...order.stations,
                    { ...placement, id: nextStationId(order, state.year), type: line }
                ]
            }
            const rect = footprint(STATIONS[line], placement)
            const beside = pick(placementsAgainst(rect, dealers[0]), random)
            const both = {
                ...first,
                stations: [
                    ...first.stations,
                    { ...beside, id: nextStationId(first, state.year), type: dealers[0] }
                ]
            }
            return isSound(shop, both) ? [both] : []
        }
    )
    return best(shop, drafts)
}

function upgrades({ player }: Workshop): string[] {
    return player
        .layout()
        .stationsOf(StationKind.Technology)
        .map(({ id }) => id)
}

function planBuild(shop: Workshop): BuildOrder {
    const { state, player, random } = shop
    let order = emptyOrder()
    const consider = (next: BuildOrder | undefined) => {
        if (next && worth(shop, next) > worth(shop, order)) order = next
    }
    if (state.year === 0) {
        while (order.stations.length === 0) {
            order = withStation(shop, order, StationType.Research) ?? order
        }
        while (order.stations.length === 1) {
            order = withStation(shop, order, StationType.Planning) ?? order
        }
        return order
    }
    consider(withLine(shop, order))
    for (const id of upgrades(shop)) {
        const upgraded = withIndicators(shop, order, id)
        if (upgraded && isSound(shop, upgraded)) consider(upgraded)
    }
    const open = TECHNOLOGIES.filter((type) => hasAccess(state, player.playerId, type))
    shuffle(open, random.random)
    for (const type of open) consider(withStation(shop, order, type))
    consider(withLine(shop, order))
    for (const type of [StationType.Research, StationType.Marketing, StationType.Planning]) {
        if (player.countOf(type) < 3 && random.randInt(2) > 0) {
            order = withStation(shop, order, type) ?? order
        }
    }
    return state.expansionsLeft() > 0 ? { ...order, expansion: expansionFor(shop, order) } : order
}

function expansionFor(shop: Workshop, order: BuildOrder): Placement {
    const { player, random } = shop
    const { floor } = draftLayout(player.factory, order)
    const cells = [...floor].map((key) => key.split(',').map(Number))
    const factory = draftFactory(player.factory, order)
    for (;;) {
        const [x, y] = pick(cells, random)
        const placement = {
            x: x + random.randInt(17) - 8,
            y: y + random.randInt(17) - 8,
            rotation: pick(ROTATIONS, random),
            mirrored: random.randInt(2) === 0
        }
        if (expansionProblem(factory, placement) === undefined) return placement
    }
}

function researchMove(state: HydratedHorselessGameState, playerId: string, random: Prng): Move {
    const moves = researchMoves(state, playerId)
    const player = state.getPlayerState(playerId)
    const own = moves.filter(({ ownerId }) => ownerId === playerId)
    const appeal = ({ track }: ResearchMove) => {
        if (track === ASSEMBLY) return player.assembly < state.year ? 3 : 0
        const lead = player.level(track) - state.minimums[track]
        if (lead < 1) return 5
        const isActive = track === state.tracks.bottom || track === state.tracks.left
        return (isActive ? 4 : 2) - lead
    }
    const choices = own.length > 0 ? own : moves
    const most = Math.max(...choices.map(appeal))
    const move = pick(
        choices.filter((choice) => appeal(choice) >= most - 0.5),
        random
    )
    return { type: ActionType.AdvanceResearch, ...move }
}

function focusMove(state: HydratedHorselessGameState, random: Prng): Move {
    const open = focusTrack(state).slots.flatMap((taken, slot) => (taken === null ? [slot] : []))
    return random.randInt(2) === 0
        ? { type: ActionType.PassFocus }
        : { type: ActionType.SetFocus, slot: pick(open, random) }
}

function saleMove(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    random: Prng
): Move {
    const layout = player.layout()
    const options = saleOptions(state, player).map((option) => ({
        option,
        value: proceeds(
            priceIn(state, option.niche),
            salesIn(state, stockOf(state, player, layout, option.dealerId), option.niche)
        )
    }))
    const most = Math.max(...options.map(({ value }) => value))
    const { option } = pick(
        options.filter(({ value }) => value === most),
        random
    )
    const isPlaced = state.windows.some(
        ({ playerId, dealerId }) => playerId === player.playerId && dealerId === option.dealerId
    )
    return {
        type: ActionType.SellCars,
        dealerId: option.dealerId,
        niche: option.niche,
        ...(isPlaced ? {} : { window: option.rect })
    }
}

/** With more tries at a build the bot plays better, and slower. */
export function botMove(
    state: HydratedHorselessGameState,
    playerId: string,
    random: Prng,
    tries = 1
): Move {
    const player = state.getPlayerState(playerId)
    switch (state.machineState) {
        case MachineState.Building: {
            const shop = { state, player, random }
            const plans = Array.from({ length: tries }, () => planBuild(shop))
            return { type: ActionType.SubmitBuild, order: best(shop, plans) ?? emptyOrder() }
        }
        case MachineState.Researching:
            return researchMove(state, playerId, random)
        case MachineState.SettingFocus:
            return focusMove(state, random)
        case MachineState.Selling:
            return saleMove(state, player, random)
        case MachineState.PlayingCards: {
            const playable = handOf(state, player).filter(({ year }) => year <= state.year)
            return {
                type: ActionType.PlayCard,
                cardId: pick(playable, random).id,
                quadrant: pick(QUADRANTS, random)
            }
        }
        default:
            throw Error(`Nobody acts in ${state.machineState}`)
    }
}
