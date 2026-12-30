import * as Type from 'typebox'
import {
    CRAFTSMEN,
    goodFamily,
    refinerOf,
    resourceKindsOf,
    type CraftsmanType
} from '../components/craftsmen.js'
import { ANANSI_PRICE, ATETE_RESOURCE_USES, GodId, TIURAKH_FROM_LEVEL } from '../components/gods.js'
import { RESOURCES, type CellId, type Resource } from '../components/map.js'
import { HUB_FEE, MAX_MONUMENT_LEVEL } from '../components/setup.js'
import { cellsOf } from './board.js'
import { heldTechnology, listedPrice } from './craftsmen.js'
import {
    MainAction,
    type Craftsman,
    type HydratedZimbabweGameState,
    type Monument
} from './gameState.js'
import { tableOf, type Table } from './range.js'

export type GoodSource = Type.Static<typeof GoodSource>
export const GoodSource = Type.Object({
    craftsmanId: Type.String(),
    resourceCell: Type.String()
})

export type RitualGood = Type.Static<typeof RitualGood>
export const RitualGood = Type.Object({
    craftsmanId: Type.String(),
    resourceCell: Type.String(),
    // The other resource of a good made from two, as a ritual knife is.
    secondResourceCell: Type.Optional(Type.String()),
    // The primary craftsman's good that a secondary good is made from.
    input: Type.Optional(GoodSource)
})

export type RitualPayment = Type.Static<typeof RitualPayment>
export const RitualPayment = Type.Object({
    cardId: Type.String(),
    playerId: Type.String(),
    amount: Type.Integer({ minimum: 0 }),
    // Cattle of the amount that Ovia's card takes before the craftsman's card is paid.
    toOvia: Type.Integer({ minimum: 0 })
})

// `hubs` lead from the monument to the good's craftsman, `inputHubs` from that craftsman to the
// primary one of a secondary good.
export type GoodDelivery = Type.Static<typeof GoodDelivery>
export const GoodDelivery = Type.Object({
    type: Type.String(),
    payments: Type.Array(RitualPayment),
    hubs: Type.Array(Type.String()),
    inputHubs: Type.Array(Type.String())
})

export function hubsPassed(delivery: GoodDelivery): number {
    return delivery.hubs.length + delivery.inputHubs.length
}

export function hubFeesOf(deliveries: readonly GoodDelivery[]): number {
    return deliveries.reduce((hubs, delivery) => hubs + hubsPassed(delivery), 0) * HUB_FEE
}

export type Offer = {
    good: RitualGood
    type: CraftsmanType
    delivery: GoodDelivery
    // Cattle paid in all, and the part that stays with other players or the stock for good.
    cost: number
    lost: number
    // Cattle of the cost that Ekwensu's plaque may pay.
    plaque: number
}

export type OfferNeed = (offer: Offer) => boolean

export type GoodsChoice = (
    offers: readonly Offer[],
    needs: readonly OfferNeed[]
) => Offer[] | undefined

type RitualChoice = { chosen: Offer[]; lost: number; cost: number }

export enum RaiseBlock {
    OtherAction = 'otherAction',
    NotYours = 'notYours',
    Highest = 'highest',
    AlreadyRaised = 'alreadyRaised'
}

export function raiseBlock(
    state: HydratedZimbabweGameState,
    playerId: string,
    monument: Monument | undefined
): RaiseBlock | undefined {
    const turn = state.turn
    if (!turn || state.turnPlayerId() !== playerId) return RaiseBlock.OtherAction
    if (turn.mainAction !== undefined && turn.mainAction !== MainAction.Raise) {
        return RaiseBlock.OtherAction
    }
    // Oya's monument is built after the raising, which ends it.
    if (turn.mainAction === MainAction.Raise && turn.monumentsBuilt.length > 0) {
        return RaiseBlock.OtherAction
    }
    if (!monument) return RaiseBlock.NotYours
    if (monument.playerId !== playerId && !state.adores(playerId, GodId.Yemoja)) {
        return RaiseBlock.NotYours
    }
    if (monument.level >= MAX_MONUMENT_LEVEL) return RaiseBlock.Highest
    if (turn.monumentsRaised.includes(monument.cell)) return RaiseBlock.AlreadyRaised
    return undefined
}

// Once a secondary craftsman stands anywhere on the map, the primary good it works on no longer
// serves in a ritual.
export function usableInRitual(state: HydratedZimbabweGameState, type: CraftsmanType): boolean {
    const refiner = refinerOf(type)
    return refiner === undefined || !state.craftsmen.some((craftsman) => craftsman.type === refiner)
}

export function resourcesOf(good: RitualGood): CellId[] {
    return [good.resourceCell, good.secondResourceCell, good.input?.resourceCell].flatMap(
        (cell) => cell ?? []
    )
}

export type RitualCost = {
    deliveries: GoodDelivery[]
    // Cattle the ritual takes in all, the plaque's share included.
    cost: number
    hubFees: number
    toOvia: number
    // The most of the cost that Ekwensu's plaque may pay.
    plaque: number
}

export class Ritual {
    readonly table: Table
    private readonly resourceUses: number
    private readonly anansi: boolean
    private readonly qamataOwnerId?: string
    private readonly anyResource: boolean
    private readonly tiurakh: boolean
    private readonly ajeShaluga: boolean
    private readonly ovia: boolean
    // Ekwensu's player, when the plaque holds cattle this player may spend.
    private readonly ekwensuOwnerId?: string
    readonly allowsRepeats: boolean

    constructor(
        private readonly state: HydratedZimbabweGameState,
        private readonly playerId: string,
        private readonly monument: Monument,
        table?: Table,
        // How often each resource has served already: the round's count, unless the ritual is
        // thought of for another round.
        private readonly used: Readonly<Record<CellId, number>> = state.used
    ) {
        this.table = table ?? tableOf(state)
        this.resourceUses = state.adores(playerId, GodId.Atete) ? ATETE_RESOURCE_USES : 1
        this.anansi = state.adores(playerId, GodId.Anansi)
        this.allowsRepeats = state.adores(playerId, GodId.TsuiGoab)
        this.qamataOwnerId = state.adoredGod(GodId.Qamata)?.playerId
        this.anyResource = state.adores(playerId, GodId.AgwuNsi)
        this.tiurakh = state.adores(playerId, GodId.Tiurakh)
        this.ajeShaluga = state.adores(playerId, GodId.AjeShaluga)
        this.ovia = state.adores(playerId, GodId.Ovia)
        const ekwensuOwnerId = state.adoredGod(GodId.Ekwensu)?.playerId
        if (ekwensuOwnerId !== playerId && this.plaqueCattle > 0) {
            this.ekwensuOwnerId = ekwensuOwnerId
        }
    }

    get goodsNeeded(): number {
        const { level } = this.monument
        return this.tiurakh && level >= TIURAKH_FROM_LEVEL ? level - 1 : level
    }

    private get plaqueCattle(): number {
        return this.state.ekwensuPlaque ?? 0
    }

    private total(amounts: readonly number[]): number {
        return amounts.reduce((sum, amount) => sum + amount, 0)
    }

    private owedToEkwensuPlayer(payments: readonly RitualPayment[]): number {
        return this.total(
            payments
                .filter((paid) => paid.playerId === this.ekwensuOwnerId)
                .map((paid) => paid.amount)
        )
    }

    // Ekwensu's plaque pays no more than is owed to the craftsmen of his player.
    private plaqueLimit(owedToEkwensuPlayer: number): number {
        if (this.ekwensuOwnerId === undefined) return 0
        return Math.min(this.plaqueCattle, owedToEkwensuPlayer)
    }

    plaqueShare(offers: readonly Offer[]): number {
        return this.plaqueLimit(this.total(offers.map((offer) => offer.plaque)))
    }

    private kindsFor(type: CraftsmanType): readonly Resource[] {
        return this.anyResource ? RESOURCES : resourceKindsOf(type)
    }

    // Whether two resources may make one good together: they differ in kind, unless Agwu Nsi
    // lets any resource serve.
    private pairs(first: CellId, second: CellId): boolean {
        if (first === second) return false
        const { board } = this.table
        return this.anyResource || board.square(first)?.resource !== board.square(second)?.resource
    }

    usesLeft(cell: CellId): number {
        return this.resourceUses - (this.used[cell] ?? 0)
    }

    private resourcesFor(craftsman: Craftsman): CellId[] {
        const { board, transport, range } = this.table
        const cells = this.kindsFor(craftsman.type).flatMap((kind) => board.resourceCells(kind))
        return transport
            .cellsInRange(cellsOf(craftsman), cells, range)
            .filter((cell) => this.usesLeft(cell) > 0)
    }

    private payment(craftsman: Craftsman, free = false): RitualPayment | undefined {
        const technology = heldTechnology(this.state, craftsman.playerId, craftsman.type)
        if (!technology) return undefined
        const amount = free ? 0 : this.anansi ? ANANSI_PRICE : listedPrice(technology)
        return {
            cardId: technology.cardId,
            playerId: technology.playerId,
            amount,
            toOvia: this.ovia && amount > 0 ? 1 : 0
        }
    }

    delivery(good: RitualGood): GoodDelivery | undefined {
        const { transport, range } = this.table
        const craftsman = this.state.craftsmen.find((held) => held.id === good.craftsmanId)
        if (!craftsman || !usableInRitual(this.state, craftsman.type)) return undefined
        const resources = this.resourcesFor(craftsman)
        if (!resources.includes(good.resourceCell)) return undefined
        const second = good.secondResourceCell
        if (CRAFTSMEN[craftsman.type].pair === undefined) {
            if (second !== undefined) return undefined
        } else if (
            second === undefined ||
            !resources.includes(second) ||
            !this.pairs(good.resourceCell, second)
        ) {
            return undefined
        }
        const route = transport.hubRoute([this.monument.cell], cellsOf(craftsman), range)
        const paid = this.payment(craftsman)
        if (!route || !paid) return undefined
        const inputType = CRAFTSMEN[craftsman.type].input
        if (inputType === undefined) {
            if (good.input !== undefined) return undefined
            return { type: craftsman.type, payments: [paid], hubs: route.hubs, inputHubs: [] }
        }
        const source = good.input
        const primary = this.state.craftsmen.find((held) => held.id === source?.craftsmanId)
        if (!source || !primary || primary.type !== inputType) return undefined
        if (!this.resourcesFor(primary).includes(source.resourceCell)) return undefined
        const inputRoute = transport.hubRoute(cellsOf(craftsman), cellsOf(primary), range)
        // Aje-Shaluga's player pays nothing for the primary good their own craftsman works on.
        const inputPaid = this.payment(
            primary,
            this.ajeShaluga && craftsman.playerId === this.playerId
        )
        if (!inputRoute || !inputPaid) return undefined
        return {
            type: craftsman.type,
            payments: [paid, inputPaid],
            hubs: route.hubs,
            inputHubs: inputRoute.hubs
        }
    }

    private offer(good: RitualGood, type: CraftsmanType): Offer | undefined {
        const delivery = this.delivery(good)
        if (!delivery) return undefined
        const fees = hubFeesOf([delivery])
        const prices = this.total(delivery.payments.map((paid) => paid.amount))
        const returned =
            this.total(
                delivery.payments.map((paid) =>
                    paid.playerId === this.playerId ? paid.amount : paid.toOvia
                )
            ) + (this.qamataOwnerId === this.playerId ? fees : 0)
        return {
            good,
            type,
            delivery,
            cost: prices + fees,
            lost: prices + fees - returned,
            plaque: this.owedToEkwensuPlayer(delivery.payments)
        }
    }

    private sourcesOf(craftsman: Craftsman): RitualGood[] {
        const cells = this.resourcesFor(craftsman)
        if (CRAFTSMEN[craftsman.type].pair === undefined) {
            return cells.map((resourceCell) => ({ craftsmanId: craftsman.id, resourceCell }))
        }
        return cells.flatMap((resourceCell, index) =>
            cells
                .slice(index + 1)
                .filter((second) => this.pairs(resourceCell, second))
                .map((secondResourceCell) => ({
                    craftsmanId: craftsman.id,
                    resourceCell,
                    secondResourceCell
                }))
        )
    }

    offers(): Offer[] {
        return this.state.craftsmen
            .filter((craftsman) => usableInRitual(this.state, craftsman.type))
            .flatMap((craftsman) => {
                const inputType = CRAFTSMEN[craftsman.type].input
                const sources = this.sourcesOf(craftsman)
                if (inputType === undefined) return sources
                const inputs = this.state.craftsmen
                    .filter((held) => held.type === inputType)
                    .flatMap((primary) =>
                        this.resourcesFor(primary).map((resourceCell) => ({
                            craftsmanId: primary.id,
                            resourceCell
                        }))
                    )
                return sources.flatMap((source) =>
                    inputs.map((input): RitualGood => ({ ...source, input }))
                )
            })
            .flatMap((good) => {
                const offer = this.offer(good, this.state.craftsman(good.craftsmanId).type)
                return offer ? [offer] : []
            })
    }

    private usesOf(goods: readonly RitualGood[]): Map<CellId, number> {
        const uses = new Map<CellId, number>()
        for (const good of goods) {
            for (const cell of resourcesOf(good)) uses.set(cell, (uses.get(cell) ?? 0) + 1)
        }
        return uses
    }

    private withinUses(goods: readonly RitualGood[]): boolean {
        return [...this.usesOf(goods)].every(([cell, uses]) => uses <= this.usesLeft(cell))
    }

    assess(goods: readonly RitualGood[], fromPlaque = 0): { problem: string } | RitualCost {
        if (goods.length !== this.goodsNeeded) {
            return { problem: `The ritual needs ${this.goodsNeeded} goods` }
        }
        const deliveries: GoodDelivery[] = []
        for (const good of goods) {
            const delivery = this.delivery(good)
            if (!delivery) return { problem: 'A good cannot be delivered to the monument' }
            deliveries.push(delivery)
        }
        const types = deliveries.map((delivery) => delivery.type)
        if (!this.allowsRepeats && new Set(types).size !== types.length) {
            return { problem: 'The goods must all be different' }
        }
        if (!this.withinUses(goods)) return { problem: 'A resource is used more than it allows' }
        const hubFees = hubFeesOf(deliveries)
        const payments = deliveries.flatMap((delivery) => delivery.payments)
        const cost = this.total(payments.map((paid) => paid.amount)) + hubFees
        const plaque = this.plaqueLimit(this.owedToEkwensuPlayer(payments))
        if (fromPlaque > plaque) {
            return { problem: `Ekwensu's plaque may pay ${plaque} cattle of the ritual` }
        }
        if (cost - fromPlaque > this.state.cattle(this.playerId)) {
            return { problem: `The ritual costs ${cost - fromPlaque} cattle` }
        }
        return {
            deliveries,
            cost,
            hubFees,
            toOvia: this.total(payments.map((paid) => paid.toOvia)),
            plaque
        }
    }

    private leastCostsOnward(ordered: readonly Offer[]): number[] {
        const least = new Array<number>(ordered.length + 1).fill(Infinity)
        for (let index = ordered.length - 1; index >= 0; index--) {
            least[index] = Math.min(ordered[index].cost, least[index + 1])
        }
        return least
    }

    private improvesOn(lost: number, cost: number, best: RitualChoice): boolean {
        return lost < best.lost || (lost === best.lost && cost < best.cost)
    }

    private repeatsFamily(chosen: readonly Offer[], offer: Offer): boolean {
        return chosen.some((held) => goodFamily(held.type) === goodFamily(offer.type))
    }

    // Cheapest loses the least cattle for good, then costs the least: cattle paid to the
    // player's own cards comes back with the revenues. Each need must be met by one of the goods.
    cheapest(
        offers: readonly Offer[] = this.offers(),
        needs: readonly OfferNeed[] = [],
        accepts: (chosen: readonly Offer[]) => boolean = () => true
    ): Offer[] | undefined {
        const cattle = this.state.cattle(this.playerId)
        // The plaque's share depends on the goods together, so the bounds allow for all of it.
        const mostFromPlaque = this.plaqueShare(offers)
        const ordered = [...offers].sort((a, b) => a.lost - b.lost || a.cost - b.cost)
        const leastCostFrom = this.leastCostsOnward(ordered)
        let best: RitualChoice | undefined
        const cannotBeatBest = (from: number, missing: number, lost: number, cost: number) => {
            if (from + missing > ordered.length) return true
            const leastCost =
                cost + missing * (missing > 0 ? leastCostFrom[from] : 0) - mostFromPlaque
            if (leastCost > cattle) return true
            if (!best) return false
            let leastLost = lost - mostFromPlaque
            for (let index = from; index < from + missing; index++) leastLost += ordered[index].lost
            return !this.improvesOn(leastLost, leastCost, best)
        }
        const search = (from: number, chosen: Offer[], lost: number, cost: number) => {
            const unmet = needs.filter((need) => !chosen.some(need))
            const missing = this.goodsNeeded - chosen.length
            if (unmet.length > missing) return
            // A need is met before any free choice is made, so the goods taken for needs may
            // stand anywhere in the order and the free ones still run through it once.
            const need = unmet.at(0)
            const firstCandidate = need ? 0 : from
            if (cannotBeatBest(firstCandidate, missing, lost, cost)) return
            if (missing === 0) {
                const share = this.plaqueShare(chosen)
                const found = { chosen: [...chosen], lost: lost - share, cost: cost - share }
                const better = !best || this.improvesOn(found.lost, found.cost, best)
                if (found.cost <= cattle && better && accepts(found.chosen)) best = found
                return
            }
            for (let index = firstCandidate; index < ordered.length; index++) {
                const offer = ordered[index]
                if (chosen.includes(offer) || (need && !need(offer))) continue
                if (!this.allowsRepeats && this.repeatsFamily(chosen, offer)) continue
                chosen.push(offer)
                if (this.withinUses(chosen.map((held) => held.good))) {
                    search(need ? from : index + 1, chosen, lost + offer.lost, cost + offer.cost)
                }
                chosen.pop()
            }
        }
        search(0, [], 0, 0)
        return best?.chosen
    }
}

export function raisableMonuments(state: HydratedZimbabweGameState, playerId: string): Monument[] {
    const table = tableOf(state)
    return state.monuments.filter(
        (monument) =>
            raiseBlock(state, playerId, monument) === undefined &&
            new Ritual(state, playerId, monument, table).cheapest() !== undefined
    )
}
