import {
    ActionType,
    FinishFleeing,
    Flee,
    MachineState,
    MoveHome,
    goodsToSave,
    isEndangered,
    newHomes,
    refuges,
    rescuersOf,
    roomOn,
    tileOf,
    type PlaceId,
    type Position,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export class FloodDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    open: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.Fleeing
    )
    private endangered: Transporter[] = $derived.by(() =>
        this.open
            ? this.session.cargo.fleet.filter((one) => isEndangered(this.session.gameState, one))
            : []
    )
    canBeSaved: Transporter[] = $derived.by(() =>
        this.endangered.filter((one) => this.refugesOf(one).length + this.boatsFor(one).length > 0)
    )
    lost: Transporter[] = $derived.by(() =>
        this.endangered.filter((one) => !this.canBeSaved.includes(one))
    )

    private refugesOf(transporter: Transporter): Position[] {
        return refuges(this.session.gameState, transporter, this.session.land)
    }

    boatsFor(transporter: Transporter): Transporter[] {
        return rescuersOf(this.session.gameState, transporter, this.session.land)
    }

    private carriers: Transporter[] = $derived.by(() => {
        if (!this.open) return []
        const { gameState, land, cargo } = this.session
        return cargo.fleet.filter((one) => goodsToSave(gameState, one, land).length > 0)
    })
    canSaveGoods: Transporter[] = $derived.by(() => this.carriers.filter((one) => roomOn(one) > 0))
    canSwapGoods: boolean = $derived.by(() => this.carriers.length > 0)
    saviors: Transporter[] = $derived.by(() => [
        ...new Set([...this.canBeSaved, ...this.canSaveGoods])
    ])

    private newHomes: PlaceId[] = $derived.by(() => {
        const { me, gameState, land } = this.session
        return this.open && me ? newHomes(gameState, me.playerId, land) : []
    })
    canMoveHome: boolean = $derived.by(() => this.newHomes.length > 0)
    movingHome: boolean = $derived.by(
        () =>
            this.canMoveHome &&
            (this.session.chosen('mode')?.kind === 'home' || this.saviors.length === 0)
    )
    homes: PlaceId[] = $derived.by(() => (this.movingHome ? this.newHomes : []))

    toggleHome() {
        const { session } = this
        if (this.saviors.length === 0) return
        session.choose('mode', this.movingHome ? undefined : { kind: 'home' })
    }

    refuges: Position[] = $derived.by(() => {
        const { hand } = this.session.cargo
        return this.open && hand && !this.movingHome ? this.refugesOf(hand) : []
    })
    toUnload: Transporter[] = $derived.by(() => {
        const { cargo, movement } = this.session
        const { hand } = cargo
        if (!this.open || !hand || this.refuges.length + movement.carriers.length > 0) return []
        const [boat] = this.boatsFor(hand).toSorted((a, b) => a.cargo.length - b.cargo.length)
        return boat ? [hand, boat].filter(({ cargo: load }) => load.length > 0) : []
    })

    left: number = $derived.by(() => this.saviors.length + Number(this.canMoveHome))
    tiles: TileId[] = $derived.by(() => this.saviors.map(({ place }) => tileOf(place)))
    tile: TileId | undefined = $derived.by(() => {
        const [first, ...others] = new Set(this.tiles)
        return others.length === 0 ? first : undefined
    })

    async flee(to: Position) {
        const { session } = this
        const { hand } = session.cargo
        if (!hand || !session.canAct(ActionType.Flee)) return
        await session.submit(
            session.createPlayerAction(Flee, { transporterId: hand.id, to: { ...to } }),
            { tile: undefined }
        )
    }

    async moveHome(to: PlaceId) {
        const { session } = this
        if (!session.canAct(ActionType.MoveHome) || !this.homes.includes(to)) return
        await session.submit(session.createPlayerAction(MoveHome, { to }), { tile: undefined })
    }

    async finish() {
        const { session } = this
        if (!session.canAct(ActionType.FinishFleeing)) return
        await session.submit(session.createPlayerAction(FinishFleeing, {}), { tile: undefined })
    }
}
