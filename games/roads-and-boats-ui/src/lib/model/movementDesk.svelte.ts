import { assertExists } from '@tabletop/common'
import {
    ActionType,
    Board,
    Fly,
    Good,
    LandPlane,
    Move,
    Phase,
    TRANSPORTERS,
    TakeTrain,
    Unload,
    boardProblem,
    canStillMove,
    countIn,
    faresFor,
    flockPlaces,
    gainsByBoardingEarly,
    geeseThatMustFollow,
    groundOfBerths,
    groundOfTrip,
    hasMoved,
    isAloft,
    isShowAt,
    joinedBanks,
    landingPlaces,
    landingProblemOn,
    mayFly,
    tileOf,
    trainStops,
    unloadOptions,
    waysOf,
    willingGeese,
    type Fare,
    type PlaceId,
    type Position,
    type Transporter
} from '@tabletop/roads-and-boats'
import { moverOf } from './ofTransporter.js'
import { byGood } from './worth.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'
import { isBarred, type Barred } from './playedAgain.js'
import type { Crossing } from './stagedSelection.js'
import { sincePhaseBegan, type TransporterUndo } from './transporterUndo.js'

export enum Travel {
    Drive = 'drive',
    Fly = 'fly',
    Land = 'land',
    Train = 'train',
    Unload = 'unload',
    Settle = 'settle'
}

export type Destination = {
    readonly travel: Travel
    readonly at: Position
    readonly path: readonly Position[]
    readonly cost?: number
}

export class MovementDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    hand: Transporter | undefined = $derived.by(() =>
        this.session.working === Phase.Movement ? this.session.cargo.hand : undefined
    )

    private outcome: TransporterUndo | Barred | undefined = $derived.by(() =>
        this.hand ? this.session.undoOf(this.hand.id) : undefined
    )
    barred: Barred | undefined = $derived.by(() =>
        isBarred(this.outcome) ? this.outcome : undefined
    )
    private undo: TransporterUndo | undefined = $derived.by(() =>
        isBarred(this.outcome) ? undefined : this.outcome
    )
    canTakeBack: boolean = $derived.by(() => this.undo !== undefined)
    along: Transporter[] = $derived.by(() =>
        this.session.cargo.fleet.filter(({ id }) => this.undo?.along.includes(id))
    )

    fleet: Transporter[] = $derived.by(() => {
        const { me, cargo, actions } = this.session
        if (!me) return []
        const busy = new Set(sincePhaseBegan(actions, me.playerId).map(moverOf))
        return cargo.fleet.filter(
            (one) =>
                this.canGo(one) ||
                this.along.includes(one) ||
                busy.has(one.id) ||
                (one.aboard === undefined && hasMoved(one))
        )
    })

    async takeBackMoves() {
        const { hand, undo } = this
        if (hand && undo) await this.session.takeBack(hand.id, undo)
    }

    // Its time to go ashore is now, before either moves, but there is no place for it.
    isStuckHere: boolean = $derived.by(() => {
        const { cargo, gameState } = this.session
        const { passenger } = cargo
        if (!this.hand || passenger?.aboard === undefined || this.unloads.length > 0) return false
        return [passenger, gameState.transporter(passenger.aboard)].every(({ trip }) => !trip)
    })

    // Where the passenger can go ashore, whether it or its carrier is in hand.
    unloads: Destination[] = $derived.by(() => {
        const { cargo, gameState, land } = this.session
        if (!this.hand || !cargo.passenger) return []
        return unloadOptions(gameState, cargo.passenger, land).map((at) =>
            this.straightTo(Travel.Unload, at)
        )
    })

    movers: Transporter[] = $derived.by(() => {
        const { working, cargo, gameState, land } = this.session
        if (working !== Phase.Movement) return []
        const able = cargo.fleet.filter((transporter) => canStillMove(gameState, transporter, land))
        return able.toSorted((a, b) => Number(hasMoved(a)) - Number(hasMoved(b)))
    })

    unmoved: number = $derived.by(
        () => this.movers.filter((transporter) => !hasMoved(transporter)).length
    )

    canGo(transporter: Transporter): boolean {
        return this.movers.includes(transporter)
    }

    stepsLeft({ kind, trip }: Transporter): number {
        return trip?.ended ? 0 : TRANSPORTERS[kind].steps - (trip?.steps ?? 0)
    }

    rider: Transporter | undefined = $derived.by(() =>
        this.unloads.length > 0 && this.hand?.aboard !== undefined ? this.hand : undefined
    )

    canTakeTrain: boolean = $derived.by(
        () =>
            this.hand !== undefined &&
            trainStops(this.session.gameState, this.hand, this.session.land).length > 0 &&
            this.fares.length > 0
    )
    byTrain: boolean = $derived.by(() => this.session.chosen('mode')?.kind === 'train')

    toggleTrain() {
        this.session.choose('mode', this.byTrain ? undefined : { kind: 'train' })
    }

    fares: Fare[] = $derived.by(() => {
        if (!this.hand) return []
        return faresFor(this.session.gameState, this.hand, this.session.land)
            .flatMap(({ from, goods }) => goods.map(({ good }) => ({ from, good })))
            .toSorted(byGood)
    })
    fare: Fare | undefined = $derived.by(() => {
        const chosen = this.session.chosen('fare')
        return (
            this.fares.find(({ from, good }) => from === chosen?.from && good === chosen.good) ??
            this.fares.at(0)
        )
    })

    payFare(fare: Fare) {
        this.session.revise('fare', fare)
    }

    geeseRange: { min: number; max: number } = $derived.by(() => {
        const { gameState, land } = this.session
        if (!this.hand || isAloft(this.hand)) return { min: 0, max: 0 }
        return {
            min: geeseThatMustFollow(gameState, this.hand, land),
            max: willingGeese(gameState, this.hand, land)
        }
    })
    geese: number = $derived.by(() => {
        const { min, max } = this.geeseRange
        return Math.min(max, Math.max(min, this.session.chosen('geese') ?? 0))
    })

    lead(geese: number) {
        this.session.revise('geese', geese)
        if (geese === 0) this.session.revise('landing', undefined)
    }

    aloft: Transporter | undefined = $derived.by(() =>
        this.session.working === Phase.Movement ? this.session.cargo.fleet.find(isAloft) : undefined
    )
    crashes: boolean = $derived.by(
        () =>
            this.aloft !== undefined &&
            landingPlaces(this.session.gameState, this.session.land).length === 0
    )
    isPlane: boolean = $derived.by(() => this.hand !== undefined && mayFly(this.hand))
    isFlying: boolean = $derived.by(() => this.hand !== undefined && isAloft(this.hand))
    flock: number = $derived.by(() => countIn(this.hand?.flock ?? [], Good.Goose))
    isLaden: boolean = $derived.by(
        () => this.hand !== undefined && this.hand.cargo.length + this.geese + this.flock > 0
    )
    landingProblem: string | undefined = $derived.by(() =>
        this.hand ? landingProblemOn(this.session.gameState, tileOf(this.hand.place)) : undefined
    )

    canTaxi: boolean = $derived.by(
        () =>
            this.isPlane &&
            !this.isFlying &&
            this.drives.some(
                ({ at }) => landingProblemOn(this.session.gameState, tileOf(at.place)) !== undefined
            )
    )
    isTaxiing: boolean = $derived.by(
        () => this.canTaxi && this.session.chosen('mode')?.kind === 'taxi'
    )

    toggleTaxi() {
        this.session.revise('mode', this.isTaxiing ? undefined : { kind: 'taxi' })
    }

    destinations: Destination[] = $derived.by(() => {
        const { gameState, land } = this.session
        const { hand } = this
        if (this.rider) return this.unloads
        if (!hand) return []
        const landing = this.session.chosen('landing')
        if (landing) {
            return flockPlaces(gameState, landing, land).map((place) =>
                this.straightTo(Travel.Settle, { place })
            )
        }
        if (this.byTrain) return this.trains
        if (this.isPlane && !this.isTaxiing) return this.flights
        return this.session.cargo.rests ? [] : this.drives
    })

    private straightTo(travel: Travel, at: Position): Destination {
        return { travel, at, path: [at] }
    }

    canGoOn: boolean = $derived.by(() => this.session.cargo.rests && this.drives.length > 0)

    private drives: Destination[] = $derived.by(() => {
        if (!this.hand) return []
        return waysOf(this.session.gameState, this.hand, this.session.land).map(({ at, path }) => ({
            travel: Travel.Drive,
            at,
            path,
            cost: path.length
        }))
    })

    private flights: Destination[] = $derived.by(() => {
        const { hand } = this
        const { gameState, land } = this.session
        if (!hand) return []
        const landings = landingPlaces(gameState, land)
        const here = tileOf(hand.place)
        if (!this.isLaden) {
            return landings
                .filter((place) => this.isFlying || tileOf(place) !== here)
                .map((place) => this.straightTo(Travel.Land, { place }))
        }
        const landable = new Set(landings.map(tileOf))
        return land.tiles
            .filter(({ id }) => id !== here && (land.isDry(id) || landable.has(id)))
            .map(({ id }) => this.straightTo(Travel.Fly, { place: land.banks(id)[0] }))
    })

    private moverFor({ travel }: Destination): Transporter | undefined {
        return travel === Travel.Unload ? this.session.cargo.passenger : this.hand
    }

    private crossingTo({ travel, at }: Destination, mover: Transporter): Crossing {
        const { gameState, land } = this.session
        const tiles = [tileOf(mover.place), tileOf(at.place)]
        if (travel === Travel.Drive) {
            const touched = groundOfTrip(gameState, mover, at.place, this.geese, land)
            return { uncontested: touched, quiet: tiles }
        }
        if (travel === Travel.Unload) {
            const ashore = tiles.slice(1)
            return isShowAt(gameState, mover, at.place)
                ? { uncontested: ashore, quiet: [] }
                : { uncontested: [], quiet: ashore }
        }
        const from = this.isFlying ? [] : tiles.slice(0, 1)
        return {
            uncontested: travel === Travel.Fly ? from : [...from, ...tiles.slice(1)],
            quiet: []
        }
    }

    isContested(target: Destination): boolean {
        const { session } = this
        const mover = this.moverFor(target)
        return mover !== undefined && session.isContested(this.crossingTo(target, mover))
    }

    async goTo(target: Destination) {
        const { session, hand } = this
        const mover = this.moverFor(target)
        const crossing = mover && this.crossingTo(target, mover)
        if (crossing && session.isHeldUp(crossing)) {
            session.choose('held', crossing)
            return
        }
        if (target.travel === Travel.Unload) return this.unload(target.at)
        if (!hand) return
        if (target.travel === Travel.Settle) return this.settle(target.at.place)
        if (this.needsBank(target)) {
            session.choose('landing', target.at)
            return
        }
        await this.travel(target)
    }

    async land() {
        const place = this.session.cargo.ground
        if (place !== undefined) await this.goTo(this.straightTo(Travel.Land, { place }))
    }

    private needsBank({ at, travel }: Destination): boolean {
        const { gameState, land } = this.session
        if (this.geese === 0 || travel === Travel.Fly || travel === Travel.Land) return false
        const [first, ...others] = flockPlaces(gameState, at, land)
        return others.some((place) => !joinedBanks(gameState, first, land).includes(place))
    }

    private async settle(bank: PlaceId) {
        const landing = this.session.chosen('landing')
        const target = [...this.drives, ...this.trains].find(
            ({ at }) => at.place === landing?.place && at.dock === landing.dock
        )
        if (target) await this.travel(target, bank)
    }

    private trains: Destination[] = $derived.by(() => {
        if (!this.hand || !this.byTrain || !this.fare) return []
        return trainStops(this.session.gameState, this.hand, this.session.land).map((at) =>
            this.straightTo(Travel.Train, at)
        )
    })

    private async travel({ travel, at, path }: Destination, geeseTo?: PlaceId) {
        const { session, hand, geese, fare } = this
        if (!hand) return
        const transporterId = hand.id
        const flock = { geese, ...(geeseTo === undefined ? {} : { geeseTo }) }
        const afterwards = { tile: tileOf(at.place), hand: transporterId }
        const trip = () => {
            if (travel === Travel.Fly) {
                const to = tileOf(at.place)
                return session.createPlayerAction(Fly, { transporterId, to, geese })
            }
            if (travel === Travel.Land) {
                return session.createPlayerAction(LandPlane, { transporterId, to: at.place })
            }
            if (travel === Travel.Train) {
                assertExists(fare, 'The train has a fare')
                const ride = { transporterId, to: at, fare, ...flock }
                return session.createPlayerAction(TakeTrain, ride)
            }
            return session.createPlayerAction(Move, { transporterId, path: [...path], ...flock })
        }
        await session.submit(trip(), afterwards)
    }

    // With the passenger in hand and more than one place for it, the map asks where.
    canPutAshore: boolean = $derived.by(() =>
        this.rider ? this.unloads.length === 1 : this.unloads.length > 0
    )

    async putAshore() {
        const { cargo } = this.session
        const [site, ...others] = this.unloads
        if (!cargo.passenger || !site) return
        if (others.length > 0) cargo.take(cargo.passenger)
        else await this.goTo(site)
    }

    private async unload(at: Position) {
        const { session } = this
        const { passenger } = session.cargo
        if (!passenger) return
        await session.submit(
            session.createPlayerAction(Unload, { transporterId: passenger.id, at: { ...at } }),
            { tile: tileOf(at.place), hand: passenger.id }
        )
    }

    carriers: Transporter[] = $derived.by(() => {
        const { session } = this
        const { hand } = session.cargo
        const { gameState, land } = session
        if (!hand || !session.canAct(ActionType.Board)) return []
        const boats = session.flood.open ? session.flood.boatsFor(hand) : session.cargo.crew
        const isProducing = session.working === Phase.Production
        return boats.filter(
            (carrier) =>
                boardProblem(gameState, hand, carrier, land) === undefined &&
                (!isProducing || gainsByBoardingEarly(hand, carrier, land))
        )
    })

    async board(carrier: Transporter) {
        const { session } = this
        const { hand } = session.cargo
        if (!hand) return
        const berths = groundOfBerths(session.gameState, [hand, carrier], false)
        const crossing = { uncontested: berths, quiet: [] }
        if (session.isHeldUp(crossing)) {
            session.choose('held', crossing)
            return
        }
        await session.submit(
            session.createPlayerAction(Board, { transporterId: hand.id, carrierId: carrier.id }),
            { tile: session.focus, hand: carrier.id }
        )
    }
}
