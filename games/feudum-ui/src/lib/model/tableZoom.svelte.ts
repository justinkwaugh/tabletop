import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import { TableArea } from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import type { BoardView } from './boardFocusSetting.js'
import { leastScaleOf, nextZoom, type ZoomWay } from './zoomSteps.js'

export interface ZoomedView extends BoardView {
    viewScale(): number
    revealRect(rect: BoundingBox): void
}

export interface TableZoomSetting {
    readonly view: () => ZoomedView | undefined
    readonly viewSize: () => RectangleDimensions
    readonly laidOut: () => RectangleDimensions
    readonly shown: () => TableView | undefined
    readonly moved: () => void
    /** Each wait ends the one before; with nothing to tell, none begins. */
    readonly onceRests: (told: (() => void) | undefined) => void
}

/**
 * The scaling wrapper takes a step as a place asked for, which it would come back to at a new size,
 * so it is let go once the table rests, or before its view changes size. Letting go stops a slide.
 */
export class TableZoom implements BoardView {
    private asked = false

    constructor(private readonly setting: TableZoomSetting) {}

    get steps(): boolean {
        return this.asked
    }

    next(way: ZoomWay): number | undefined {
        const scale = this.setting.view()?.viewScale()
        return scale === undefined
            ? undefined
            : nextZoom(
                  { scale, least: leastScaleOf(this.setting.viewSize(), this.setting.laidOut()) },
                  way
              )
    }

    step(way: ZoomWay) {
        const scale = this.next(way)
        const middle = this.middle()
        if (scale === undefined || !middle) {
            return
        }
        this.setting.moved()
        this.setting.view()?.focusRect(middle, {
            maxScale: scale,
            padding: { x: 0, y: 0 },
            animate: true
        })
        this.asked = true
        this.setting.onceRests(() => this.letGo())
    }

    private asksNoMore() {
        this.asked = false
        this.setting.onceRests(undefined)
    }

    /** On its way too. */
    letGo() {
        const middle = this.steps ? this.middle() : undefined
        if (middle) {
            this.setting.view()?.revealRect(middle)
        }
        this.asksNoMore()
    }

    handMoved() {
        this.asksNoMore()
    }

    focusRect(...asked: Parameters<BoardView['focusRect']>) {
        this.asksNoMore()
        this.setting.view()?.focusRect(...asked)
    }

    fitToContent(...asked: Parameters<BoardView['fitToContent']>) {
        this.asksNoMore()
        this.setting.view()?.fitToContent(...asked)
    }

    /**
     * By the view's size in whole pixels and the wrapper's own scale, not the drawn table's, whose
     * width is rounded, so each step stands where the wrapper's own would.
     */
    private middle(): BoundingBox | undefined {
        const shown = this.setting.shown()
        const scale = this.setting.view()?.viewScale()
        if (!shown || !scale) {
            return undefined
        }
        const view = this.setting.viewSize()
        const table = this.setting.laidOut()
        const across = (shown.x - TableArea.x) * shown.scale + view.width / 2
        const down = (shown.y - TableArea.y) * shown.scale + view.height / 2
        const within = (at: number, most: number) => Math.min(most, Math.max(0, at))
        return {
            x: within(across / scale, table.width),
            y: within(down / scale, table.height),
            width: 0,
            height: 0
        }
    }
}
