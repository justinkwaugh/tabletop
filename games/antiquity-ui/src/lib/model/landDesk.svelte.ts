import {
    ActionType,
    BuildCity,
    BuildInn,
    BuildProducer,
    BuildingType,
    CITY_COST,
    CleanLand,
    EndFieldTurn,
    Explore,
    INN_COST,
    MAX_CITIES,
    OrderHarvest,
    PRODUCER_KINDS,
    PlaceFirstCity,
    PlacePollution,
    ProducerKind,
    SkipExploring,
    affordableProducts,
    canAfford,
    cityHexes,
    citySites,
    cleanSites,
    cleaned,
    explorableHexes,
    firstCitySites,
    harvestSequence,
    hasFieldwork,
    hasFreeSeed,
    innSites,
    loose,
    mannedCarts,
    mayOrderHarvest,
    pollutableHexes,
    producerCost,
    producerSites,
    productsOf,
    rangeProduct,
    reachOf,
    relaxedCost,
    seedPayment,
    settledHexes,
    shortfall,
    suggestedPayment,
    zoneFrom,
    type Cost,
    type Good,
    type HexId,
    type Land,
    type Producer,
    type ProducerSite,
    type Shortfall
} from '@tabletop/antiquity'
import { exchangeGood } from './payment.js'
import type { AntiquityGameSession } from './session.svelte.js'
import type { LandSpot, Tool } from './stagedSelection.js'

export type Venture = {
    tool: Extract<Tool, { kind: 'producer' | 'inn' | 'city' }>
    cost: Cost
    short: Shortfall
    affordable: boolean
    best?: number
    anywhere: boolean
}

function sameTool(a: Tool, b: Tool): boolean {
    if (a.kind === 'producer') return b.kind === 'producer' && a.good === b.good
    return a.kind === b.kind
}

export class LandDesk {
    constructor(private readonly session: AntiquityGameSession) {}

    land: Land = $derived.by(() => this.session.gameState.countryside.survey())

    // Your own is drawn as the cities you are building make it.
    zones: ReadonlyMap<string, ReadonlySet<HexId>> = $derived.by(() => {
        const { gameState, me } = this.session
        return new Map(
            gameState.players.map((player) => {
                const estate = player.playerId === me?.playerId ? player.cities : player.estate
                const settled = settledHexes(gameState.countryside, player.playerId)
                return [player.playerId, zoneFrom(this.land, settled, reachOf(estate))] as const
            })
        )
    })

    myZone: ReadonlySet<HexId> = $derived.by(
        () => this.zones.get(this.session.me?.playerId ?? '') ?? new Set()
    )

    private toggled: ReadonlySet<string> = $state.raw(new Set())
    // Your own zone shows unless you turned it off, everyone else's once you turned it on.
    shownZones: readonly string[] = $derived.by(() => {
        const { me, gameState } = this.session
        return gameState.players
            .map(({ playerId }) => playerId)
            .filter((playerId) => (playerId === me?.playerId) !== this.toggled.has(playerId))
    })

    toggleZone(playerId: string) {
        this.toggled = this.toggled.symmetricDifference(new Set([playerId]))
    }

    working: boolean = $derived.by(() => this.session.canAct(ActionType.EndFieldTurn))
    carts: number = $derived.by(() => (this.session.me ? mannedCarts(this.session.me).length : 0))
    freeSeed: boolean = $derived.by(() => {
        const { me, gameState } = this.session
        return me !== undefined && hasFreeSeed(me.estate, gameState.fieldTurn?.seedUsed ?? false)
    })
    canClean: boolean = $derived.by(() => this.session.canAct(ActionType.CleanLand))
    done: boolean = $derived.by(() => {
        const { me, gameState } = this.session
        return this.working && me !== undefined && !hasFieldwork(gameState, me)
    })

    private sitesByKind: ReadonlyMap<ProducerKind, ProducerSite[]> = $derived.by(
        () =>
            new Map(
                PRODUCER_KINDS.map((kind) => [kind, producerSites(this.land, this.myZone, kind)])
            )
    )

    private sitesFor(kind: ProducerKind, good: Good): ProducerSite[] {
        const sites = this.sitesByKind.get(kind) ?? []
        const { countryside } = this.session.gameState
        if (kind === ProducerKind.Fishery && countryside.fisheriesLeft() === 0) return []
        if (kind !== ProducerKind.Mine) return sites
        return sites.filter(({ hex }) => {
            const product = rangeProduct(countryside, this.land, hex)
            return product === undefined || product === good
        })
    }

    ventures: Venture[] = $derived.by(() => {
        const { me, gameState } = this.session
        if (!me) return []
        const { goods } = me.estate
        const producers = PRODUCER_KINDS.flatMap((kind) => {
            const affordable = affordableProducts(gameState, me, kind)
            return productsOf(kind).map((good): Venture => {
                const sites = this.sitesFor(kind, good)
                const cost = producerCost(kind)
                return {
                    tool: { kind: 'producer', producer: kind, good },
                    cost,
                    short: shortfall(cost, goods),
                    affordable: affordable.includes(good),
                    best: Math.max(0, ...sites.map(({ stock }) => stock.length)),
                    anywhere: sites.length > 0
                }
            })
        })
        const cityCost = relaxedCost(me.estate, CITY_COST)
        return [
            ...producers,
            {
                tool: { kind: 'inn' },
                cost: INN_COST,
                short: shortfall(INN_COST, goods),
                affordable: canAfford(INN_COST, goods),
                anywhere: this.innSites.length > 0
            },
            {
                tool: { kind: 'city' },
                cost: cityCost,
                short: shortfall(cityCost, goods),
                affordable: canAfford(cityCost, goods),
                anywhere: this.citySites.length > 0
            }
        ]
    })

    venture: Venture | undefined = $derived.by(() => {
        const { tool } = this.session
        return tool && this.ventures.find((venture) => sameTool(venture.tool, tool))
    })

    hasBrewery: boolean = $derived.by(
        () => this.session.me?.estate.works(BuildingType.Brewery) ?? false
    )
    hasAllCities: boolean = $derived.by(
        () => (this.session.me?.estate.cityIds.length ?? 0) >= MAX_CITIES
    )

    private innSites: HexId[] = $derived.by(() => {
        const { me, gameState } = this.session
        return me && this.hasBrewery ? innSites(gameState, me, this.land) : []
    })

    private citySites: HexId[] = $derived.by(() => {
        const { me, gameState } = this.session
        return me && !this.hasAllCities ? citySites(gameState, me, this.land) : []
    })

    placingFirst: boolean = $derived.by(() => this.session.canAct(ActionType.PlaceFirstCity))
    exploring: boolean = $derived.by(() => this.session.canAct(ActionType.Explore))
    polluting: boolean = $derived.by(() => this.session.canAct(ActionType.PlacePollution))

    private producerTargets: ReadonlyMap<HexId, ProducerSite> = $derived.by(() => {
        const { tool } = this.session
        const best = new Map<HexId, ProducerSite>()
        if (!this.working || tool?.kind !== 'producer') return best
        for (const site of this.sitesFor(tool.producer, tool.good)) {
            for (const hex of site.second === undefined ? [site.hex] : [site.hex, site.second]) {
                if ((best.get(hex)?.stock.length ?? 0) < site.stock.length) best.set(hex, site)
            }
        }
        return best
    })

    targets: ReadonlyMap<HexId, number | undefined> = $derived.by(() => {
        const { tool, gameState, me } = this.session
        const plain = (hexes: readonly HexId[]) =>
            new Map(hexes.map((hex) => [hex, undefined] as const))
        if (this.placingFirst) return plain(firstCitySites(gameState))
        if (!me) return new Map()
        if (this.exploring) return plain(explorableHexes(gameState, me))
        if (this.polluting) return plain(pollutableHexes(gameState, me, this.land))
        if (!this.working) return new Map()
        switch (tool?.kind) {
            case 'producer':
                return new Map(
                    [...this.producerTargets].map(([hex, { stock }]) => [hex, stock.length])
                )
            case 'inn':
                return plain(this.innSites)
            case 'city':
                return plain(this.citySites)
            case 'clean':
                return plain(cleanSites(gameState, me, this.land))
            default:
                return new Map()
        }
    })

    spot: LandSpot | undefined = $derived.by(() => {
        const spot = this.session.chosen('landSpot')
        return spot && this.targets.has(spot.hex) ? spot : undefined
    })

    private pointed: LandSpot | undefined = $state.raw()

    point(hex: HexId | undefined, second?: HexId) {
        if (this.pointed?.hex === hex && this.pointed?.second === second) return
        this.pointed = hex === undefined ? undefined : { hex, ...(second ? { second } : {}) }
    }

    private shownSpot: LandSpot | undefined = $derived.by(() => {
        if (this.spot) return this.spot
        const { pointed } = this
        if (pointed === undefined || !this.targets.has(pointed.hex)) return undefined
        const isPair = pointed.second !== undefined && this.siteOf(pointed) !== undefined
        return isPair ? pointed : this.spotAt(pointed.hex)
    })

    site: ProducerSite | undefined = $derived.by(() => this.siteOf(this.shownSpot))

    partnersOf(hex: HexId): HexId[] {
        const { tool } = this.session
        if (!this.working || tool?.kind !== 'producer') return []
        return this.sitesFor(tool.producer, tool.good).flatMap((site) => {
            if (site.second === undefined) return []
            if (site.hex === hex) return [site.second]
            return site.second === hex ? [site.hex] : []
        })
    }

    private siteOf(spot: LandSpot | undefined): ProducerSite | undefined {
        const { tool } = this.session
        if (!spot || tool?.kind !== 'producer') return undefined
        return this.sitesFor(tool.producer, tool.good).find(({ hex, second }) =>
            spot.second === undefined
                ? hex === spot.hex
                : (hex === spot.hex && second === spot.second) ||
                  (hex === spot.second && second === spot.hex)
        )
    }

    covered: readonly HexId[] = $derived.by(() => {
        const spot = this.shownSpot
        const { tool } = this.session
        if (!spot) return []
        if (this.placingFirst || tool?.kind === 'city') return cityHexes(spot.hex)
        if (tool?.kind === 'clean') return cleaned(this.land, spot.hex)
        return [spot.hex]
    })

    private spotAt(hex: HexId): LandSpot {
        const site = this.producerTargets.get(hex)
        if (site?.second === undefined) return { hex }
        // With a fishery put down, a press on another shore hex moves its second half there.
        const { spot } = this
        if (spot?.second !== undefined && this.siteOf({ hex: spot.hex, second: hex })) {
            return { hex: spot.hex, second: hex }
        }
        return { hex, second: site.hex === hex ? site.second : site.hex }
    }

    cost: Cost = $derived.by(() => {
        const { tool, me } = this.session
        if (!me || !tool) return {}
        if (tool.kind === 'inn') return INN_COST
        if (tool.kind === 'city') return relaxedCost(me.estate, CITY_COST)
        return {}
    })

    payment: Good[] | undefined = $derived.by(() => {
        const { tool, me } = this.session
        if (!me || !tool) return undefined
        if (tool.kind === 'producer') return seedPayment(tool.producer, tool.good, this.freeSeed)
        return this.session.chosen('payment') ?? suggestedPayment(this.cost, me.estate.goods)
    })

    exchange(index: number) {
        const { me, tool } = this.session
        if (!me || !this.payment || tool?.kind === 'producer') return
        this.session.revise(
            'payment',
            exchangeGood(this.cost, me.estate.goods, this.payment, index)
        )
    }

    pickUp(tool: Tool) {
        this.pointed = undefined
        const held = this.session.tool
        this.session.choose('tool', held && sameTool(held, tool) ? undefined : tool)
        this.session.goTo('countryside')
    }

    pressHex(hex: HexId) {
        const { tool } = this.session
        if (tool?.kind === 'harvest') {
            this.pressStock(hex)
            return
        }
        if (this.polluting) {
            this.pressPollution(hex)
            return
        }
        if (this.targets.has(hex)) {
            const shown = this.shownSpot
            const isShown = shown !== undefined && [shown.hex, shown.second].includes(hex)
            if (isShown && this.spot !== undefined) return
            if (isShown && this.goesAtOnce) void this.placeUnderPointer(() => this.commit(shown))
            else this.session.choose('landSpot', this.spotAt(hex))
            return
        }
        if (tool === undefined) this.openProducer(hex)
    }

    // The hexes to press change with what was placed, and a hex that is gone does not tell that the
    // pointer has left it.
    private async placeUnderPointer(place: () => Promise<void>) {
        const { pointed } = this
        await place()
        if (this.pointed === pointed) this.pointed = undefined
    }

    private payable: boolean = $derived.by(() =>
        this.working ? this.session.tool?.kind === 'clean' || !!this.venture?.affordable : true
    )

    // Under a pointer a hex already shows what will stand there, so the press puts it there. A
    // finger's press only shows it. What lies under a counter cannot be unseen, so exploring always
    // waits for a yes.
    private goesAtOnce: boolean = $derived.by(() => this.payable && !this.exploring)

    awaiting: readonly HexId[] | undefined = $derived.by(() => {
        if (this.session.busy) return undefined
        if (this.polluting) {
            const last = this.pollutionChosen.at(-1)
            return last !== undefined && this.pollutionChosen.length === this.pollutionDue
                ? [last]
                : undefined
        }
        if (!this.canCommit) return undefined
        const { site } = this
        return site
            ? [...site.stock, site.hex, ...(site.second ? [site.second] : [])]
            : this.covered
    })

    canPress(hex: HexId): boolean {
        const { tool } = this.session
        if (tool?.kind === 'harvest') return this.orderable.includes(hex)
        return (
            this.targets.has(hex) || (tool === undefined && this.ownProducerAt(hex) !== undefined)
        )
    }

    pollutionDue: number = $derived.by(() =>
        this.polluting ? (this.session.me?.pollution?.amount ?? 0) : 0
    )
    pollutionChosen: readonly HexId[] = $derived.by(() =>
        this.polluting ? (this.session.chosen('hexes') ?? []) : []
    )

    pollutionPointed: HexId | undefined = $derived.by(() => {
        const hex = this.pointed?.hex
        const open =
            hex !== undefined &&
            this.targets.has(hex) &&
            !this.pollutionChosen.includes(hex) &&
            this.pollutionChosen.length < this.pollutionDue
        return this.polluting && open ? hex : undefined
    })

    private pressPollution(hex: HexId) {
        const chosen = this.pollutionChosen
        if (chosen.includes(hex)) {
            this.session.push(
                'hexes',
                chosen.filter((other) => other !== hex)
            )
        } else if (this.targets.has(hex) && this.pollutionDue === 1) {
            this.session.choose('hexes', [hex])
        } else if (this.targets.has(hex) && chosen.length < this.pollutionDue) {
            this.session.push('hexes', [...chosen, hex])
        }
    }

    async pollute() {
        const hexes = this.pollutionChosen
        if (!this.polluting || hexes.length !== this.pollutionDue || this.session.busy) return
        await this.session.submit(
            this.session.createPlayerAction(PlacePollution, { hexes: [...hexes] })
        )
    }

    canOrderHarvest: boolean = $derived.by(() => this.session.canDeclare(ActionType.OrderHarvest))

    private ownProducerAt(hex: HexId): Producer | undefined {
        const { me, gameState } = this.session
        if (!me || !this.canOrderHarvest) return undefined
        return gameState.countryside
            .producersOf(me.playerId)
            .find(
                (producer) =>
                    mayOrderHarvest(producer) &&
                    [producer.hex, producer.second, ...producer.stock].includes(hex)
            )
    }

    private openProducer(hex: HexId) {
        const producer = this.ownProducerAt(hex)
        if (producer) this.session.choose('tool', { kind: 'harvest', producerId: producer.id })
    }

    ordered: Producer | undefined = $derived.by(() => {
        const { tool, gameState } = this.session
        if (tool?.kind !== 'harvest') return undefined
        return gameState.countryside.producers.find(({ id }) => id === tool.producerId)
    })
    orderable: readonly HexId[] = $derived.by(() => (this.ordered ? loose(this.ordered) : []))
    harvestOrder: readonly HexId[] = $derived.by(() =>
        this.ordered ? (this.session.chosen('hexes') ?? this.ordered.order ?? []) : []
    )
    orderChanged: boolean = $derived.by(() => this.session.chosen('hexes') !== undefined)

    toOrder: readonly Producer[] = $derived.by(() => {
        const { me, gameState, tool } = this.session
        if (!me || !this.done || tool !== undefined) return []
        return gameState.countryside.producersOf(me.playerId).filter(mayOrderHarvest)
    })

    harvestPlaces(producer: Producer): { hex: HexId; place: number; wished: boolean }[] {
        const order = producer === this.ordered ? this.harvestOrder : (producer.order ?? [])
        const mine = this.zones.get(producer.playerId) ?? new Set<HexId>()
        const rivals = [...this.zones]
            .filter(([playerId]) => playerId !== producer.playerId)
            .map(([, zone]) => zone)
        const free = loose(producer)
        return harvestSequence({ ...producer, order: [...order] }, { mine, rivals })
            .filter((hex) => free.includes(hex))
            .map((hex, index) => ({ hex, place: index + 1, wished: order.includes(hex) }))
    }

    private pressStock(hex: HexId) {
        if (!this.orderable.includes(hex)) {
            this.session.choose('tool', undefined)
            return
        }
        const order = this.harvestOrder
        this.session.push(
            'hexes',
            order.includes(hex) ? order.filter((other) => other !== hex) : [...order, hex]
        )
    }

    async keepOrder() {
        if (!this.ordered || !this.canOrderHarvest) return
        if (!this.orderChanged) {
            this.session.choose('tool', undefined)
            return
        }
        await this.session.submit(
            this.session.createPlayerAction(OrderHarvest, {
                producerId: this.ordered.id,
                order: [...this.harvestOrder]
            })
        )
    }

    canCommit: boolean = $derived.by(() => this.spot !== undefined && this.payable)

    async accept() {
        await (this.polluting ? this.pollute() : this.commit())
    }

    async commit(spot: LandSpot | undefined = this.spot) {
        const { payment, session } = this
        if (!spot || !this.payable || session.busy) return
        const { tool } = session
        if (this.placingFirst) {
            await session.submit(session.createPlayerAction(PlaceFirstCity, { center: spot.hex }))
            return
        }
        if (this.exploring) {
            await session.submit(session.createPlayerAction(Explore, { hex: spot.hex }))
            return
        }
        if (!this.working || !tool) return
        if (tool.kind === 'clean') {
            await session.submit(session.createPlayerAction(CleanLand, { center: spot.hex }))
            return
        }
        if (!payment) return
        const site = this.siteOf(spot)
        if (tool.kind === 'producer' && site) {
            const { hex, second } = site
            await session.submit(
                session.createPlayerAction(BuildProducer, {
                    kind: tool.producer,
                    good: tool.good,
                    hex,
                    ...(second === undefined ? {} : { second })
                })
            )
        } else if (tool.kind === 'inn') {
            await session.submit(
                session.createPlayerAction(BuildInn, { hex: spot.hex, payment: [...payment] })
            )
        } else if (tool.kind === 'city') {
            await session.submit(
                session.createPlayerAction(BuildCity, { center: spot.hex, payment: [...payment] })
            )
        }
    }

    async endTurn() {
        if (!this.working) return
        await this.session.submit(this.session.createPlayerAction(EndFieldTurn, {}))
    }

    async skipExploring() {
        if (!this.exploring) return
        await this.session.submit(this.session.createPlayerAction(SkipExploring, {}))
    }
}
