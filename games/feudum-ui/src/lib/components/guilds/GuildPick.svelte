<script lang="ts">
    import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
    import { GuildById, GuildTrackSpaces } from '@tabletop/feudum'
    import { visualClientRect } from '@tabletop/frontend-components'
    import { untrack, type Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import { inTheView, type ChipRoom } from '$lib/model/chipRoom.js'
    import { priceCount } from '$lib/model/costTab.js'
    import { countFootOf, countPlaceOf, type CountPlace } from '$lib/model/countPlace.js'
    import type { GrownGuild } from '$lib/model/guildDraft.svelte.js'
    import { landedBox } from '$lib/model/guildPair.js'
    import {
        besideAt,
        cardOffBoards,
        cardsLap,
        ChipDrop,
        chipShiftOf,
        FeastHead,
        guildGrownOf,
        guildPairPlaceOf,
        PickMargin,
        readChipOf,
        SidewaysRoom,
        uprightFootOf
    } from '$lib/model/guildRead.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import { pressReaches, type PressReach } from '$lib/model/pressRoom.js'
    import { HandCardWidth, slotWidthOf } from '$lib/model/playedSlot.js'
    import { LitPieceGlow } from '$lib/model/pickLook.js'
    import {
        FeastTabRoom,
        FeastTabs,
        feastTabPlaces,
        largestTabs,
        priceTabBox,
        priceTabSizes,
        tabBox,
        uprightBox,
        type TabbedPiece,
        type TabSide
    } from '$lib/model/tradeTabs.js'
    import {
        GuildAreaHeight,
        GuildAreaWidth,
        GuildAreas,
        GuildBox,
        uprightTurn
    } from '$lib/utils/boardGeometry.js'
    import { getBoardViewport } from '$lib/components/map/boardViewport.js'
    import { grownRoomOf, type GrownRoom } from '$lib/utils/grownRoom.js'
    import { eachTableRest } from '$lib/utils/tableView.js'
    import { CloseSeconds, growFrom, GrowSeconds, type GrownFrom } from '$lib/utils/growFrom.js'
    import { rankMarkerBox } from '$lib/utils/rankMarkers.js'
    import { titleRootOf } from '$lib/utils/titleRoot.js'
    import GuildArea from './GuildArea.svelte'
    import SeatStars from './SeatStars.svelte'
    import UprightArea from './UprightArea.svelte'
    import TameChips from './TameChips.svelte'
    import WineChips from './WineChips.svelte'
    import PairBoard from './PairBoard.svelte'
    import RewardTab from './RewardTab.svelte'
    import FeastBarrel from './FeastBarrel.svelte'

    let {
        grown,
        phone,
        sideways,
        view,
        reducedMotion,
        closing = false,
        over = false,
        front = false,
        chipOnFoot = true,
        card
    }: {
        grown: GrownGuild
        phone: boolean
        sideways: boolean
        view: RectangleDimensions
        reducedMotion: boolean
        closing?: boolean
        over?: boolean
        front?: boolean
        chipOnFoot?: boolean
        card?: Snippet<[lapped?: boolean]>
    } = $props()

    const gameSession = getGameSession()
    const { paintOf, colourPaintOf } = gameSession

    const ControlGap = 8
    const TabGap = 1
    const DeskPriceGap = 4

    let guild = $derived(grown.guild)
    let measured = $state.raw<
        | {
              readonly room: GrownRoom
              readonly corner: Point | undefined
          }
        | undefined
    >(undefined)
    let clearView = $derived({
        width: measured?.room.view.width ?? 0,
        height: Math.max(0, (measured?.room.clear ?? 0) - ControlGap)
    })
    let reach = $derived(
        measured && phone && !sideways
            ? { width: clearView.width, height: uprightFootOf(measured.room) }
            : clearView
    )
    let cardSize = $state({ width: 0, height: 0 })
    const offBoards = (at: BoundingBox, { slots, view: whole }: GrownRoom) =>
        cardOffBoards(at, Object.values(slots), whole.height, chipOnFoot)
    let onDesk = $derived.by(() => {
        if (!card || phone || !measured || cardSize.width === 0) {
            return undefined
        }
        const { room } = measured
        const slot = gameSession.tableSlot?.cards ?? []
        const cardsAt = (width: number) =>
            offBoards(besideAt(room.view, { width, height: cardSize.height }), room)
        const boardBeside = (width: number) =>
            guildGrownOf({
                ...room,
                slot: room.slots[guild],
                phone,
                sideways,
                beside: cardsAt(width)
            }).read.board.width
        const lapped = cardsLap(HandCardWidth, slotWidthOf(slot, false), boardBeside)
        return { lapped, at: cardsAt(slotWidthOf(slot, lapped)) }
    })
    let deskCard = $derived(onDesk?.at)
    let besideCard = $derived(deskCard ? { beside: deskCard } : card ? { card: cardSize } : {})
    let pair = $derived(grown.pair)
    let placed = $derived.by(() => {
        if (!measured || pair || (card && cardSize.width === 0)) {
            return undefined
        }
        const { room } = measured
        return guildGrownOf({
            ...room,
            slot: room.slots[guild],
            phone,
            sideways,
            above: phone && grown.feasts ? FeastHead : 0,
            ...besideCard
        })
    })
    let pairPlaced = $derived.by(() => {
        const [first, second] = pair?.boards ?? []
        const from = first && measured?.room.slots[first.guild]
        const to = second && measured?.room.slots[second.guild]
        if (!measured || !first || !second || !from || !to || (card && cardSize.width === 0)) {
            return undefined
        }
        const { room } = measured
        return guildPairPlaceOf({
            ...room,
            slots: [from, to],
            picked: second.picked ? 1 : 0,
            view: phone ? room.view : clearView,
            phone,
            sideways,
            ...besideCard
        })
    })
    let cardAt = $derived.by(() => {
        const at = pair ? pairPlaced?.card : placed?.card
        return deskCard ?? (at && measured && offBoards(at, measured.room))
    })
    let box = $derived(placed?.read)
    let name = $derived(GuildById[guild].name)
    let at = $derived(GuildAreas[guild])
    let turn = $derived(uprightTurn(guild))
    let unit = $derived(box ? box.board.height / GuildBox.width : 1)
    let me = $derived(gameSession.myPlayerId)
    let paint = $derived(me ? paintOf(me) : undefined)
    let chip = $derived(
        readChipOf(gameSession.gameState, guild, (playerId) => gameSession.getPlayerName(playerId))
    )
    let chipWidth = $state(0)
    let chipShift = $derived(
        placed && measured
            ? chipShiftOf({
                  board: placed.read.board,
                  drop: placed.chipDrop,
                  width: chipWidth,
                  ...(measured.room.zoomRow ? { zoomRow: measured.room.zoomRow } : {})
              })
            : 0
    )
    let trade = $derived(grown.trade)
    /** Its sides swapped, so a tab placed on a side lands where `tabBox` reckoned it. */
    const uprightOn = (piece: BoundingBox) =>
        `width:${piece.height * unit}px;height:${piece.width * unit}px`
    function uprightPx(piece: BoundingBox): BoundingBox {
        const { x, y, width, height } = uprightBox(piece, turn)
        return { x: x * unit, y: y * unit, width: width * unit, height: height * unit }
    }
    const openId = (fn: string) => `open:${fn}`
    let priceGap = $derived(phone ? TabGap : DeskPriceGap)
    let hold: PhoneHold | undefined = $derived(
        phone ? (sideways ? 'sideways' : 'upright') : undefined
    )
    let feastTab = $derived(phone ? FeastTabs.phone : FeastTabs.desk)
    /** R-3.16.3 */
    let feastTabsAt = $derived(
        feastTabPlaces(
            grown.opens
                .filter((open) => open.feast)
                .map((open) => ({ id: open.fn, box: uprightPx(open.box) })),
            { width: GuildBox.height * unit, height: GuildBox.width * unit },
            phone
        )
    )
    let feastTabBoxes = $derived(
        [...feastTabsAt.values()].map(({ x, y, width, height }) => ({
            x: x / unit,
            y: y / unit,
            width: width / unit,
            height: height / unit
        }))
    )
    /** R-4.6.2 */
    let tabs = $derived.by(() => {
        const inUnits = ({ width, height }: RectangleDimensions) => ({
            width: width / unit,
            height: height / unit
        })
        const board = { x: 0, y: 0, width: GuildBox.height, height: GuildBox.width }
        const inView = box &&
            measured && {
                x: -box.board.x / unit,
                y: -box.board.y / unit,
                ...inUnits(reach)
            }
        return largestTabs(
            priceTabSizes(unit, hold),
            (price): readonly TabbedPiece[] =>
                (trade?.pieces ?? [])
                    .filter((piece) => piece.press && piece.tabAt !== 'medallion')
                    .map((piece) => ({
                        id: piece.id,
                        box: uprightBox(piece.box, turn),
                        tab: inUnits(priceTabBox(piece.price, price)),
                        off: priceGap / unit
                    })),
            {
                clear: [
                    ...[
                        // R-4.6.3 The beads priced under the medallion are lit too.
                        ...(trade?.pieces ?? [])
                            .filter(({ tabAt }) => tabAt === 'medallion')
                            .map((piece) => piece.box),
                        ...grown.opens.map((open) => open.box),
                        ...(trade?.wine ?? []).flatMap((choice) => [choice.barrel, choice.supply])
                    ].map((one) => uprightBox(one, turn)),
                    ...feastTabBoxes
                ],
                gap: TabGap / unit,
                within: inView ? [board, inView] : [board]
            }
        )
    })
    let presses = $derived.by((): ReadonlyMap<string, PressReach> => {
        if (!phone) {
            return new Map()
        }
        const lit = [
            ...grown.opens.map((open) => ({ id: openId(open.fn), box: open.box })),
            ...(trade?.pieces ?? []).filter((piece) => piece.press)
        ]
        const reaches = pressReaches(lit.map(({ box: piece }) => uprightPx(piece)))
        return new Map(lit.map(({ id }, index) => [id, reaches[index]]))
    })
    let tabSides: ReadonlyMap<string, TabSide> = $derived(tabs.sides)
    const tabSize = (price: number) => priceTabBox(price, tabs.size)

    const ChipStep = 4
    const BoardRim = 3
    const PickedRoom = 5
    function roomOn(board: BoundingBox | undefined, clear: readonly BoundingBox[]): ChipRoom {
        const view = measured ? [{ x: 0, y: 0, ...(pair ? clearView : reach) }] : []
        return {
            clear: [...clear, ...(cardAt ? [cardAt] : [])],
            within: [...(board ? [board] : []), ...view].map(({ x, y, width, height }) => ({
                x: x + PickedRoom,
                y: y + PickedRoom,
                width: width - 2 * PickedRoom,
                height: height - 2 * PickedRoom
            })),
            step: ChipStep
        }
    }
    /** R-4.10.2 */
    let wineRoom = $derived.by(() => {
        if (!box) {
            return undefined
        }
        const standing = { box: box.board, unit }
        const pieces = (trade?.pieces ?? []).flatMap((piece) => {
            const upright = uprightBox(piece.box, turn)
            const side = tabSides.get(piece.id)
            const { width, height } = tabSize(piece.price)
            const tab = { width: width / unit, height: height / unit }
            return side ? [upright, tabBox(upright, tab, side, priceGap / unit)] : [upright]
        })
        const opens = grown.opens.map((open) => uprightBox(open.box, turn))
        const ranks = GuildTrackSpaces.filter((space) => space.guild === guild).map(({ id }) =>
            uprightBox(rankMarkerBox(id), turn)
        )
        return roomOn(
            box.board,
            [...pieces, ...opens, ...feastTabBoxes, ...ranks].map((one) => inTheView(one, standing))
        )
    })
    /** R-4.6.3 */
    let tameClear = $derived(
        box
            ? (trade?.pieces ?? []).map((piece) =>
                  inTheView(uprightBox(piece.box, turn), { box: box.board, unit })
              )
            : []
    )
    function standingOn(index: number, boxes: readonly BoundingBox[]): BoundingBox[] {
        const on = pair?.boards[index]?.guild
        const standing = pairPlaced?.boards[index]?.board
        return on && standing
            ? boxes.map((one) =>
                  inTheView(uprightBox(one, uprightTurn(on)), {
                      box: standing,
                      unit: standing.height / GuildBox.width
                  })
              )
            : []
    }
    /** R-4.6.1 */
    let pairClear = $derived(
        (pair?.boards ?? []).flatMap(({ pieces }, index) =>
            standingOn(
                index,
                pieces.filter((piece) => piece.press).map((piece) => piece.box)
            )
        )
    )
    /** R-4.6.1 */
    let counted: CountPlace | undefined = $derived.by(() => {
        if (!phone || !pairPlaced || !pair?.boards.some(({ counts }) => counts)) {
            return undefined
        }
        const [first, second] = pairPlaced.boards
        return countPlaceOf({
            boards: [first.board, second.board],
            taken: pair.boards.flatMap(({ pieces, landed, lines }, index) =>
                standingOn(index, [
                    ...pieces.map((piece) => piece.box),
                    ...landed.map(landedBox),
                    ...lines
                ])
            ),
            left: SidewaysRoom.side,
            right: pairPlaced.card?.x ?? clearView.width - SidewaysRoom.side
        })
    })
    const pairPresses = (index: number): ReadonlyMap<string, PressReach> => {
        const board = pairPlaced?.boards[index]?.board
        const pieces = (pair?.boards[index]?.pieces ?? []).filter((piece) => piece.press)
        if (!phone || !board) {
            return new Map()
        }
        const chips = counted && {
            ...board,
            y: 2 * counted.at.y - countFootOf(counted),
            height: 2 * (countFootOf(counted) - counted.at.y)
        }
        const reaches = pressReaches(
            standingOn(
                index,
                pieces.map((piece) => piece.box)
            ),
            { split: true, within: board, ...(chips ? { clear: [chips] } : {}) }
        )
        return new Map(pieces.map(({ id }, at) => [id, reaches[at]]))
    }
    let rewardWidth = $state(0)
    let rewardAt = $derived.by(() => {
        const board = pairPlaced?.boards[pair?.boards[1]?.picked ? 1 : 0]?.board
        if (!board || !measured) {
            return { drop: ChipDrop, shift: 0 }
        }
        const chips = counted && sideways ? countFootOf(counted) - board.y - board.height : 0
        const drop = ChipDrop + Math.max(0, chips)
        const { view: whole, zoomRow } = measured.room
        const shift = chipShiftOf({
            board,
            drop,
            width: rewardWidth,
            left: PickMargin,
            right: pairPlaced?.card?.x ?? whole.width - PickMargin,
            ...(zoomRow && (sideways || !phone) ? { zoomRow } : {})
        })
        return { drop, shift }
    })

    /** R-4.6.3 From its piece's centre to the tab's, upright, in px. */
    const medallionTab = (piece: BoundingBox, price: number) => {
        const medallion = grown.medallion
        if (!medallion) {
            return undefined
        }
        const from = uprightBox(piece, turn)
        const at = uprightBox(medallion, turn)
        const { width, height } = tabSize(price)
        const centre = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
        const foot = (at.y + at.height) * unit + TabGap + height
        if (foot <= GuildBox.width * unit - TabGap) {
            return {
                x: (at.x + at.width / 2 - centre.x) * unit,
                y: (at.y + at.height - centre.y) * unit + TabGap + height / 2
            }
        }
        const beside = {
            x: (at.x + at.width - centre.x) * unit + TabGap + width / 2,
            y: (at.y + at.height / 2 - centre.y) * unit
        }
        const past = (from.width * unit) / 2 + priceGap + width / 2
        const meets =
            Math.abs(beside.x) < past &&
            Math.abs(beside.y) < (from.height * unit) / 2 + priceGap + height / 2
        return meets ? { ...beside, x: past } : beside
    }

    const percent = (value: number, whole: number) => `${(value / whole) * 100}%`
    const place = ({ x, y, width, height }: BoundingBox) =>
        `left:${percent(x, GuildBox.width)};top:${percent(y, GuildBox.height)};width:${percent(width, GuildBox.width)};height:${percent(height, GuildBox.height)}`

    const boardViewport = getBoardViewport()
    const measure: Attachment<HTMLElement> = (layer) => {
        const size = { width: view.width, height: view.height }
        const root = titleRootOf(layer)
        const viewport = boardViewport()
        const room = grownRoomOf(root, viewport, gameSession.guildSlider.standOf, sideways)
        if (!room || size.width === 0) {
            return
        }
        // The table refits to the view's size a frame after it changes: the board waits for that
        // size.
        if (
            Math.abs(room.view.width - size.width) > 1 ||
            Math.abs(room.view.height - size.height) > 1
        ) {
            return
        }
        const under = over ? layer.parentElement : undefined
        const keep = (room: GrownRoom) => {
            const around = under ? visualClientRect(under) : undefined
            measured = {
                room,
                corner: around
                    ? { x: room.corner.x - around.x, y: room.corner.y - around.y }
                    : undefined
            }
        }
        if (!viewport || untrack(() => gameSession.boardStandsAt(room.scale))) {
            untrack(() => keep(room))
            return
        }
        const { standOf } = gameSession.guildSlider
        // A fit that comes later than the first rest is another rest: it is measured until one
        // stands.
        const stop = eachTableRest(viewport, () => {
            const now = grownRoomOf(root, viewport, standOf, sideways) ?? room
            keep(now)
            if (gameSession.boardStandsAt(now.scale)) {
                stop()
            }
        })
        return stop
    }

    /** By the time a board closes, its offer is gone. */
    const standing = new WeakMap<Element, GrownFrom>()
    const stands =
        (places: GrownFrom): Attachment =>
        (node) => {
            standing.set(node, places)
        }

    const grow = (_node: Element, places: GrownFrom) =>
        growFrom(places, reducedMotion ? 0 : GrowSeconds)

    function close(node: Element) {
        const places = standing.get(node)
        return closing && !reducedMotion && places
            ? growFrom(places, CloseSeconds)
            : { duration: 0 }
    }

    const press = (action: () => void) => () => void gameSession.pressGrown(action)
</script>

{#snippet wider(id: string)}
    {@const reach = presses.get(id)}
    {#if reach}
        <span
            class="press"
            style:inset="{-reach.top}px {-reach.right}px {-reach.bottom}px {-reach.left}px"
            data-grown-press={id}
        ></span>
    {/if}
{/snippet}

{#snippet tab(price: number, side: TabSide | 'medallion', offset?: { x: number; y: number })}
    <span
        class="tab price {side}"
        style:width="{tabSize(price).width}px"
        style:height="{tabSize(price).height}px"
        style:font-size="{tabs.size.font}px"
        style:--tab-gap="{priceGap}px"
        style:--tab-x={offset ? `${offset.x}px` : undefined}
        style:--tab-y={offset ? `${offset.y}px` : undefined}
        data-trade-tab={price}
        data-trade-tab-side={side}
        aria-hidden="true"
    >
        <ShillingToken value={1} size={tabs.size.coin} />
        <span>{priceCount(price)}</span>
    </span>
{/snippet}

<div
    class="pick-layer"
    class:front
    style:--lit-glow={LitPieceGlow}
    style:left={measured?.corner ? `${measured.corner.x}px` : undefined}
    style:top={measured?.corner ? `${measured.corner.y}px` : undefined}
    data-guild-pick-layer
    {@attach measure}
>
    {#if card}
        <div
            class="pick-card"
            class:placed={cardAt !== undefined}
            class:desk={!phone}
            style:left={cardAt ? `${cardAt.x}px` : undefined}
            style:top={cardAt ? `${cardAt.y}px` : undefined}
            style:--pips-room={sideways ? `${cardSize.width - 2 * BoardRim}px` : undefined}
            bind:offsetWidth={cardSize.width}
            bind:offsetHeight={cardSize.height}
            data-pick-card
        >
            {@render card(onDesk?.lapped)}
        </div>
    {/if}
    {#if closing}
        <!-- The boards are back in their places; the card beside them keeps its own. -->
    {:else if pair && pairPlaced}
        {#key `${pair.guild}:${pair.fn}`}
            {#each pair.boards as board, index (board.guild)}
                {@const at = pairPlaced.boards[index]}
                {#if at}
                    <div
                        class="grown"
                        style:left="{at.board.x}px"
                        style:top="{at.board.y}px"
                        style:width="{at.board.width}px"
                        style:height="{at.board.height}px"
                        role="group"
                        aria-label="The {GuildById[board.guild].name} guild"
                        data-guild-grown={board.guild}
                        data-guild-pair={board.picked ? 'picked' : 'other'}
                        in:grow|global={{
                            from: at.slot,
                            to: at.board,
                            turn: uprightTurn(board.guild)
                        }}
                        out:close|global
                        {@attach stands({
                            from: at.slot,
                            to: at.board,
                            turn: uprightTurn(board.guild)
                        })}
                    >
                        <PairBoard
                            {board}
                            standing={at.board}
                            room={roomOn(at.board, pairClear)}
                            {phone}
                            presses={pairPresses(index)}
                            {...counted ? { counted } : {}}
                            {paint}
                            {press}
                            {...board.picked ? { strip: pair.strip } : {}}
                        />
                        {#if board.picked}
                            <span
                                class="chip reward-at"
                                bind:offsetWidth={rewardWidth}
                                style:margin-top="{rewardAt.drop}px"
                                style:margin-left="{rewardAt.shift}px"
                                data-pair-reward-tab
                            >
                                <RewardTab reward={pair.reward} {paint} />
                            </span>
                        {/if}
                    </div>
                {/if}
            {/each}
        {/key}
    {:else if box}
        {#key guild}
            <div
                class="grown"
                style:left="{box.board.x}px"
                style:top="{box.board.y}px"
                style:width="{box.board.width}px"
                style:height="{box.board.height}px"
                role="group"
                aria-label="The {name} guild"
                data-guild-grown={guild}
                in:grow|global={{ from: box.slot, to: box.board, turn }}
                out:close|global
                {@attach stands({ from: box.slot, to: box.board, turn })}
            >
                <UprightArea {guild} long={box.board.height}>
                    <svg
                        class="surface"
                        width={box.board.height}
                        height={box.board.width}
                        viewBox="{at.x} {at.y} {GuildAreaWidth} {GuildAreaHeight}"
                        pointer-events="none"
                        data-guild-grown-surface
                    >
                        <GuildArea
                            {guild}
                            state={trade?.state ?? gameSession.gameState}
                            {paintOf}
                            {colourPaintOf}
                            x={at.x}
                            y={at.y}
                        />
                    </svg>
                    {#if grown.medallion}
                        <span
                            class="medallion"
                            style={place(grown.medallion)}
                            aria-hidden="true"
                            data-trade-medallion={guild}
                        ></span>
                    {/if}
                    {#each grown.opens as open (open.fn)}
                        <button
                            type="button"
                            class="open"
                            style={place(open.box)}
                            aria-label={open.label}
                            title={open.label}
                            data-guild-open={open.fn}
                            data-guild-feast={open.feast?.opponentId}
                            onclick={press(open.press)}
                        >
                            <span class="upright" style={uprightOn(open.box)}>
                                {@render wider(openId(open.fn))}
                                {#if open.feast}
                                    {@const at = feastTabsAt.get(open.fn)}
                                    {@const strip = uprightPx(open.box)}
                                    <span
                                        class="feast-tab"
                                        style:left={at ? `${at.x - strip.x}px` : undefined}
                                        style:top={at ? `${at.y - strip.y}px` : undefined}
                                        style:width="{feastTab.width}px"
                                        style:height="{feastTab.height}px"
                                        style:gap="{FeastTabRoom.gap}px"
                                        aria-hidden="true"
                                        data-feast-tab={open.feast.opponentId}
                                    >
                                        <SeatToken
                                            kind="marker"
                                            paint={paintOf(open.feast.opponentId)}
                                            size={feastTab.marker}
                                        />
                                        <span
                                            class="barrel"
                                            class:short={open.feast.short}
                                            data-chip-short={open.feast.short
                                                ? 'barrel'
                                                : undefined}
                                        >
                                            <FeastBarrel {paint} size={feastTab.barrel} />
                                        </span>
                                    </span>
                                {/if}
                            </span>
                        </button>
                    {/each}
                    {#each trade?.pieces ?? [] as piece (piece.id)}
                        {#if piece.press}
                            {@const under =
                                piece.tabAt === 'medallion'
                                    ? medallionTab(piece.box, piece.price)
                                    : undefined}
                            <button
                                type="button"
                                class="piece lit"
                                style={place(piece.box)}
                                aria-label={piece.label}
                                title={piece.label}
                                data-trade-piece={piece.id}
                                data-trade-role="lit"
                                onclick={press(piece.press)}
                            >
                                <span class="upright" style={uprightOn(piece.box)}
                                    >{@render wider(piece.id)}{#if under}{@render tab(
                                            piece.price,
                                            'medallion',
                                            under
                                        )}{:else}{@render tab(
                                            piece.price,
                                            tabSides.get(piece.id) ?? 'foot'
                                        )}{/if}</span
                                >
                            </button>
                        {:else if piece.pick.kind !== 'good'}
                            <span
                                class="piece staged"
                                style={place(piece.box)}
                                style:--staged={paint?.fill ?? 'var(--feudum-accent)'}
                                role="img"
                                aria-label="{piece.label}, bought"
                                data-trade-piece={piece.id}
                                data-trade-role="staged"
                            ></span>
                        {/if}
                    {/each}
                    {#if trade && wineRoom && trade.wine.length > 0}
                        <WineChips
                            wine={trade.wine}
                            {turn}
                            board={{ box: box.board, unit }}
                            room={wineRoom}
                            {phone}
                            {paint}
                            {press}
                        />
                    {/if}
                    {#if trade && trade.tames.length > 0}
                        <TameChips
                            tames={trade.tames}
                            {turn}
                            board={{ box: box.board, unit }}
                            room={roomOn(sideways ? undefined : box.board, tameClear)}
                            {phone}
                            {sideways}
                            {press}
                        />
                    {/if}
                </UprightArea>
                {#if chip.length > 0}
                    <span
                        class="chip"
                        bind:offsetWidth={chipWidth}
                        style:margin-top="{placed?.chipDrop ?? ChipDrop}px"
                        style:margin-left="{chipShift}px"
                        data-guild-grown-chip
                    >
                        {#each chip as seat (seat.playerId)}
                            <span
                                class="seat"
                                class:faded={seat.faded}
                                data-faded={seat.faded ? '' : undefined}
                                role="img"
                                aria-label={seat.label}
                                title={seat.label}
                                data-read-seat={seat.playerId}
                            >
                                <SeatStars
                                    paint={paintOf(seat.playerId)}
                                    stars={seat.stars}
                                    faded={seat.faded}
                                />
                            </span>
                        {/each}
                    </span>
                {/if}
            </div>
        {/key}
    {/if}
</div>

<style>
    .pick-layer {
        position: absolute;
        inset: 0;
        z-index: 25;
        pointer-events: none;
    }

    .pick-layer.front {
        z-index: 31;
    }

    .pick-card {
        position: absolute;
        top: 0;
        left: 0;
        visibility: hidden;
    }

    .pick-card :global(:is(button, [role='button'])) {
        pointer-events: auto;
    }

    .pick-card.placed {
        visibility: visible;
    }

    .pick-card.desk {
        z-index: 1;
    }

    .grown {
        position: absolute;
        outline: 3px solid var(--feudum-accent);
        border-radius: 6px;
        background: var(--feudum-surface);
        box-shadow: 0 8px 24px color-mix(in srgb, var(--feudum-halo) 70%, transparent);
        transform-origin: center;
        pointer-events: auto;
        touch-action: none;
    }

    .surface {
        overflow: visible;
    }

    .medallion,
    .piece,
    .open {
        position: absolute;
        padding: 0;
    }

    .medallion {
        border: 3px solid var(--feudum-accent);
        border-radius: 999px;
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--feudum-accent) 35%, transparent);
        pointer-events: none;
    }

    .open {
        border: 2px dashed var(--feudum-accent);
        border-radius: 6px;
        background: transparent;
        cursor: pointer;
    }

    .piece {
        border-radius: 8px;
    }

    .lit {
        border: 3px solid var(--feudum-accent);
        box-shadow: var(--lit-glow);
        background: transparent;
        cursor: pointer;
    }

    .staged {
        border: 4px solid var(--staged);
        background: color-mix(in srgb, var(--staged) 25%, transparent);
        pointer-events: none;
    }

    .upright {
        position: absolute;
        left: 50%;
        top: 50%;
        translate: -50% -50%;
        transform: rotate(var(--piece-turn));
    }

    .press {
        position: absolute;
    }

    .feast-tab {
        position: absolute;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        border: 2px solid var(--feudum-accent);
        border-radius: 999px;
        background: var(--feudum-primary);
        box-shadow: 0 0 0 2px var(--feudum-halo);
    }

    .feast-tab .barrel {
        display: inline-flex;
        border-radius: 999px;
    }

    /* R-4.3-H3 The barrel is empty: a tile must bring its sulfur. */
    .feast-tab .barrel.short {
        box-shadow: 0 0 0 3px var(--feudum-decline);
    }

    .tab {
        position: absolute;
        display: inline-flex;
        gap: 1px;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        padding: 0 3px;
        border: 1px solid var(--feudum-frame);
        border-radius: 4px;
        background: var(--feudum-surface-raised);
        color: var(--feudum-text);
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;
    }

    .tab.price {
        border: 1.5px solid var(--feudum-accent);
        border-radius: 9px;
        background: var(--feudum-primary);
        color: var(--feudum-accent-light);
    }

    .tab.foot,
    .tab.below,
    .tab.above {
        left: 50%;
        transform: translateX(-50%);
    }

    .tab.foot {
        bottom: 0;
    }

    .tab.below {
        top: calc(100% + var(--tab-gap));
    }

    .tab.above {
        bottom: calc(100% + var(--tab-gap));
    }

    .tab.right,
    .tab.left {
        top: 50%;
        transform: translateY(-50%);
    }

    .tab.right {
        left: calc(100% + var(--tab-gap));
    }

    .tab.medallion {
        left: calc(50% + var(--tab-x));
        top: calc(50% + var(--tab-y));
        transform: translate(-50%, -50%);
    }

    .tab.left {
        right: calc(100% + var(--tab-gap));
    }

    .chip {
        position: absolute;
        top: 100%;
        left: 50%;
        display: flex;
        gap: 8px;
        align-items: center;
        margin-top: 4px;
        padding: 2px 10px;
        transform: translateX(-50%);
        border: 1px solid var(--feudum-frame);
        border-radius: 999px;
        background: var(--feudum-surface-raised);
        color: var(--feudum-text);
        font-size: 13px;
        font-weight: 700;
        white-space: nowrap;
    }

    .seat {
        display: inline-flex;
        gap: 3px;
        align-items: center;
    }

    .faded {
        color: color-mix(in srgb, var(--feudum-text) 45%, var(--feudum-surface-raised));
    }

    .chip.reward-at {
        padding: 0;
        border: 0;
        background: transparent;
    }
</style>
