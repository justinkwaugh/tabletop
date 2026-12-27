import {
    ActionType,
    Board,
    Fly,
    Good,
    Move,
    Phase,
    TRANSPORTERS,
    TakeTrain,
    TransporterKind,
    Unload,
    boardProblem,
    faresFor,
    flightProblem,
    flockPlaces,
    geeseThatMustFollow,
    groundOfTrip,
    hasMoved,
    isShowAt,
    joinedBanks,
    landingPlaces,
    mergeGoods,
    tileOf,
    trainStops,
    unloadOptions,
    waysOf,
    willingGeese,
    type Drop,
    type Fare,
    type PlaceId,
    type Position,
    type Transporter
} from '@tabletop/roads-and-boats'
import { WORTH, lessGoods } from './worth.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'
import type { Crossing } from './stagedSelection.js'

export enum Travel {
    Drive = 'drive',
    Fly = 'fly',
    Train = 'train',
    Unload = 'unload',
    Drop = 'drop',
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

    private hand: Transporter | undefined = $derived.by(() =>
        this.session.working === Phase.Movement ? this.session.cargo.hand : undefined
    )

    private passengers: Transporter[] = $derived.by(() =>
        this.session.working === Phase.Movement
            ? this.session.cargo.fleet.filter(
                  (transporter) =>
                      unloadOptions(this.session.gameState, transporter, this.session.land).length >
                      0
              )
            : []
    )

    movers: Transporter[] = $derived.by(() => {
        const { working, cargo, gameState, land } = this.session
        if (working !== Phase.Movement) return []
        const able = cargo.fleet.filter(
            (transporter) =>
                this.passengers.includes(transporter) ||
                this.mayFly(transporter) ||
                waysOf(gameState, transporter, land).length > 0 ||
                trainStops(gameState, transporter, land).length > 0
        )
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

    rider: Transporter | undefined = $derived.by(() => {
        const wanted = this.session.chosen('hand')
        return this.passengers.find(({ id }) => id === wanted)
    })

    mover: Transporter | undefined = $derived.by(() => this.rider ?? this.hand)

    private mayFly(transporter: Transporter): boolean {
        return (
            transporter.kind === TransporterKind.Plane &&
            transporter.trip === undefined &&
            transporter.aboard === undefined
        )
    }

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
            .toSorted((a, b) => WORTH.indexOf(a.good) - WORTH.indexOf(b.good))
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
        if (!this.hand) return { min: 0, max: 0 }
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
    }

    drops: readonly Drop[] = $derived.by(() => this.session.chosen('drops') ?? [])
    dropping: Good | undefined = $derived.by(() => {
        const mode = this.session.chosen('mode')
        return mode?.kind === 'drop' ? mode.good : undefined
    })
    isPlane: boolean = $derived.by(() => this.hand !== undefined && this.mayFly(this.hand))
    toDrop: { good: Good; count: number }[] = $derived.by(() => {
        if (!this.hand || !this.isPlane) return []
        const dropped = mergeGoods(...this.drops.map(({ goods }) => goods))
        const aboard = mergeGoods(
            this.hand.cargo,
            this.geese > 0 ? [{ good: Good.Goose, count: this.geese }] : []
        )
        return lessGoods(aboard, dropped)
    })

    chooseDrop(good: Good) {
        this.session.revise('mode', this.dropping === good ? undefined : { kind: 'drop', good })
    }

    private dropAt(place: PlaceId) {
        const { dropping, session } = this
        if (dropping === undefined) return
        const goods = [{ good: dropping, count: 1 }]
        session.push('drops', [...this.drops, { place, goods }])
        if (!this.toDrop.some(({ good }) => good === dropping)) session.revise('mode', undefined)
    }

    destinations: Destination[] = $derived.by(() => {
        const { gameState, land } = this.session
        const { hand, rider } = this
        if (rider) {
            return unloadOptions(gameState, rider, land).map((at) => destination(Travel.Unload, at))
        }
        if (!hand) return []
        const landing = this.session.chosen('landing')
        if (landing) {
            return flockPlaces(gameState, landing, land).map((place) =>
                destination(Travel.Settle, { place })
            )
        }
        if (this.byTrain) {
            return trainStops(gameState, hand, land).map((at) => destination(Travel.Train, at))
        }
        if (this.dropping !== undefined) {
            return land.tiles
                .filter(({ id }) => land.isDry(id))
                .flatMap(({ id }) => land.banks(id))
                .map((place) => destination(Travel.Drop, { place }))
        }
        if (this.isPlane) return this.flights
        return this.session.cargo.rests ? [] : this.drives
    })

    // It has arrived with steps left.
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
        const me = this.session.me?.playerId
        if (!hand || !this.isPlane || me === undefined) return []
        const { geese, drops } = this
        const flights = landingPlaces(gameState, land)
            .filter(
                (to) =>
                    flightProblem(
                        gameState,
                        me,
                        { transporterId: hand.id, to, drops, geese },
                        land
                    ) === undefined
            )
            .map((place) => destination(Travel.Fly, { place }))
        const flown = new Set(flights.map(({ at }) => at.place))
        return [...flights, ...this.drives.filter(({ at }) => !flown.has(at.place))]
    })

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
        return { uncontested: tiles, quiet: [] }
    }

    isHeldUp(target: Destination): boolean {
        const { session, mover } = this
        return mover !== undefined && session.heldUpBy(this.crossingTo(target, mover)).length > 0
    }

    async goTo(target: Destination) {
        const { session, hand, mover } = this
        if (mover && this.isHeldUp(target)) {
            session.choose('held', this.crossingTo(target, mover))
            return
        }
        if (target.travel === Travel.Drop) return this.dropAt(target.at.place)
        if (target.travel === Travel.Unload) return this.unload(target.at)
        if (!hand) return
        if (target.travel === Travel.Settle) return this.settle(target.at.place)
        if (this.needsBank(target)) {
            session.choose('landing', target.at)
            return
        }
        await this.travel(target)
    }

    private needsBank({ at, travel }: Destination): boolean {
        const { gameState, land } = this.session
        if (this.geese === 0 || travel === Travel.Fly) return false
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
        if (!this.hand || !this.byTrain) return []
        return trainStops(this.session.gameState, this.hand, this.session.land).map((at) =>
            destination(Travel.Train, at)
        )
    })

    private async travel({ travel, at, path }: Destination, geeseTo?: PlaceId) {
        const { session, hand, geese, fare } = this
        if (!hand) return
        const transporterId = hand.id
        const flock = { geese, ...(geeseTo === undefined ? {} : { geeseTo }) }
        const afterwards = { tile: tileOf(at.place), hand: transporterId }
        if (travel === Travel.Fly) {
            await session.submit(
                session.createPlayerAction(Fly, {
                    transporterId,
                    to: at.place,
                    drops: this.drops.map(({ place, goods }) => ({ place, goods: [...goods] })),
                    geese
                }),
                afterwards
            )
        } else if (travel === Travel.Train) {
            if (!fare) return
            await session.submit(
                session.createPlayerAction(TakeTrain, { transporterId, to: at, fare, ...flock }),
                afterwards
            )
        } else {
            await session.submit(
                session.createPlayerAction(Move, { transporterId, path: [...path], ...flock }),
                afterwards
            )
        }
    }

    private async unload(at: Position) {
        const { session, rider } = this
        if (!rider) return
        await session.submit(
            session.createPlayerAction(Unload, { transporterId: rider.id, at: { ...at } }),
            { tile: tileOf(at.place), hand: rider.id }
        )
    }

    carriers: Transporter[] = $derived.by(() => {
        const { session } = this
        const { hand } = session.cargo
        const { gameState, land } = session
        if (!hand || !session.canAct(ActionType.Board)) return []
        const boats = session.flood.open ? session.flood.boatsFor(hand) : session.cargo.crew
        return boats.filter((carrier) => boardProblem(gameState, hand, carrier, land) === undefined)
    })

    async board(carrier: Transporter) {
        const { session } = this
        const { hand } = session.cargo
        if (!hand) return
        await session.submit(
            session.createPlayerAction(Board, { transporterId: hand.id, carrierId: carrier.id }),
            { tile: session.focus, hand: carrier.id }
        )
    }
}

function destination(travel: Travel, at: Position): Destination {
    return { travel, at, path: [at] }
}
