import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
import type { TableView } from '$lib/utils/tableView.js'
import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { GuildId } from '@tabletop/feudum'
import type { GuildSides, GuildSlide } from './guildSlide.js'
import type { HeldMap } from './heldMap.js'
import type { ViewRoom } from './packedChips.js'
import type { PayStand } from './payPlace.js'
import type { MeetingFrame, PickFrame } from './pickFrame.js'
import type { TableDrawn } from './popupAtRest.js'
import type { PopupRoom } from './popupPlacement.js'

export interface ViewOptions {
    readonly maxScale: number
    readonly padding: Point
    readonly animate: boolean
    readonly align?: 'top'
}

export interface BoardView {
    focusRect(rect: BoundingBox, options: ViewOptions): void
    fitToContent(options: { animate: boolean }): void
}

export interface BoardFocusSetting {
    readonly view: () => BoardView | undefined
    /** Px for each board unit. */
    readonly restScale: () => number
    readonly desk?: () => boolean
    /** In px; nought until it is measured. */
    readonly viewSize: () => RectangleDimensions
    readonly tableDrawn?: () => TableDrawn
    readonly held?: () => HeldMap | undefined
    /** In px. */
    readonly answerCardRoom?: () => number
    /** In px. */
    readonly handToCome?: () => number
    readonly popupRoom?: () => PopupRoom | undefined
    readonly scrollRoom?: () => ScrollRoom | undefined
    /** In px. */
    readonly handStrip?: () => number
    readonly payStands?: () => readonly PayStand[]
    readonly feedStands?: () => readonly PayStand[] | undefined
    readonly animate: () => boolean
    readonly pickFrame: () => PickFrame | undefined
    readonly flying?: () => boolean
    readonly holds?: () => GuildId | undefined
    /** `room` in px. */
    readonly restsAt?: (scale: number, room?: ViewRoom) => void
    readonly boardsAt?: (size: number) => void
    readonly sidesIn?: () => GuildSides | undefined
    readonly boardsShrink?: () => boolean
    readonly meets?: () => MeetingFrame | undefined
    /** In px. */
    readonly grownBy?: () => number
    readonly slidesTo?: (slide: GuildSlide) => void
    readonly shown?: () => TableView | undefined
    /** Each wait ends the one before; with nothing to tell, none begins. */
    readonly onceRests?: (told: (() => void) | undefined) => void
    readonly besideDawnTable?: () => ViewToCome
    readonly ringed?: () => readonly BoundingBox[]
    readonly charterRead?: () => boolean
    /** docs/hidden-information.md: whose eyes the table is drawn for. */
    readonly viewer?: () => string | undefined
    readonly position?: () => number
    readonly looksBack?: () => boolean
    readonly hold?: () => PhoneHold | undefined
    readonly veiled?: () => boolean
    readonly edgesShaded?: () => boolean
    /** In px. */
    readonly handOver?: () => number
}

/** In px. */
export interface ViewNow extends RectangleDimensions {
    readonly strip: number
}

export interface ViewToCome extends ViewNow {
    /** Px for each board unit. */
    readonly restScale: number
}

export type ScrollEnd = 'foot' | 'head'

/** In px. */
export interface ScrollRoom {
    readonly foot: number
    readonly head: number
    readonly strip: number
}
