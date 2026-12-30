import * as Type from 'typebox'
import { MARKET_SIZE, NICHES_PER_SPEC, segmentOf } from '../components/board.js'
import { StationKind } from '../components/stations.js'
import {
    VEHICLES,
    VEHICLE_BONUS,
    VehicleCounts,
    totalVehicles,
    vehicleCounts
} from '../components/vehicles.js'
import { WINDOW_SIZES, WindowSize, brochureOf, vehicleOf, type Brochure } from './dealers.js'
import type { FactoryLayout } from './factory.js'
import { Axis, type HydratedHorselessGameState, type MarketWindow } from './gameState.js'
import { Cell, Rect, cellsOf, contains } from './geometry.js'
import type { HydratedHorselessPlayerState } from './playerState.js'

export type SaleOption = { dealerId: string; rect: Rect; niche: Cell }

/** What the buyers in a column (bottom) or a row (left) of niches want of its dimension. */
export function requirement(state: HydratedHorselessGameState, axis: Axis, index: number): number {
    return state.minimums[state.tracks[axis]] + Math.floor(index / NICHES_PER_SPEC)
}

export function nicheCells(): Cell[] {
    return cellsOf({ x: 0, y: 0, width: MARKET_SIZE, height: MARKET_SIZE })
}

export function isOnMarket({ x, y }: Cell): boolean {
    return contains({ x: 0, y: 0, width: MARKET_SIZE, height: MARKET_SIZE }, { x, y })
}

export function canSatisfy(
    state: HydratedHorselessGameState,
    { specs, meetsMinimums }: Brochure,
    { x, y }: Cell
): boolean {
    return (
        meetsMinimums &&
        specs[state.tracks.bottom] >= requirement(state, Axis.Bottom, x) &&
        specs[state.tracks.left] >= requirement(state, Axis.Left, y)
    )
}

export function isWindowShape(size: WindowSize, { width, height }: Rect): boolean {
    const shape = WINDOW_SIZES[size]
    return (
        (width === shape.width && height === shape.height) ||
        (width === shape.height && height === shape.width)
    )
}

/** Whether every niche behind the window is within the dealer's specs. */
export function windowFits(
    state: HydratedHorselessGameState,
    brochure: Brochure,
    rect: Rect
): boolean {
    if (!isWindowShape(brochure.window, rect)) return false
    const niches = cellsOf(rect).filter(isOnMarket)
    return niches.length > 0 && niches.every((niche) => canSatisfy(state, brochure, niche))
}

export function windowOf(
    state: HydratedHorselessGameState,
    playerId: string,
    dealerId: string
): MarketWindow | undefined {
    return state.windows.find(
        (window) => window.playerId === playerId && window.dealerId === dealerId
    )
}

function subsets<T>(items: readonly T[]): T[][] {
    return items.reduce<T[][]>(
        (sets, item) => [...sets, ...sets.map((set) => [...set, item])],
        [[]]
    )
}

/**
 * How many more vehicles a dealer can still sell. Dealers that share mainlines share what those
 * make, and which mainline each sold vehicle came from stays open: any group of dealers may
 * together sell no more than the mainlines beside them make.
 */
export function stockOf(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    layout: FactoryLayout,
    dealerId: string
): VehicleCounts {
    const others = layout
        .stationsOf(StationKind.Dealer)
        .map(({ id }) => id)
        .filter((id) => id !== dealerId)
    const groups = subsets(others).map((group) => [dealerId, ...group])
    return vehicleCounts((vehicle) => {
        const lines = (id: string) =>
            layout
                .stationsBeside(id, StationKind.Mainline)
                .filter((mainline) => vehicleOf(state, mainline) === vehicle)
                .map((mainline) => mainline.id)
        const soldBy = (id: string) => windowOf(state, player.playerId, id)?.sold[vehicle] ?? 0
        return Math.min(
            ...groups.map((group) => {
                const made = new Set(group.flatMap(lines)).size * player.assembly
                return made - group.reduce((sum, id) => sum + soldBy(id), 0)
            })
        )
    })
}

/** What a dealer sells in a niche: everything it can, of every type it makes. */
export function salesIn(
    state: HydratedHorselessGameState,
    stock: VehicleCounts,
    { x, y }: Cell
): VehicleCounts {
    const buyers = state.niche(x, y)?.buyers
    return vehicleCounts((vehicle) => (buyers ? Math.min(buyers[vehicle], stock[vehicle]) : 0))
}

export function priceIn(state: HydratedHorselessGameState, { x, y }: Cell): number {
    return state.prices[segmentOf(x, y)]
}

export function proceeds(price: number, sold: VehicleCounts): number {
    return VEHICLES.reduce(
        (sum, vehicle) => sum + sold[vehicle] * (price + VEHICLE_BONUS[vehicle]),
        0
    )
}

export function windowShapes(size: WindowSize): { width: number; height: number }[] {
    const { width, height } = WINDOW_SIZES[size]
    return width === height
        ? [{ width, height }]
        : [
              { width, height },
              { width: height, height: width }
          ]
}

/** Every way to lay a window of the dealer over at least one niche. */
export function windowPlacements(state: HydratedHorselessGameState, brochure: Brochure): Rect[] {
    return windowShapes(brochure.window).flatMap(({ width, height }) =>
        cellsOf({
            x: 1 - width,
            y: 1 - height,
            width: MARKET_SIZE + width - 1,
            height: MARKET_SIZE + height - 1
        })
            .map(({ x, y }) => ({ x, y, width, height }))
            .filter((rect) => windowFits(state, brochure, rect))
    )
}

export type DealerOutlook = {
    brochure: Brochure
    stock: VehicleCounts
    window?: MarketWindow
    // Where it could sell something now, whatever window it would take.
    niches: Cell[]
}

export function outlookOf(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    layout: FactoryLayout = player.layout()
): DealerOutlook[] {
    return layout.stationsOf(StationKind.Dealer).map((dealer) => {
        const brochure = brochureOf(state, player, layout, dealer)
        const stock = stockOf(state, player, layout, dealer.id)
        const window = windowOf(state, player.playerId, dealer.id)
        const niches = (window ? cellsOf(window.rect).filter(isOnMarket) : nicheCells()).filter(
            (niche) =>
                canSatisfy(state, brochure, niche) &&
                totalVehicles(salesIn(state, stock, niche)) > 0
        )
        return { brochure, stock, ...(window ? { window } : {}), niches }
    })
}

export function canSell(state: HydratedHorselessGameState, playerId: string): boolean {
    return outlookOf(state, state.getPlayerState(playerId)).some(({ niches }) => niches.length > 0)
}

export function saleOptions(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState
): SaleOption[] {
    return outlookOf(state, player).flatMap(({ brochure, window, niches }) => {
        const rects = window ? [window.rect] : windowPlacements(state, brochure)
        return rects.flatMap((rect) =>
            niches
                .filter((niche) => contains(rect, niche))
                .map((niche) => ({ dealerId: brochure.dealerId, rect, niche }))
        )
    })
}

export type SaleReport = Type.Static<typeof SaleReport>
export const SaleReport = Type.Object({
    rect: Rect,
    isNewWindow: Type.Boolean(),
    sold: VehicleCounts,
    price: Type.Integer(),
    proceeds: Type.Integer(),
    wealth: Type.Integer()
})

export function saleProblem(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    dealerId: string,
    rect: Rect | undefined,
    niche: Cell
): string | undefined {
    const outlook = outlookOf(state, player).find(({ brochure }) => brochure.dealerId === dealerId)
    if (!outlook) return 'There is no such dealership'
    const { brochure, window, niches } = outlook
    if (window && rect) return 'A window stays where it is for the year'
    const view = window?.rect ?? rect
    if (!view) return 'This dealership has no window yet'
    if (!windowFits(state, brochure, view)) return 'The window shows a niche beyond the specs'
    if (!contains(view, niche)) return 'The niche lies outside the window'
    const canSellThere = niches.some(({ x, y }) => x === niche.x && y === niche.y)
    return canSellThere ? undefined : 'There is nobody to sell to in this niche'
}

export function sell(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    dealerId: string,
    rect: Rect | undefined,
    niche: Cell
): SaleReport {
    const sold = salesIn(state, stockOf(state, player, player.layout(), dealerId), niche)
    const existing = windowOf(state, player.playerId, dealerId)
    const window = existing ?? openWindow(state, player.playerId, dealerId, rect)
    const { buyers } = state.openNiche(niche.x, niche.y)
    for (const vehicle of VEHICLES) {
        window.sold[vehicle] += sold[vehicle]
        buyers[vehicle] -= sold[vehicle]
    }
    const price = priceIn(state, niche)
    const earned = proceeds(price, sold)
    player.wealth += earned
    return {
        rect: { ...window.rect },
        isNewWindow: existing === undefined,
        sold,
        price,
        proceeds: earned,
        wealth: player.wealth
    }
}

function openWindow(
    state: HydratedHorselessGameState,
    playerId: string,
    dealerId: string,
    rect: Rect | undefined
): MarketWindow {
    if (!rect) throw Error(`The window of ${dealerId} has a place`)
    const { x, y, width, height } = rect
    const window: MarketWindow = {
        playerId,
        dealerId,
        rect: { x, y, width, height },
        sold: vehicleCounts()
    }
    state.windows.push(window)
    return window
}
