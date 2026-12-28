import {
    ActionType,
    DropGoods,
    MachineState,
    MoveGoods,
    contentsOf,
    countIn,
    dropProblem,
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

    ahead: string[] = $derived.by(() =>
        this.open && this.session.focus !== undefined
            ? this.session.aheadOn([this.session.focus])
            : []
    )

    private canMove({ from, to, goods, geese = 0 }: Move): boolean {
        const { session, hand } = this
        if (!this.open || !hand || !session.me) return false
        const { gameState, land } = session
        const overGround = isPlaceHolder(from) || isPlaceHolder(to)
        if (overGround && this.ahead.length > 0) return false
        const { playerId } = session.me
        if (isAloft(hand)) {
            const falling = { transporterId: hand.id, to, goods, geese }
            return from === hand.id && dropProblem(gameState, playerId, falling, land) === undefined
        }
        const move = { playerId, transporterId: hand.id, from, to, goods }
        return transferProblem(gameState, move, land) === undefined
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

    // Of the geese that fly along with a plane.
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

    private presses: ((hand: Transporter) => Move | undefined)[] | undefined

    // Presses that come while a move is still being shown count too: each waits for the one before
    // it, and does what can still be done by then.
    private async press(moveOf: (hand: Transporter) => Move | undefined) {
        const { session, hand } = this
        if (this.presses) {
            this.presses.push(moveOf)
            return
        }
        if (!hand || session.busy) return
        const presses = (this.presses = [moveOf])
        try {
            for (const next of presses) {
                if (this.hand?.id !== hand.id) return
                await this.move(this.hand, next(this.hand))
                await session.waitForVisibleTransitionSettled()
            }
        } finally {
            this.presses = undefined
        }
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
