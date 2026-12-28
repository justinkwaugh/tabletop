import {
    ActionType,
    BreedDonkeys,
    LeaveManager,
    MakeTransporter,
    Phase,
    Produce,
    Research,
    UpgradeFactory,
    UseManager,
    asIngredients,
    batchesLeft,
    crewAt,
    fleetRecipe,
    isPlaceHolder,
    leavingSites,
    loadProblem,
    mustUnload,
    openSubjects,
    produceProblem,
    productionChoices,
    researchCost,
    roomFor,
    runsUnattended,
    samePosition,
    sourcesAt,
    tileOf,
    type Building,
    type BuildingType,
    type FleetOffer,
    type Good,
    type GoodsRecipe,
    type HolderId,
    type Offer,
    type PlaceId,
    type Position,
    type ProductionChoices,
    type Source,
    type Subject,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import { Kept } from './kept.svelte.js'
import { waysToPay, type Way } from './payers.js'
import type { RoadsAndBoatsGameSession, Submission } from './session.svelte.js'

export type Job = { readonly key: string; readonly tile: TileId } & (
    | { readonly kind: 'goods'; readonly building: Building; readonly offers: readonly Offer[] }
    | { readonly kind: 'fleet'; readonly building: Building; readonly offer: FleetOffer }
    | { readonly kind: 'research'; readonly place: PlaceId }
    | { readonly kind: 'upgrade'; readonly building: Building; readonly to: BuildingType }
    | { readonly kind: 'breeding'; readonly toRetire?: readonly Transporter[] }
    | { readonly kind: 'manager' }
)

export type JobOf<Kind extends Job['kind']> = Extract<Job, { kind: Kind }>

export function isJob<Kind extends Job['kind']>(
    job: Job | undefined,
    kind: Kind
): job is JobOf<Kind> {
    return job?.kind === kind
}

// What makes room at the limit when the new transporter itself is given up.
export const NEW_ONE = 'new'

// A place in the row of work: something to do, or a building that has done its work.
export type Station = {
    readonly key: string
    readonly tile: TileId
    readonly job?: Job
    readonly building?: Building
}

const NOTHING: ProductionChoices = {
    goods: [],
    fleet: [],
    research: [],
    upgrades: [],
    breeding: [],
    managers: []
}

export class ProductionDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    private me: string | undefined = $derived.by(() => this.session.me?.playerId)
    open: boolean = $derived.by(() => this.session.working === Phase.Production)

    private choices: ProductionChoices = $derived.by(() =>
        this.open && this.me !== undefined
            ? productionChoices(this.session.gameState, this.me, this.session.land)
            : NOTHING
    )

    jobs: Job[] = $derived.by(() => {
        const { session } = this
        const { toAnnounce } = session.order
        const isOnlyAsked = !session.canAct(ActionType.Produce)
        return this.everyJob.filter(({ kind, tile }) =>
            kind === 'manager'
                ? !isOnlyAsked || toAnnounce.includes(tile)
                : !isOnlyAsked && !toAnnounce.includes(tile)
        )
    })
    private everyJob: Job[] = $derived.by(() => {
        const { goods, fleet, research, upgrades, breeding, managers } = this.choices
        const byBuilding = new Map<Building, Offer[]>()
        for (const offer of goods) {
            byBuilding.set(offer.building, [...(byBuilding.get(offer.building) ?? []), offer])
        }
        return [
            ...managers.map((tile): Job => ({ kind: 'manager', key: `manager ${tile}`, tile })),
            ...upgrades.map(({ building, to }): Job => ({
                kind: 'upgrade',
                key: `upgrade ${building.id} ${to}`,
                tile: tileOf(building.place),
                building,
                to
            })),
            ...[...byBuilding].map(([building, offers]): Job => ({
                kind: 'goods',
                key: `goods ${building.id}`,
                tile: tileOf(building.place),
                building,
                offers
            })),
            ...fleet.map((offer): Job => ({
                kind: 'fleet',
                key: `fleet ${offer.building.id}`,
                tile: tileOf(offer.building.place),
                building: offer.building,
                offer
            })),
            ...research.map(({ place }): Job => ({
                kind: 'research',
                key: `research ${place}`,
                tile: tileOf(place),
                place
            })),
            ...breeding.map(({ tile, toRetire }): Job => ({
                kind: 'breeding',
                key: `breeding ${tile}`,
                tile,
                ...(toRetire ? { toRetire } : {})
            }))
        ]
    })

    private readonly last = new Kept<Pick<Job, 'key' | 'tile'>>(() => this.session.decision)
    private wanted: string | undefined = $derived.by(
        () => this.session.chosen('job') ?? this.last.value?.key
    )

    toDo: Job[] = $derived.by(() => this.jobs.filter((job) => !this.isWasteful(job)))

    // All it could do is make a transporter that has to be given up at once.
    private isWasteful(job: Job): boolean {
        return isJob(job, 'fleet') && job.offer.toRetire?.length === 0
    }

    tile: TileId | undefined = $derived.by(
        () =>
            (this.jobs.find(({ key }) => key === this.wanted) ?? this.toDo.at(0) ?? this.last.value)
                ?.tile
    )

    private finished: Building[] = $derived.by(() => {
        const { me } = this
        const { working, gameState, land } = this.session
        if (working !== Phase.Production || me === undefined) return []
        return gameState.buildings.filter(
            ({ id, place, batchesMade }) =>
                batchesMade > 0 &&
                !this.jobs.some((job) => 'building' in job && job.building.id === id) &&
                crewAt(gameState, me, place, land).length > 0
        )
    })
    // Every building there has made all it can in a turn, whatever goods are left.
    isSpent(tile: TileId): boolean {
        const { gameState } = this.session
        const buildings = gameState.buildingsOn(tile)
        return (
            buildings.length > 0 &&
            buildings.every(
                (building) =>
                    this.finished.includes(building) && batchesLeft(gameState, building) < 1
            )
        )
    }

    // In the order the buildings stand in, so that nothing moves in the row while the player works.
    stations: Station[] = $derived.by(() => {
        const { buildings } = this.session.gameState
        const rank = ({ building }: Station) =>
            building ? buildings.indexOf(building) : buildings.length
        const open = this.jobs.map((job): Station => ({
            key: job.key,
            tile: job.tile,
            job,
            ...('building' in job ? { building: job.building } : {})
        }))
        const done = this.finished.map((building): Station => ({
            key: `done ${building.id}`,
            tile: tileOf(building.place),
            building
        }))
        return [...open, ...done].toSorted((a, b) => rank(a) - rank(b))
    })

    here: Job[] = $derived.by(() => this.jobs.filter(({ tile }) => tile === this.session.focus))
    job: Job | undefined = $derived.by(
        () => this.here.find(({ key }) => key === this.wanted) ?? this.here.at(0)
    )

    take(job: Job) {
        const { session, jobs } = this
        if (session.busy) return
        const isAlone = jobs.filter(({ tile }) => tile === job.tile).length === 1
        this.last.forget()
        session.lookAt(job.tile)
        session.choose('job', isAlone ? undefined : job.key)
    }

    goTo({ job, tile }: Station) {
        if (job) this.take(job)
        else this.session.lookAt(tile)
    }

    ahead: string[] = $derived.by(() => {
        const { job, session, toRetire, replaceable } = this
        if (!job || isJob(job, 'manager')) return []
        const here = session.aheadOn([job.tile])
        return here.length > 0 || toRetire?.length !== 0 || !replaceable
            ? here
            : session.aheadOn(replaceable.map(({ place }) => tileOf(place)))
    })

    private place: PlaceId | undefined = $derived.by(() => {
        const { job } = this
        if (isJob(job, 'goods') || isJob(job, 'fleet')) return job.building.place
        return isJob(job, 'research') ? job.place : undefined
    })

    private sources: Source[] = $derived.by(() =>
        this.place === undefined || this.me === undefined
            ? []
            : sourcesAt(this.session.gameState, this.me, this.place, this.session.land)
    )

    offers: readonly Offer[] = $derived.by(() => (isJob(this.job, 'goods') ? this.job.offers : []))
    offer: Offer | undefined = $derived.by(
        () =>
            this.offers.find(
                ({ recipe }) => recipe.output.good === this.session.chosen('recipe')
            ) ?? this.offers.at(0)
    )

    chooseRecipe(good: Good) {
        this.session.choose('recipe', good)
    }

    recipe: GoodsRecipe | undefined = $derived.by(() => this.offer?.recipe)
    private ingredients = $derived.by(() => {
        const { job } = this
        if (isJob(job, 'fleet')) return fleetRecipe(job.building)?.inputs ?? []
        if (isJob(job, 'research') && this.me !== undefined) {
            return asIngredients(researchCost(this.session.gameState, this.me))
        }
        return this.recipe?.inputs ?? []
    })
    ways: Way[] = $derived.by(() => waysToPay(this.sources, this.ingredients))
    way: Way | undefined = $derived.by(
        () => this.ways.find(({ key }) => key === this.session.chosen('way')) ?? this.ways.at(0)
    )

    payBy({ key }: Way) {
        this.session.revise('way', key)
    }

    private orderFor({ payment }: Way) {
        const { job, me, offer } = this
        if (!isJob(job, 'goods') || !offer || me === undefined) return undefined
        const { good } = offer.recipe.output
        return { playerId: me, buildingId: job.building.id, good, payment }
    }

    private outletsFor(way: Way): HolderId[] {
        const order = this.orderFor(way)
        if (!order || this.place === undefined) return []
        const { gameState, land } = this.session
        const loaders = crewAt(gameState, order.playerId, this.place, land).map(({ id }) => id)
        return [this.place, ...loaders].filter(
            (to) => produceProblem(gameState, { ...order, to }, land) === undefined
        )
    }

    outlets: HolderId[] = $derived.by(() => [
        ...new Set(this.ways.flatMap((way) => this.outletsFor(way)))
    ])

    // Stays chosen for the next batches of the same factory.
    private readonly lastOutlet = new Kept<{ job: string; to: HolderId }>(
        () => this.session.decision
    )
    private chosenOutlet: HolderId | undefined = $derived.by(() => {
        const last = this.lastOutlet.value
        const chosen =
            this.session.chosen('to') ?? (last?.job === this.job?.key ? last?.to : undefined)
        return this.outlets.find((outlet) => outlet === chosen)
    })

    // One place for every way to pay, since it is shown once for all of them. Without a choice the
    // goods are loaded, where the most of these ways leave room for them.
    outlet: HolderId | undefined = $derived.by(() => {
        const { chosenOutlet, outlets } = this
        if (chosenOutlet !== undefined) return chosenOutlet
        const loaders = outlets.filter((outlet) => !isPlaceHolder(outlet))
        const [roomiest] = loaders.toSorted((a, b) => this.waysOnto(b) - this.waysOnto(a))
        return roomiest ?? outlets.at(0)
    })

    private waysOnto(loader: HolderId): number {
        const { recipe, session, ways } = this
        if (!recipe) return 0
        const transporter = session.gameState.transporter(loader)
        return ways.filter(({ payment }) => {
            const paid = payment.find(({ from }) => from === loader)?.goods
            return loadProblem(session.gameState, transporter, [recipe.output], paid) === undefined
        }).length
    }

    spills: boolean = $derived.by(() => {
        const { outlet, outlets, ways } = this
        if (outlet === undefined || isPlaceHolder(outlet)) return false
        return outlets.some(isPlaceHolder) && this.waysOnto(outlet) < ways.length
    })

    // The ground takes what has no room where the rest goes.
    outletOf(way: Way): HolderId | undefined {
        const open = this.outletsFor(way)
        return open.find((outlet) => outlet === this.outlet) ?? open.find(isPlaceHolder)
    }

    putInto(outlet: HolderId) {
        this.session.revise('to', outlet)
    }

    private making: { readonly way: string; presses: number } | undefined

    // A second press while the first is still being shown counts, but never for another factory.
    async produce(way: Way) {
        const { job, making } = this
        if (making) {
            if (making.way === way.key) making.presses += 1
            return
        }
        if (!isJob(job, 'goods')) return
        const now = (this.making = { way: way.key, presses: 1 })
        try {
            for (; now.presses > 0; now.presses -= 1) {
                const next = this.ways.find(({ key }) => key === way.key)
                const to = next && this.outletOf(next)
                if (this.job?.key !== job.key || !next || to === undefined) return
                await this.makeOnce(job, next, to)
                await this.session.waitForVisibleTransitionSettled()
            }
        } finally {
            this.making = undefined
        }
    }

    private async makeOnce(job: Job, way: Way, to: HolderId) {
        const { session, chosenOutlet } = this
        const order = this.orderFor(way)
        if (!order || this.ahead.length > 0) return
        const { buildingId, good, payment } = order
        if (chosenOutlet !== undefined) this.lastOutlet.keep({ job: job.key, to: chosenOutlet })
        await this.submitFor(
            job,
            session.createPlayerAction(Produce, { buildingId, good, payment, to })
        )
    }

    private async submitFor({ key, tile }: Job, action: Submission) {
        this.last.keep({ key, tile })
        await this.session.submit(action, {})
    }

    donkeys: readonly Transporter[] = $derived.by(() =>
        isJob(this.job, 'fleet') ? (this.job.offer.donkeys ?? []) : []
    )
    donkey: Transporter | undefined = $derived.by(() => {
        const wanted = this.session.chosen('donkey')
        return (
            this.donkeys.find(({ id }) => id === wanted) ??
            this.donkeys.toSorted((a, b) => a.cargo.length - b.cargo.length).at(0)
        )
    })

    chooseDonkey(donkey: Transporter) {
        this.session.revise('donkey', donkey.id)
    }

    private replaceable: readonly Transporter[] | undefined = $derived.by(() => {
        const { job } = this
        if (isJob(job, 'fleet') && this.me !== undefined) {
            const givenUp = this.donkey ? [this.donkey.id] : []
            return roomFor(this.session.gameState, this.me, job.offer.kind, givenUp)
        }
        return isJob(job, 'breeding') ? job.toRetire : undefined
    })
    toRetire: readonly Transporter[] | undefined = $derived.by(() => {
        const { session } = this
        const { toAnnounce } = session.order
        return this.replaceable?.filter(({ place }) => {
            const tile = tileOf(place)
            return !toAnnounce.includes(tile) && session.aheadOn([tile]).length === 0
        })
    })
    retired: Transporter | undefined = $derived.by(() =>
        this.toRetire?.find(({ id }) => id === this.session.chosen('retired'))
    )
    mayScrap: boolean = $derived.by(
        () => isJob(this.job, 'fleet') && this.replaceable !== undefined
    )
    scraps: boolean = $derived.by(() => this.mayScrap && this.session.chosen('retired') === NEW_ONE)

    retire(transporterId: string | undefined) {
        this.session.choose('retired', transporterId)
    }

    private leavingSites: readonly Position[] = $derived.by(() =>
        this.retired ? leavingSites(this.session.gameState, this.retired, this.session.land) : []
    )
    private leaveAt: Position | undefined = $derived.by(() => {
        const wanted = this.session.chosen('leaveAt')
        return wanted && this.leavingSites.find((site) => samePosition(site, wanted))
    })
    leaving: readonly Position[] = $derived.by(() =>
        this.leavingSites.length > 1 && !this.leaveAt && this.ahead.length === 0
            ? this.leavingSites
            : []
    )

    leaveLoadAt(position: Position) {
        this.session.revise('leaveAt', { ...position })
    }

    private get farewell() {
        const { retired, leaveAt } = this
        return {
            ...(retired ? { retireId: retired.id } : {}),
            ...(leaveAt ? { leaveAt: { ...leaveAt } } : {})
        }
    }

    sites: readonly Position[] = $derived.by(() =>
        isJob(this.job, 'fleet') ? (this.job.offer.sites ?? []) : []
    )
    private hasRoom: boolean = $derived.by(
        () =>
            this.toRetire === undefined ||
            this.scraps ||
            (this.retired !== undefined && this.leaving.length === 0)
    )
    private asksForWater: boolean = $derived.by(() => this.sites.length > 1 && !this.scraps)
    launching: readonly Position[] = $derived.by(() => {
        const isPaid = this.ways.length < 2 || this.session.chosen('way') !== undefined
        return this.asksForWater && isPaid && this.hasRoom && this.ahead.length === 0
            ? this.sites
            : []
    })

    loaded: boolean = $derived.by(
        () =>
            isJob(this.job, 'fleet') &&
            this.donkey !== undefined &&
            mustUnload(this.job.offer.kind, this.donkey)
    )

    canMake: boolean = $derived.by(
        () => this.ways.length > 0 && !this.loaded && this.hasRoom && this.ahead.length === 0
    )

    async make(way: Way) {
        if (!this.canMake) return
        if (this.asksForWater) return this.payBy(way)
        await this.makeTransporter(way, this.sites[0])
    }

    private async makeTransporter({ payment }: Way, at?: Position) {
        const { session, job, donkey, scraps } = this
        if (!isJob(job, 'fleet') || !this.canMake) return
        await this.submitFor(
            job,
            session.createPlayerAction(MakeTransporter, {
                buildingId: job.building.id,
                payment,
                ...(donkey ? { donkeyId: donkey.id } : {}),
                ...(at ? { at: { ...at } } : {}),
                ...(scraps ? { scrapped: true } : {}),
                ...this.farewell
            })
        )
    }

    launchAt(position: Position) {
        const site = this.launching.find((candidate) => samePosition(candidate, position))
        if (site && this.way) void this.makeTransporter(this.way, site)
    }

    canBreed: boolean = $derived.by(
        () => isJob(this.job, 'breeding') && this.hasRoom && this.ahead.length === 0
    )

    async breed() {
        const { session, job } = this
        if (!isJob(job, 'breeding') || !this.canBreed) return
        await this.submitFor(
            job,
            session.createPlayerAction(BreedDonkeys, {
                tile: job.tile,
                ...this.farewell
            })
        )
    }

    subjects: Subject[] = $derived.by(() =>
        isJob(this.job, 'research') && this.me !== undefined
            ? openSubjects(this.session.gameState, this.me)
            : []
    )

    async research(subject: Subject) {
        const { session, job, way } = this
        if (!isJob(job, 'research') || !way || this.ahead.length > 0) return
        const { payment } = way
        await this.submitFor(
            job,
            session.createPlayerAction(Research, { place: job.place, subject, payment })
        )
    }

    async upgrade() {
        const { session, job } = this
        if (!isJob(job, 'upgrade') || this.ahead.length > 0) return
        await this.submitFor(
            job,
            session.createPlayerAction(UpgradeFactory, {
                buildingId: job.building.id,
                to: job.to
            })
        )
    }

    async useManager() {
        const { session, job } = this
        if (!isJob(job, 'manager')) return
        await this.submitFor(job, session.createPlayerAction(UseManager, { tile: job.tile }))
    }

    othersWait: boolean = $derived.by(
        () => this.job !== undefined && this.session.order.toAnnounce.includes(this.job.tile)
    )

    usedUnattended: boolean = $derived.by(() => {
        const { gameState, land } = this.session
        const { job } = this
        return job !== undefined && runsUnattended(gameState, job.tile, land)
    })

    async leaveManager() {
        const { session, job } = this
        if (!isJob(job, 'manager') || !this.othersWait) return
        await this.submitFor(job, session.createPlayerAction(LeaveManager, { tile: job.tile }))
    }
}
