import {
    ActionType,
    GiveUpBoats,
    MachineState,
    strandedBoats,
    tileOf,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export class DroughtDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    open: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.GivingUpBoats
    )
    boats: Transporter[] = $derived.by(() => {
        const { me, gameState, land } = this.session
        return this.open && me ? strandedBoats(gameState, me.playerId, land) : []
    })
    toGiveUp: Transporter[] = $derived.by(() =>
        this.boats.filter(({ id }) => this.session.chosen('boats')?.includes(id))
    )
    answer: string = $derived.by(() => {
        const { boats, toGiveUp } = this
        if (toGiveUp.length === 0) return boats.length > 1 ? 'Keep them all' : 'Keep it'
        return boats.length > 1 ? `Give up ${toGiveUp.length} of ${boats.length}` : 'Give it up'
    })

    tiles: TileId[] = $derived.by(() => [...new Set(this.boats.map(({ place }) => tileOf(place)))])
    tile: TileId | undefined = $derived.by(() =>
        this.tiles.length === 1 ? this.tiles[0] : undefined
    )

    toggle({ id }: Transporter) {
        const { session } = this
        if (session.busy) return
        const chosen = this.toGiveUp.map((boat) => boat.id)
        session.push(
            'boats',
            chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]
        )
    }

    async finish() {
        const { session } = this
        if (!session.canAct(ActionType.GiveUpBoats)) return
        await session.submit(
            session.createPlayerAction(GiveUpBoats, {
                transporterIds: this.toGiveUp.map(({ id }) => id)
            })
        )
    }
}
