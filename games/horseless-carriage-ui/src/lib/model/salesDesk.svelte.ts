import {
    MachineState,
    SellCars,
    VEHICLES,
    cellKey,
    cellsOf,
    contains,
    isOnMarket,
    outlookOf,
    priceIn,
    proceeds,
    saleOptions,
    salesIn,
    totalVehicles,
    vehicleCounts,
    windowPlacements,
    type Cell,
    type DealerOutlook,
    type Rect,
    type VehicleCounts
} from '@tabletop/horseless-carriage'
import type { HorselessGameSession } from './session.svelte.js'

export type Offer = {
    dealerId: string
    niche: Cell
    sold: VehicleCounts
    price: number
    earned: number
}

function isSameRect(a: Rect, b: Rect): boolean {
    return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

/** The player's choice of a dealership, its window and the niche to sell in. */
export class SalesDesk {
    constructor(private readonly session: HorselessGameSession) {}

    selling: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.Selling
    )

    outlooks: DealerOutlook[] = $derived.by(() => {
        const { me, gameState } = this.session
        return this.selling && me ? outlookOf(gameState, me) : []
    })

    /** The dealerships that can still sell something. */
    able: DealerOutlook[] = $derived.by(() => {
        const { me, gameState } = this.session
        if (!this.selling || !me) return []
        const ids = new Set(saleOptions(gameState, me).map(({ dealerId }) => dealerId))
        return this.outlooks.filter(({ brochure }) => ids.has(brochure.dealerId))
    })

    dealer: DealerOutlook | undefined = $derived.by(() => {
        if (this.able.length === 1) return this.able[0]
        const chosen = this.session.chosen('dealer')
        return this.able.find(({ brochure }) => brochure.dealerId === chosen)
    })

    private rects: Rect[] = $derived.by(() => {
        const { dealer } = this
        if (!dealer) return []
        return dealer.window
            ? [dealer.window.rect]
            : windowPlacements(this.session.gameState, dealer.brochure)
    })

    /** Where the dealership in question, or any of them, could make a sale. */
    offers: ReadonlyMap<string, Offer> = $derived.by(() => {
        const offers = new Map<string, Offer>()
        for (const outlook of this.dealer ? [this.dealer] : this.able) {
            for (const niche of outlook.niches) {
                const offer = this.offerAt(outlook, niche)
                const other = offers.get(cellKey(niche))
                if (!other || other.earned < offer.earned) offers.set(cellKey(niche), offer)
            }
        }
        return offers
    })

    // A window that a drag has moved but not yet let go.
    private dragged: Rect | undefined = $state.raw()

    window: Rect | undefined = $derived.by(
        () => this.dragged ?? this.dealer?.window?.rect ?? this.session.chosen('window')
    )

    niche: Cell | undefined = $derived.by(() => {
        const chosen = this.session.chosen('niche')
        return chosen && this.window && contains(this.window, chosen) ? chosen : undefined
    })

    offer: Offer | undefined = $derived.by(() =>
        this.niche && this.dealer ? this.offers.get(cellKey(this.niche)) : undefined
    )

    isPlacing: boolean = $derived.by(
        () => this.dealer !== undefined && this.dealer.window === undefined
    )

    /** Every place for the window that keeps the chosen niche in it. */
    private alternatives: Rect[] = $derived.by(() => {
        const { niche, isPlacing } = this
        return niche && isPlacing ? this.rects.filter((rect) => contains(rect, niche)) : []
    })

    /** The places for the window that differ in the buyers they leave for later, the best first. */
    choices: Rect[] = $derived.by(() =>
        this.niche && this.isPlacing ? this.choicesAt(this.niche) : []
    )
    /** Which of the choices the window lies at, if it is not somewhere worse. */
    choice: number = $derived.by(() => {
        const { niche, window } = this
        if (!niche || !window) return -1
        const reach = this.reachOf(window, niche)
        return this.choices.findIndex((rect) => isSameReach(this.reachOf(rect, niche), reach))
    })

    /** What each other niche in the window could still bring this year, once this sale is made. */
    later: ReadonlyMap<string, number> = $derived.by(() =>
        this.offer && this.window ? this.reachOf(this.window, this.offer.niche) : new Map()
    )
    laterWorth: number = $derived.by(() =>
        this.offer && this.window ? this.worth(this.window, this.offer.niche) : 0
    )
    sellsLast: boolean = $derived.by(
        () => this.offer !== undefined && totalVehicles(this.stockAfter(this.offer.niche)) === 0
    )

    private offerAt({ brochure, stock }: DealerOutlook, niche: Cell): Offer {
        const { gameState } = this.session
        const sold = salesIn(gameState, stock, niche)
        const price = priceIn(gameState, niche)
        const { dealerId } = brochure
        return { dealerId, niche, sold, price, earned: proceeds(price, sold) }
    }

    private stockAfter(niche: Cell): VehicleCounts {
        const { dealer } = this
        if (!dealer) return vehicleCounts()
        const sold = salesIn(this.session.gameState, dealer.stock, niche)
        return vehicleCounts((vehicle) => dealer.stock[vehicle] - sold[vehicle])
    }

    private reachOf(rect: Rect, niche: Cell): Map<string, number> {
        const { gameState } = this.session
        const stock = this.stockAfter(niche)
        const others = cellsOf(rect).filter(
            (cell) => isOnMarket(cell) && cellKey(cell) !== cellKey(niche)
        )
        return new Map(
            others
                .map((cell): [string, number] => [
                    cellKey(cell),
                    proceeds(priceIn(gameState, cell), salesIn(gameState, stock, cell))
                ])
                .filter(([, earned]) => earned > 0)
        )
    }

    /** What a window could still bring in after a sale, were nobody else to sell there first. */
    private worth(rect: Rect, niche: Cell): number {
        const { gameState } = this.session
        const left = this.stockAfter(niche)
        const others = cellsOf(rect)
            .filter((cell) => isOnMarket(cell) && cellKey(cell) !== cellKey(niche))
            .toSorted((a, b) => priceIn(gameState, b) - priceIn(gameState, a))
        return others.reduce((sum, cell) => {
            const sold = salesIn(gameState, left, cell)
            for (const vehicle of VEHICLES) left[vehicle] -= sold[vehicle]
            return sum + proceeds(priceIn(gameState, cell), sold)
        }, 0)
    }

    private choicesAt(niche: Cell): Rect[] {
        const ranked = this.rects
            .filter((rect) => contains(rect, niche))
            .map((rect) => ({
                rect,
                reach: this.reachOf(rect, niche),
                worth: this.worth(rect, niche)
            }))
            .toSorted(
                (a, b) =>
                    b.worth - a.worth ||
                    b.reach.size - a.reach.size ||
                    inside(b.rect) - inside(a.rect)
            )
        return ranked
            .filter(
                ({ reach }, index) =>
                    !ranked.some(
                        (other, place) =>
                            isWithin(reach, other.reach) &&
                            (other.reach.size > reach.size || place < index)
                    )
            )
            .map(({ rect }) => rect)
    }

    chooseDealer(dealerId: string) {
        const isSame = this.dealer?.brochure.dealerId === dealerId
        if (this.able.length < 2) return
        this.session.choose('dealer', isSame ? undefined : dealerId)
    }

    pressNiche(niche: Cell) {
        const offer = this.offers.get(cellKey(niche))
        if (!this.selling || !offer) return
        if (!this.dealer) this.session.suggest('dealer', offer.dealerId)
        // Within the window as it lies, only the niche changes.
        const keepsWindow = this.offer && this.window && contains(this.window, niche)
        const window = keepsWindow ? this.window : this.choicesAt(niche)[0]
        if (this.isPlacing && window) this.layWindow(window, niche)
        else this.session.choose('niche', { x: niche.x, y: niche.y })
    }

    /** Lays the window where it reaches other buyers. */
    shiftWindow() {
        const { choices, choice, niche } = this
        if (niche && choices.length > 0) {
            this.layWindow(choices[(choice + 1) % choices.length], niche)
        }
    }

    // Where the window lies is no step of its own for Undo.
    private layWindow(rect: Rect, { x, y }: Cell) {
        this.session.suggest('window', rect)
        this.session.choose('niche', { x, y })
    }

    /** Follows a pointer with the window as far as it may go with the niche still in it. */
    dragWindow(x: number, y: number) {
        const { window } = this
        if (!window) return
        const away = (rect: Rect) =>
            Math.hypot(rect.x + rect.width / 2 - x, rect.y + rect.height / 2 - y)
        const [nearest] = this.alternatives.toSorted((a, b) => away(a) - away(b))
        if (nearest) this.dragged = nearest
    }

    dropWindow() {
        const { dragged, niche } = this
        const before = this.session.chosen('window')
        this.dragged = undefined
        if (dragged && niche && before && !isSameRect(dragged, before)) {
            this.layWindow(dragged, niche)
        }
    }

    async sell() {
        const { me } = this.session
        const { dealer, niche, window, offer } = this
        if (!me || !dealer || !niche || !window || !offer) return
        const { x, y, width, height } = window
        await this.session.submit(
            this.session.createPlayerAction(SellCars, {
                dealerId: dealer.brochure.dealerId,
                niche: { x: niche.x, y: niche.y },
                ...(dealer.window ? {} : { window: { x, y, width, height } })
            })
        )
    }
}

type Reach = ReadonlyMap<string, number>

function isWithin(part: Reach, whole: Reach): boolean {
    return [...part.keys()].every((key) => whole.has(key))
}

function isSameReach(a: Reach, b: Reach): boolean {
    return a.size === b.size && isWithin(a, b)
}

function inside(rect: Rect): number {
    return cellsOf(rect).filter(isOnMarket).length
}
