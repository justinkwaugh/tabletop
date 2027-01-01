import { ViewRestMs, type TableView } from '$lib/utils/tableView.js'

/**
 * A crowded stand is placed afresh only once the view rests, so it never flickers between the two.
 */
export class ViewPlacer<Ground, Stand> {
    stand: Stand | undefined = $state.raw()
    private view: TableView | undefined
    private held = false
    private resting: ReturnType<typeof setTimeout> | undefined

    constructor(
        private readonly placed: (ground: Ground, view: TableView, before?: Stand) => Stand,
        private readonly crowded: (stand: Stand) => boolean
    ) {}

    see(ground: Ground, view: TableView) {
        const { view: before, stand } = this
        this.view = view
        if (before && moved(before, view)) {
            this.held ||= stand !== undefined && this.crowded(stand)
        }
        this.stand = this.placed(ground, view, this.held ? stand : undefined)
        if (this.held) {
            clearTimeout(this.resting)
            this.resting = setTimeout(() => {
                this.held = false
                this.stand = this.placed(ground, view)
            }, ViewRestMs)
        }
    }

    leave() {
        clearTimeout(this.resting)
        this.view = undefined
        this.held = false
        this.stand = undefined
    }
}

const moved = (one: TableView, other: TableView): boolean =>
    one.x !== other.x || one.y !== other.y || one.scale !== other.scale
