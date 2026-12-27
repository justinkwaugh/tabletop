import {
    ActionType,
    BreedDonkeys,
    FirePlant,
    LeaveManager,
    LeavePlant,
    MachineState,
    MakeTransporter,
    Phase,
    Produce,
    Research,
    UpgradeFactory,
    UseManager,
    asIngredients,
    crewAt,
    fleetRecipe,
    fuelFor,
    isPlaceHolder,
    leavingSites,
    mustUnload,
    openSubjects,
    produceProblem,
    productionChoices,
    researchCost,
    roomFor,
    samePosition,
    sourcesAt,
    tileOf,
    type Building,
    type BuildingType,
    type FleetOffer,
    type Fuel,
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
import { waysToPay, type Way } from './payers.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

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

// All it could do is make a transporter that has to be given up at once.
function isWasteful(job: Job): boolean {
    return isJob(job, 'fleet') && job.offer.toRetire?.length === 0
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
        const { toAnnounce } = this.session.order
        return this.everyJob.filter(
            ({ kind, tile }) => kind === 'manager' || !toAnnounce.includes(tile)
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

    private kept: { decision: string; key: string; tile: TileId } | undefined = $state.raw()
    private last: { key: string; tile: TileId } | undefined = $derived.by(() =>
        this.kept?.decision === this.session.decision ? this.kept : undefined
    )
    private wanted: string | undefined = $derived.by(
        () => this.session.chosen('job') ?? this.last?.key
    )

    toDo: Job[] = $derived.by(() => this.jobs.filter((job) => !isWasteful(job)))

    tile: TileId | undefined = $derived.by(
        () =>
            (this.jobs.find(({ key }) => key === this.wanted) ?? this.toDo.at(0) ?? this.last)?.tile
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
        if (this.session.busy) return
        this.kept = undefined
        this.session.lookAt(job.tile)
        this.session.choose('job', job.key)
    }

    goTo({ job, tile }: Station) {
        if (job) this.take(job)
        else this.session.lookAt(tile)
    }

    ahead: string[] = $derived.by(() => {
        const { job, session, toRetire, replaceable } = this
        if (!job) return []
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
    times: number = $derived.by(() =>
        Math.min(this.offer?.times ?? 1, this.session.chosen('times') ?? Infinity)
    )

    setTimes(times: number) {
        this.session.revise('times', times)
    }

    private ingredients = $derived.by(() => {
        const { job } = this
        if (isJob(job, 'fleet')) return fleetRecipe(job.building)?.inputs ?? []
        if (isJob(job, 'research') && this.me !== undefined) {
            return asIngredients(researchCost(this.session.gameState, this.me))
        }
        return this.recipe?.inputs ?? []
    })
    private batches: number = $derived.by(() => (isJob(this.job, 'goods') ? this.times : 1))

    ways: Way[] = $derived.by(() => waysToPay(this.sources, this.ingredients, this.batches))
    way: Way | undefined = $derived.by(
        () => this.ways.find(({ key }) => key === this.session.chosen('way')) ?? this.ways.at(0)
    )

    payBy({ key }: Way) {
        this.session.revise('way', key)
    }

    private orderFor({ payment }: Way) {
        const { job, me, offer, times } = this
        if (!isJob(job, 'goods') || !offer || me === undefined) return undefined
        const { good } = offer.recipe.output
        return { playerId: me, buildingId: job.building.id, good, times, payment }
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

    outletOf(way: Way): HolderId | undefined {
        const { session, job } = this
        const open = this.outletsFor(way)
        const chosen = open.find((outlet) => outlet === session.chosen('to'))
        if (chosen !== undefined || !job) return chosen
        const shared = session.gameState
            .transportersOn(job.tile)
            .some(({ playerId }) => playerId !== this.me)
        return (shared ? open.find((outlet) => !isPlaceHolder(outlet)) : undefined) ?? open[0]
    }
    outlet: HolderId | undefined = $derived.by(() => this.way && this.outletOf(this.way))

    putInto(outlet: HolderId) {
        this.session.revise('to', outlet)
    }

    async produce(way: Way) {
        const { session, job } = this
        const order = this.orderFor(way)
        const to = this.outletOf(way)
        if (!job || !order || to === undefined || this.ahead.length > 0) return
        const { buildingId, good, times, payment } = order
        await this.submitFor(
            job,
            session.createPlayerAction(Produce, { buildingId, good, times, payment, to })
        )
    }

    private async submitFor(job: Job, action: Parameters<RoadsAndBoatsGameSession['submit']>[0]) {
        const { session } = this
        this.kept = { decision: session.decision, key: job.key, tile: job.tile }
        await session.submit(action, {})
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
    toRetire: readonly Transporter[] | undefined = $derived.by(() =>
        this.replaceable?.filter(({ place }) => this.session.aheadOn([tileOf(place)]).length === 0)
    )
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
    hasRoom: boolean = $derived.by(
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
        if (!isJob(job, 'manager') || this.ahead.length > 0) return
        await this.submitFor(job, session.createPlayerAction(UseManager, { tile: job.tile }))
    }

    othersWait: boolean = $derived.by(
        () => this.job !== undefined && this.session.order.toAnnounce.includes(this.job.tile)
    )

    async leaveManager() {
        const { session, job } = this
        if (!isJob(job, 'manager') || !this.othersWait) return
        await this.submitFor(job, session.createPlayerAction(LeaveManager, { tile: job.tile }))
    }

    firing: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.FiringPlants
    )
    plants: { plant: Building; fuels: Fuel[] }[] = $derived.by(() => {
        const { me } = this
        const { gameState, land } = this.session
        if (!this.firing || me === undefined) return []
        return gameState.firing
            .filter(({ asked }) => asked[0] === me)
            .map(({ plantId }) => {
                const plant = gameState.building(plantId)
                return { plant, fuels: fuelFor(gameState, me, plant, land) }
            })
    })

    async fire(plantId: string, { from, good }: Fuel) {
        if (!this.session.canAct(ActionType.FirePlant)) return
        await this.session.submit(
            this.session.createPlayerAction(FirePlant, { plantId, from, good })
        )
    }

    async leaveCold(plantId: string) {
        if (!this.session.canAct(ActionType.LeavePlant)) return
        await this.session.submit(this.session.createPlayerAction(LeavePlant, { plantId }))
    }
}
