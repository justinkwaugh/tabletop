import {
    ActionType,
    MachineState,
    MoveGoods,
    Phase,
    isCaravan,
    isHandsFree,
    isPlaceHolder,
    plain,
    reachablePlaces,
    roomOn,
    runsUnattended,
    sinkingTiles,
    tileOf,
    totalIn,
    transferProblem,
    type Good,
    type GoodAmount,
    type Goods,
    type HolderId,
    type PlaceId,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'
import type { Shore } from './shores.js'

export class CargoDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    // Stays in hand after an Action of its own, which clears what the player chose.
    private kept: { decision: string; id: string; shore?: PlaceId; rests: boolean } | undefined =
        $state.raw()
    private stillKept = $derived.by(() =>
        this.kept?.decision === this.session.decision ? this.kept : undefined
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
        const wanted = session.chosen('hand') ?? this.stillKept?.id
        return this.fleet.find(({ id }) => id === wanted)
    })

    // Arrived, and in hand only for its load: it does not go on before the player says so, for the
    // next press on the map may be meant for another.
    rests: boolean = $derived.by(
        () => this.session.chosen('hand') === undefined && this.stillKept?.rests === true
    )

    goOn() {
        if (this.stillKept) this.kept = { ...this.stillKept, rests: false }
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
        this.kept = { decision: this.session.decision, id, shore, rests }
    }

    forget() {
        this.kept = undefined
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
        return reachablePlaces(gameState, hand.place, land).filter((place) => !land.isRiver(place))
    })
    ground: PlaceId | undefined = $derived.by(() => {
        const { hand, stillKept } = this
        const kept = stillKept?.id === hand?.id ? stillKept?.shore : undefined
        const wanted = this.session.chosen('shore') ?? kept
        return this.banks.find((place) => place === wanted) ?? this.banks.at(0)
    })

    reaches({ places }: Shore): boolean {
        return places.some((place) => this.banks.includes(place))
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

    private problem(from: HolderId, to: HolderId, goods: Goods): string | undefined {
        const { session, hand } = this
        if (!this.open || !hand || !session.me) return 'Nothing can be moved now'
        const overGround = isPlaceHolder(from) || isPlaceHolder(to)
        if (overGround && this.ahead.length > 0) return 'Somebody else comes first here'
        const { playerId } = session.me
        const move = { playerId, transporterId: hand.id, from, to, goods }
        return transferProblem(session.gameState, move, session.land)
    }

    canLoad(from: HolderId, good: Good): boolean {
        const { hand } = this
        return (
            hand !== undefined &&
            hand.id !== from &&
            this.problem(from, hand.id, [{ good, count: 1 }]) === undefined
        )
    }

    canPutDown(good: Good): boolean {
        const { hand, ground } = this
        return (
            hand !== undefined &&
            ground !== undefined &&
            this.problem(hand.id, ground, [{ good, count: 1 }]) === undefined
        )
    }

    loadOf(from: HolderId, goods: Goods): Goods {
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

    async load(from: HolderId, goods: Goods) {
        const { hand } = this
        if (hand) await this.move(from, hand.id, goods)
    }

    async putDown(goods: Goods) {
        const { hand, ground } = this
        if (hand && ground !== undefined) await this.move(hand.id, ground, goods)
    }

    // Everything that lies here and may be loaded.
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

    async loadAll() {
        if (this.wholeLoad) await this.load(this.wholeLoad.from, this.wholeLoad.goods)
    }

    private aboard: Goods = $derived.by(() =>
        plain(this.hand?.cargo ?? []).filter(({ good }) => this.canPutDown(good))
    )
    canUnload: boolean = $derived.by(() => this.aboard.length > 0)

    async putAllDown() {
        await this.putDown(this.aboard)
    }

    private async move(from: HolderId, to: HolderId, goods: Goods) {
        const { session, hand } = this
        if (!hand || goods.length === 0 || this.problem(from, to, goods) !== undefined) return
        await session.submit(
            session.createPlayerAction(MoveGoods, { transporterId: hand.id, from, to, goods }),
            { tile: session.focus, hand: hand.id, shore: this.ground }
        )
    }

    usedUnattended: boolean = $derived.by(() => {
        const { working, focus, gameState, land } = this.session
        return (
            working === Phase.Production &&
            focus !== undefined &&
            runsUnattended(gameState, focus, land)
        )
    })
}
