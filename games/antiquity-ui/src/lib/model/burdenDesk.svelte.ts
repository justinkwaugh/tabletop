import {
    ActionType,
    GOODS,
    PlaceGraves,
    StoreGoods,
    graveChoice,
    noGoods,
    sameSquare,
    totalGoods,
    type Good,
    type GoodCounts,
    type GraveChoice,
    type Square
} from '@tabletop/antiquity'
import type { AntiquityGameSession } from './session.svelte.js'

export class BurdenDesk {
    constructor(private readonly session: AntiquityGameSession) {}

    storing: boolean = $derived.by(() => this.session.canAct(ActionType.StoreGoods))
    burying: boolean = $derived.by(() => this.session.canAct(ActionType.PlaceGraves))

    private held: GoodCounts = $derived.by(() => this.session.me?.estate.goods ?? noGoods())
    room: number = $derived.by(() =>
        Math.min(this.session.me?.estate.storageRoom() ?? 0, totalGoods(this.held))
    )
    // Nothing is kept until it is chosen, so no good is lost unseen.
    keep: GoodCounts = $derived.by(() => this.session.chosen('keep') ?? noGoods())
    kept: number = $derived.by(() => totalGoods(this.keep))

    goods: { good: Good; held: number; kept: number }[] = $derived.by(() =>
        GOODS.filter((good) => this.held[good] > 0).map((good) => ({
            good,
            held: this.held[good],
            kept: this.keep[good]
        }))
    )

    keepMore(good: Good) {
        const kept = this.keep[good]
        if (kept < this.held[good] && this.kept < this.room) this.setKept(good, kept + 1)
    }

    keepFewer(good: Good) {
        if (this.keep[good] > 0) this.setKept(good, this.keep[good] - 1)
    }

    private setKept(good: Good, count: number) {
        this.session.push('keep', { ...this.keep, [good]: count })
    }

    async store() {
        if (!this.storing || this.kept !== this.room) return
        await this.session.submit(
            this.session.createPlayerAction(StoreGoods, { keep: { ...this.keep } })
        )
    }

    due: number = $derived.by(() => (this.burying ? (this.session.me?.gravesDue ?? 0) : 0))

    private choice: GraveChoice | undefined = $derived.by(() => {
        const { me } = this.session
        return me && this.due > 0 ? graveChoice(me.estate, this.due) : undefined
    })

    forced: readonly Square[] = $derived.by(() => this.choice?.forced ?? [])
    open: readonly Square[] = $derived.by(() => this.choice?.open ?? [])
    chosen: readonly Square[] = $derived.by(() =>
        this.choice ? (this.session.chosen('squares') ?? []) : []
    )
    toChoose: number = $derived.by(() => this.choice?.toChoose ?? 0)

    pressSquare(square: Square) {
        if (!this.open.some((other) => sameSquare(other, square))) return
        const chosen = this.chosen.some((other) => sameSquare(other, square))
        if (chosen) {
            this.session.push(
                'squares',
                this.chosen.filter((other) => !sameSquare(other, square))
            )
        } else if (this.toChoose === 1) {
            this.session.choose('squares', [square])
        } else if (this.chosen.length < this.toChoose) {
            this.session.push('squares', [...this.chosen, square])
        }
    }

    async bury() {
        const { chosen } = this
        if (!this.burying || chosen.length !== this.toChoose || this.session.busy) return
        const squares = [...this.forced, ...chosen].map((square) => ({ ...square }))
        await this.session.submit(this.session.createPlayerAction(PlaceGraves, { squares }))
    }
}
