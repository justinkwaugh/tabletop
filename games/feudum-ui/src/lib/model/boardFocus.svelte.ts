import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
import {
    GuildAreaWidth,
    MapArea,
    Rider,
    SpaceRingFrame,
    TableArea
} from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { GuildId } from '@tabletop/feudum'
import { untrack } from 'svelte'
import type {
    BoardFocusSetting,
    ScrollEnd,
    ViewNow,
    ViewOptions,
    ViewToCome
} from './boardFocusSetting.js'
import type { BoardTarget } from './boardOffer.js'
import { holds, middleOf, overlapOf, squareAround } from './boxes.js'
import type { CharterMap } from './charterPlace.js'
import { PressPixels } from './chipSize.js'
import { clearCorner } from './clearView.js'
import { ViewAlong, type DeskView, type TableAlong, type WalkedPiece } from './dawnView.js'
import type { GlowColumns, GlowSource } from './edgeGlows.js'
import {
    betweenSides,
    columnsOf,
    GuildsDown,
    guildSlideOf,
    InPlace,
    MeetingShare,
    outOfSight,
    sidesFit,
    sizeAbreast,
    sizeClearOf,
    slidTo,
    smallSizeOf,
    smallSlideOf,
    type GuildSides,
    type GuildSlide
} from './guildSlide.js'
import {
    heldDown,
    onTheTable,
    pastEachEdge,
    shortestSlide,
    type FrameRoom,
    type HeldMap,
    type KeptWhole,
    type MapWindow
} from './heldMap.js'
import {
    cornerOf,
    EndsTried,
    FirstEnds,
    headOf,
    isIn,
    isSameColumns,
    isSamePlaces,
    isSameView,
    leftOf,
    placedWith,
    SamePlace,
    ScaleMatch,
    ScrollEnds,
    type AskedPlace,
    type ForCharter,
    type HandsPick,
    type HeldPlace,
    type LeftHere,
    type LookedAtWhole,
    type OpenPopup,
    type PhoneFrame,
    type RestsFor,
    type RingedView,
    type Stood,
    type UprightPick,
    type ViewEnds
} from './heldPlace.js'
import { TargetRoom, unionOfBoxes, type ViewRoom } from './packedChips.js'
import {
    payClearing,
    payPlaceOf,
    samePayPlace,
    sameStand,
    type PayClear,
    type PayClearing,
    type PayPlace,
    type PayStand
} from './payPlace.js'
import {
    grownFrame,
    SidesApart,
    spaceAt,
    unionOf,
    type MeetingFrame,
    type PickFrame
} from './pickFrame.js'
import { placedWindow, type PickPlace } from './pickPlace.js'
import { viewAtRest } from './popupAtRest.js'
import { slidToShow, type PopupDown, type PopupRoom } from './popupPlacement.js'
import { isBetter, MeasuredOff, mostKept, Nudge, type PopupSlide } from './popupSlide.js'
import { zoomRowBandOf } from './restScale.js'
import { PieceFrame } from './spaceChips.js'
import { stageView, type SeenTab, type StageView, type TableShown } from './stageView.js'
import {
    CornerRowBand,
    CornerRowHeight,
    CornerRowWidth,
    FramePadding,
    LitEdge,
    pastThePadding,
    toTheEdge
} from './viewEdges.js'
import { forAWalk, leftToCome, WalkEdge, type WalkAlong } from './viewWalk.js'

const PopupRoomGap = 8

const SpaceApart = 4

export class BoardFocus {
    resting = $state(true)
    boardsIn = $state(false)
    scrollEnd: ScrollEnd = $state('foot')
    pay: PayPlace | undefined = $state.raw()
    boardsSize = $state(1)
    unseen: readonly GlowSource[] = $state.raw([])
    boardColumns: GlowColumns = $state.raw({})
    private sought: { readonly key: string; readonly index: number } | undefined
    private spacesAt: { readonly boxes: readonly BoundingBox[]; readonly middle: Point } | undefined
    private keptIn: BoundingBox | undefined
    private spacesPast = $state(false)
    carriesBoards = $state(false)
    private place: HeldPlace | undefined
    private touched = false
    private refitted = false
    get rests(): TableView | undefined {
        return this.restsIn
    }
    private restsIn: TableView | undefined = $state.raw()
    private goesToRestIn(rests: TableView | undefined) {
        this.restsIn = rests
        this.setting.onceRests?.(rests && (() => this.viewStands()))
    }
    private goesTo: TableView | undefined
    /** A finger holds the view where it stopped its slide: nothing slides it till that lifts. */
    private stopped = false
    private turnSeen = -1
    private framedKey: string | undefined
    private whole: LookedAtWhole | undefined
    private held: { readonly guild: GuildId; readonly frame: PickFrame | undefined } | undefined
    private slidFrom: TableView | undefined
    private stageStays = false
    private left: LeftHere | undefined
    private readonly stoodIn = new Map<string, Stood>()
    private standsAgainFor: string | undefined
    private lookedBack = false
    private heldAs: PhoneHold | undefined
    private comesTo: TableView | undefined
    private walked: BoundingBox | undefined
    private walk: WalkAlong | undefined
    private walkKept = false
    private pickFrom: UprightPick | undefined
    private lifted: number | undefined = $state.raw()
    private handKeeps = false
    private forCharter: ForCharter | undefined
    private fromCharter: ForCharter | undefined
    private waits: (ForCharter & { readonly at: TableView }) | undefined
    private placedAnew = false
    private atOnce = false
    private refits = $state(0)
    private cleared: { readonly asked: string; readonly found: PayClearing } | undefined
    private readonly pickKey = $derived.by(() => this.setting.pickFrame()?.key)
    private readonly holding = $derived.by(() => this.setting.holds?.())
    private readonly flying = $derived.by(() => this.setting.flying?.() ?? false)
    readonly popupAnchor = $derived.by(() => this.setting.pickFrame()?.popupAnchor)
    private popupLeft: BoardTarget | undefined
    private handsPick: HandsPick | undefined
    private taken: PickFrame | undefined
    framed: PickFrame | undefined = $derived.by(() => {
        void this.pickKey
        const guild = this.holding
        if (this.flying) {
            return this.taken
        }
        return untrack(() => {
            this.taken = this.frameNow(guild)
            return this.taken
        })
    })

    constructor(private readonly setting: BoardFocusSetting) {}

    get footRoom(): number {
        return this.lifted ?? 0
    }

    private get animates(): boolean {
        return !this.atOnce && this.setting.animate()
    }

    private frameNow(guild: GuildId | undefined): PickFrame | undefined {
        if (guild === undefined) {
            this.held = undefined
            return this.setting.pickFrame()
        }
        if (this.held?.guild !== guild) {
            this.held = { guild, frame: grownFrame(this.setting.pickFrame(), guild) }
        }
        return this.held.frame
    }

    private popupTakes(
        held: HeldMap | undefined,
        { popupAnchor, popupStands, strip }: AskedPlace
    ): boolean {
        if (popupAnchor === undefined) {
            this.popupLeft = undefined
            return false
        }
        const says = held && strip === 0 ? popupStands : true
        const { scale } = this.setting.shown?.() ?? {}
        const { owes, keepsView } = this.setting.pickFrame() ?? {}
        const own = held?.scale ?? this.setting.restScale()
        return (
            !this.resting &&
            !owes &&
            !keepsView &&
            popupAnchor !== this.popupLeft &&
            says !== undefined &&
            scale !== undefined &&
            Math.abs(scale / own - 1) <= ScaleMatch
        )
    }

    private asItStands(framed: PickFrame): PickFrame {
        const now = this.held ? undefined : this.setting.pickFrame()
        return now?.key === framed.key ? now : framed
    }

    settle() {
        const asked = this.asked()
        untrack(() => this.settleFor(asked))
    }

    private asked(): AskedPlace {
        const { setting } = this
        const held = setting.held?.()
        const boxes = setting.ringed?.() ?? []
        return {
            framed: this.framed,
            popupAnchor: this.popupAnchor,
            popupStands: setting.popupRoom?.()?.stands,
            flying: this.flying,
            charterRead: setting.charterRead?.() ?? false,
            veiled: setting.veiled?.() ?? false,
            looksBack: setting.looksBack?.() ?? false,
            viewer: setting.viewer?.(),
            sides: setting.sidesIn?.(),
            scroll: setting.scrollRoom?.(),
            strip: this.handStrip,
            pay: setting.payStands?.() ?? [],
            feed: setting.feedStands?.() ?? [],
            ringed:
                boxes.length > 0
                    ? { boxes, size: setting.viewSize(), rest: setting.restScale() }
                    : undefined,
            view: held && setting.view(),
            turn: held?.turn
        }
    }

    private settleFor(asked: AskedPlace) {
        if (this.stopped || asked.charterRead) {
            if (!asked.flying) {
                this.waits = undefined
            }
            return
        }
        this.leaveCharter(asked.viewer)
        this.settleView(asked)
    }

    private leaveToHand() {
        this.resting = false
        this.leaveThePick()
        if (this.pickFrom) {
            this.pickFrom = { ...this.pickFrom, popup: undefined, closed: undefined }
        }
    }

    private leaveThePick() {
        this.framed = undefined
        this.taken = undefined
        this.handsPick = undefined
    }

    private settleView(asked: AskedPlace) {
        const { popupAnchor, sides } = asked
        if (!asked.scroll) {
            this.scrollEnd = 'foot'
        }
        this.standPay(asked.pay)
        this.leaveOldPlace(asked.looksBack)
        const held = this.setting.held?.()
        if (!held) {
            this.place = undefined
        }
        this.waitToStandAgain(asked.looksBack)
        if (asked.flying && !(held && !this.place)) {
            this.keepRinged(asked.ringed, held !== undefined)
            return
        }
        this.leaveWalk()
        const comes = this.comesTo
        this.slideBack()
        if (this.standsAgain(held, asked)) {
            return
        }
        const view = this.setting.view()
        const animate = this.animates
        const byHand = !this.resting
        const popupTakes = this.popupTakes(held, asked)
        if (popupTakes && !this.framed) {
            this.taken = this.frameNow(this.holding)
            this.framed = this.taken
            this.handsPick = this.framed && {
                key: this.framed.key,
                from: this.goesTo ?? this.setting.shown?.()
            }
        }
        const key = this.framed?.key
        if (key !== this.handsPick?.key) {
            this.handsPick = undefined
        }
        const isHandsAgain = this.handsPick !== undefined && !popupAnchor
        const takes = held ? !(held.watches && byHand) : !this.framed?.keepsView
        if (key !== undefined && (key !== this.framedKey || popupTakes) && takes) {
            this.resting = true
        }
        this.framedKey = key
        if (this.holdsUnderWrits(asked, held)) {
            return
        }
        if (held || this.framed || byHand) {
            this.left = undefined
        }
        const isLeftOpen = key === undefined && byHand && this.pickFrom?.key === this.pickKey
        if (held || (key === undefined && !isLeftOpen)) {
            this.pickFrom = undefined
        }
        if (!sides) {
            this.sought = undefined
            this.unseen = []
            this.boardColumns = {}
            this.spacesPast = false
            this.carriesBoards = false
        }
        if (this.boardsIn && this.meets && !this.resting) {
            return
        }
        if (held) {
            this.lifted = undefined
        }
        if (held) {
            this.holdMap(held, asked, byHand)
            if (isHandsAgain) {
                this.leaveToHand()
            }
            return
        }
        this.boardsIn = sides !== undefined && this.standBoards(sides)
        if (this.boardsIn) {
            return
        }
        this.standBoardsAt(1)
        this.setting.slidesTo?.(InPlace)
        const framed = this.framed && this.asItStands(this.framed)
        if (framed?.keepsView) {
            this.keepView(framed)
        } else if (framed) {
            const stood = this.goesTo ?? comes ?? this.setting.shown?.()
            this.slideToPick(framed, byHand, stood, asked.feed)
            if (isHandsAgain) {
                this.leaveToHand()
            }
        } else if (this.resting && this.isLeftHere()) {
            this.standAsLeft()
        } else if (this.resting) {
            const rest = this.isDesk ? undefined : this.atRest
            const shown = this.setting.shown?.()
            // A view that stands there already makes no move, so nothing would end one.
            this.comesTo = rest && shown && isSameView(shown, rest) ? undefined : rest
            if (this.lifted !== undefined && rest) {
                // Fitted with the deeper band still under it, the table would come out smaller.
                this.cornerTo(rest, rest)
                return
            }
            this.goesTo = undefined
            this.goesToRestIn(undefined)
            view?.fitToContent({ animate })
        }
    }

    private holdsUnderWrits({ sides, veiled }: AskedPlace, held: HeldMap | undefined): boolean {
        this.placedAnew = veiled && (this.placedAnew || this.framed !== undefined)
        const placed = !held || this.place !== undefined
        return veiled && placed && !this.placedAnew && !this.boardsIn && sides === undefined
    }

    private get isDesk(): boolean {
        return this.setting.desk?.() ?? false
    }

    private get atRest(): TableView | undefined {
        const table = this.setting.tableDrawn?.()
        const middle = { x: TableArea.width / 2, y: TableArea.height / 2, width: 0, height: 0 }
        return (
            table &&
            viewAtRest(
                { rect: middle, maxScale: this.setting.restScale(), padding: { x: 0, y: 0 } },
                this.setting.viewSize(),
                table
            )
        )
    }

    private slideToPick(
        framed: PickFrame,
        byHand: boolean,
        stood: TableView | undefined,
        feed: readonly PayStand[]
    ) {
        const scale = this.setting.restScale()
        const isMeasured = scale > 0 && this.setting.viewSize().width > 0
        if (this.isDesk || !isMeasured) {
            // The drawn table starts at its own corner, not the board's, so the frame moves with
            // it.
            const { x, y, width, height } = this.withPopup(this.deskShows(framed, scale), scale)
            if (scale > 0 && framed.at) {
                this.setting.restsAt?.(scale)
            }
            this.turnTo(
                { x: x - TableArea.x, y: y - TableArea.y, width, height },
                { maxScale: scale, padding: { x: 0, y: 0 }, animate: this.animates }
            )
            return
        }
        const window = this.windowAt(scale)
        const size = this.setting.viewSize()
        const { key, standsIn } = framed
        const { popupAnchor: anchor, pickFrom } = this
        const was = byHand && pickFrom?.key !== key ? undefined : pickFrom
        const goesOn = !byHand && was?.key === key ? was : undefined
        const closes = anchor || byHand ? undefined : was?.popup
        const closed = closes ?? (anchor ? undefined : goesOn?.closed)
        const again = this.asItOpened(closed, key, size)
        const now = stood
            ? headOf(stood, stood)
            : { x: TableArea.x + TableArea.width / 2, y: TableArea.y }
        const at = goesOn?.at ?? closes?.from ?? now
        const popup =
            goesOn?.popup?.anchor === anchor
                ? goesOn?.popup
                : anchor && {
                      anchor,
                      from: now,
                      over: was && { key: was.key, size: was.size, packed: was.packed }
                  }
        const cornerAt = (from: Point) => onTheTable(cornerOf(from, window), window)
        const stays =
            again ??
            (popup?.over && this.besideThePopup(framed, cornerAt(popup.from), window, was?.packed))
        const slid = stays ?? this.phoneFrame(framed, cornerAt(at), window)
        const { corner, packed, scrollEnd } = slid
        this.pickFrom = { key, at, size, packed, popup, closed }
        this.setting.restsAt?.(scale, packed)
        this.scrollEnd = scrollEnd
        const clear =
            standsIn && !stays
                ? this.cornerClear(framed, feed, corner, window, (to) => onTheTable(to, window))
                : corner
        this.cornerTo(clear, window)
    }

    private liftOver(to: Point, scale: number) {
        const height = this.setting.viewSize().height / scale
        if (this.isDesk || this.setting.held?.() || !this.passesBand(to, { height, scale })) {
            return
        }
        // A dawn's first step goes up before its table lies there to be measured.
        const asked = to.y + height - TableArea.y - TableArea.height
        this.lifted = Math.max(asked, this.handStrip / scale, this.lifted ?? 0)
    }

    /** By more than a pixel: a drawn view is measured to about that. */
    private passesBand({ y }: Point, { height, scale }: Pick<MapWindow, 'height' | 'scale'>) {
        const foot = TableArea.y + TableArea.height + zoomRowBandOf('upright')
        return y + height > foot + 1 / scale
    }

    private asItOpened(
        closed: OpenPopup | undefined,
        key: string | undefined,
        size: RectangleDimensions
    ): PhoneFrame | undefined {
        const over = closed?.over
        return closed &&
            over &&
            over.key === key &&
            over.size.width === size.width &&
            over.size.height === size.height
            ? {
                  corner: cornerOf(closed.from, this.windowNow),
                  packed: over.packed,
                  scrollEnd: FirstEnds.scroll
              }
            : undefined
    }

    private turnTo(rect: BoundingBox, asked: ViewOptions) {
        const view = this.setting.view()
        const table = this.setting.tableDrawn?.()
        const rests =
            view && table && viewAtRest({ rect, ...asked }, this.setting.viewSize(), table)
        // Asked again for the place it goes to already, the view would start its slide over.
        if (rests && this.goesTo && isSameView(rests, this.goesTo)) {
            return
        }
        this.stopped = false
        this.goesTo = rests
        this.goesToRestIn(rests)
        if (rests && this.fromCharter && !isSameView(rests, this.fromCharter.from)) {
            this.fromCharter = undefined
        }
        view?.focusRect(rect, asked)
    }

    private holdMap(
        held: HeldMap,
        { view, turn, sides, feed, popupAnchor: anchor }: AskedPlace,
        byHand: boolean
    ) {
        const size = this.setting.viewSize()
        if (!view || !(size.width > 0 && size.height > 0)) {
            return
        }
        const { scale } = held
        const window = this.windowAt(scale)
        const { place, framedKey: key } = this
        const opens =
            !place || (place.by === 'open' && place.key === key && place.actions === held.actions)
        const begins = turn !== undefined && turn > this.turnSeen
        this.turnSeen = Math.max(this.turnSeen, turn ?? -1)
        this.resting ||= opens || begins
        if (!this.resting) {
            this.boardsIn = false
            return
        }
        const back = this.whole !== undefined
        this.whole = undefined
        const moved = byHand && !back
        const resized =
            place?.by === 'turn' &&
            turn !== undefined &&
            (place.size.width !== size.width || place.size.height !== size.height)
        const goesOn =
            place &&
            !opens &&
            !begins &&
            !byHand &&
            !back &&
            place.key === key &&
            place.actions === held.actions
        const popupOf = !opens && !begins && !byHand && !back && !anchor ? place?.popup : undefined
        const closes = key !== undefined || popupOf?.walked ? popupOf : undefined
        const closed = closes ?? (goesOn && !anchor ? place.closed : undefined)
        const short =
            place !== undefined && !back && this.touched && this.standsShort(place, held, window)
        const asDrawn = moved || (short && !goesOn)
        const stood = closes
            ? cornerOf(closes.from, window)
            : place && !opens
              ? this.cornerNow(place, held, window, asDrawn)
              : undefined
        let corner =
            !stood || begins || resized ? this.restCorner(held.pawns, window, stood) : stood
        const unslid = corner === stood && !asDrawn ? place?.unslid : undefined
        this.boardsSize = opens || !this.boardsIn ? 1 : this.boardsSize
        this.boardsIn = sides !== undefined && this.sizeSmallBoards(sides, window, opens)
        const spaces = this.boardsIn && (opens || !this.held) ? this.spacesFrame() : undefined
        const framed = this.boardsIn ? spaces : this.framed && this.asItStands(this.framed)
        const from = goesOn ? place.from : headOf(corner, window)
        const popup =
            goesOn && place.popup?.anchor === anchor
                ? place.popup
                : anchor && {
                      anchor,
                      from: headOf((moved && this.handsCorner(held, window)) || corner, window),
                      over:
                          !opens && !begins && place?.key !== undefined
                              ? { key: place.key, size: place.size, packed: place.packed }
                              : undefined
                  }
        if (!this.boardsIn) {
            this.standBoardsAt(1)
            this.setting.slidesTo?.(InPlace)
        }
        const beside =
            framed && popup?.over
                ? this.besideThePopup(
                      framed,
                      onTheTable(cornerOf(popup.from, window), window),
                      window,
                      place?.packed
                  )
                : undefined
        const asItStood = this.asItOpened(closed, key, size)
        const slid =
            framed &&
            (asItStood ?? beside ?? this.phoneFrame(framed, cornerOf(from, window), window))
        const packed = slid ? slid.packed : undefined
        this.setting.restsAt?.(scale, packed)
        this.scrollEnd = slid ? slid.scrollEnd : 'foot'
        corner = slid ? slid.corner : corner
        if (framed && framed.standsIn && !beside && !asItStood) {
            corner = this.cornerClear(framed, feed, corner, window, (at) => onTheTable(at, window))
        }
        if (framed?.leaves) {
            corner = this.overTheRowToCome(framed.leaves, corner, window)
        }
        if (sides && this.boardsIn) {
            corner = spaces ? this.cuttingNone(corner, window, packed) : corner
            this.slideSides(sides, { ...corner, width: window.width, height: window.height })
            this.lookForSpaces({ ...corner, ...window }, packed)
        }
        const still = place && !opens && !begins && !framed && place.by === 'turn'
        const stands = headOf(corner, window)
        const isBare = framed === undefined && !this.boardsIn
        const placed = isBare ? this.overTheFoot({ at: stands, unslid }, window) : { at: stands }
        const { at } = placed
        this.place = {
            ...placed,
            from,
            by: opens ? 'open' : (begins && !framed) || still ? 'turn' : 'slide',
            key,
            actions: held.actions,
            size,
            scale,
            packed,
            popup,
            closed
        }
        const goesThere =
            place &&
            !opens &&
            !byHand &&
            !back &&
            !short &&
            !this.refitted &&
            place.scale === scale &&
            place.size.width === size.width &&
            place.size.height === size.height &&
            Math.hypot(place.at.x - at.x, place.at.y - at.y) < SamePlace
        this.touched = false
        this.refitted = false
        if (goesThere) {
            return
        }
        this.goesTo = undefined
        const slides = !opens || this.fromCharter !== undefined
        this.standAt(at, scale, slides && this.animates)
    }

    private standAt(at: Point, scale: number, animate: boolean) {
        this.turnTo(...placedWith(at, scale, animate))
    }

    private keepView(frame: PickFrame) {
        const shown = this.setting.shown?.()
        if (!shown) {
            return
        }
        const rest = this.restNotDrawn(shown)
        const scale = rest ?? shown.scale
        const size = this.setting.viewSize()
        const asItRests: MapWindow = {
            width: size.width / scale,
            height: size.height / scale,
            scale,
            inside: FramePadding,
            pastFoot: Math.max(CornerRowBand, this.handStrip)
        }
        const middle = shown.x + shown.width / 2
        const from =
            rest === undefined
                ? shown
                : onTheTable({ x: middle - asItRests.width / 2, y: shown.y }, asItRests)
        const to = this.nearestSlide(frame, from, asItRests)
        this.setting.restsAt?.(scale)
        if (to !== shown) {
            this.cornerTo(to, asItRests)
        }
    }

    private nearestSlide(frame: PickFrame, from: Point, window: MapWindow): Point {
        const slides = (rooms: readonly FrameRoom[], inside: Point) =>
            (frame.place?.(window.scale).lit ?? []).flatMap(
                ({ box }) => shortestSlide(from, box, rooms, { ...window, inside }) ?? []
            )
        const edge = { x: LitEdge, y: LitEdge }
        if (slides(this.litRooms(FirstEnds), edge).includes(from)) {
            return from
        }
        const far = ({ x, y }: Point) => Math.hypot(x - from.x, y - from.y)
        const [nearest] = slides(this.frameRooms(FirstEnds), FramePadding).toSorted(
            (a, b) => far(a) - far(b)
        )
        return nearest ?? from
    }

    private get windowNow(): MapWindow {
        return this.windowAt(this.setting.held?.()?.scale ?? this.setting.restScale())
    }

    private windowAt(scale: number): MapWindow {
        const { width, height } = this.setting.viewSize()
        return {
            width: width / scale,
            height: height / scale,
            scale,
            inside: FramePadding,
            pastFoot: this.setting.held?.()
                ? Math.max(CornerRowBand, this.handStrip)
                : Math.max(zoomRowBandOf('upright') * scale, this.handStrip)
        }
    }

    showWhole() {
        const held = this.setting.held?.()
        const { place } = this
        if (!held || !place) {
            return
        }
        const rested = this.whole?.rested ?? this.resting
        const window = this.windowAt(held.scale)
        const at = this.whole
            ? place.at
            : headOf(this.cornerNow(place, held, window, !rested), window)
        this.handMoved()
        this.place = { ...place, at, unslid: rested ? place.unslid : undefined, by: 'slide' }
        this.whole = { rested }
        this.turnTo(
            { x: 0, y: 0, width: TableArea.width, height: TableArea.height },
            {
                maxScale: held.scale,
                padding: { x: 0, y: 0 },
                animate: this.setting.animate(),
                align: 'top'
            }
        )
    }

    showMap(): boolean {
        const held = this.setting.held?.()
        if (!this.whole || !held || !this.place) {
            return false
        }
        this.place = this.placeToCome(this.whole, this.place, held)
        this.resting = this.whole.rested
        this.whole = undefined
        this.standAt(this.place.at, held.scale, this.setting.animate())
        return true
    }

    private placeToCome(
        { rested }: LookedAtWhole,
        place: HeldPlace,
        { scale }: HeldMap
    ): HeldPlace {
        return rested ? { ...place, ...this.overTheFoot(place, this.windowAt(scale)) } : place
    }

    private mapToCome(): TableView | undefined {
        const held = this.setting.held?.()
        if (!this.whole || !held || !this.place) {
            return undefined
        }
        const { scale } = held
        const { at } = this.placeToCome(this.whole, this.place, held)
        const size = this.setting.viewSize()
        const width = size.width / scale
        return { x: at.x - width / 2, y: at.y, width, height: size.height / scale, scale }
    }

    showAct(places: readonly BoundingBox[]): boolean {
        const held = this.setting.held?.()
        const { place } = this
        const last = places.at(-1)
        const keeps =
            !held?.watches ||
            !this.resting ||
            this.stopped ||
            this.boardsIn ||
            this.setting.charterRead?.()
        if (keeps || !place || !last) {
            return false
        }
        const window = this.windowAt(held.scale)
        const from = cornerOf(place.at, window)
        const rooms = this.frameRooms(FirstEnds)
        const [whole] = places.flatMap((box) => shortestSlide(from, box, rooms, window) ?? [])
        const to =
            whole ?? this.placedAt({ anchors: [last], lit: [] }, held.scale, FirstEnds, { from })
        const at = headOf(to, window)
        if (Math.hypot(at.x - place.at.x, at.y - place.at.y) < SamePlace) {
            return false
        }
        this.place = { ...place, at, unslid: undefined, from: at, by: 'slide' }
        this.standAt(at, held.scale, this.setting.animate())
        return true
    }

    /** A view sized anew on the way starts its slide over, so what it was sent to doesn't tell. */
    isComing(): boolean {
        const { place } = this
        const held = this.setting.held?.()
        const shown = this.setting.shown?.()
        const table = this.setting.tableDrawn?.()
        if (this.stopped || !place || !held || !shown || !table) {
            return false
        }
        const [rect, asked] = placedWith(place.at, held.scale, false)
        const rests = viewAtRest({ rect, ...asked }, this.setting.viewSize(), table)
        return rests !== undefined && !isSameView(shown, rests)
    }

    private standsShort({ at }: HeldPlace, held: HeldMap, { height, scale }: MapWindow): boolean {
        const middle = held.shows?.()
        return (
            middle !== undefined &&
            Math.hypot(middle.x - at.x, middle.y - height / 2 - at.y) * scale > 1
        )
    }

    private standBoardsAt(size: number) {
        this.boardsSize = size
        this.setting.boardsAt?.(size)
    }

    private cornerNow(place: HeldPlace, held: HeldMap, window: MapWindow, byHand: boolean): Point {
        const left = byHand ? this.handsCorner(held, window) : undefined
        return left
            ? onTheTable(left, window)
            : cornerOf(place.unslid ? this.overTheFoot(place, window).at : place.at, window)
    }

    private handsCorner(held: HeldMap, window: MapWindow): Point | undefined {
        const middle = held.shows?.()
        return middle && { x: middle.x - window.width / 2, y: middle.y - window.height / 2 }
    }

    /** R-3.14.2 */
    private overTheRowToCome(leaves: BoundingBox, corner: Point, window: MapWindow): Point {
        const { scale, height } = window
        const hand = this.setting.handToCome?.() ?? 0
        const lowest = corner.y + height - (hand + CornerRowBand) / scale
        const past = leaves.y + leaves.height - lowest
        const isByTheRow = leaves.x < corner.x + CornerRowWidth / scale
        return hand > 0 && isByTheRow && past > 0
            ? onTheTable({ x: corner.x, y: corner.y + past }, window)
            : corner
    }

    private overTheFoot(
        { at, unslid = at }: Pick<HeldPlace, 'at' | 'unslid'>,
        window: MapWindow
    ): Pick<HeldPlace, 'at' | 'unslid'> {
        const to = headOf(onTheTable(cornerOf(unslid, window), window), window)
        const slides = Math.hypot(to.x - unslid.x, to.y - unslid.y) > SamePlace
        return slides ? { at: to, unslid } : { at: unslid }
    }

    private restCorner(pawns: readonly BoundingBox[], window: MapWindow, from?: Point): Point {
        if (pawns.length === 0) {
            const middle = {
                x: MapArea.x + (MapArea.width - window.width) / 2,
                y: MapArea.y + (MapArea.height - window.height) / 2
            }
            return from ?? onTheTable(middle, window)
        }
        const lit = pawns.map((box) => ({ box, own: true }))
        const best = this.placedAt({ anchors: [], lit }, window.scale, FirstEnds, { strip: 0 })
        const row = {
            width: CornerRowWidth / window.scale,
            height: CornerRowHeight / window.scale
        }
        const seenFrom = ({ x, y }: Point) =>
            pawns.filter(
                (box) =>
                    box.x >= x &&
                    box.y >= y &&
                    box.x + box.width <= x + window.width &&
                    box.y + box.height <= y + window.height &&
                    !(box.x < x + row.width && box.y + box.height > y + window.height - row.height)
            ).length
        return from && seenFrom(from) >= seenFrom(best) ? from : { x: best.x, y: best.y }
    }

    private sizeSmallBoards(sides: GuildSides, window: MapWindow, opens: boolean): boolean {
        const grown = opens && this.held ? (this.setting.grownBy?.() ?? 0) : 0
        const size = smallSizeOf(window.height - (window.pastFoot + grown) / window.scale)
        const drawn = Math.min(this.boardsSize, size)
        if (!(drawn > 0 && sidesFit(sides, window.width / drawn))) {
            return false
        }
        this.standBoardsAt(drawn)
        return true
    }

    private slideSides(sides: GuildSides, shown: BoundingBox) {
        this.setting.slidesTo?.(this.slideOf(sides, shown))
    }

    private slideOf(sides: GuildSides, shown: BoundingBox): GuildSlide {
        return this.setting.held?.()
            ? smallSlideOf(sides, shown, this.boardsSize)
            : guildSlideOf(sides, shown, this.boardsSize)
    }

    /** R-3.16.3 */
    private spacesFrame(): PickFrame | undefined {
        const { meets } = this
        if (!meets) {
            return undefined
        }
        const { key, rect, at, clear } = meets
        const place = (scale: number, room?: ViewRoom): PickPlace => {
            const [first, ...rest] = this.soughtFirst(meets.boxes(scale, room))
            return {
                anchors: first ? [first] : [],
                picked: [],
                lit: rest.map((box) => ({ box, own: true }))
            }
        }
        return { key, rect, at, clear, place }
    }

    private get meets(): MeetingFrame | undefined {
        return this.setting.sidesIn?.() ? this.setting.meets?.() : undefined
    }

    private get soughtIndex(): number {
        return this.sought && this.sought.key === this.meets?.key ? this.sought.index : 0
    }

    private soughtFirst(boxes: readonly BoundingBox[]): readonly BoundingBox[] {
        const at = this.soughtIndex
        return [...boxes.slice(at, at + 1), ...boxes.filter((_, index) => index !== at)]
    }

    private cuttingNone(corner: Point, window: MapWindow, packed?: ViewRoom): Point {
        const [first, ...rest] = this.soughtFirst(this.meets?.boxes(window.scale, packed) ?? [])
        const cutFrom = ({ x, y }: Point) =>
            rest.filter((box) => {
                const shown = { x, y, width: window.width, height: window.height }
                return overlapOf(shown, box) > 0 && !holds(shown, box)
            })
        const cut = cutFrom(corner)
        if (!first || cut.length === 0) {
            return corner
        }
        const view = { ...window, inside: { x: LitEdge, y: LitEdge } }
        const ways = cut.reduce<KeptWhole[][]>(
            (some, box) =>
                some.flatMap((way) => pastEachEdge(box, view).map((past) => [...way, past])),
            [[]]
        )
        const far = ({ x, y }: Point) => Math.hypot(x - corner.x, y - corner.y)
        const [nearest] = ways
            .flatMap(
                (way) => shortestSlide(corner, first, this.litRooms(FirstEnds), view, way) ?? []
            )
            .filter((to) => cutFrom(to).length === 0)
            .toSorted((a, b) => far(a) - far(b))
        return nearest ?? corner
    }

    private lookForSpaces(shown: TableView, packed?: ViewRoom) {
        const boxes = this.held ? [] : (this.meets?.boxes(shown.scale, packed) ?? [])
        this.spacesAt = { boxes, middle: middleOf(shown) }
        this.glowFor(shown)
        this.spacesPast = this.unseen.length > 0
    }

    private glowFor(shown: TableView) {
        const sides = this.setting.sidesIn?.()
        const slide = sides && this.slideOf(sides, shown)
        const past = slide && this.spacesAt ? outOfSight(this.spacesAt.boxes, shown, slide) : []
        const columns = slide && past.length > 0 ? columnsOf(slide, shown) : {}
        if (!isSameColumns(columns, this.boardColumns)) {
            this.boardColumns = columns
        }
        if (!isSamePlaces(past, this.unseen)) {
            this.unseen = past
        }
    }

    get boardsHold(): boolean {
        return this.boardsIn && (!this.spacesPast || this.flying)
    }

    boardsKeepTo(shown: TableView) {
        const sides = this.setting.sidesIn?.()
        if (!sides || !this.boardsIn || !this.meets) {
            return
        }
        this.slideSides(sides, shown)
        const { keptIn } = this
        this.keptIn = shown
        // Told a frame later: new glows watch the view's size, which they may not begin while its
        // change is being told.
        if (keptIn?.width === shown.width && keptIn.height === shown.height) {
            this.glowFor(shown)
        }
    }

    private phoneFrame(frame: PickFrame, from: Point, window: MapWindow): PhoneFrame {
        if (frame.keepsView) {
            return {
                corner: this.nearestSlide(frame, from, window),
                scrollEnd: FirstEnds.scroll
            }
        }
        const { scale } = window
        const { at, place } = frame
        const scroll = this.setting.scrollRoom?.() !== undefined
        const popup = this.roomAsked()?.side === 'top'
        const clear = (room?: ViewRoom) => frame.clear?.(scale, room) ?? true
        const clearAsTheyStand = clear()
        const box = at?.(scale) ?? frame.rect
        type Slid = Pick<PhoneFrame, 'corner' | 'packed'> | undefined
        const spread = (ends: ViewEnds, shown: MapWindow): Slid => {
            const corner =
                clearAsTheyStand && shortestSlide(from, box, this.frameRooms(ends), shown)
            return corner ? { corner } : undefined
        }
        const packed = (ends: ViewEnds, shown: MapWindow): Slid => {
            for (const room of [...this.frameRooms(ends), ...this.roomRoundZoomRow(ends)]) {
                const corner =
                    at && clear(room) && shortestSlide(from, at(scale, room), [room], shown)
                if (corner) {
                    return { corner, packed: room }
                }
            }
            return undefined
        }
        const nearTheEdges = (
            boxes: readonly BoundingBox[],
            ends: ViewEnds,
            shown: MapWindow
        ): Slid => {
            const corner =
                boxes.length > 0 &&
                shortestSlide(from, unionOfBoxes(boxes), this.litRooms(ends), {
                    ...shown,
                    inside: { x: LitEdge, y: LitEdge }
                })
            return corner ? { corner } : undefined
        }
        const litOf = (drawn?: PickPlace) => (drawn?.lit ?? []).map((one) => one.box)
        const alone = (ends: ViewEnds, shown: MapWindow): Slid =>
            nearTheEdges(litOf(place?.(scale)), ends, shown)
        const close = (ends: ViewEnds, shown: MapWindow): Slid => {
            const drawn = clearAsTheyStand ? place?.(scale) : undefined
            return nearTheEdges([...(drawn?.anchors ?? []), ...litOf(drawn)], ends, shown)
        }
        const far = ({ corner }: { corner: Point }) =>
            Math.hypot(corner.x - from.x, corner.y - from.y)
        const grounds = scroll ? [{ ...window, pastFoot: 0 }, window] : [window]
        const scrollEnds = scroll ? ScrollEnds : [FirstEnds.scroll]
        const bySpace = (ends: ViewEnds, shown: MapWindow): Slid => {
            const space = spaceAt(this.popupAnchor)
            const corner =
                space &&
                shortestSlide(
                    from,
                    unionOf([space], TargetRoom),
                    this.roomsByPopup(ends, scale),
                    shown
                )
            return corner ? { corner } : undefined
        }
        const slides = this.takesWholeView()
            ? [bySpace]
            : [
                  spread,
                  packed,
                  ...(scroll ? [alone] : []),
                  ...(this.setting.held?.() ? [] : [close]),
                  bySpace
              ]
        const tries = grounds.flatMap((shown) => slides.map((slide) => ({ shown, slide })))
        for (const { shown, slide } of tries) {
            for (const scrollEnd of scrollEnds) {
                const [slid] = EndsTried.filter(
                    (ends) => ends.scroll === scrollEnd && (popup || ends.popup === 'over')
                )
                    .flatMap((ends) => slide(ends, shown) ?? [])
                    .toSorted((a, b) => far(a) - far(b))
                if (slid) {
                    return { ...slid, corner: this.withHeldPopup(slid.corner, window), scrollEnd }
                }
            }
        }
        const beside = clearAsTheyStand ? undefined : this.frameRooms(FirstEnds).at(0)
        const part = this.placedAt(
            place?.(scale, beside) ?? { anchors: [box], lit: [] },
            scale,
            FirstEnds,
            this.setting.held?.() ? { from } : { head: from.y }
        )
        return {
            corner: this.withHeldPopup(part, window),
            packed: beside,
            scrollEnd: FirstEnds.scroll
        }
    }

    private besideThePopup(
        frame: PickFrame,
        now: Point,
        window: MapWindow,
        packed: ViewRoom | undefined
    ): PhoneFrame | undefined {
        const space = spaceAt(this.popupAnchor)
        const isLow = this.setting.held?.() !== undefined && this.handStrip === 0
        if (!space || (isLow && !this.setting.popupRoom?.()?.stands)) {
            return undefined
        }
        const shown = { ...window, inside: { x: LitEdge, y: LitEdge } }
        const ends = EndsTried.filter(({ scroll }) => scroll === FirstEnds.scroll)
        const rooms = ends.flatMap((end) => this.litRooms(end))
        const { width, height } = this.setting.viewSize()
        const past = (left: number, foot: number) =>
            toTheEdge({
                left,
                right: 0,
                head: 0,
                foot,
                width: width - left - 2 * FramePadding.x,
                height: height - foot - 2 * FramePadding.y
            })
        const clear = [
            past(0, Math.max(CornerRowHeight, this.handStrip)),
            ...(this.handStrip === 0 ? [past(CornerRowWidth, 0)] : [])
        ]
        const stands = (box: BoundingBox, room: FrameRoom) => {
            const to = shortestSlide(now, box, [room], shown)
            return to !== undefined && Math.hypot(to.x - now.x, to.y - now.y) < SamePlace
        }
        const stood = (boxes: readonly BoundingBox[]): KeptWhole[][] =>
            boxes.flatMap((box) => {
                const [within, others] = [true, false].map((is) =>
                    clear.filter((room) => stands(box, room) === is)
                )
                return within.length > 0
                    ? [[...within, ...others].map((room) => ({ box, room }))]
                    : []
            })
        const own = unionOf([space], SpaceRingFrame / 2)
        const place = frame.place?.(window.scale, packed)
        const pieces = stood(place?.picked ?? [])
        const lit = stood((place?.lit ?? []).map(({ box }) => box))
        const slideFor = (asked: readonly KeptWhole[]) => {
            const slid = (kept: readonly KeptWhole[]) =>
                shortestSlide(now, own, rooms, shown, [...asked, ...kept])
            const picked = mostKept(pieces, [], (kept) => !!slid(kept))
            const kept = mostKept(lit, picked, (kept) => !!slid(kept))
            const corner = slid(kept)
            return corner && { corner, picked: picked.length, kept: kept.length }
        }
        const { scale } = window
        const downsOf = ({ turns }: PopupDown) => {
            const edges = [own, ...[...pieces, ...lit].flatMap(([one]) => (one ? [one.box] : []))]
            const foot = height - LitEdge
            return [
                (space.y - now.y) * scale,
                ...turns.flatMap((down) => [down - Nudge, down + Nudge]),
                ...edges.flatMap((box) => {
                    const [top, bottom] = [box.y - space.y, box.y + box.height - space.y]
                    return [
                        LitEdge - top * scale,
                        foot - bottom * scale,
                        foot - CornerRowHeight - bottom * scale
                    ]
                })
            ].filter((down) => down > 0 && down < height)
        }
        const popup = this.setting.popupRoom?.()
        const reach = (stands: BoundingBox) => this.popupAcross(space, window.scale, stands)
        const { downTheView } = popup ?? {}
        const slides = (downTheView ? downsOf(downTheView) : []).flatMap((down) => {
            const stands = downTheView?.at(down)
            const slide = stands && slideFor([reach(stands), heldDown(space, down, shown)])
            if (!stands || !slide) {
                return []
            }
            const { x, y } = slide.corner
            const near = [down - MeasuredOff, down + MeasuredOff].flatMap(
                (one) => downTheView?.at(one) ?? []
            )
            const covers = Math.max(stands.covers, ...near.map((one) => one.covers))
            const turns = near.some((one) => Math.abs(one.x - stands.x) > 1)
            return [{ ...slide, stands, covers, turns, far: Math.hypot(x - now.x, y - now.y) }]
        })
        const best = slides.reduce<PopupSlide | undefined>(
            (held, one) => (held && !isBetter(one, held) ? held : one),
            undefined
        )
        const across = popup?.stands && reach(popup.stands)
        const beside = across && shortestSlide(now, own, rooms, shown, [across]) ? [across] : []
        const corner = best?.corner ?? slideFor(beside)?.corner
        return (
            corner && {
                corner: this.withHeldPopup(corner, window, best?.stands),
                ...(packed ? { packed } : {}),
                scrollEnd: FirstEnds.scroll
            }
        )
    }

    private withHeldPopup({ x, y }: Point, window: MapWindow, stands?: BoundingBox): Point {
        const { width, height, scale } = window
        return onTheTable(this.withPopup({ x, y, width, height }, scale, stands), window)
    }

    private standBoards(sides: GuildSides): boolean {
        const scale = this.setting.restScale()
        const size = this.setting.viewSize()
        const width = size.width / scale
        const besideSpaces = this.meets !== undefined && !sidesFit(sides, width)
        const most =
            this.setting.boardsShrink?.() || besideSpaces
                ? sizeAbreast(sides, width, SidesApart / scale)
                : 1
        const fits = most < 1 || sidesFit(sides, width)
        if (!(scale > 0 && size.width > 0 && most > 0 && fits)) {
            return false
        }
        const { x, drawn } = this.besideTheSpaces(width, scale, most)
        const shown = { x, y: TableArea.y, width, height: size.height / scale }
        this.standBoardsAt(drawn)
        this.setting.restsAt?.(scale, this.overTheStrip({ ...shown, scale }, sides))
        this.slideSides(sides, shown)
        this.lookForSpaces({ ...shown, scale })
        // A frame, not a fit: the view keeps a frame when a card that leaves changes its size.
        this.turnTo(
            { x: x - TableArea.x, y: 0, width, height: TableArea.height },
            { maxScale: scale, padding: { x: 0, y: 0 }, animate: this.animates }
        )
        return true
    }

    private overTheStrip(shown: TableView, sides: GuildSides): ViewRoom | undefined {
        const { scale } = shown
        const { meets, handStrip } = this
        if (!meets || handStrip === 0) {
            return undefined
        }
        const room: ViewRoom = {
            width: shown.width * scale,
            height: shown.height * scale - handStrip,
            at: { x: shown.x, y: shown.y }
        }
        const over = { ...shown, height: room.height / scale }
        const slide = this.slideOf(sides, shown)
        const hidden = (packed?: ViewRoom) =>
            outOfSight(meets.boxes(scale, packed), over, slide).length
        return hidden(room) < hidden() ? room : undefined
    }

    /** R-3.16.3 */
    private besideTheSpaces(
        width: number,
        scale: number,
        most: number
    ): { readonly x: number; readonly drawn: number } {
        const spaces = this.soughtFirst(this.meets?.boxes(scale) ?? [])
        const [first] = spaces
        const middle = TableArea.x + (TableArea.width - width) / 2
        if (!first || width >= TableArea.width) {
            return { x: middle, drawn: most }
        }
        const onIt = (x: number) =>
            Math.max(TableArea.x, Math.min(x, TableArea.x + TableArea.width - width))
        const apart = SpaceApart / scale
        if (most === 1) {
            const side = GuildAreaWidth + apart
            return { x: onIt(betweenSides(spaces, { x: middle, width }, side)), drawn: 1 }
        }
        const x = onIt(middleOf(first).x - width / 2)
        const drawn = sizeClearOf(
            spaces,
            { x, width },
            {
                most: Math.min(most, MeetingShare),
                least: (GuildsDown * PressPixels) / (scale * TableArea.height),
                apart
            }
        )
        return { x, drawn }
    }

    private slidTo(frame: PickFrame, scale: number): BoundingBox {
        const view = this.setting.viewSize()
        if (!(scale > 0 && view.width > 0)) {
            return frame.rect
        }
        const window = { width: view.width / scale, height: view.height / scale }
        const { part } = frame
        const rect = frame.at?.(scale) ?? frame.rect
        const fits = (box: BoundingBox, rooms: number) =>
            box.width + (rooms + 2 * FramePadding.x) / scale <= window.width
        const whole = fits(rect, 0)
        if (!whole && !part && frame.place) {
            const { x } = this.placedAt(frame.place(scale), scale, FirstEnds)
            return { ...window, x, y: TableArea.y }
        }
        const shown = part && !whole ? part : rect
        const popup = this.roomAsked()
        const right =
            (this.setting.answerCardRoom?.() ?? 0) +
            (popup?.side === 'right' ? popup.width + PopupRoomGap : 0)
        const rowTop = TableArea.y + TableArea.height - CornerRowBand / scale
        const rowRoom = shown.y + shown.height > rowTop ? CornerRowWidth : 0
        const left = fits(shown, rowRoom + right) ? rowRoom : 0
        const middle = shown.x + shown.width / 2 + (right - left) / (2 * scale)
        return { x: middle - window.width / 2, y: TableArea.y, ...window }
    }

    private deskShows(frame: PickFrame, scale: number): BoundingBox {
        const from = this.handsPick?.key === frame.key ? this.handsPick.from : undefined
        if (!from || this.roomAsked()) {
            return this.slidTo(frame, scale)
        }
        const { width, height } = this.setting.viewSize()
        return { x: from.x, y: from.y, width: width / scale, height: height / scale }
    }

    private placedAt(
        place: PickPlace,
        scale: number,
        ends: ViewEnds,
        {
            from,
            head: stands,
            strip = this.handStrip
        }: { readonly from?: Point; readonly head?: number; readonly strip?: number } = {}
    ): BoundingBox {
        const view = this.setting.viewSize()
        const { left, across, head, foot, under } = this.besideTheFrame(ends, strip)
        const desk = this.isDesk
        const pad = desk ? { x: FramePadding.x, y: 0 } : FramePadding
        const band = this.setting.held?.()
            ? Math.max(CornerRowBand, strip) / scale
            : desk
              ? 0
              : Math.max(zoomRowBandOf('upright'), strip / scale)
        const inside = ({ x, y }: Point): BoundingBox => ({
            x: (x + left) / scale,
            y: (y + head) / scale,
            width: (view.width - 2 * x - left - across) / scale,
            height: (view.height - 2 * y - head - foot - under) / scale
        })
        return placedWindow(place, {
            width: view.width / scale,
            height: view.height / scale,
            clear: inside(pad),
            corner: { width: CornerRowWidth / scale, height: CornerRowHeight / scale },
            table: { ...TableArea, height: TableArea.height + band },
            ...(from ? { from, close: inside({ x: LitEdge, y: LitEdge }) } : {}),
            ...(stands === undefined ? {} : { head: stands })
        })
    }

    get acrossUnslid(): Pick<BoundingBox, 'x' | 'width'> | undefined {
        const framed = this.framed && this.asItStands(this.framed)
        const scale = this.setting.restScale()
        if (!framed || !this.isDesk || !(scale > 0)) {
            return undefined
        }
        const { x } = this.deskShows(framed, scale)
        return { x, width: this.setting.viewSize().width / scale }
    }

    private roomAsked(): PopupRoom | undefined {
        const popup = this.setting.popupRoom?.()
        return popup?.stands ? undefined : popup
    }

    private popupAcross(space: Point, scale: number, stands: BoundingBox): KeptWhole {
        const { width, height } = this.setting.viewSize()
        const left = Math.min(space.x + stands.x / scale, space.x - TargetRoom)
        const right = Math.max(space.x + (stands.x + stands.width) / scale, space.x + TargetRoom)
        const edge = FramePadding.x - LitEdge
        return {
            box: { x: left, y: space.y, width: right - left, height: 0 },
            room: {
                left: edge,
                right: edge,
                head: 0,
                foot: 0,
                width: width - 2 * FramePadding.x,
                height: height - 2 * LitEdge
            }
        }
    }

    private withPopup(
        window: BoundingBox,
        scale: number,
        stands = this.setting.popupRoom?.()?.stands
    ): BoundingBox {
        const space = spaceAt(this.popupAnchor)
        const pay = this.standPay(this.setting.payStands?.() ?? [], window, scale)
        if (pay && space) {
            return this.clearOfPay(window, scale, space, pay)
        }
        const view = this.setting.viewSize().width / scale
        if (!stands || !space || !(scale > 0 && view > 0)) {
            return window
        }
        const pad = FramePadding.x / scale
        const from = Math.min(space.x + stands.x / scale, space.x - TargetRoom) - pad
        const to = Math.max(space.x + (stands.x + stands.width) / scale, space.x + TargetRoom) + pad
        const left = window.x + window.width / 2 - view / 2
        const slid = slidToShow({ x: left, width: view }, from, to)
        return { ...window, x: window.x + slid - left }
    }

    private standPay(
        stands: readonly PayStand[],
        window?: BoundingBox,
        scale = 0
    ): PayClear | undefined {
        const view = this.setting.viewSize()
        const at = spaceAt(this.popupAnchor)
        const popup = this.setting.popupRoom?.()
        const across = (x: number, start: number) => (x - start) * scale
        const last = TableArea.x + Math.max(0, TableArea.width - view.width / scale)
        const lowest = TableArea.y + Math.max(0, TableArea.height - view.height / scale)
        const top = (box: BoundingBox) => box.y + box.height / 2 - view.height / (2 * scale)
        const space =
            window && at && scale > 0
                ? {
                      x: across(at.x, leftOf(window, view.width / scale)),
                      y: (at.y - Math.max(TableArea.y, Math.min(top(window), lowest))) * scale,
                      half: (SpaceRingFrame / 2) * scale,
                      reach: { from: across(at.x, last), to: across(at.x, TableArea.x) },
                      ...(popup ? { popup: popup.width } : {})
                  }
                : undefined
        const stood = at ? undefined : stands.find((stand) => sameStand(stand, this.pay?.stand))
        const next = payPlaceOf(stood ? [stood] : stands, space, view, FramePadding.x)
        const placed = space !== undefined || at === undefined || !this.pay || !next
        if (placed && !samePayPlace(this.pay, next)) {
            this.pay = next
        }
        return next?.clear
    }

    private clearOfPay(
        window: BoundingBox,
        scale: number,
        space: Point,
        { ring, left }: PayClear
    ): BoundingBox {
        const view = this.setting.viewSize().width
        const stands = this.setting.popupRoom?.()?.stands
        const pad = FramePadding.x
        const from = leftOf(window, view / scale)
        const between = (x: number, least: number, most: number) =>
            Math.max(least, Math.min(x, most))
        const popup = stands
            ? between(
                  from,
                  space.x + (stands.x + stands.width + pad - view) / scale,
                  space.x + (stands.x - pad - left) / scale
              )
            : from
        const slid = between(popup, space.x - ring.to / scale, space.x - ring.from / scale)
        return { ...window, x: window.x + slid - from }
    }

    private cornerClear(
        { key, standsIn }: PickFrame,
        stands: readonly PayStand[],
        from: Point,
        window: Pick<TableView, 'width' | 'height' | 'scale'>,
        onTable: (at: Point) => Point
    ): Point {
        if (!standsIn) {
            return from
        }
        if (stands.length === 0) {
            this.cleared = undefined
            return clearCorner(
                (view, toBeat) => standsIn(view, undefined, toBeat),
                from,
                window,
                onTable
            ).at
        }
        const { cleared } = this
        const asked = [key, from.x, from.y, window.width, window.height, window.scale].join(' ')
        const stood = stands.find((stand) => sameStand(stand, cleared?.found.stand))
        const found =
            cleared && stood && cleared.asked === asked
                ? cleared.found
                : payClearing(
                      stands,
                      from,
                      ({ box }, most) =>
                          clearCorner(
                              (view, toBeat) => standsIn(view, box, toBeat),
                              from,
                              window,
                              onTable,
                              most
                          ),
                      stood
                  )
        if (!found) {
            return from
        }
        this.cleared = { asked, found }
        const { stand } = found
        const drawn = this.setting.payStands?.().some((one) => sameStand(one, stand))
        if (drawn && !sameStand(this.pay?.stand, stand)) {
            this.pay = { stand }
        }
        return found.at
    }

    private get handStrip(): number {
        return this.setting.handStrip?.() ?? 0
    }

    private get viewNow(): ViewNow {
        return { ...this.setting.viewSize(), strip: this.handStrip }
    }

    /** In px. */
    private besideTheFrame(ends: ViewEnds, strip = this.handStrip) {
        const popup = this.roomAsked()
        const scroll = this.setting.scrollRoom?.()
        const room = popup?.side === 'top' ? popup.height + PopupRoomGap : 0
        const under = ends.popup === 'under'
        const side = this.sideWide
        return {
            left: side,
            across:
                side +
                (this.setting.answerCardRoom?.() ?? 0) +
                (popup?.side === 'right' ? popup.width + PopupRoomGap : 0),
            head: (under ? 0 : room) + (ends.scroll === 'head' ? (scroll?.head ?? 0) : 0),
            foot: Math.max(strip, (ends.scroll === 'head' ? scroll?.strip : scroll?.foot) ?? 0),
            under: under ? room : 0
        }
    }

    /** In px. */
    private get sideWide(): number {
        const held = this.boardsIn && this.meets ? this.setting.held?.() : undefined
        return held ? GuildAreaWidth * this.boardsSize * held.scale : 0
    }

    /** In px. */
    private viewRooms(ends: ViewEnds, view = this.viewNow): FrameRoom[] {
        const { foot } = this.besideTheFrame(ends, view.strip)
        return [this.roomAt(0, Math.max(CornerRowHeight, foot), ends, view)]
    }

    private frameRooms(ends: ViewEnds, view = this.viewNow): FrameRoom[] {
        const over = this.viewRooms(ends, view)
        return this.reachesRow(ends, view)
            ? over
            : [...over, this.roomAt(CornerRowWidth, 0, ends, view)].map((room) => ({
                  ...room,
                  part: true
              }))
    }

    private litRooms(ends: ViewEnds): FrameRoom[] {
        return this.frameRooms(ends).map(toTheEdge)
    }

    private takesWholeView(): boolean {
        const popup = this.roomAsked()
        return (
            popup?.side === 'right' && popup.height > this.setting.viewSize().height - CornerRowBand
        )
    }

    private roomsByPopup(ends: ViewEnds, scale: number): FrameRoom[] {
        const popup = this.roomAsked()
        if (!popup) {
            return []
        }
        if (!this.takesWholeView()) {
            return this.frameRooms(ends)
        }
        const view = this.setting.viewSize()
        const beside = popup.width + PopupRoomGap
        const ring = 2 * TargetRoom * scale
        const room = (left: number, right: number): FrameRoom => ({
            left,
            right,
            head: 0,
            foot: 0,
            width: view.width - left - right - 2 * FramePadding.x,
            height: view.height - 2 * FramePadding.y
        })
        const disc = (SpaceRingFrame / 2) * scale
        // The space stands this far in, so the popup right of it starts past the zoom row.
        const past = Math.max(0, CornerRowWidth - PopupRoomGap - disc - ring / 2 - FramePadding.x)
        const across = Math.max(0, Math.min(beside, view.width - past - ring - 2 * FramePadding.x))
        return [room(past, across), room(CornerRowWidth + beside, 0)]
    }

    private reachesRow(ends: ViewEnds, view = this.viewNow): boolean {
        const { foot, under } = this.besideTheFrame(ends, view.strip)
        return foot > 0 || under > 0
    }

    private roomRoundZoomRow(ends: ViewEnds): FrameRoom[] {
        if (this.reachesRow(ends)) {
            return []
        }
        const corner = { width: CornerRowWidth, height: CornerRowHeight }
        return [{ ...this.roomAt(0, 0, ends), corner }]
    }

    private roomAt(from: number, foot: number, ends: ViewEnds, view = this.viewNow): FrameRoom {
        const { left: side, across, head, under } = this.besideTheFrame(ends, view.strip)
        const left = Math.max(from, side)
        return {
            left,
            right: across,
            head,
            foot: foot + under,
            width: view.width - 2 * FramePadding.x - left - across,
            height: view.height - 2 * FramePadding.y - foot - head - under
        }
    }

    handTouched() {
        this.touched = true
        this.stopped = [this.restsIn, this.walked, this.walk].some((goes) => goes !== undefined)
        this.walk = undefined
    }

    handLifted() {
        if (!this.stopped) {
            return
        }
        this.stopped = false
        this.viewStands()
        this.settle()
        this.showWalked()
    }

    handRests() {
        const shown = this.setting.shown?.()
        const moves = this.stopped || this.setting.charterRead?.()
        if (shown && this.boardsIn && this.meets && !this.resting && !moves) {
            const at = headOf(shown, shown)
            this.carriesBoards = true
            if (this.spacesAt) {
                const { boxes, middle } = this.spacesAt
                const index = slidTo(boxes, this.soughtIndex, middle, middleOf(shown))
                this.sought = { key: this.meets.key, index }
            }
            this.resting = true
            this.place = this.place && { ...this.place, at, unslid: undefined, from: at }
            this.settle()
            return
        }
        if (!shown || !this.setting.held?.() || this.resting || this.whole || moves) {
            return
        }
        this.standAt({ x: shown.x + shown.width / 2, y: shown.y }, shown.scale, false)
    }

    viewRefitted() {
        this.refitted = true
        this.placedAnew = true
        this.walk = undefined
        this.stopped = false
        this.goesTo = undefined
        this.comesTo = undefined
        this.goesToRestIn(undefined)
        this.fromCharter = undefined
        this.refits += 1
        if (this.boardsIn && this.meets) {
            this.resting = true
        }
        if (this.setting.charterRead?.()) {
            this.forCharter = undefined
            this.standAtOnce(() => this.settleView(this.asked()))
        } else {
            this.settle()
        }
    }

    private standAtOnce(stand: () => void) {
        this.atOnce = true
        try {
            stand()
        } finally {
            this.atOnce = false
        }
    }

    charterMap(): CharterMap | undefined {
        void this.refits
        return untrack(() => this.mapForCharter())
    }

    private mapForCharter(): CharterMap | undefined {
        const from = this.beforeCharter()
        if (!from) {
            return undefined
        }
        const { x, y, scale } = from
        const size = this.setting.viewSize()
        const below = this.setting.held?.()
            ? Math.max(CornerRowBand, this.handStrip) / scale
            : (this.setting.tableDrawn?.().height ?? TableArea.height) - TableArea.height
        const spare = {
            x: this.makesRoom ? TableArea.width - size.width / scale : 0,
            y: this.makesRoom ? TableArea.height + below - size.height / scale : 0
        }
        const across = spare.x > SamePlace
        const down = spare.y > SamePlace
        return {
            scale,
            from: { x, y },
            least: { x: across ? TableArea.x : x, y: down ? TableArea.y : y },
            most: {
                x: across ? TableArea.x + spare.x : x,
                y: down ? TableArea.y + spare.y : y
            },
            zoomRow: { width: CornerRowWidth, height: CornerRowHeight },
            strip: this.setting.handOver?.() ?? 0,
            shaded: this.setting.edgesShaded?.() ?? false
        }
    }

    private beforeCharter(): TableView | undefined {
        const shown = this.setting.shown?.()
        const goingBack = shown && this.fromCharter && !isSameView(shown, this.fromCharter.from)
        return (
            this.forCharter?.from ??
            (goingBack ? this.fromCharter?.from : undefined) ??
            this.goesTo ??
            shown
        )
    }

    private get makesRoom(): boolean {
        return !(
            this.pickKey !== undefined ||
            this.whole ||
            this.boardsIn ||
            this.flying ||
            this.setting.veiled?.()
        )
    }

    standForCharter(corner: Point) {
        const from = this.beforeCharter()
        const slides = this.forCharter !== undefined || this.makesRoom
        if (!from || !slides) {
            return
        }
        if (!this.forCharter && Math.hypot(corner.x - from.x, corner.y - from.y) < SamePlace) {
            return
        }
        this.forCharter ??= { from, viewer: this.setting.viewer?.() }
        this.slidFrom ??= from
        this.cornerTo(corner, from)
    }

    private leaveCharter(viewer: string | undefined) {
        const { forCharter, waits } = this
        const slid = forCharter ?? this.fromCharter ?? waits
        const shown = this.setting.shown?.()
        this.forCharter = undefined
        this.fromCharter = undefined
        this.waits = undefined
        if (!slid || !shown) {
            return
        }
        const to = waits?.at ?? slid.from
        if (waits) {
            this.slidFrom ??= waits.from
            this.resting = this.whole?.rested ?? this.resting
            this.whole = undefined
        }
        if (!forCharter && isSameView(shown, to)) {
            return
        }
        if (slid.viewer === viewer) {
            this.fromCharter = { ...slid, from: to }
            this.cornerTo(to, to)
        } else {
            this.goesTo = undefined
            this.standAtOnce(() => this.cornerTo(to, to))
        }
    }

    slideByHand({ x, y }: Point) {
        const shown = this.setting.shown?.()
        if (!shown || this.whole || this.boardsIn || this.setting.veiled?.()) {
            return
        }
        const { scale } = shown
        this.handMoved()
        this.standAtOnce(() =>
            this.cornerTo({ x: shown.x - x / scale, y: shown.y - y / scale }, shown)
        )
        this.goesToRestIn(undefined)
    }

    begin() {
        this.waits = undefined
        this.handKeeps = false
        if (this.setting.charterRead?.()) {
            const at = this.mapToCome()
            this.waits = at && { from: at, at, viewer: this.setting.viewer?.() }
        } else if (this.showMap()) {
            this.comesTo = this.goesTo
        }
    }

    private slidesFrom(): TableView | undefined {
        return this.waits?.at ?? this.comesTo ?? this.forCharter?.from ?? this.setting.shown?.()
    }

    along(): ViewAlong | undefined {
        const shown = this.slidesFrom()
        return shown && !this.handKeeps ? this.alongFrom(shown) : undefined
    }

    alongTheTable(from?: Point): TableAlong | undefined {
        const now = this.slidesFrom()
        const shown = now && { ...now, ...from }
        const toCome = this.setting.besideDawnTable?.()
        if (!shown || !toCome || this.handKeeps) {
            return shown && { scale: shown.scale }
        }
        return this.standsBeside(shown, toCome, this.resting ? toCome.restScale : shown.scale)
    }

    private standsBeside(
        shown: TableView,
        toCome: ViewToCome,
        scale: number
    ): TableAlong & { readonly view: ViewAlong } {
        const view = this.standingAt(shown, scale, toCome)
        if (!this.isDesk) {
            return { scale, view: this.alongFrom(view, toCome) }
        }
        // A desk's table fills the view's height, so by its left edge its foot is always under the
        // row.
        const row = { width: CornerRowWidth / scale, height: CornerRowHeight / scale }
        // One narrower than its view stands in the middle of it, so the row starts left of it.
        const left = TableArea.x + Math.min(0, (TableArea.width - view.width) / 2)
        const covered = { x: left, y: view.y + view.height - row.height, ...row }
        const whole = this.roomAt(0, 0, FirstEnds, toCome)
        return { scale, view: this.alongFrom(view, toCome, { whole, row }), covered }
    }

    private standingAt(
        shown: TableView,
        scale: number,
        { width, height }: RectangleDimensions
    ): TableView {
        const same = Math.abs(scale / shown.scale - 1) <= ScaleMatch
        const across = width / scale
        const x = same ? shown.x : TableArea.x + (TableArea.width - across) / 2
        return { x, y: same ? shown.y : TableArea.y, width: across, height: height / scale, scale }
    }

    private alongFrom(
        { x, y, width, height, scale }: TableView,
        beside: ViewNow = this.viewNow,
        desk?: DeskView
    ): ViewAlong {
        const rooms = this.frameRooms(FirstEnds, beside)
        const row = this.isDesk ? 0 : CornerRowBand
        return new ViewAlong(
            { x, y },
            [rooms, rooms.map(pastThePadding)],
            {
                width,
                height,
                scale,
                inside: FramePadding,
                pastFoot: Math.max(row, beside.strip)
            },
            desk
        )
    }

    goWith({ piece, at, along, rides, passed = [] }: WalkedPiece) {
        if (this.walkKept || this.whole) {
            return
        }
        const ring = squareAround(at, PieceFrame)
        if (this.stopped || this.setting.charterRead?.()) {
            this.walk = undefined
            this.walked = this.resting || this.walked ? ring : undefined
            return
        }
        const goesOn = this.walk?.piece === piece && this.walk.along <= along
        const walk = goesOn ? this.walk : this.walkFrom(piece, along)
        if (!walk) {
            return
        }
        const { corner, shown, view } = walk
        const placedAtOnce = !goesOn && along === 1
        if (!walk.setsOff && !this.resting && !placedAtOnce && !isIn(shown, at)) {
            this.walk = { ...walk, along }
            return
        }
        this.walked = ring
        for (const mark of walk.setsOff ? passed : []) {
            view.keep(squareAround(mark, PieceFrame))
            walk.opened?.keep(squareAround(mark, PieceFrame))
        }
        const to = view.keep(ring)
        this.walkFromPopup(walk, ring)
        const short = { x: to.x - corner.x, y: to.y - corner.y }
        // R-4.2.2 A pawn's rise onto its vessel, in board units as the view's corner is, is no way
        // to come.
        const comes = !rides || Math.hypot(short.x, short.y) > Rider.rise
        const setsOff = walk.setsOff ?? { from: along, short: comes ? short : { x: 0, y: 0 } }
        const left = leftToCome(setsOff.from, along)
        const now = { x: to.x - left * setsOff.short.x, y: to.y - left * setsOff.short.y }
        this.walk = { ...walk, setsOff, along, corner: now }
        if (along === 1 && !isSameView(shown, { ...shown, ...now })) {
            this.standAlong(now, shown, false)
        } else if (now.x !== corner.x || now.y !== corner.y) {
            this.walkTo(now, shown)
        }
    }

    leaveWalk() {
        this.walked = undefined
        this.walk = undefined
        this.walkKept = false
    }

    private walkFromPopup({ opened }: WalkAlong, ring: BoundingBox) {
        const { place, pickFrom } = this
        const from = opened && headOf(opened.keep(ring), this.windowNow)
        if (from && place?.popup) {
            this.place = { ...place, popup: { ...place.popup, from, walked: true } }
        } else if (from && pickFrom?.popup) {
            this.pickFrom = { ...pickFrom, popup: { ...pickFrom.popup, from, walked: true } }
        }
    }

    private popupOpenedIn(shown: TableView): ViewAlong | undefined {
        const from = (this.place ?? this.pickFrom)?.popup?.from
        return from && this.alongAWalk({ ...shown, x: from.x - shown.width / 2, y: from.y })
    }

    private walkFrom(piece: string, along: number): WalkAlong | undefined {
        const drawn = this.setting.shown?.()
        if (!drawn) {
            return undefined
        }
        const shown = this.restsIn ?? drawn
        const { x, y } = Math.abs(drawn.scale / shown.scale - 1) < ScaleMatch ? drawn : shown
        return {
            piece,
            view: this.alongAWalk(shown),
            opened: this.popupOpenedIn(shown),
            shown,
            corner: { x, y },
            along
        }
    }

    private walkTo({ x, y }: Point, { width, scale }: TableView) {
        const at = { x: x + width / 2, y }
        this.goesTo = undefined
        this.goesToRestIn(undefined)
        this.standsWalked(at)
        this.setting.view()?.focusRect(...placedWith(at, scale, false))
    }

    private standsWalked(at: Point) {
        if (this.place && this.setting.held?.()) {
            this.place = {
                ...this.place,
                at,
                unslid: undefined,
                from: at,
                by: 'slide',
                closed: undefined
            }
        } else if (this.pickFrom) {
            this.pickFrom = { ...this.pickFrom, closed: undefined }
        }
        this.slidFrom = undefined
        this.comesTo = undefined
        this.fromCharter = undefined
    }

    private alongAWalk({ x, y, width, height, scale }: TableView): ViewAlong {
        const table = this.setting.tableDrawn?.().height ?? TableArea.height
        const pastFoot = this.setting.held?.()
            ? Math.max(CornerRowBand, this.handStrip)
            : (table - TableArea.height) * scale
        const inside = { x: WalkEdge, y: WalkEdge }
        const rooms = this.frameRooms(FirstEnds).map(forAWalk)
        return new ViewAlong({ x, y }, [rooms], { width, height, scale, inside, pastFoot })
    }

    private showWalked() {
        const shown = this.setting.shown?.()
        if (!this.walked || !shown || this.setting.charterRead?.()) {
            return
        }
        const to = this.alongAWalk(shown).keep(this.walked)
        if (to.x !== shown.x || to.y !== shown.y) {
            this.standAlong(to, shown, this.animates)
        }
    }

    private standAlong({ x, y }: Point, { width, scale }: TableView, animate: boolean) {
        const at = { x: x + width / 2, y }
        this.standsWalked(at)
        this.standAt(at, scale, animate)
    }

    /** Px for each board unit. */
    shownScale(): number | undefined {
        return this.slidesFrom()?.scale
    }

    slideTo(corner: Point, scale?: number) {
        const shown = this.slidesFrom()
        if (!shown || this.handKeeps) {
            return
        }
        const at =
            scale === undefined
                ? shown
                : { ...shown, scale, width: this.setting.viewSize().width / scale }
        if (this.setting.charterRead?.()) {
            const { from, viewer } = this.waits ?? {
                from: shown,
                viewer: this.setting.viewer?.()
            }
            this.waits = { from, viewer, at: { ...at, ...corner } }
            return
        }
        this.comesTo = undefined
        this.slidFrom ??= shown
        this.cornerTo(corner, at)
    }

    showStage(
        tabsAt: (table: TableShown) => readonly SeenTab[],
        viewer: string | undefined,
        stays: boolean
    ): TableShown | undefined {
        this.handKeeps = false
        this.stageStays = stays
        const shown = this.slidesFrom()
        const stage = shown && this.stageFrom(shown, tabsAt, viewer)
        if (stage?.corner) {
            this.slideTo(stage.corner)
        }
        return stage?.table
    }

    standAtStage(
        tabsAt: (table: TableShown) => readonly SeenTab[],
        viewer: string | undefined
    ): TableShown | undefined {
        const shown = this.slidesFrom()
        if (!shown) {
            return undefined
        }
        const { corner, table } = this.stageFrom(shown, tabsAt, viewer)
        if (!corner) {
            return table
        }
        this.standsWalked({ x: corner.x + shown.width / 2, y: corner.y })
        if (this.resting && !this.setting.held?.()) {
            this.leaveAt(corner, shown.scale)
        }
        this.cornerTo(corner, shown)
        return table
    }

    private stageFrom(
        shown: TableView,
        tabsAt: (table: TableShown) => readonly SeenTab[],
        viewer: string | undefined
    ): StageView {
        const toCome = this.setting.besideDawnTable?.()
        const { scale } = shown
        if (!toCome || this.whole) {
            return { table: { scale } }
        }
        const { view } = this.standsBeside(shown, toCome, scale)
        return stageView(tabsAt, viewer, view, {
            zoomRow: { width: CornerRowWidth / scale, height: CornerRowHeight / scale },
            strip: toCome.strip / scale
        })
    }

    private keepRinged(ringed: RingedView | undefined, held: boolean) {
        if (!ringed || this.handKeeps) {
            return
        }
        const shown = this.setting.shown?.()
        if (!shown) {
            return
        }
        const { boxes, size } = ringed
        const rest = held ? undefined : this.restNotDrawn(shown, ringed.rest)
        const rescales = rest !== undefined
        const scale = rest ?? shown.scale
        const width = size.width / scale
        const from = rescales
            ? { x: TableArea.x + (TableArea.width - width) / 2, y: TableArea.y }
            : shown
        const view = { x: from.x, y: from.y, width, height: size.height / scale, scale }
        const corner = this.alongFrom(view).bring([unionOfBoxes(boxes), ...boxes])
        if (corner || rescales) {
            this.slidFrom ??= shown
            this.cornerTo(corner ?? from, view)
        }
    }

    private slideBack() {
        const { slidFrom, stageStays } = this
        this.slidFrom = undefined
        this.stageStays = false
        this.comesTo = undefined
        this.waits = undefined
        this.handKeeps = false
        if (!slidFrom) {
            return
        }
        // The steps slid the view from where it was last asked to go, and a finger on it since then
        // only ended them.
        this.refitted = true
        this.touched = false
        if (stageStays) {
            this.stayAtStage()
        } else if (!this.resting) {
            this.cornerTo(slidFrom, slidFrom)
        }
    }

    private stayAtStage() {
        const shown = this.restsIn ?? this.setting.shown?.()
        if (!shown || !this.resting) {
            return
        }
        if (this.setting.held?.()) {
            this.standsWalked({ x: shown.x + shown.width / 2, y: shown.y })
            return
        }
        const rest = this.setting.restScale()
        this.leaveAt(shown, rest > 0 ? rest : shown.scale)
    }

    private leaveAt({ x, y }: Point, scale: number) {
        const size = this.setting.viewSize()
        const [width, height] = [size.width / scale, size.height / scale]
        this.left = { size, stands: { x, y, width, height, scale } }
    }

    private get standsFor(): string {
        return [this.setting.position?.(), this.setting.viewer?.(), this.pickKey].join(' ')
    }

    /** A view just turned is measured after, so its hold is told with its size. */
    private get viewKey(): string {
        const { width, height } = this.setting.viewSize()
        return [this.setting.hold?.(), width, height].join(' ')
    }

    restsFor: RestsFor | undefined = $derived.by(() =>
        this.setting.looksBack?.() || this.popupAnchor || this.boardsIn
            ? undefined
            : {
                  position: this.setting.position?.(),
                  standsFor: this.standsFor,
                  framed: this.framed !== undefined
              }
    )

    mapRests(restsFor = this.restsFor) {
        const shown = this.setting.shown?.()
        const size = this.setting.viewSize()
        const moves = this.stopped || this.flying || this.setting.charterRead?.()
        if (
            !shown ||
            !restsFor ||
            moves ||
            this.whole ||
            Math.abs(shown.width * shown.scale - size.width) > 1
        ) {
            return
        }
        const { resting, framedKey, place, pickFrom, atRest: rest } = this
        const { position, standsFor, framed } = restsFor
        const isOff = resting && !framed && !(rest && isSameView(shown, rest))
        this.standsAgainFor = undefined
        for (const [view, stood] of this.stoodIn) {
            if (stood.position !== position) {
                this.stoodIn.delete(view)
            }
        }
        this.stoodIn.set(this.viewKey, {
            position,
            standsFor,
            stands: shown,
            resting,
            framed,
            framedKey,
            place,
            pickFrom,
            left: isOff ? this.leftAt(shown, standsFor) : undefined
        })
    }

    private leftAt(stands: TableView, standsFor: string): LeftHere {
        const { left } = this
        return left && left.standsFor === undefined && isSameView(stands, left.stands)
            ? left
            : { size: this.setting.viewSize(), stands, standsFor }
    }

    private leaveOldPlace(looksBack: boolean) {
        const standsFor = this.left?.standsFor
        if (standsFor !== undefined && (standsFor !== this.standsFor || looksBack)) {
            this.left = undefined
        }
    }

    private waitToStandAgain(looksBack: boolean) {
        const hold = this.setting.hold?.()
        if ((this.lookedBack && !looksBack) || this.heldAs !== hold) {
            this.standsAgainFor = this.standsFor
        }
        this.lookedBack = looksBack
        this.heldAs = hold
    }

    private standsAgain(
        held: HeldMap | undefined,
        { looksBack, popupAnchor }: AskedPlace
    ): boolean {
        const stood = this.stoodIn.get(this.viewKey)
        const isLive = !looksBack && !popupAnchor
        if (
            !isLive ||
            stood?.standsFor !== this.standsFor ||
            this.standsAgainFor !== this.standsFor
        ) {
            return false
        }
        this.standsAgainFor = undefined
        this.resting = stood.resting
        this.framedKey = stood.framedKey
        this.place = held && stood.place
        this.pickFrom = stood.pickFrom
        this.refitted = true
        if (!stood.framed) {
            this.leaveThePick()
        }
        const goesOn = stood.resting && (held ? stood.place : !stood.framed && !stood.left)
        if (goesOn) {
            return false
        }
        this.left = held ? undefined : stood.left
        this.cornerTo(stood.stands, stood.stands)
        return true
    }

    private isLeftHere(): boolean {
        const { width, height } = this.setting.viewSize()
        return this.left?.size.width === width && this.left.size.height === height
    }

    private standAsLeft() {
        const stands = this.left?.stands
        const shown = this.setting.shown?.()
        if (stands && !(shown && isSameView(shown, stands))) {
            this.cornerTo(stands, stands)
        }
    }

    private cornerTo({ x, y }: Point, { width, scale }: Pick<TableView, 'width' | 'scale'>) {
        this.liftOver({ x, y }, scale)
        this.standAt({ x: x + width / 2, y }, scale, this.animates)
    }

    private restNotDrawn(shown: TableView, rest = this.setting.restScale()): number | undefined {
        const isOff = this.resting && rest > 0 && Math.abs(rest / shown.scale - 1) > ScaleMatch
        return isOff ? rest : undefined
    }

    viewStands() {
        if (this.stopped) {
            return
        }
        this.comesTo = undefined
        const shown = this.setting.shown?.()
        if (shown && this.goesTo && !isSameView(shown, this.goesTo)) {
            this.goesTo = undefined
        }
        if (shown && !this.passesBand(shown, shown)) {
            this.lifted = undefined
        }
        this.goesToRestIn(undefined)
    }

    handMoved() {
        this.stoodIn.clear()
        this.standsAgainFor = undefined
        this.slidFrom = undefined
        this.comesTo = undefined
        this.handKeeps = this.flying
        this.stopped = false
        this.goesTo = undefined
        this.goesToRestIn(undefined)
        this.whole = undefined
        if (this.place) {
            this.place = { ...this.place, unslid: undefined, by: 'slide' }
        }
        this.forCharter = undefined
        this.fromCharter = undefined
        this.waits = undefined
        this.leaveWalk()
        this.walkKept = this.flying
        this.leaveToHand()
        this.popupLeft = this.popupAnchor
        if (this.held) {
            this.held = { guild: this.held.guild, frame: undefined }
        }
    }
}
