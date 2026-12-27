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
    type PlaceId,
    type Source,
    type TileId,
    type Transporter,
    type Work
} from '@tabletop/roads-and-boats'
import { Kept } from './kept.svelte.js'
import { isPayerOpen, payersFor, paymentFrom } from './payers.js'
import { lessGoods } from './worth.js'
import type { RoadsAndBoatsGameSession, Submission } from './session.svelte.js'

export type WorkOf<Kind extends WorkKind> = Extract<Work, { kind: Kind }>

export function isWork<Kind extends WorkKind>(work: Work, kind: Kind): work is WorkOf<Kind> {
    return work.kind === kind
}

export type Repair = WorkOf<WorkKind.Shaft | WorkKind.Strengthening | WorkKind.Bombing>

export type LineWork = WorkOf<
    WorkKind.Road | WorkKind.PowerLine | WorkKind.Bridge | WorkKind.Wall | WorkKind.Demolition
>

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

const LINE_KINDS: Record<LineWork['kind'], LineKind> = {
    [WorkKind.Road]: LineKind.Ways,
    [WorkKind.Bridge]: LineKind.Ways,
    [WorkKind.PowerLine]: LineKind.PowerLines,
    [WorkKind.Wall]: LineKind.Walls,
    [WorkKind.Demolition]: LineKind.Demolition
}

type Settlement = Pick<Work, 'place' | 'payment'>

export class ConstructionDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    private me: string | undefined = $derived.by(() => this.session.me?.playerId)
    open: boolean = $derived.by(() => this.session.working === Phase.Building)

    private everyWork: Work[] = $derived.by(() => {
        if (!this.open) return []
        const { gameState, land, cargo } = this.session
        return cargo.fleet.flatMap((transporter) => worksFrom(gameState, transporter, land))
    })
    works: Work[] = $derived.by(() => {
        const works = new Map<string, Work>()
        for (const work of this.everyWork) {
            const key = this.keyOf(work)
            const known = works.get(key)
            if (!known || known.cost[0].count > work.cost[0].count) works.set(key, work)
        }
        return [...works.values()]
    })

    private keyOf(work: Work): string {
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

    // A bridge or a wall can often be built from either bank of its tile.
    private banksFor(work: Work): PlaceId[] {
        const key = this.keyOf(work)
        const alike = this.everyWork.filter(
            (other) => this.keyOf(other) === key && other.cost[0].count === work.cost[0].count
        )
        return [...new Set(alike.map(({ place }) => place))]
    }

    private byTile: ReadonlyMap<TileId, readonly Work[]> = $derived.by(() => {
        const byTile = new Map<TileId, Work[]>()
        for (const work of this.works) {
            const tile = tileOf(work.place)
            byTile.set(tile, [...(byTile.get(tile) ?? []), work])
        }
        return byTile
    })
    tiles: TileId[] = $derived.by(() => [...this.byTile.keys()])
    onlyTile: TileId | undefined = $derived.by(() =>
        this.tiles.length === 1 ? this.tiles[0] : undefined
    )

    buildersOn(tile: TileId): Transporter[] {
        const { me } = this
        const { gameState, land } = this.session
        if (me === undefined) return []
        const builders = land.banks(tile).flatMap((bank) => buildersAt(gameState, me, bank, land))
        return [...new Set(builders)]
    }

    here: readonly Work[] = $derived.by(() =>
        this.session.focus === undefined ? [] : (this.byTile.get(this.session.focus) ?? [])
    )
    ahead: string[] = $derived.by(() =>
        this.here.length > 0 && this.session.focus !== undefined
            ? this.session.aheadOn([this.session.focus])
            : []
    )

    private linesHere: LineWork[] = $derived.by(() =>
        this.here.filter((work): work is LineWork => work.kind in LINE_KINDS)
    )
    private linesOf(wanted: LineKind): LineWork[] {
        return this.linesHere.filter(({ kind }) => LINE_KINDS[kind] === wanted)
    }

    private readonly wantedLine = new Kept<LineKind>(() => this.session.decision)
    lineKinds: LineKind[] = $derived.by(() =>
        Object.values(LineKind).filter((kind) => this.linesOf(kind).length > 0)
    )
    lineKind: LineKind | undefined = $derived.by(
        () => this.lineKinds.find((kind) => kind === this.wantedLine.value) ?? this.lineKinds.at(0)
    )
    lines: LineWork[] = $derived.by(() =>
        this.project || this.ahead.length > 0 || !this.lineKind ? [] : this.linesOf(this.lineKind)
    )

    priceOf(kind: LineKind): GoodAmount | undefined {
        const prices = this.linesOf(kind).map(({ cost }) => cost[0])
        return prices.toSorted((a, b) => a.count - b.count).at(0)
    }

    showLines(kind: LineKind) {
        this.wantedLine.keep(kind)
        this.session.choose('mode', undefined)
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

    private sitesFor(building: BuildingType): PlaceId[] {
        const { me } = this
        const { gameState, land, focus } = this.session
        if (me === undefined || focus === undefined) return []
        return land
            .banks(focus)
            .filter((place) => buildingProblem(gameState, me, building, place, land) === undefined)
    }

    // Allowed here, but there are not enough goods for it.
    wished: BuildingType[] = $derived.by(() => {
        if (!this.open) return []
        const planned = this.plans.map(({ building }) => building)
        return BUILDING_TYPES.filter(
            (building) => !planned.includes(building) && this.sitesFor(building).length > 0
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
        const lacks = this.sitesFor(building).map((place) =>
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
        const digging =
            this.site?.building === BuildingType.Mine && this.hasKinds(this.site.building)
        return this.shaft !== undefined || digging ? this.known : []
    })

    private openSchools: SchoolSite[] = $derived.by(() => {
        const { gameState, land, focus } = this.session
        return focus === undefined ? [] : openSchoolSites(gameState, land, focus)
    })
    schools: SchoolSite[] = $derived.by(() =>
        this.site?.building === BuildingType.BusinessSchool && this.hasKinds(this.site.building)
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
            return this.carryOut(shaft, ({ payment }) =>
                session.createPlayerAction(DigShaft, { buildingId, mixture, payment })
            )
        }
        if (this.site) await this.raise(this.site, { mixture })
    }

    private async raise(
        work: WorkOf<WorkKind.Building>,
        extra: { mixture?: Mixture; school?: SchoolSite } = {}
    ) {
        const { building } = work
        await this.carryOut(work, ({ place, payment }) =>
            this.session.createPlayerAction(Build, { building, place, payment, ...extra })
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
        const action = work.kind === WorkKind.Strengthening ? Strengthen : BombBuilding
        await this.carryOut(work, ({ payment }) =>
            session.createPlayerAction(action, { buildingId, payment })
        )
    }

    private sourcesFor(place: PlaceId): Source[] {
        const { gameState, land } = this.session
        if (this.me === undefined) return []
        return sourcesAt(gameState, this.me, place, land, buildersAt)
    }

    payers: HolderId[] = $derived.by(() => {
        const payers = this.here.flatMap((work) => {
            const reached = this.banksFor(work).flatMap((bank) => this.sourcesFor(bank))
            const sources = [...new Map(reached.map((source) => [source.from, source])).values()]
            const wanted = asIngredients(work.cost)
            return isPayerOpen(sources, wanted) ? payersFor(sources, wanted) : []
        })
        return [...new Set(payers)]
    })
    private readonly kept = new Kept<HolderId>(() => this.session.decision)
    payer: HolderId | undefined = $derived.by(() => {
        const wanted = this.session.chosen('payer') ?? this.kept.value
        return this.payers.find((payer) => payer === wanted) ?? this.payers.at(0)
    })

    payFrom(payer: HolderId) {
        this.session.revise('payer', payer)
    }

    private settlementOf(work: Work): Settlement {
        const { payer } = this
        if (payer === undefined) return work
        const settlements = this.banksFor(work).flatMap((place) => {
            const sources = this.sourcesFor(place)
            const payment = paymentFrom(sources, asIngredients(work.cost), { payer })
            return payment ? [{ place, payment }] : []
        })
        const wanted = settlements.find(({ payment }) => payment.some(({ from }) => from === payer))
        return wanted ?? settlements.at(0) ?? work
    }

    contested(work: Work): TileId | undefined {
        const { session, me } = this
        if (me === undefined) return undefined
        const settled = { ...work, ...this.settlementOf(work) }
        return groundOfWork(session.gameState, me, settled, session.land).find(
            (tile) => session.aheadOn([tile]).length > 0
        )
    }

    async layLine(work: LineWork) {
        await this.carryOut(work, (settlement) => this.lineAction(work, settlement))
    }

    private lineAction(work: LineWork, { place: from, payment }: Settlement): Submission {
        const { session } = this
        switch (work.kind) {
            case WorkKind.Road:
                return session.createPlayerAction(BuildRoad, { lane: work.lane.id, from, payment })
            case WorkKind.PowerLine:
                return session.createPlayerAction(BuildPowerLine, {
                    lane: work.lane.id,
                    from,
                    payment
                })
            case WorkKind.Bridge:
                return session.createPlayerAction(BuildBridge, {
                    bridge: work.site.id,
                    from,
                    payment
                })
            case WorkKind.Wall:
                return session.createPlayerAction(BuildWall, { edge: work.edge, from, payment })
            case WorkKind.Demolition:
                return session.createPlayerAction(BreakWall, { edge: work.edge, from, payment })
        }
    }

    private async carryOut(work: Work, actionFor: (settlement: Settlement) => Submission) {
        const { session, payer } = this
        if (this.ahead.length > 0) return
        const tile = this.contested(work)
        if (tile !== undefined) {
            session.choose('held', { uncontested: [tile], quiet: [] })
            return
        }
        if (payer !== undefined) this.kept.keep(payer)
        await session.submit(actionFor(this.settlementOf(work)))
    }
}
