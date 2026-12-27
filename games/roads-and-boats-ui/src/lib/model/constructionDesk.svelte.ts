import {
    BUILDINGS,
    BUILDING_TYPES,
    BombBuilding,
    BreakWall,
    Build,
    BuildBridge,
    BuildPowerLine,
    BuildRoad,
    BuildWall,
    BuildingType,
    DigShaft,
    Phase,
    SchoolSite,
    Strengthen,
    WorkKind,
    asIngredients,
    buildersAt,
    buildingProblem,
    canBuyBrick,
    groundOfWork,
    knownMixtures,
    openSchoolSites,
    sourcesAt,
    tileOf,
    totalIn,
    worksFrom,
    type GoodAmount,
    type Goods,
    type HolderId,
    type Mixture,
    type Payment,
    type PlaceId,
    type Source,
    type TileId,
    type Work
} from '@tabletop/roads-and-boats'
import { isPayerOpen, payersFor, paymentFrom } from './payers.js'
import { lessGoods } from './worth.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export type WorkOf<Kind extends WorkKind> = Extract<Work, { kind: Kind }>

export function isWork<Kind extends WorkKind>(work: Work, kind: Kind): work is WorkOf<Kind> {
    return work.kind === kind
}

// Work on a building that stands.
export type Repair = WorkOf<WorkKind.Shaft | WorkKind.Strengthening | WorkKind.Bombing>

export enum LineKind {
    Ways = 'ways',
    PowerLines = 'powerLines',
    Walls = 'walls',
    Demolition = 'demolition'
}

export type Plan = {
    readonly building: BuildingType
    readonly works: readonly WorkOf<WorkKind.Building>[]
}

function keyOf(work: Work): string {
    switch (work.kind) {
        case WorkKind.Building:
            return `${work.kind} ${work.building} ${work.place}`
        case WorkKind.Road:
        case WorkKind.PowerLine:
            return `${work.kind} ${work.lane.id} ${tileOf(work.place)}`
        case WorkKind.Bridge:
            return `${work.kind} ${work.site.id} ${tileOf(work.place)}`
        case WorkKind.Wall:
        case WorkKind.Demolition:
            return `${work.kind} ${work.edge} ${tileOf(work.place)}`
        default:
            return `${work.kind} ${work.buildingId}`
    }
}

function lineOf(work: Work): LineKind | undefined {
    switch (work.kind) {
        case WorkKind.Road:
        case WorkKind.Bridge:
            return LineKind.Ways
        case WorkKind.PowerLine:
            return LineKind.PowerLines
        case WorkKind.Wall:
            return LineKind.Walls
        case WorkKind.Demolition:
            return LineKind.Demolition
        default:
            return undefined
    }
}

export class ConstructionDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    private me: string | undefined = $derived.by(() => this.session.me?.playerId)
    open: boolean = $derived.by(() => this.session.working === Phase.Building)

    works: Work[] = $derived.by(() => {
        if (!this.open) return []
        const { gameState, land, cargo } = this.session
        const works = new Map<string, Work>()
        for (const transporter of cargo.fleet) {
            for (const work of worksFrom(gameState, transporter, land)) {
                const key = keyOf(work)
                const known = works.get(key)
                if (!known || known.cost[0].count > work.cost[0].count) works.set(key, work)
            }
        }
        return [...works.values()]
    })

    private byTile: ReadonlyMap<TileId, readonly Work[]> = $derived.by(() => {
        const byTile = new Map<TileId, Work[]>()
        for (const work of this.works) {
            const tile = tileOf(work.place)
            byTile.set(tile, [...(byTile.get(tile) ?? []), work])
        }
        return byTile
    })
    tiles: TileId[] = $derived.by(() => [...this.byTile.keys()])
    firstTile: TileId | undefined = $derived.by(() =>
        this.tiles.length === 1 ? this.tiles[0] : undefined
    )

    here: readonly Work[] = $derived.by(() =>
        this.session.focus === undefined ? [] : (this.byTile.get(this.session.focus) ?? [])
    )
    ahead: string[] = $derived.by(() =>
        this.here.length > 0 && this.session.focus !== undefined
            ? this.session.aheadOn([this.session.focus])
            : []
    )

    private wantedLine: { decision: string; kind: LineKind } | undefined = $state.raw()
    lineKinds: LineKind[] = $derived.by(() =>
        Object.values(LineKind).filter((kind) => this.here.some((work) => lineOf(work) === kind))
    )
    lineKind: LineKind | undefined = $derived.by(() => {
        const { wantedLine, lineKinds, session } = this
        const wanted = wantedLine?.decision === session.decision ? wantedLine.kind : undefined
        return lineKinds.find((kind) => kind === wanted) ?? lineKinds.at(0)
    })
    lines: Work[] = $derived.by(() =>
        this.project || this.ahead.length > 0
            ? []
            : this.here.filter((work) => lineOf(work) === this.lineKind)
    )

    priceOf(kind: LineKind): GoodAmount | undefined {
        const prices = this.here.filter((work) => lineOf(work) === kind).map(({ cost }) => cost[0])
        return prices.toSorted((a, b) => a.count - b.count).at(0)
    }

    showLines(kind: LineKind) {
        this.wantedLine = { decision: this.session.decision, kind }
    }

    plans: Plan[] = $derived.by(() =>
        BUILDING_TYPES.flatMap((building) => {
            const works = this.here.filter(
                (work): work is WorkOf<WorkKind.Building> =>
                    isWork(work, WorkKind.Building) && work.building === building
            )
            return works.length > 0 ? [{ building, works }] : []
        })
    )

    // Allowed here, but there are not enough goods for it.
    wished: BuildingType[] = $derived.by(() => {
        const { gameState, land, focus } = this.session
        const { me } = this
        if (!this.open || me === undefined || focus === undefined) return []
        if (this.session.cargo.crew.length === 0) return []
        const planned = this.plans.map(({ building }) => building)
        return BUILDING_TYPES.filter(
            (building) =>
                !planned.includes(building) &&
                land
                    .banks(focus)
                    .some(
                        (place) =>
                            buildingProblem(gameState, me, building, place, land) === undefined
                    )
        )
    })

    project: BuildingType | undefined = $derived.by(() => {
        const mode = this.session.chosen('mode')
        if (mode?.kind !== 'project') return undefined
        return this.plans.find(({ building }) => building === mode.building)?.building
    })
    wish: BuildingType | undefined = $derived.by(() => {
        const mode = this.session.chosen('mode')
        if (mode?.kind !== 'wish') return undefined
        return this.wished.find((building) => building === mode.building)
    })

    wishFor(building: BuildingType) {
        this.session.choose('mode', this.wish === building ? undefined : { kind: 'wish', building })
    }

    missingFor(building: BuildingType): Goods {
        const { gameState, land, focus } = this.session
        if (this.me === undefined || focus === undefined) return []
        const { me } = this
        const lacks = land
            .banks(focus)
            .filter((place) => buildingProblem(gameState, me, building, place, land) === undefined)
            .map((place) =>
                lessGoods(
                    BUILDINGS[building].cost,
                    this.sourcesFor(place).flatMap(({ goods }) => goods)
                )
            )
        return lacks.toSorted((a, b) => totalIn(a) - totalIn(b)).at(0) ?? []
    }

    private plan: Plan | undefined = $derived.by(() =>
        this.plans.find(({ building }) => building === this.project)
    )
    private site: WorkOf<WorkKind.Building> | undefined = $derived.by(() => {
        const works = this.plan?.works ?? []
        return works.length === 1
            ? works[0]
            : works.find(({ place }) => place === this.session.chosen('site'))
    })

    banks: PlaceId[] = $derived.by(() =>
        this.site ? [] : (this.plan?.works.map(({ place }) => place) ?? [])
    )

    shaft: Repair | undefined = $derived.by(() => {
        const mode = this.session.chosen('mode')
        if (mode?.kind !== 'shaft') return undefined
        return this.repairs.find(
            ({ kind, buildingId }) => kind === WorkKind.Shaft && buildingId === mode.buildingId
        )
    })
    private known: Mixture[] = $derived.by(() =>
        this.me === undefined ? [] : knownMixtures(this.session.gameState, this.me)
    )
    mixtures: Mixture[] = $derived.by(() => {
        const digging = this.site?.building === BuildingType.Mine && this.known.length > 1
        return this.shaft !== undefined || digging ? this.known : []
    })

    private openSchools: SchoolSite[] = $derived.by(() => {
        const { gameState, land, focus } = this.session
        return focus === undefined ? [] : openSchoolSites(gameState, land, focus)
    })
    schools: SchoolSite[] = $derived.by(() =>
        this.site?.building === BuildingType.BusinessSchool && this.openSchools.length > 1
            ? this.openSchools
            : []
    )

    private hasKinds(building: BuildingType): boolean {
        if (building === BuildingType.Mine) return this.known.length > 1
        return building === BuildingType.BusinessSchool && this.openSchools.length > 1
    }

    async choosePlan({ building, works }: Plan) {
        const { session } = this
        if (this.ahead.length > 0) return
        if (works.length === 1 && !this.hasKinds(building)) return this.raise(works[0])
        session.choose(
            'mode',
            this.project === building ? undefined : { kind: 'project', building }
        )
    }

    async buildOn(place: PlaceId) {
        const work = this.plan?.works.find((candidate) => candidate.place === place)
        if (!work) return
        if (this.hasKinds(work.building)) return this.session.choose('site', place)
        await this.raise(work)
    }

    async buildSchool(school: SchoolSite) {
        if (this.site) await this.raise(this.site, { school })
    }

    async chooseMixture(mixture: Mixture) {
        const { session, shaft } = this
        if (shaft !== undefined) {
            const { buildingId } = shaft
            const payment = this.paymentFor(shaft)
            return this.submit(
                session.createPlayerAction(DigShaft, { buildingId, mixture, payment })
            )
        }
        if (this.site) await this.raise(this.site, { mixture })
    }

    private async raise(
        work: WorkOf<WorkKind.Building>,
        extra: { mixture?: Mixture; school?: SchoolSite } = {}
    ) {
        await this.submit(
            this.session.createPlayerAction(Build, {
                building: work.building,
                place: work.place,
                payment: this.paymentFor(work),
                ...extra
            })
        )
    }

    repairs: Repair[] = $derived.by(() =>
        this.here.filter(
            (work): work is Repair =>
                work.kind === WorkKind.Shaft ||
                work.kind === WorkKind.Strengthening ||
                work.kind === WorkKind.Bombing
        )
    )

    async repair(work: Repair) {
        const { session } = this
        const { buildingId } = work
        if (work.kind === WorkKind.Shaft) {
            session.choose(
                'mode',
                this.shaft?.buildingId === buildingId ? undefined : { kind: 'shaft', buildingId }
            )
            return
        }
        const payment = this.paymentFor(work)
        await this.submit(
            session.createPlayerAction(
                work.kind === WorkKind.Strengthening ? Strengthen : BombBuilding,
                { buildingId, payment }
            )
        )
    }

    private sourcesFor(place: PlaceId): Source[] {
        const { gameState, land } = this.session
        if (this.me === undefined) return []
        return sourcesAt(gameState, this.me, place, land, buildersAt)
    }

    payers: HolderId[] = $derived.by(() => {
        const cost = this.here.flatMap((work) => work.cost)
        const wanted = asIngredients(
            cost.filter(
                ({ good }, index) => cost.findIndex((other) => other.good === good) === index
            )
        ).map((ingredient) => ({ ...ingredient, count: 1 }))
        const places = [...new Set(this.here.map(({ place }) => place))]
        const payers = places
            .map((place) => this.sourcesFor(place))
            .filter((sources) => isPayerOpen(sources, wanted))
            .flatMap((sources) => payersFor(sources, wanted))
        return [...new Set(payers)]
    })
    // Goes on paying after an Action of its own, which clears what the player chose.
    private kept: { decision: string; payer: HolderId } | undefined = $state.raw()
    payer: HolderId | undefined = $derived.by(() => {
        const { session, kept } = this
        const wanted =
            session.chosen('payer') ??
            (kept?.decision === session.decision ? kept.payer : undefined)
        return this.payers.find((payer) => payer === wanted) ?? this.payers.at(0)
    })

    payFrom(payer: HolderId) {
        this.session.revise('payer', payer)
    }

    private paymentFor({ place, cost, payment }: Work): Payment {
        const { payer } = this
        if (payer === undefined) return payment
        return paymentFrom(this.sourcesFor(place), asIngredients(cost), { payer }) ?? payment
    }

    contested(work: Work): TileId | undefined {
        const { session, me } = this
        if (me === undefined) return undefined
        return groundOfWork(session.gameState, me, work, session.land).find(
            (tile) => session.aheadOn([tile]).length > 0
        )
    }

    async layLine(work: Work) {
        const { session } = this
        const tile = this.contested(work)
        if (tile !== undefined) {
            session.choose('held', { uncontested: [tile], quiet: [] })
            return
        }
        const payment = this.paymentFor(work)
        const from = work.place
        switch (work.kind) {
            case WorkKind.Road:
                return this.submit(
                    session.createPlayerAction(BuildRoad, { lane: work.lane.id, from, payment })
                )
            case WorkKind.PowerLine:
                return this.submit(
                    session.createPlayerAction(BuildPowerLine, {
                        lane: work.lane.id,
                        from,
                        payment
                    })
                )
            case WorkKind.Bridge:
                return this.submit(
                    session.createPlayerAction(BuildBridge, {
                        bridge: work.site.id,
                        from,
                        payment
                    })
                )
            case WorkKind.Wall:
                return this.submit(
                    session.createPlayerAction(BuildWall, { edge: work.edge, from, payment })
                )
            case WorkKind.Demolition:
                return this.submit(
                    session.createPlayerAction(BreakWall, { edge: work.edge, from, payment })
                )
        }
    }

    private async submit(action: Parameters<RoadsAndBoatsGameSession['submit']>[0]) {
        const { session, payer } = this
        if (this.ahead.length > 0) return
        if (payer !== undefined) this.kept = { decision: session.decision, payer }
        await session.submit(action)
    }

    mayLayBricks: boolean = $derived.by(() => {
        const { me, gameState, land } = this.session
        return this.open && me !== undefined && canBuyBrick(gameState, me, land)
    })
}
