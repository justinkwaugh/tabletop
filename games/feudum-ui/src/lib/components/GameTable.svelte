<script lang="ts">
    import { assertExists, type Point, type RectangleDimensions } from '@tabletop/common'
    import { holdView } from '$lib/utils/viewHold.js'
    import {
        eachTableRest,
        followTable,
        onceTableRests,
        RestWait,
        shownTable,
        type TableView
    } from '$lib/utils/tableView.js'
    import { spendMapPress } from '$lib/utils/mapPress.js'
    import type { StepRun } from '$lib/animators/stepRunAnimator.svelte.js'
    import { isPressed, onTwoTaps } from '$lib/utils/twoTaps.js'
    import { RestPress } from '$lib/utils/restPress.js'
    import { TableArea } from '$lib/utils/boardGeometry.js'
    import { writsToRead } from '$lib/utils/writPiece.js'
    import { tick, untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import {
        CustomFont,
        ScalingWrapper,
        DefaultSideContent,
        DefaultTableLayout,
        GameSession,
        HistoryControls,
        visualClientRect
    } from '@tabletop/frontend-components'
    import type { HydratedFeudumGameState, FeudumProjectedState } from '@tabletop/feudum'
    import History from '$lib/components/History.svelte'
    import PayBox from '$lib/components/table/PayBox.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import { setBoardViewport } from '$lib/components/map/boardViewport.js'
    import ActionArea from '$lib/components/table/ActionArea.svelte'
    import EdgeGlows from '$lib/components/table/EdgeGlows.svelte'
    import CollectChips from '$lib/components/table/CollectChips.svelte'
    import FeedTabs from '$lib/components/table/FeedTabs.svelte'
    import MoreMap from '$lib/components/table/MoreMap.svelte'
    import Header from '$lib/components/table/Header.svelte'
    import ScrollPoint from '$lib/components/table/ScrollPoint.svelte'
    import ZoomRow from '$lib/components/table/ZoomRow.svelte'
    import { TableZoom } from '$lib/model/tableZoom.svelte.js'
    import { payStands } from '$lib/model/payPlace.js'
    import { leastPlateWidth, payPiecesOf, payPressesOf } from '$lib/model/plateRow.js'
    import type { PlateCell } from '$lib/model/ownPlate.js'
    import OwnPlate from '$lib/components/table/OwnPlate.svelte'
    import SpokenLine from '$lib/components/table/SpokenLine.svelte'
    import DawnTable from '$lib/components/table/DawnTable.svelte'
    import { pursePlace } from '$lib/model/pursePlace.js'
    import EndPurses from '$lib/components/table/EndPurses.svelte'
    import EndCharters from '$lib/components/table/EndCharters.svelte'
    import EndTable from '$lib/components/table/EndTable.svelte'
    import { seatNames } from '$lib/model/actionPanel.js'
    import { dawnPlace } from '$lib/utils/dawnPlace.js'
    import { pressDropsRing } from '$lib/utils/focusRing.js'
    import AnswerCard from '$lib/components/hand/AnswerCard.svelte'
    import GuildPick from '$lib/components/guilds/GuildPick.svelte'
    import ReeveBoard from '$lib/components/guilds/ReeveBoard.svelte'
    import { AnswerCardRoom, twoCards } from '$lib/model/playedSlot.js'
    import BottomHand from '$lib/components/hand/BottomHand.svelte'
    import Mat from '$lib/components/hand/Mat.svelte'
    import PlayedInHand from '$lib/components/hand/PlayedInHand.svelte'
    import FlatWrits from '$lib/components/hand/FlatWrits.svelte'
    import FoldedWrits from '$lib/components/hand/FoldedWrits.svelte'
    import KeptWrits from '$lib/components/hand/KeptWrits.svelte'
    import WritFan from '$lib/components/hand/WritFan.svelte'
    import RaisedWrit from '$lib/components/hand/RaisedWrit.svelte'
    import WritTabs from '$lib/components/hand/WritTabs.svelte'
    import {
        MatSizes,
        matRim,
        writHeight,
        openRow,
        RaisedOver,
        aloneTabs,
        raisedOverDesk,
        RaisedSizes
    } from '$lib/model/matLayout.js'
    import type { MatView, RaisedWrit as RaisedWritView } from '$lib/model/writMat.js'
    import {
        DeskPlayedRow,
        emptyHandPlace,
        emptyHandStrip,
        fanFits,
        PlayedRoom,
        sidewaysPlayedRow,
        uprightHandPlace,
        UprightOverView
    } from '$lib/utils/handLayout.js'
    import GoodsTab from '$lib/components/setup/GoodsTab.svelte'
    import StartingGoodsCard from '$lib/components/setup/StartingGoodsCard.svelte'
    import { setTableLayers } from '$lib/components/table/tableLayersContext.js'
    import StepStrip from '$lib/components/table/StepStrip.svelte'
    import TaxScroll from '$lib/components/table/TaxScroll.svelte'
    import TableOverlays from '$lib/components/table/TableOverlays.svelte'
    import { FontFaces } from '$lib/fonts/fonts.js'
    import { CornerRowWidth, CornerRowBand } from '$lib/model/viewEdges.js'
    import { BoardFocus } from '$lib/model/boardFocus.svelte.js'
    import { coverBelowScaleOf, restScaleOf, zoomRowBandOf } from '$lib/model/restScale.js'
    import type { HeldMap } from '$lib/model/heldMap.js'
    import { PhoneLayout, type PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import { toRestOf, type ToRest } from '$lib/model/popupAtRest.js'
    import { stepFrame, stepRings } from '$lib/model/stepFrame.js'
    import { taxScrollAtHead, taxScrollPlace, taxScrollRoomOf } from '$lib/model/taxScrollPlace.js'
    import { FeudumGameSession } from '$lib/model/session.svelte'
    import { setGameSession } from '$lib/model/sessionContext.svelte'

    let {
        gameSession
    }: { gameSession: GameSession<FeudumProjectedState, HydratedFeudumGameState> } = $props()

    function ensureFeudumGameSession(
        session: GameSession<FeudumProjectedState, HydratedFeudumGameState>
    ): FeudumGameSession {
        if (session instanceof FeudumGameSession) {
            return session
        }
        throw new Error('GameTable expected a FeudumGameSession')
    }

    const feudumSession = untrack(() => ensureFeudumGameSession(gameSession))
    setGameSession(feudumSession)
    setTableLayers(feudumSession.layers)

    const restPress = new RestPress({
        resting: () => feudumSession.cardEnds.resting,
        endRest: () => feudumSession.endRest(),
        shown: () => !feudumSession.updatingVisibleState,
        settled: () => feudumSession.waitForVisibleTransitionSettled()
    })

    const phone = new PhoneLayout()
    const FoldedShare = 0.72

    let wrapper = $state<ScalingWrapper>()
    let boardView = $state<HTMLElement>()
    let viewSize = $state({ width: 0, height: 0 })
    let expanded = $state(false)
    let laidOut = $state({ width: 0, height: 0 })
    let zoomRow = $state<ZoomRow>()

    const slideWait = new RestWait(() => shownIn)
    const stepWait = new RestWait(() => shownIn)

    const zoom = new TableZoom({
        view: () => wrapper,
        viewSize: () => viewSize,
        laidOut: () => laidOut,
        shown: () => shownIn && shownTable(shownIn),
        moved: () => focus.handMoved(),
        onceRests: stepWait.onceRests
    })

    /** Read a part at a time, so the view follows only what `BoardFocus` asks for. */
    const heldMap: HeldMap = {
        get scale() {
            return restScale
        },
        get actions() {
            return feudumSession.gameState.actionCount
        },
        get turn() {
            return feudumSession.ownTurn
        },
        get pawns() {
            return feudumSession.ownPawns
        },
        get watches() {
            return !expanded && !feudumSession.isMyTurn && !stepped
        },
        shows: shownMiddle
    }

    const focus: BoardFocus = new BoardFocus({
        view: () => (wrapper ? zoom : undefined),
        restScale: () => restScale,
        desk: () => !phone.phone,
        viewSize: () => viewSize,
        tableDrawn: () => ({ height: TableArea.height + tableBand, middled: expanded }),
        held: () => (phone.sideways ? heldMap : undefined),
        answerCardRoom: () => (answerAlone ? AnswerCardRoom : 0),
        handToCome: () => (answerAlone && !expanded ? sidewaysPlayedRow(phoneColumn) : 0),
        popupRoom: () => feudumSession.popupRoom,
        scrollRoom: () =>
            phone.phone && scrollAtFoot ? taxScrollRoomOf(scrollAtFoot, scrollView) : undefined,
        handStrip: () => stripTaken,
        payStands: () => payAt,
        feedStands: () => feedAt,
        animate: () => !phone.reducedMotion,
        pickFrame: () => shownStep ?? feudumSession.pickFrame,
        flying: () => feudumSession.viewWaits,
        holds: () => feudumSession.grownGuild,
        restsAt: (scale, room) => feudumSession.frameBoardAt(scale, room),
        boardsAt: (size) => feudumSession.standGuildsAt(size),
        boardsShrink: () => phone.upright && !expanded,
        meets: () => feudumSession.guildMeets,
        grownBy: () =>
            pickAlone && playedInHand && phone.sideways
                ? sidewaysPlayedRow(phoneColumn) - (expanded ? CornerRowBand : 0)
                : 0,
        sidesIn: () => feudumSession.guildSides,
        slidesTo: (slide) => feudumSession.slideGuilds(slide),
        shown: shownNow,
        onceRests: slideWait.onceRests,
        ringed: () => feudumSession.stepRings.lasting,
        charterRead: () => feudumSession.readCharter !== undefined,
        viewer: () => feudumSession.viewer,
        position: () => feudumSession.gameState.actionChecksum,
        looksBack: () => looksBack,
        hold: () => phone.hold,
        veiled: () => feudumSession.mapVeiled,
        edgesShaded: () => phone.sideways && !expanded,
        handOver: () => (phone.phone ? stripTaken : stripStands),
        besideDawnTable: () => besideDawnTable
    })
    let looksBack = $derived(feudumSession.isViewingHistory)
    let stepped = $derived(looksBack && !feudumSession.historyLog.replaying)
    let stepSpaces = $derived(stepped ? (feudumSession.stepPicture?.spaces ?? []) : [])
    let shownStep = $derived(
        stepped
            ? stepFrame(
                  feudumSession.historyLog.step?.told.id ?? 'no step',
                  stepSpaces,
                  viewSize,
                  feudumSession.stepMarking.leftBeside
              )
            : undefined
    )
    let stepGlows = $derived(
        stepRings(stepSpaces).map((ring) => (phone.sideways ? { ...ring, drawn: ring } : ring))
    )
    /** R-4.12 */
    let dawnStands = $derived(feudumSession.scoresStand)
    let hand = $derived(dawnStands ? undefined : feudumSession.bottomHand)
    const { writFold, foldStands, dropAway } = feudumSession.cardGlide
    let slot = $derived(feudumSession.tableSlot)
    let playedInHand = $derived(
        hand === undefined && !dawnStands && slot !== undefined && !looksBack
    )
    let watching = $derived(
        hand === undefined &&
            !dawnStands &&
            feudumSession.watchesATurn &&
            !phone.sideways &&
            !looksBack
    )
    let collectsSideways = $derived(
        phone.sideways && feudumSession.landscapes.panel !== undefined && feudumSession.handReturns
    )
    let dawnHasPlace = $derived(
        dawnStands ||
            (feudumSession.dawnPlaceKept &&
                !hand &&
                !playedInHand &&
                !collectsSideways &&
                !looksBack)
    )
    /** R-3.14.1, R-3.14.2 */
    let answerAlone = $derived(phone.sideways && hand?.answering !== undefined)
    let pickOver = $derived(phone.upright && !expanded)
    let cardCovered = $derived(
        phone.upright &&
            (feudumSession.layers.guildRead !== undefined || feudumSession.grownGuild !== undefined)
    )
    let pickAlone = $derived(
        (phone.sideways || (expanded && !phone.phone)) && feudumSession.grownGuild !== undefined
    )
    let writs = $derived(feudumSession.mat)
    let sidewaysHeight = $state<number>()
    let writAlone = $derived(
        phone.sideways && sidewaysHeight !== undefined ? writs?.raised : undefined
    )
    const readAlone = writsToRead(feudumSession.layers, () => writs?.writs ?? [])
    let overLimit = $derived(feudumSession.writsOverLimit !== undefined)
    let tabbed = $derived(feudumSession.theirWrits ?? (overLimit && !writAlone ? writs : undefined))
    let mat = $derived(feudumSession.handPanel ? writs : undefined)
    let writsInHand = $derived((hand?.playing || hand?.answering) && !overLimit ? writs : undefined)
    let writsApart = $derived(mat || writsInHand ? undefined : writs)
    /** R-4.12.3 */
    let lastWrits = $derived(
        dawnHasPlace &&
            !dawnStands &&
            !feudumSession.endTable &&
            !feudumSession.handReturns &&
            writsApart !== undefined
    )
    let opened = $state<{ key: string; height: number }>()
    let foldKey = $derived(
        [
            feudumSession.myPlayerId,
            feudumSession.gameState.turnManager.currentTurn()?.start,
            phone.sideways ? 'sideways' : 'upright',
            mat ? 'mat' : 'writs',
            ...(slot?.cards ?? []).map(({ key }) => key)
        ].join(' ')
    )
    let isOpen = $derived(opened?.key === foldKey)
    const toggleFold = () => {
        opened = isOpen ? undefined : { key: foldKey, height: row.height }
    }
    let matFold = $derived(phone.sideways ? { open: isOpen, toggle: toggleFold } : undefined)
    let writsOpen = $derived(phone.phone && isOpen && !overLimit ? writsApart : undefined)
    let writsByTheReeve = $derived(
        phone.sideways && feudumSession.reeveBoard ? writsApart : undefined
    )
    let row = $state({ width: 0, height: 0 })
    let rowWidth = $derived(row.width)
    let matCompact = $derived(phone.carousel || rowWidth === 0 || !fanFits(rowWidth))
    const StripRestMs = 100
    let keptStrip = $state.raw({ width: 0, height: 0 })
    let deskStrip = $derived(
        Math.max(
            keptStrip.width === viewSize.width ? keptStrip.height : 0,
            expanded && !phone.phone && playedInHand ? DeskPlayedRow : 0
        )
    )
    let strip = $state(0)
    function keepStrip(height: number) {
        const { width } = viewSize
        if (!looksBack && !dawnHasPlace && !feudumSession.handPanel) {
            const before = keptStrip.width === width ? keptStrip.height : 0
            keptStrip = { width, height: Math.max(before, height) }
        }
    }
    /**
     * Read once it rests: a tablet's hand is first drawn as the taller carousel of the column it
     * left.
     */
    const measureStrip: Attachment<HTMLElement> = (node) => {
        let resting: ReturnType<typeof setTimeout> | undefined
        if (untrack(() => phone.phone && strip === 0)) {
            strip = node.clientHeight
        }
        const observer = new ResizeObserver(() => {
            clearTimeout(resting)
            resting = setTimeout(() => keepStrip(node.clientHeight), StripRestMs)
            requestAnimationFrame(() => {
                if (node.isConnected) {
                    strip = node.clientHeight
                }
            })
        })
        observer.observe(node)
        return () => {
            clearTimeout(resting)
            observer.disconnect()
        }
    }
    let noHandStrip = $derived.by(() => {
        if (feudumSession.watchesATurn || hand?.playing) {
            return emptyHandStrip(expanded ? viewSize.width : rowWidth, feudumSession.ownHandCount)
        }
        return feudumSession.handPanel?.drafting || dawnHasPlace ? dawnRoom : 0
    })
    let stripFoot = $derived.by(() => {
        if (!expanded || phone.phone) {
            return 0
        }
        return looksBack ? backPlace : Math.max(deskStrip, stripStands, noHandStrip)
    })
    let stripStands = $derived(
        expanded && (hand || (playedInHand && !pickAlone) || dawnHasPlace || looksBack) ? strip : 0
    )
    let stripTaken = $derived(phone.phone && !answerAlone && !pickAlone ? stripStands : 0)
    let restView = $derived({
        width: viewSize.width,
        height: Math.max(0, viewSize.height - stripFoot)
    })
    let restScale = $derived(restScaleOf(restView, phone.hold))
    let tableBand = $derived(
        phone.hold
            ? Math.max(zoomRowBandOf(phone.hold), focus.footRoom)
            : restScale > 0
              ? stripFoot / restScale
              : 0
    )
    let scrollView = $derived({
        view: viewSize,
        ...(phone.hold ? { hold: phone.hold } : {}),
        strip: expanded ? deskStrip : 0,
        deskScale: restScale
    })
    let scrollAtFoot = $derived(
        feudumSession.taxScroll && viewSize.width > 0
            ? taxScrollPlace(feudumSession.taxScroll, scrollView)
            : undefined
    )
    let paying = $derived.by(() => {
        const open = phone.hold && !feudumSession.feastPaid
        const cells = open ? (feudumSession.ownPlate?.cells ?? []) : []
        return cells.some(({ pays }) => pays) ? cells : undefined
    })
    const payGround = (cells: readonly PlateCell[], hold: PhoneHold) => ({
        view: viewSize,
        hold,
        plate: leastPlateWidth(feudumSession.ownPlate?.stands ?? cells, true),
        presses: (columns: number) => payPressesOf(cells, columns),
        strip: stripTaken,
        fight: feudumSession.commitPanel !== undefined,
        ...(feudumSession.owedTab ? { tab: feudumSession.owedTab } : {})
    })
    /** `undefined` at any other time: the view is placed again for each new value. */
    let feedAt = $derived.by(() => {
        const feeding = feudumSession.nourish.tileRoom
        const cells = feudumSession.ownPlate?.cells
        return phone.hold && cells && feeding
            ? payStands({
                  ...payGround(cells, phone.hold),
                  under: writs && !expanded ? row.height : 0,
                  feeding
              })
            : undefined
    })
    let payAt = $derived.by(() => {
        if (feudumSession.feedsNow) {
            return feedAt ?? []
        }
        return phone.hold && paying ? payStands(payGround(paying, phone.hold)) : []
    })
    let writsRoom = $derived({
        view: viewSize,
        ...(phone.hold ? { hold: phone.hold } : {}),
        strip: expanded ? strip : 0
    })
    let writsOverRow = $derived(phone.sideways && !expanded && feudumSession.writsOver.length > 0)
    let stripOverRow = $derived(
        expanded &&
            !answerAlone &&
            Boolean(writAlone || hand || dawnHasPlace || (playedInHand && !pickAlone))
    )
    let zoomRowAside = $derived(writsOverRow || stripOverRow)
    let tableHeld = $derived(focus.boardsHold || feudumSession.mapVeiled)
    let zoomHeld = $derived(focus.boardsIn || feudumSession.mapVeiled)
    let scrollPlace = $derived(
        scrollAtFoot && phone.phone && focus.scrollEnd === 'head'
            ? taxScrollAtHead(scrollAtFoot, scrollView)
            : scrollAtFoot
    )
    let raisedSize = $derived(
        phone.phone
            ? RaisedSizes.phone
            : raisedOverDesk(restView, (tabbed ?? writs)?.raised?.halves ?? [])
    )
    let handPlace = $state({ height: 0, sideways: false, width: 0, set: false })
    const FoldedMatRoom = 60
    let taxAlone = $derived(
        feudumSession.playedSlot.some(({ kind, active }) => kind === 'tax' && active) &&
            !twoCards(feudumSession.playedSlot)
    )
    let handWith = $derived(emptyHandPlace(rowWidth, feudumSession.ownHandCount + 1, phone.hold))
    let heldPlace = $derived(
        !phone.phone || (taxAlone && !phone.sideways && !handPlace.sideways)
            ? handPlace.height || handWith
            : 0
    )
    let noHand = $derived(emptyHandPlace(rowWidth, feudumSession.ownHandCount, phone.hold))
    let watchedPlace = $derived(
        !phone.phone && handPlace.set && handPlace.width === rowWidth ? handPlace.height : noHand
    )

    let column = $state(0)
    let phoneColumn = $derived(phone.phone && column > 0 ? column : undefined)

    let dawnRoom = $derived(
        dawnPlace({
            width: (!expanded && rowWidth) || viewSize.width,
            ...(phone.hold ? { hold: phone.hold } : {}),
            carousel: phone.carousel,
            ...(phoneColumn === undefined ? {} : { column: phoneColumn }),
            writs: writs?.writs.length ?? 0,
            over: expanded,
            last: !feudumSession.handReturns
        })
    )
    let live = $state.raw<{ readonly key: string; readonly over: number; readonly under: number }>()
    let liveKey = $derived([phone.hold, column, viewSize.width, expanded].join(' '))
    function readLive(stack: HTMLElement) {
        const view = stack.querySelector('[data-board-view]')
        const band = stack.querySelector('[data-turn-controls]')
        if (looksBack || !view || !band) {
            return
        }
        if (expanded) {
            const under = phone.phone ? strip : stripFoot
            if (under > 0) {
                live = { key: liveKey, over: band.getBoundingClientRect().height, under }
            }
            return
        }
        const [whole, map] = [stack.getBoundingClientRect(), view.getBoundingClientRect()]
        live = { key: liveKey, over: map.top - whole.top, under: whole.bottom - map.bottom }
    }
    const keepLive: Attachment<HTMLElement> = (stack) => {
        const observer = new ResizeObserver(() => requestAnimationFrame(() => readLive(stack)))
        for (const each of [
            stack,
            stack.querySelector('[data-board-view]'),
            stack.querySelector('[data-turn-controls]')
        ]) {
            if (each) {
                observer.observe(each)
            }
        }
        return () => observer.disconnect()
    }
    const keepLiveStrip: Attachment<HTMLElement> = (stack) => readLive(stack)
    let kept = $derived(live?.key === liveKey ? live : undefined)
    const BackLeast = { desk: 96, upright: 120, sideways: 80 } as const
    const HandUp = 5
    let backPlace = $derived.by(() => {
        const least = BackLeast[phone.hold ?? 'desk']
        return Math.max(least + backCorner.height, kept?.under ?? handUnder())
    })
    function handUnder(): number {
        if (expanded && phone.sideways) {
            return dawnPlace({
                width: rowWidth,
                hold: 'sideways',
                carousel: true,
                ...(phoneColumn === undefined ? {} : { column: phoneColumn }),
                writs: 0,
                over: true
            })
        }
        return expanded && !phone.phone
            ? emptyHandStrip(rowWidth, HandUp)
            : emptyHandPlace(rowWidth, HandUp, phone.hold)
    }
    let backCorner = $derived({
        width: expanded && !phone.upright ? CornerRowWidth : 0,
        height: expanded && phone.upright ? CornerRowBand : 0
    })

    const StepFoot = { desk: 12, phone: 6 } as const
    const StepHead = 2

    let besideDawnTable = $derived.by(() => {
        const { width, height } = viewSize
        const stands = dawnHasPlace || hand || writs || playedInHand ? row.height : 0
        const kept = watching ? watchedPlace : playedInHand ? heldPlace : 0
        const now = Math.max(stands, kept)
        const view = { width, height: expanded ? height : height + now - dawnRoom }
        const deskFoot = expanded && !phone.phone ? Math.max(deskStrip, dawnRoom) : 0
        const rest = { width, height: Math.max(0, view.height - deskFoot) }
        return {
            ...view,
            strip: expanded && phone.phone ? Math.max(stripTaken, dawnRoom) : 0,
            restScale: restScaleOf(rest, phone.hold)
        }
    })

    /** R-6.2 */
    let pursesAt = $derived(
        pursePlace({
            count: feudumSession.endPurses?.length ?? 0,
            ...(phone.hold ? { hold: phone.hold } : {}),
            width: viewSize.width,
            restScale
        })
    )

    let goods = $derived(
        feudumSession.startingGoodsPanel?.deciding ? feudumSession.startingGoodsPanel : undefined
    )

    const GoodsRoom = { desk: 656, sideways: 452, upright: 0 }
    let goodsHold = $derived(
        viewSize.width > 0 && viewSize.width < GoodsRoom[phone.hold ?? 'desk']
            ? 'upright'
            : phone.hold
    )

    let shownIn = $state.raw<HTMLElement>()
    setBoardViewport(() => shownIn)

    function readTheView({ clientWidth: width, clientHeight: height }: HTMLElement) {
        if (width !== viewSize.width || height !== viewSize.height) {
            viewSize = { width, height }
        }
    }

    function shownNow(): TableView | undefined {
        const shown = shownIn && shownTable(shownIn)
        return shown && { ...shown, scale: wrapper?.viewScale() ?? shown.scale }
    }

    function shownMiddle(): Point | undefined {
        const shown = shownNow()
        return shown && { x: shown.x + shown.width / 2, y: shown.y + shown.height / 2 }
    }

    function toRest(): ToRest | undefined {
        const { rests } = focus
        if (!rests || !shownIn) {
            return undefined
        }
        const shown = shownTable(shownIn)
        return shown && toRestOf(shown, rests, visualClientRect(shownIn))
    }

    function measureView(viewport: HTMLElement): () => void {
        const refit = async () => {
            readTheView(viewport)
            await tick()
            focus.viewRefitted()
        }
        // The next frame: refitting inside the observer's delivery would resize what it watches.
        // The wrapper refits itself to each new size first, and the table settles after it.
        const observer = new ResizeObserver(() => requestAnimationFrame(refit))
        observer.observe(viewport)
        readTheView(viewport)
        focus.viewRefitted()
        return () => observer.disconnect()
    }

    function observeSize(
        node: Element,
        current: () => RectangleDimensions,
        keep: (size: RectangleDimensions) => void,
        tall: (height: number) => number = Math.floor,
        rested?: () => void
    ) {
        const read = () => {
            const box = node.getBoundingClientRect()
            const width = Math.floor(box.width)
            const height = tall(box.height)
            if (width !== current().width || height !== current().height) {
                keep({ width, height })
            }
        }
        const observer = new ResizeObserver(() =>
            requestAnimationFrame(() => {
                read()
                rested?.()
            })
        )
        observer.observe(node)
        read()
        return () => observer.disconnect()
    }

    /** To the part of a px: what stands in the row's place is as tall, so the map holds still. */
    const measureRow: Attachment<HTMLElement> = (node) => {
        const { sideways } = phone
        return observeSize(
            node,
            () => row,
            (size) => (row = size),
            (height) => height,
            () => {
                if (sideways) {
                    sidewaysHeight = row.height
                }
            }
        )
    }

    /** The scaling wrapper's view is an imperative camera, so it is moved, not bound. */
    const placeTheMap: Attachment<HTMLElement> = () => {
        untrack(() => {
            if (phone.sideways && shownIn) {
                readTheView(shownIn)
            }
        })
        focus.settle()
    }

    const noteTheRest: (viewport: HTMLElement) => Attachment<HTMLElement> = (viewport) => () => {
        const { restsFor } = focus
        return restsFor && eachTableRest(viewport, () => focus.mapRests(restsFor))
    }

    const keepTheHead: (viewport: HTMLElement) => Attachment<HTMLElement> = (viewport) => () =>
        focus.boardsIn && (focus.carriesBoards || !focus.resting)
            ? slideUnderBoards(viewport)
            : phone.sideways && !expanded && !focus.resting
              ? eachTableRest(viewport, () => focus.handRests())
              : undefined

    const slideUnderBoards = (viewport: HTMLElement) => {
        const letGo = untrack(() => followTable(viewport, (shown) => focus.boardsKeepTo(shown)))
        const stopWaiting = eachTableRest(viewport, restUnderBoards)
        return () => {
            letGo()
            stopWaiting()
        }
    }
    const restUnderBoards = () => {
        if (focus.boardsIn && fingers.size === 0 && !mouseDown) {
            focus.handRests()
        }
    }

    /**
     * A finger may lift off a piece that has gone, whose own events never pass through the view:
     * the window hears of every lift. A new first finger clears one whose lift never came.
     */
    const fingers = new Set<number>()
    let mouseDown = false
    const touches = ({ pointerId, pointerType, isPrimary }: PointerEvent) => {
        if (pointerType === 'mouse') {
            mouseDown = true
            return
        }
        if (isPrimary) {
            fingers.clear()
        }
        fingers.add(pointerId)
        focus.handTouched()
    }
    const lifts = ({ pointerId, pointerType }: PointerEvent) => {
        if (pointerType === 'mouse') {
            if (mouseDown) {
                mouseDown = false
                restOnceLetGo()
            }
        } else if (fingers.delete(pointerId) && fingers.size === 0) {
            focus.handLifted()
            restOnceLetGo()
        }
    }
    let bottomHand = $state<BottomHand>()
    let overlays = $state<TableOverlays>()
    const cancels = (event: PointerEvent) => {
        lifts(event)
        bottomHand?.takenBack(event)
        overlays?.takenBack()
    }
    const restOnceLetGo = () => {
        if (shownIn && focus.boardsIn) {
            onceTableRests(shownIn, restUnderBoards)
        }
    }

    let walkPressed: StepRun | undefined
    const notesTheWalk = () => {
        walkPressed = feudumSession.stepRun.running
    }
    const endsTheWalk = () => {
        if (walkPressed && feudumSession.stepRun.running === walkPressed) {
            feudumSession.stepRun.settle()
        }
    }

    const watchTheView: (viewport: HTMLElement) => Attachment<HTMLElement> = (viewport) => () =>
        untrack(() => {
            shownIn = viewport
            const ends = [
                measureView(viewport),
                holdView(viewport, { pan: () => tableHeld, zoom: () => zoomHeld }),
                onTwoTaps(viewport, {
                    held: () => focus.boardsHold && !feudumSession.mapVeiled,
                    isPress: isPressed,
                    done: () => wrapper?.toggleExpanded()
                }),
                feudumSession.watchActs(
                    (places) => !expanded && focus.showAct(places) && !phone.reducedMotion,
                    () => focus.isComing()
                ),
                eachTableRest(viewport, () => {
                    if (wrapper) {
                        feudumSession.restBoardAt(wrapper.viewScale())
                    }
                })
            ]
            return () => {
                for (const end of ends) {
                    end()
                }
                slideWait.onceRests(undefined)
                stepWait.onceRests(undefined)
                shownIn = undefined
            }
        })

    const takesItsOwn = (pressed: EventTarget | null) =>
        pressed instanceof Element &&
        pressed.closest('[data-turned-charters] [data-enlarge], [data-end-press]') !== null

    const goAlong: (viewport: HTMLElement) => Attachment<HTMLElement> = (viewport) => () => {
        const { hold } = phone
        const leave = feudumSession.slidesWith(focus)
        const deafen = spendMapPress(viewport, {
            takes: (pressed) =>
                feudumSession.stepRun.walks ||
                feudumSession.isPressLate ||
                (feudumSession.takesMapPress && !takesItsOwn(pressed)),
            spend: () => {
                if (!feudumSession.endWalk()) {
                    feudumSession.endSteps()
                }
            }
        })
        return () => {
            leave()
            deafen()
            // Turned: what the steps have still to slide was worked out for the other view.
            if (phone.hold !== hold && feudumSession.stepSkip.playing) {
                feudumSession.endSteps()
            }
        }
    }

    let looksAtWhole = $derived(phone.sideways && !expanded)
    function zoomIn() {
        if (!(looksAtWhole && focus.showMap())) {
            zoom.step('in')
        }
    }
    function zoomOut() {
        if (looksAtWhole) {
            focus.showWhole()
        } else {
            zoom.step('out')
        }
    }

    function movedByHand() {
        zoom.handMoved()
        focus.handMoved()
    }

    function fillsTheScreen(fills: boolean) {
        if (fills === expanded) {
            return
        }
        zoom.letGo()
        expanded = fills
        if (!fills) {
            keptStrip = { width: 0, height: 0 }
            strip = 0
            void zoomRow?.focusOpener()
        }
        // Read as it changes: a frame later the table would first be drawn for the view it left.
        void tick().then(() => shownIn && readTheView(shownIn))
    }

    function onLayerKey(event: KeyboardEvent) {
        const takes =
            feudumSession.moments.key(event) ||
            feudumSession.layers.key(event) ||
            (event.key === 'Escape' && feudumSession.leaveEndColumn())
        if (takes) {
            event.preventDefault()
            event.stopPropagation()
        }
    }
</script>

{#snippet matOf(mat: MatView, rises: boolean)}
    <Mat {mat} {rises} compact={matCompact} fold={rises ? undefined : matFold} />
{/snippet}

{#snippet flatWrits(shown: MatView)}
    {@const size = matCompact ? MatSizes.phone : MatSizes.desk}
    {#if overLimit}
        <div style:height="{writHeight(size.writ) + size.rim.block * 2}px"></div>
    {:else}
        <div class="contents" data-mat-of={shown.playerId}>
            <FlatWrits
                mat={shown}
                width={size.writ}
                gap={size.gap}
                rim={matRim(size)}
                magnified={matCompact ? undefined : 'corner'}
            />
        </div>
    {/if}
{/snippet}

{#snippet tabbedWrits()}
    {#if tabbed}
        <div class="tabs-over" class:expanded>
            <WritTabs mat={tabbed} hold={phone.hold ?? 'desk'} {raisedSize} />
        </div>
    {/if}
{/snippet}

{#snippet drawnWrits()}
    {#if viewSize.width > 0}
        <WritFan writs={feudumSession.writsOver} room={writsRoom} />
    {/if}
{/snippet}

{#snippet aloneWrit(raised: RaisedWritView)}
    <div style:height="{sidewaysHeight}px"></div>
    <div class="alone-writ" {@attach readAlone}>
        <RaisedWrit
            {raised}
            size={RaisedSizes.alone}
            phone={phone.phone}
            alone={aloneTabs(rowWidth, CornerRowWidth)}
        />
    </div>
{/snippet}

{#snippet risen()}
    {#if writs?.raised && !mat && !overLimit && !phone.sideways}
        <div class="rise" style:--over="{RaisedOver}px">
            <RaisedWrit raised={writs.raised} size={raisedSize} phone={phone.phone} />
        </div>
    {/if}
{/snippet}

{#snippet foldedWrits(shown: MatView, inPlace = false)}
    <div
        class="folded-writs"
        class:in-place={inPlace}
        data-mat-of={shown.playerId}
        {@attach writFold}
        in:foldStands|global
    >
        <FoldedWrits
            count={shown.writs.length}
            width={MatSizes.phone.writ}
            open={false}
            toggle={toggleFold}
        />
    </div>
{/snippet}

{#snippet openedWrits(shown: MatView, room = rowWidth)}
    {@const hold = phone.sideways ? 'sideways' : 'upright'}
    {@const row = openRow(shown.writs.length + 1, room - 16, hold)}
    <div class="opened-writs" style:gap="{row.gap}px" data-mat-of={shown.playerId}>
        <FlatWrits mat={shown} width={row.width} gap={row.gap} magnified="foot" />
        {#if phone.sideways}
            <button
                type="button"
                class="fold-back"
                aria-label="Fold your writs"
                aria-expanded="true"
                data-writs-fold="open"
                onclick={toggleFold}
            >
                <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                    <path
                        d="M10 3 L5 8 L10 13"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    ></path>
                </svg>
            </button>
        {:else}
            <FoldedWrits
                count={shown.writs.length}
                width={Math.round(row.width * FoldedShare)}
                open
                toggle={toggleFold}
            />
        {/if}
    </div>
{/snippet}

{#snippet payBox()}
    {#if paying && focus.pay}
        {@const { stand } = focus.pay}
        <PayBox
            pieces={payPiecesOf(paying, stand.columns)}
            {stand}
            goods={feudumSession.feedsNow ? feudumSession.ownPlate?.goods : undefined}
        />
    {/if}
{/snippet}

{#snippet dawnPlaced()}
    <div
        class="dawn-place"
        class:writs={lastWrits}
        style:height="{looksBack ? backPlace : dawnRoom}px"
        data-dawn-place
        {@attach measureRow}
    >
        {#if feudumSession.endTable}
            <EndTable
                view={feudumSession.endTable}
                seats={seatNames(feudumSession)}
                viewer={feudumSession.myPlayerId}
                hold={phone.hold}
                room={looksBack ? backPlace : dawnRoom}
                width={rowWidth || viewSize.width}
                pressable={feudumSession.endColumns}
                press={(column) => feudumSession.pressEndColumn(column)}
            />
        {:else if feudumSession.dawnTable}
            <DawnTable
                view={feudumSession.dawnTable}
                seats={seatNames(feudumSession)}
                hold={phone.hold}
                room={looksBack ? backPlace : dawnRoom}
            />
        {:else if lastWrits}
            {@render handRow('none', false)}
        {/if}
    </div>
{/snippet}

{#snippet stepRow(rises: boolean)}
    {#if writsOpen}
        {@render handRow('none', rises)}
    {:else}
        {@const { step } = feudumSession.historyLog}
        <div
            class="step-row"
            class:phone={phone.phone}
            style:height="{backPlace}px"
            data-step-place
            {@attach measureRow}
        >
            <div
                class="step-room"
                class:by-writs={phone.phone && writsApart}
                style:padding-left="{backCorner.width}px"
                style:padding-bottom="{backCorner.height}px"
            >
                {#if step && feudumSession.stepPicture}
                    <StepStrip
                        {step}
                        picture={feudumSession.stepPicture}
                        hold={phone.hold}
                        among={[rowWidth, writsApart?.writs.length ?? 0, backCorner.width].join(
                            ' '
                        )}
                        room={backPlace -
                            backCorner.height -
                            StepFoot[phone.phone ? 'phone' : 'desk'] -
                            StepHead}
                        beside={phone.upright && !expanded
                            ? {
                                  rise: zoomRowBandOf('upright') * restScale - StepHead,
                                  corner: CornerRowWidth
                              }
                            : undefined}
                    />
                {/if}
            </div>
            {#if writsApart}
                {#if phone.phone}
                    {@render foldedWrits(writsApart, true)}
                {:else}
                    {@render flatWrits(writsApart)}
                {/if}
            {/if}
        </div>
    {/if}
{/snippet}

{#snippet handRow(kind: 'hand' | 'played' | 'none', rises: boolean)}
    {#if mat && matFold?.open && !rises}
        <div class="hand-row" data-mat-open>
            <Mat {mat} fold={matFold} />
        </div>
    {:else if writsOpen}
        <div
            class="hand-row opened"
            class:over={phone.upright}
            style:--place-least="{phone.upright ? uprightHandPlace(rowWidth) : opened?.height}px"
            data-writs-open
            {@attach lastWrits ? undefined : measureRow}
        >
            {@render risen()}
            {@render openedWrits(writsOpen)}
        </div>
    {:else}
        <div
            class="hand-row"
            class:over={phone.upright}
            class:played={kind !== 'hand'}
            class:desk={!phone.phone}
            class:mat-kept={kind === 'played' &&
                phone.sideways &&
                slot !== undefined &&
                twoCards(slot.cards)}
            style:--mat-room="{FoldedMatRoom}px"
            style:--place-least="{uprightHandPlace(rowWidth)}px"
            style:--over-view="{UprightOverView}px"
            style:--foot-room="{PlayedRoom.foot}px"
            style:min-height={kind === 'none' && watching && !phone.phone
                ? `${DeskPlayedRow}px`
                : undefined}
            {@attach lastWrits ? undefined : measureRow}
        >
            {@render risen()}
            {#if kind === 'hand' && hand}
                <BottomHand
                    bind:this={bottomHand}
                    {hand}
                    mat={writsInHand}
                    fitWidth={rowWidth > 0 ? rowWidth : undefined}
                    column={phoneColumn}
                    underView={!rises && !(phone.upright && mat)}
                    least={phone.upright ? uprightHandPlace(rowWidth) + UprightOverView : undefined}
                    rowUnderMat={phone.upright && mat ? row.height : undefined}
                />
            {:else if kind === 'played'}
                <PlayedInHand covered={cardCovered} column={phoneColumn} />
                <div class="row-end">
                    {#if writsApart && !phone.phone}
                        {@render flatWrits(writsApart)}
                    {:else if writsApart && phone.sideways}
                        {@render foldedWrits(writsApart)}
                    {/if}
                    {#if feudumSession.writFan && feudumSession.myPlayerId}
                        {@const { writs, keep } = feudumSession.writFan}
                        {@const kept = writs.filter(({ at }) => at === 'kept')}
                        <KeptWrits
                            playerId={feudumSession.myPlayerId}
                            writs={kept}
                            places={writsApart ? kept.length : keep}
                            size={matCompact ? MatSizes.phone : MatSizes.desk}
                        />
                    {/if}
                </div>
            {/if}
            {#if mat}
                {@render matOf(mat, rises)}
            {/if}
            {#if writsApart && phone.upright}
                {@render foldedWrits(writsApart, kind === 'none')}
            {:else if writsApart && kind !== 'played'}
                <div class="row-end">
                    {#if phone.phone}
                        {@render foldedWrits(writsApart)}
                    {:else}
                        {@render flatWrits(writsApart)}
                    {/if}
                </div>
            {:else if phone.upright && kind === 'played' && feudumSession.writFan}
                <div class="folded-writs" data-mat-of={feudumSession.myPlayerId} aria-hidden="true">
                    <div
                        style:width="{MatSizes.phone.writ}px"
                        style:height="{writHeight(MatSizes.phone.writ)}px"
                        data-mat-writs
                    ></div>
                </div>
            {/if}
        </div>
    {/if}
{/snippet}

{#each FontFaces as face (face.family)}
    <CustomFont fontFamily={face.family} url={face.url} format={face.format} />
{/each}

<svelte:window
    onkeydowncapture={onLayerKey}
    onpointerupcapture={lifts}
    onpointercancelcapture={cancels}
    onclickcapture={notesTheWalk}
    onclick={endsTheWalk}
    onresize={() => zoom.letGo()}
/>

{#snippet pickCard(lapped = false)}
    <PlayedInHand besideBoard={!expanded} peeks {lapped} />
{/snippet}

{#snippet guildPick()}
    {#if feudumSession.guild.grown && !goods}
        <GuildPick
            grown={feudumSession.guild.grown}
            phone={phone.phone}
            sideways={phone.sideways}
            view={viewSize}
            reducedMotion={phone.reducedMotion}
            closing={feudumSession.cardSent}
            over={pickOver}
            front={phone.upright && expanded}
            chipOnFoot={!expanded || !phone.phone}
            card={pickAlone && playedInHand ? pickCard : undefined}
        />
    {/if}
    {#each feudumSession.reeveBoard ? [feudumSession.reeveBoard] : [] as board (board.space)}
        <ReeveBoard
            {board}
            sideways={phone.sideways}
            view={viewSize}
            reducedMotion={phone.reducedMotion}
            over={pickOver}
            front={phone.upright && expanded}
            chipOnFoot={!expanded}
            card={pickAlone && playedInHand ? pickCard : undefined}
        />
    {/each}
{/snippet}

{#snippet ownPlate(room: number)}
    {#if feudumSession.ownPlate}
        <OwnPlate
            plate={feudumSession.ownPlate}
            paint={feudumSession.paintOf(feudumSession.ownPlate.playerId)}
            phone={phone.phone}
            sideways={phone.sideways}
            {room}
        />
    {/if}
{/snippet}

{#snippet goodsTab()}
    {#if goods && feudumSession.goodsFolded}
        <GoodsTab panel={goods} phone={phone.phone} />
    {/if}
{/snippet}

{#snippet turnControls()}
    <div
        class="bg-feudum-surface"
        style:height={looksBack && expanded && kept ? `${kept.over}px` : undefined}
        data-turn-controls
    >
        <Header
            plate={feudumSession.ownPlate ? ownPlate : undefined}
            plateLeast={feudumSession.ownPlate &&
                leastPlateWidth(feudumSession.ownPlate.stands, phone.phone)}
            tab={goods && !phone.phone ? goodsTab : undefined}
            hold={phone.hold}
            leave={expanded ? () => wrapper?.collapse() : undefined}
        />
        <div class="action-cap" data-action-cap inert={feudumSession.updatingVisibleState}>
            <ActionArea />
            {#if phone.phone}
                <ScrollPoint atEnd />
            {/if}
        </div>
        <SpokenLine view={feudumSession.actionPanel} />
    </div>
{/snippet}

<div
    class="feudum-table"
    class:tabbed={tabbed !== undefined}
    data-phone={phone.hold}
    {@attach feudumSession.cardEnds.table}
    {@attach feudumSession.drawnWrits.attach}
    {@attach restPress.attach}
    {@attach pressDropsRing}
>
    <DefaultTableLayout phoneColumns={{ paged: true }}>
        {#snippet mobileControlsContent()}
            <HistoryControls />
        {/snippet}
        {#snippet sideContent()}
            <DefaultSideContent>
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
            </DefaultSideContent>
        {/snippet}
        {#snippet gameContent()}
            <div
                class="game-stack"
                bind:clientHeight={column}
                data-game-stack
                {@attach keepLive}
                {@attach keepLiveStrip}
            >
                <div
                    class="shrink-0"
                    style:height={looksBack && !expanded && kept ? `${kept.over}px` : undefined}
                >
                    {#if !expanded}
                        {@render turnControls()}
                    {/if}
                </div>
                <div class="board-room" data-board-room>
                    <div
                        class="board-view relative grow-0 overflow-hidden"
                        style:flex={phone.phone ? '1' : undefined}
                        class:takes-press={feudumSession.takesMapPress}
                        style:--foot-covered="{stripTaken}px"
                        data-foot-covered={stripTaken || undefined}
                        data-board-view
                        bind:this={boardView}
                        onpointerdowncapture={touches}
                    >
                        <ScalingWrapper
                            bind:this={wrapper}
                            bind:expanded={() => expanded, fillsTheScreen}
                            justify="center"
                            controls="none"
                            coverBelowScale={coverBelowScaleOf(restView, phone.hold)}
                            expandable
                            renderAtViewScale
                            onManualViewChange={movedByHand}
                        >
                            <div
                                class="relative"
                                inert={feudumSession.mapVeiled}
                                bind:clientWidth={laidOut.width}
                                bind:clientHeight={laidOut.height}
                                data-board-content
                            >
                                <Board />
                                {#if tableBand > 0}
                                    <div
                                        class="block"
                                        style:height="{tableBand}px"
                                        data-zoom-row-band={phone.hold ? '' : undefined}
                                        data-hand-strip-band={phone.hold ? undefined : ''}
                                    ></div>
                                {/if}
                            </div>
                            {#snippet overlay(viewport)}
                                <!-- The wrapper hands its view to this snippet alone, so what
                                     watches it hangs here. -->
                                <div
                                    class="contents"
                                    {@attach placeTheMap}
                                    {@attach keepTheHead(viewport)}
                                    {@attach noteTheRest(viewport)}
                                    {@attach goAlong(viewport)}
                                    {@attach watchTheView(viewport)}
                                ></div>
                                {#if goods && !feudumSession.goodsFolded}
                                    <div
                                        class="board-dim"
                                        aria-hidden="true"
                                        data-board-dim
                                        {@attach feudumSession.leavingAnimator.goodsDim}
                                    ></div>
                                    <StartingGoodsCard panel={goods} hold={goodsHold} />
                                {:else if goods && phone.phone}
                                    <div class="phone-tab" style:bottom="{CornerRowBand}px">
                                        {@render goodsTab()}
                                    </div>
                                {/if}
                                {#if phone.sideways && !expanded && !focus.boardsIn && !(goods && !feudumSession.goodsFolded)}
                                    <MoreMap {viewport} asked={feudumSession.askedOnTable} />
                                {/if}
                                <EdgeGlows
                                    lit={tableHeld
                                        ? []
                                        : focus.boardsIn
                                          ? focus.unseen
                                          : (feudumSession.readRings ??
                                            feudumSession.stageLit ??
                                            (stepped ? stepGlows : feudumSession.litOnTable))}
                                    {viewport}
                                    columns={focus.boardColumns}
                                />
                                {#if feudumSession.endDark}
                                    <EndCharters
                                        charters={feudumSession.endCharters ?? []}
                                        seconds={feudumSession.stageSeconds}
                                        seats={seatNames(feudumSession)}
                                        phone={phone.phone}
                                        width={viewSize.width}
                                        height={viewSize.height - stripTaken}
                                        reads={feudumSession.endColumn === 'charters'}
                                        away={feudumSession.readCharter !== undefined}
                                    />
                                {/if}
                                {#if feudumSession.endPurses}
                                    <EndPurses
                                        purses={feudumSession.endPurses}
                                        seconds={feudumSession.stageSeconds}
                                        paintOf={feudumSession.paintOf}
                                        place={pursesAt}
                                    />
                                {/if}
                                {#if feudumSession.feedTabs && !zoomHeld}
                                    <FeedTabs
                                        ground={feudumSession.feedTabs}
                                        {viewport}
                                        phone={phone.phone}
                                        tiles={focus.pay?.stand.box}
                                    />
                                {/if}
                                {#if feudumSession.collectChips && !zoomHeld}
                                    <CollectChips
                                        ground={feudumSession.collectChips}
                                        {viewport}
                                        phone={phone.phone}
                                    />
                                {/if}
                                {#if scrollPlace}
                                    <TaxScroll place={scrollPlace} />
                                {/if}
                                {#if feudumSession.mapVeiled}
                                    <div
                                        class="writs-veil"
                                        aria-hidden="true"
                                        data-writs-veil
                                    ></div>
                                {/if}
                                {#if expanded}
                                    {@render drawnWrits()}
                                    {@render payBox()}
                                {/if}
                                {#if !pickOver}
                                    {@render guildPick()}
                                {/if}
                                {#if writsByTheReeve}
                                    <div class="by-the-reeve">
                                        {#if writsOpen}
                                            {@render openedWrits(writsOpen, viewSize.width)}
                                        {:else}
                                            {@render foldedWrits(writsByTheReeve)}
                                        {/if}
                                    </div>
                                {/if}
                                {#if expanded}
                                    {@render tabbedWrits()}
                                {/if}
                                {#if hand && answerAlone}
                                    <AnswerCard {hand} />
                                {:else if writAlone && expanded}
                                    <div
                                        class="expanded-hand"
                                        data-hand-strip
                                        {@attach measureStrip}
                                    >
                                        {@render aloneWrit(writAlone)}
                                    </div>
                                {:else if hand && expanded}
                                    <div
                                        class="expanded-hand"
                                        data-hand-strip
                                        {@attach measureStrip}
                                        out:dropAway
                                    >
                                        {@render handRow('hand', true)}
                                    </div>
                                {:else if dawnHasPlace && expanded}
                                    <div class="expanded-hand" {@attach measureStrip}>
                                        {@render dawnPlaced()}
                                    </div>
                                {:else if looksBack && expanded}
                                    <div
                                        class="expanded-hand looks-back"
                                        data-hand-strip
                                        {@attach measureStrip}
                                    >
                                        {@render stepRow(true)}
                                    </div>
                                {:else if playedInHand && expanded && !pickAlone}
                                    <div
                                        class="expanded-hand"
                                        data-hand-strip
                                        {@attach measureStrip}
                                    >
                                        {@render handRow('played', true)}
                                    </div>
                                {/if}
                            {/snippet}
                            {#snippet toolbar()}
                                {#if expanded}
                                    <div
                                        class="full-screen-ground"
                                        aria-hidden="true"
                                        data-full-screen-ground
                                    ></div>
                                    {@render turnControls()}
                                    <TableOverlays
                                        bind:this={overlays}
                                        unslid={() => focus.acrossUnslid}
                                        pay={focus.pay?.clear}
                                        strip={stripTaken}
                                        rests={focus.rests}
                                        {toRest}
                                        map={focus}
                                        tableScale={restScale}
                                    />
                                {/if}
                            {/snippet}
                            {#snippet below()}
                                <ZoomRow
                                    bind:this={zoomRow}
                                    plus={{ press: zoomIn, spent: zoom.next('in') === undefined }}
                                    minus={{
                                        press: zoomOut,
                                        spent: zoom.next('out') === undefined
                                    }}
                                    held={zoomHeld}
                                    greyed={!feudumSession.mapVeiled}
                                    aside={zoomRowAside}
                                    full={expanded}
                                    open={() => wrapper?.expand()}
                                />
                            {/snippet}
                        </ScalingWrapper>
                    </div>
                </div>
                {#if !expanded}
                    <div class="view-foot">
                        <div class="over-view" style:height="{viewSize.height}px">
                            {@render drawnWrits()}
                            {@render payBox()}
                        </div>
                    </div>
                {/if}
                {#if pickOver}
                    {@render guildPick()}
                {/if}
                {#if !expanded}
                    {@render tabbedWrits()}
                {/if}
                {#if dawnHasPlace && !expanded}
                    <div class="hand-place">
                        {@render dawnPlaced()}
                    </div>
                {:else if looksBack && !expanded}
                    <div class="hand-place" style:height="{backPlace}px">
                        {@render stepRow(false)}
                    </div>
                {:else if writAlone && !expanded}
                    <div class="hand-place" data-writ-alone>
                        {@render aloneWrit(writAlone)}
                    </div>
                {:else if hand && !expanded && !answerAlone}
                    <div
                        class="hand-place"
                        bind:clientHeight={
                            () => handPlace.height,
                            (height) =>
                                (handPlace = {
                                    height,
                                    sideways: phone.sideways,
                                    width: rowWidth,
                                    set: hand?.drafting === false
                                })
                        }
                        out:dropAway
                    >
                        {@render handRow('hand', false)}
                    </div>
                {:else if playedInHand && !expanded && !pickAlone}
                    <div
                        class="hand-place"
                        class:desk={!phone.phone}
                        style:min-height="{watching ? watchedPlace : heldPlace}px"
                        data-held-place
                    >
                        {@render handRow('played', false)}
                    </div>
                {:else if (writs || watching) && !expanded && !answerAlone && !pickAlone && !collectsSideways}
                    <div
                        class="hand-place"
                        class:desk={watching && !phone.phone}
                        style:min-height={watching ? `${watchedPlace}px` : undefined}
                        data-empty-place={watching ? '' : undefined}
                    >
                        {@render handRow('none', false)}
                    </div>
                {/if}
            </div>
        {/snippet}
    </DefaultTableLayout>
    {#if !expanded}
        <TableOverlays
            bind:this={overlays}
            unslid={() => focus.acrossUnslid}
            pay={focus.pay?.clear}
            rests={focus.rests}
            {toRest}
            map={focus}
            tableScale={restScale}
        />
    {/if}
</div>

<style>
    .game-stack {
        position: relative;
        display: flex;
        min-width: 0;
        flex: 1 0 auto;
        flex-direction: column;
        overflow: clip;
    }

    /*
     * The wrapper reads the cursor of the piece pressed to leave its presses alone, and some have
     * one of their own (a guild board's magnifier).
     */
    .takes-press :global(*) {
        cursor: pointer !important;
    }

    .board-dim {
        position: absolute;
        inset: 0;
        z-index: 20;
        background: var(--feudum-dim);
        pointer-events: none;
    }

    .writs-veil {
        position: absolute;
        inset: 0;
        z-index: 9;
        background: var(--feudum-dim);
        box-shadow: 0 0 0 8px var(--feudum-dim);
    }

    .view-foot {
        position: relative;
        flex: none;
        height: 0;
    }

    .over-view {
        position: absolute;
        bottom: 0;
        inset-inline: 0;
        pointer-events: none;
    }

    .phone-tab {
        position: absolute;
        inset-inline: 0;
        z-index: 25;
        height: 44px;
    }

    .feudum-table:not([data-phone]) .board-room {
        flex: 1 1 0;
        width: 100%;
        min-height: 0;
    }

    .feudum-table:not([data-phone]) .board-view {
        width: 100%;
        height: 100%;
    }

    [data-phone] .board-room {
        display: contents;
    }

    [data-phone] .game-stack {
        height: 100%;
        min-height: 0;
        container-type: size;
    }

    [data-phone='upright'] .action-cap {
        max-height: 36cqh;
    }

    [data-phone='sideways'] .action-cap {
        max-height: 40cqh;
    }

    [data-phone] .action-cap {
        overflow-x: hidden;
        overflow-y: auto;
    }

    [data-phone='sideways'] :global([data-action-panel]) {
        padding-block: 2px;
    }

    .hand-place {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        justify-content: center;
    }

    [data-phone] .hand-place {
        margin-block: auto;
    }

    [data-phone='upright'] .hand-place {
        margin-block: auto 0;
    }

    .hand-place:global([inert]) {
        position: absolute;
        inset-inline: 0;
        bottom: 0;
        z-index: 0;
    }

    .expanded-hand:global([inert]) {
        z-index: 29;
        background-color: transparent;
    }

    .hand-place:global([inert]) :global([data-mat]),
    .expanded-hand:global([inert]) :global([data-mat]) {
        visibility: hidden;
    }

    .feudum-table:not([data-phone])
        :is(.hand-place, .expanded-hand):global([inert])
        :global([data-mat-writ]) {
        visibility: hidden;
    }

    .hand-place.desk {
        justify-content: flex-start;
    }

    .hand-row {
        position: relative;
        display: flex;
        flex-wrap: wrap-reverse;
        align-items: flex-end;
        justify-content: flex-end;
        column-gap: 12px;
        row-gap: 6px;
    }

    .hand-row > :global([data-bottom-hand]),
    .hand-row > :global([data-played-in-hand]) {
        flex: 1 1 0;
        min-width: 0;
    }

    .dawn-place {
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: clip;
    }

    .dawn-place.writs {
        align-items: flex-end;
        overflow: visible;
    }

    .dawn-place > .hand-row {
        flex: 1 1 0;
        min-width: 0;
    }

    .step-row {
        position: relative;
        display: flex;
        box-sizing: border-box;
        align-items: flex-end;
        gap: 8px;
        padding: 0 8px 12px;
    }

    .step-row.phone {
        padding: 0 4px 6px;
    }

    .step-room {
        z-index: 31;
        display: flex;
        min-width: 0;
        flex: 1 1 0;
        justify-content: center;
    }

    .step-room.by-writs {
        justify-content: flex-end;
    }

    .step-row > .folded-writs {
        flex-shrink: 0;
    }

    .hand-row :global(:is([data-mat], [data-kept-writs])) {
        margin-right: 8px;
        margin-bottom: 8px;
    }

    .hand-row.over {
        flex-flow: column-reverse nowrap;
        align-items: stretch;
    }

    .hand-row.over > :global([data-bottom-hand]),
    .hand-row.over > :global([data-played-in-hand]) {
        flex: none;
        min-height: var(--place-least);
    }

    .hand-row.over > :global([data-bottom-hand]) {
        min-height: calc(var(--place-least) + var(--over-view));
    }

    .hand-row.over :global(:is([data-mat], [data-kept-writs])) {
        align-self: flex-end;
        margin: 0 4px;
    }

    .hand-row.played :global(:is([data-mat], [data-kept-writs])) {
        margin-bottom: 0;
    }

    .hand-row.played {
        display: grid;
        align-items: center;
        grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    }

    .hand-row.played.desk {
        grid-template-columns: minmax(0, 1fr) auto minmax(max-content, 1fr);
    }

    .hand-row.played.mat-kept {
        grid-template-columns: 0 minmax(0, 1fr) var(--mat-room);
    }

    .hand-row.played > :global([data-played-in-hand]) {
        grid-column: 2;
    }

    .row-end {
        display: flex;
        grid-column: 3;
        align-items: center;
        justify-self: end;
    }

    .row-end :global([data-flat-writs]) {
        margin-right: 8px;
    }

    .rise {
        position: absolute;
        bottom: calc(100% + var(--over));
        left: 50%;
        z-index: 40;
        translate: -50% 0;
        pointer-events: none;
    }

    .hand-row.over > .folded-writs {
        position: absolute;
        right: 4px;
        bottom: calc(100% + 4px);
        z-index: 31;
        min-width: 44px;
        min-height: 44px;
    }

    .hand-row.over > .folded-writs[aria-hidden='true'] {
        pointer-events: none;
    }

    .hand-row.over > .folded-writs.in-place {
        position: static;
        grid-column: 3;
        justify-self: end;
        margin-right: 4px;
    }

    .hand-row.over:has(> .folded-writs.in-place) {
        min-height: var(--place-least);
    }

    .by-the-reeve {
        position: absolute;
        right: 8px;
        bottom: 8px;
        z-index: 31;
    }

    .hand-row.opened {
        align-items: center;
        justify-content: center;
        min-height: var(--place-least);
    }

    .hand-row.opened:not(.over) {
        box-sizing: border-box;
        justify-content: flex-end;
        padding: 0 8px 8px;
    }

    .opened-writs {
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .fold-back {
        display: flex;
        min-width: 44px;
        align-items: center;
        align-self: stretch;
        justify-content: center;
        border: 1.5px solid var(--feudum-frame);
        border-radius: 6px;
        background-color: var(--feudum-surface);
        color: var(--feudum-text);
    }

    .hand-row.played.over .row-end {
        align-self: end;
        margin-bottom: calc(var(--foot-room) + 6px);
    }

    [data-phone='sideways'] .row-end {
        display: grid;
        justify-items: end;
    }

    [data-phone='sideways'] .row-end > :global(*) {
        grid-area: 1 / 1;
    }

    [data-phone='sideways'] .row-end > :global([data-kept-writs]) {
        margin-right: 0;
    }

    [data-writ-alone] {
        position: relative;
    }

    .alone-writ {
        position: absolute;
        right: 8px;
        bottom: 4px;
        z-index: 31;
    }

    .tabs-over {
        position: absolute;
        inset-inline: 0;
        bottom: 0;
        z-index: 31;
        pointer-events: none;
    }

    .tabs-over.expanded {
        background-color: color-mix(in srgb, var(--feudum-surface) 85%, transparent);
    }

    /* A played card says for itself that it shows on its way, so what is inside is named too. */
    .feudum-table.tabbed :is(.hand-place, .expanded-hand),
    .feudum-table.tabbed :is(.hand-place, .expanded-hand) :global(*) {
        visibility: hidden;
    }

    .full-screen-ground {
        position: absolute;
        inset: 0;
        z-index: -1;
        background-color: black;
    }

    .expanded-hand {
        position: absolute;
        inset-inline: 0;
        bottom: 0;
        z-index: 30;
        background-color: color-mix(in srgb, var(--feudum-surface) 85%, transparent);
    }

    .expanded-hand.looks-back {
        background-color: transparent;
        pointer-events: none;
    }

    .expanded-hand.looks-back
        :global(:is([data-history-description], [data-writs-fold], [data-flat-writs])),
    .expanded-hand.looks-back :global([data-writs-open]) {
        pointer-events: auto;
    }

    [data-phone] :global(:is([data-action-panel], [data-board-popup]) button) {
        min-height: 44px;
        min-width: 44px;
    }
</style>
