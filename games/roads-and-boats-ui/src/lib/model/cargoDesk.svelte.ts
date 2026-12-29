import {
    ActionType,
    DropGoods,
    MachineState,
    MoveGoods,
    contentsOf,
    countIn,
    dropProblem,
    groundOfBerths,
    groundOfTransfer,
    isAloft,
    isCaravan,
    isHandsFree,
    isPlaceHolder,
    loadableFrom,
    plain,
    reachablePlaces,
    roomOn,
    sinkingTiles,
    tileOf,
    totalIn,
    transferProblem,
    type Good,
    type GoodAmount,
    type Goods,
    type HolderId,
    type PlaceId,
    type Reachable,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import { Kept } from './kept.svelte.js'
import { PressQueue } from './pressQueue.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'
import type { Shore } from './shores.js'

type Move = {
    readonly from: HolderId
    readonly to: HolderId
    readonly goods: Goods
    readonly geese?: number
}

export class CargoDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    // Stays in hand after an Action of its own, which clears what the player chose.
    private readonly kept = new Kept<{ id: string; shore?: PlaceId; rests: boolean }>(
        () => this.session.decision
    )

    fleet: Transporter[] = $derived.by(() => {
        const { me, gameState } = this.session
        return me ? gameState.transportersOf(me.playerId) : []
    })

    crewOn(tile: TileId | undefined): Transporter[] {
        return this.fleet.filter(
            (transporter) =>
                tileOf(transporter.place) === tile &&
                isHandsFree(this.session.gameState, transporter)
        )
    }

    crew: Transporter[] = $derived.by(() => this.crewOn(this.session.focus))

    hand: Transporter | undefined = $derived.by(() => {
        const { session } = this
        if (!session.acting) return undefined
        const wanted = session.chosen('hand') ?? this.kept.value?.id
        return this.fleet.find(({ id }) => id === wanted)
    })

    // On board another, or carrying one: neither handles any goods until they part.
    passenger: Transporter | undefined = $derived.by(() => {
        const { hand } = this
        if (!hand) return undefined
        return hand.aboard === undefined ? this.session.gameState.passengerOf(hand.id) : hand
    })

    // Arrived, and in hand only for its load: it does not go on before the player says so, for the
    // next press on the map may be meant for another.
    rests: boolean = $derived.by(
        () => this.session.chosen('hand') === undefined && this.kept.value?.rests === true
    )

    goOn() {
        const { value } = this.kept
        if (value) this.kept.keep({ ...value, rests: false })
    }

    take({ id }: Transporter) {
        if (this.session.busy) return
        this.forget()
        this.session.choose('hand', id)
    }

    toggle(transporter: Transporter) {
        if (transporter.id === this.hand?.id) this.putAway()
        else this.take(transporter)
    }

    keep(id: string, { shore, rests }: { shore?: PlaceId; rests: boolean }) {
        this.kept.keep({ id, shore, rests })
    }

    forget() {
        this.kept.forget()
    }

    putAway() {
        if (this.session.busy || !this.hand) return
        this.forget()
        this.session.choose('hand', undefined)
    }

    banks: PlaceId[] = $derived.by(() => {
        const { gameState, land } = this.session
        const { hand } = this
        if (!hand) return []
        if (isAloft(hand)) return [...land.banks(tileOf(hand.place))]
        return reachablePlaces(gameState, hand.place, land).filter((place) => !land.isRiver(place))
    })
    ground: PlaceId | undefined = $derived.by(() => {
        const { hand, kept } = this
        const last = kept.value?.id === hand?.id ? kept.value?.shore : undefined
        const wanted = this.session.chosen('shore') ?? last
        return this.banks.find((place) => place === wanted) ?? this.banks.at(0)
    })

    reaches({ place }: Shore): boolean {
        return this.banks.includes(place)
    }

    standOn(bank: PlaceId) {
        this.session.choose('shore', bank)
    }

    open: boolean = $derived.by(() => {
        const { machineState, me, focus, gameState } = this.session
        if (!this.session.canAct(ActionType.MoveGoods)) return false
        if (machineState === MachineState.Working) return true
        if (machineState === MachineState.Fleeing) {
            return focus !== undefined && sinkingTiles(gameState).includes(focus)
        }
        return me?.home !== undefined && tileOf(me.home) === focus
    })

    // What the piece in hand needs here: the tile, and for a boat the sea it could be put back to.
    // With those free, what the player's other boats here need.
    tilesUsed: TileId[] = $derived.by(() => {
        const { hand, session } = this
        const { focus, gameState } = session
        if (!this.open || focus === undefined) return []
        const berthsOf = (boats: readonly Transporter[]) => groundOfBerths(gameState, boats, true)
        const own = [focus, ...(hand ? berthsOf([hand]) : [])]
        return session.inTheWayOn(own).length > 0 ? own : berthsOf(this.crew)
    })
    ahead: string[] = $derived.by(() => this.session.inTheWayOn(this.tilesUsed))

    private canMove({ from, to, goods, geese = 0 }: Move): boolean {
        const { session, hand } = this
        if (!this.open || !hand || !session.me) return false
        const { gameState, land } = session
        const { playerId } = session.me
        const transfer = { transporterId: hand.id, from, to }
        const touched = isAloft(hand) ? [tileOf(to)] : groundOfTransfer(gameState, transfer)
        if (session.inTheWayOn(touched).length > 0) return false
        if (isAloft(hand)) {
            const falling = { transporterId: hand.id, to, goods, geese }
            return from === hand.id && dropProblem(gameState, playerId, falling, land) === undefined
        }
        return transferProblem(gameState, { playerId, ...transfer, goods }, land) === undefined
    }

    canLoad(from: HolderId, good: Good): boolean {
        const { hand } = this
        return (
            hand !== undefined &&
            hand.id !== from &&
            this.canMove({ from, to: hand.id, goods: [{ good, count: 1 }] })
        )
    }

    canPutDown(good: Good): boolean {
        const { hand, ground } = this
        return (
            hand !== undefined &&
            ground !== undefined &&
            this.canMove({ from: hand.id, to: ground, goods: [{ good, count: 1 }] })
        )
    }

    canLeaveGoose: boolean = $derived.by(() => {
        const { hand } = this
        const move = hand && this.leaving(hand)
        return move !== undefined && this.canMove(move)
    })

    leaveGoose() {
        return this.press((hand) => this.leaving(hand))
    }

    private leaving({ id }: Transporter): Move | undefined {
        const { ground } = this
        return ground === undefined ? undefined : { from: id, to: ground, goods: [], geese: 1 }
    }

    // The player's other transporters that it can take goods from.
    fellows: Reachable[] = $derived.by(() => {
        const { hand } = this
        const { gameState, land } = this.session
        if (!this.open || !hand) return []
        return loadableFrom(gameState, hand, land).filter(({ holder }) => !isPlaceHolder(holder))
    })

    private loadOf(from: HolderId, goods: Goods): Goods {
        const { hand } = this
        if (!hand) return []
        let room = roomOn(hand)
        const load: GoodAmount[] = []
        for (const { good, count } of goods) {
            if (!this.canLoad(from, good)) continue
            const wanted = isCaravan(hand) ? 1 : count
            const fits = Math.min(room, wanted)
            if (fits > 0) load.push({ good, count: fits })
            room -= fits
        }
        return load
    }

    loadOne(from: HolderId, good: Good) {
        return this.press(({ id }) => ({ from, to: id, goods: [{ good, count: 1 }] }))
    }

    loadMost(from: HolderId, good: Good) {
        return this.press(({ id }) => {
            const count = countIn(plain(contentsOf(this.session.gameState, from)), good)
            return { from, to: id, goods: this.loadOf(from, [{ good, count }]) }
        })
    }

    private within: { from: PlaceId; goods: Goods }[] = $derived.by(() =>
        this.banks.map((from) => ({
            from,
            goods: plain(this.session.gameState.goodsAt(from)).filter(({ good }) =>
                this.canLoad(from, good)
            )
        }))
    )
    wholeLoad: { from: PlaceId; goods: Goods } | undefined = $derived.by(() => {
        const { hand } = this
        const [first, ...others] = this.within.filter(({ goods }) => goods.length > 0)
        if (!hand || !first || others.length > 0) return undefined
        const load = this.loadOf(first.from, first.goods)
        return totalIn(load) === totalIn(first.goods)
            ? { from: first.from, goods: load }
            : undefined
    })

    loadAll() {
        return this.press(({ id }) => this.wholeLoad && { ...this.wholeLoad, to: id })
    }

    private aboard: Goods = $derived.by(() =>
        plain(this.hand?.cargo ?? []).filter(({ good }) => this.canPutDown(good))
    )
    canUnload: boolean = $derived.by(() => this.aboard.length > 0)
    hasWork: boolean = $derived.by(
        () =>
            this.canUnload ||
            this.fellows.length > 0 ||
            this.within.some(({ goods }) => goods.length > 0)
    )

    putDownOne(good: Good) {
        return this.press((hand) => this.unloading(hand, [{ good, count: 1 }]))
    }

    putDownMost(good: Good) {
        return this.press((hand) =>
            this.unloading(
                hand,
                this.aboard.filter((amount) => amount.good === good)
            )
        )
    }

    putAllDown() {
        return this.press((hand) => this.unloading(hand, this.aboard))
    }

    private unloading({ id }: Transporter, goods: Goods): Move | undefined {
        const { ground } = this
        return ground === undefined ? undefined : { from: id, to: ground, goods }
    }

    private readonly presses = new PressQueue<(hand: Transporter) => Move | undefined>(() =>
        this.session.waitForVisibleTransitionSettled()
    )

    private async press(moveOf: (hand: Transporter) => Move | undefined) {
        const { session, hand, presses } = this
        if (presses.current) return presses.push(moveOf)
        if (!hand || session.busy) return
        await presses.run(moveOf, async (next) => {
            if (this.hand?.id !== hand.id) return false
            await this.move(this.hand, next(this.hand))
            return true
        })
    }

    private async move(hand: Transporter, move: Move | undefined) {
        const { session } = this
        if (!move || !this.canMove(move)) return
        const { from, to, goods, geese = 0 } = move
        const transporterId = hand.id
        const action = isAloft(hand)
            ? session.createPlayerAction(DropGoods, { transporterId, to, goods, geese })
            : session.createPlayerAction(MoveGoods, { transporterId, from, to, goods })
        await session.submit(action, {
            tile: session.focus,
            hand: transporterId,
            shore: this.ground
        })
    }
}
