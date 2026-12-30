<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { Middleware } from '@floating-ui/dom'
    import { assertExists, type BoundingBox, type RectangleDimensions } from '@tabletop/common'
    import { Floater, visualClientRect } from '@tabletop/frontend-components'
    import { seatOf } from '$lib/model/actionPanel.js'
    import type { FlowPopup } from '$lib/model/cardFlows.js'
    import { CostTabHeight } from '$lib/model/costTab.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import {
        DeskPlacements,
        PhonePlacements,
        PhoneSides,
        UnderFirst,
        DeskClearSides,
        PhoneClearSides,
        besideTheRow,
        inFullScreen,
        boardPopupPlacement,
        clearPopupPlacement,
        leavingInPlace,
        outsideRoom,
        pointAtSpace,
        roomHeld,
        type PopupRoom,
        type PopupStand
    } from '$lib/model/popupPlacement.js'
    import { dealtAcross, pictureGrid, splitHeight } from '$lib/model/pictureSize.js'
    import type { PayClear } from '$lib/model/payPlace.js'
    import { placedAtRest, type ToRest } from '$lib/model/popupAtRest.js'
    import { CornerRowBand, CornerRowHeight, CornerRowWidth } from '$lib/model/viewEdges.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        tailedPlacement,
        type PopupTail as Tail,
        type SlideHeld,
        type TailedGround,
        type TailedOptions
    } from '$lib/model/tailedPopup.js'
    import { onEachTableMove, type TableView } from '$lib/utils/tableView.js'
    import { isTableAway } from '$lib/utils/playersList.js'
    import { titleRootOf } from '$lib/utils/titleRoot.js'
    import { getBoardViewport } from '$lib/components/map/boardViewport.js'
    import CostTab from '$lib/components/panel/CostTab.svelte'
    import DieChoice from '$lib/components/panel/DieChoice.svelte'
    import RowChoice from '$lib/components/panel/RowChoice.svelte'
    import HarvestSplit from './HarvestSplit.svelte'
    import HarvestWay from './HarvestWay.svelte'
    import OutsideDecline from './OutsideDecline.svelte'
    import PanelRow from './PanelRow.svelte'
    import PictureChoice from './PictureChoice.svelte'
    import PopupTail from './PopupTail.svelte'

    /** Manual, since a press outside it closes nothing unless the popup says so. */
    let {
        popup,
        covered = false,
        unslid,
        pay,
        strip = 0,
        rests,
        toRest
    }: {
        popup: FlowPopup
        covered?: boolean
        unslid?: () => Pick<BoundingBox, 'x' | 'width'> | undefined
        pay?: PayClear
        /** In px. */
        strip?: number
        rests?: TableView
        toRest?: () => ToRest | undefined
    } = $props()

    const gameSession = getGameSession()
    const phone = new PhoneLayout()

    const PopupDie = 56
    const NamedPhoneDie = 44
    const SmallDie = 40
    const LowVessel = 34

    const dice = $derived(!popup.split && popup.choices.every(({ art }) => art?.kind === 'die'))
    /** R-4.2.2 */
    const tabOverChoice = $derived(
        popup.choices.some(({ art }) => art?.kind === 'vessel' && art.cost !== undefined)
    )
    const tailed = $derived(
        popup.joined !== undefined ||
            (popup.tailed === true && (phone.phone || phone.tablet)) ||
            (popup.pointed === true && phone.sideways)
    )
    const small = $derived(popup.tailed === true && (phone.phone || phone.smallTablet))
    const asOnPhone = $derived(phone.phone || (tailed && !popup.joined))
    const discs = $derived(!popup.split && popup.choices.every(({ art }) => art?.kind === 'disc'))

    const grid = $derived(
        popup.columns === undefined
            ? undefined
            : pictureGrid(popup.columns, popup.choices.length, phone.hold)
    )

    /** R-3.11.3 */
    const closeGoods = $derived(popup.goods === true && phone.sideways)
    /** R-4.6.3 */
    const snugRewards = $derived(popup.joined === 'farm' && phone.sideways)
    const outsideStand = $derived(closeGoods ? { over: true, gap: 2 } : {})

    const inLowView = $derived(phone.sideways && (grid !== undefined || closeGoods))
    const wholeHeight = $derived(inLowView && grid !== undefined && grid.rows > 1)

    const columns = $derived(
        popup.goods ? dealtAcross(popup.choices.length, phone.hold) : grid?.columns
    )

    const outside = $derived(popup.declineOutside ? popup.decline : undefined)
    const room = $derived(
        popup.declineOutside
            ? outsideRoom(phone.hold, popup.cost?.length ? CostTabHeight : 0, outsideStand)
            : { right: 0, top: 0 }
    )

    const reference = $derived(
        `[data-board-surface] [data-${popup.byChip ? 'chip-of' : 'pick'}="${popup.anchor}"]`
    )

    /** The shared Floater calls it a tooltip, and gives it only the width left right of it. */
    const popoverAttributes = $derived({
        role: 'group',
        'aria-label': popup.heading ?? (popup.split ? 'The goods drawn' : 'Choose'),
        style: `margin:0;border:0;padding:${room.top}px ${room.right}px 0 0;overflow:visible;width:max-content;max-width:100vw`,
        'data-board-popup': popup.anchor,
        'data-popup-pictures': popup.pictures ? '' : undefined,
        // By its class: the Floater keeps its place in its style.
        class: covered ? 'bg-transparent invisible' : 'bg-transparent',
        inert: covered
    })

    let way: ToRest | undefined
    function restingBox(element: Element): BoundingBox {
        const box = visualClientRect(element)
        return way?.(box) ?? box
    }
    function otherLit(floating: HTMLElement, of = ''): readonly BoundingBox[] {
        const lit = '[data-pick-role="lit"]'
        const inTheWay = popup.byChip ? `${lit}, [data-pick="${popup.anchor}"]` : lit
        return [...(tableOf(floating)?.querySelectorAll(inTheWay) ?? [])]
            .filter(
                (pick) => !pick.matches(reference) && pick.getAttribute('data-pick')?.startsWith(of)
            )
            .map(restingBox)
    }
    const tableOf = (floating: HTMLElement) =>
        titleRootOf(floating).querySelector(reference)?.closest('[data-board-surface]')
    function zoomRow(floating: HTMLElement): BoundingBox | undefined {
        const view = tableOf(floating)?.closest('[data-board-view]')
        const row = view?.querySelector('[data-zoom-row]')
        return row ? visualClientRect(row) : undefined
    }
    function roundTheWays(floating: HTMLElement): Pick<TailedGround, 'lit' | 'pawns'> {
        const lit = tableOf(floating)?.querySelectorAll(
            '[data-pick-role="lit"], [data-pick-role="picked"], [data-chip-of]'
        )
        return {
            lit: [...(lit ?? [])]
                .filter(
                    (one) =>
                        !one.matches('[data-way-picture]') &&
                        one.getAttribute('data-pick') !== popup.anchor
                )
                .map(restingBox),
            pawns: []
        }
    }
    const goodsOf = (anchor: string) => `[data-goods-plate="${anchor.replace('space:', '')}"]`
    function roundTheFarms(floating: HTMLElement): Pick<TailedGround, 'lit' | 'pawns'> {
        const table = tableOf(floating)
        const farms = [...(table?.querySelectorAll('[data-pick-role="open"]') ?? [])]
        const anchors = [popup.anchor, ...farms.map((one) => one.getAttribute('data-pick') ?? '')]
        const goods = anchors.flatMap((one) => table?.querySelector(goodsOf(one)) ?? [])
        return { lit: [...farms, ...goods].map(restingBox), pawns: [] }
    }
    function roundTheSpaces(floating: HTMLElement): Pick<TailedGround, 'lit' | 'pawns'> {
        const [spaces, pawns] = [otherLit(floating, 'space:'), otherLit(floating, 'pawn:')]
        return {
            lit: phone.sideways ? [...spaces, ...pawns] : spaces,
            pawns: phone.sideways ? [] : pawns
        }
    }
    const round = { ways: roundTheWays, farm: roundTheFarms, space: roundTheSpaces } as const
    const tailedGround: TailedOptions['ground'] = (floating) => {
        const table = tableOf(floating)
        assertExists(table, 'A popup is open by a space of the table')
        return {
            ...round[popup.joined ?? 'space'](floating),
            table: restingBox(table),
            unslid: phone.tablet || (popup.joined && !phone.phone) ? unslid?.() : undefined,
            pay
        }
    }

    const JoinedSides = {
        beside: ['right', 'left', 'bottom', 'top'],
        upright: ['top', 'bottom', 'right', 'left']
    } as const
    const guildBoards = (floating: HTMLElement): readonly BoundingBox[] =>
        [...(tableOf(floating)?.querySelectorAll('rect[data-guild-board]') ?? [])].map(restingBox)
    let slide: (SlideHeld & { readonly anchor: string }) | undefined
    const joinedOptions = (): TailedOptions['joined'] => ({
        // R-4.6.3
        picked: (floating) =>
            [
                ...(tableOf(floating)?.querySelectorAll(
                    popup.joined === 'farm' ? goodsOf(popup.anchor) : '[data-pick-role="picked"]'
                ) ?? [])
            ]
                .filter((one) => one.getAttribute('data-pick') !== popup.anchor)
                .map(restingBox),
        pictures: (floating) => otherLit(floating, 'way:'),
        boards: popup.joined === 'farm' ? guildBoards : undefined,
        sides: JoinedSides[phone.upright ? 'upright' : 'beside'],
        pastFoot: popup.joined === 'ways' && phone.sideways && strip === 0 && !pay,
        strip,
        still: (floating) => ({
            row: zoomRow(floating),
            card: [
                ...titleRootOf(floating).querySelectorAll(
                    '[data-played-slot] :is([data-played-card], button, [role="img"])'
                )
            ].map(visualClientRect)
        }),
        held: () => ({
            slide: slide?.anchor === popup.anchor ? slide : undefined,
            slides: rests !== undefined
        }),
        holds: (now) => {
            if (!isAway()) {
                slide = { ...now, anchor: popup.anchor }
            }
        }
    })

    let lastStood: { readonly anchor: string; readonly stand: PopupStand } | undefined
    function stood(stand: PopupStand, floating: HTMLElement) {
        if (otherLit(floating).length > 0) {
            lastStood = { anchor: popup.anchor, stand }
        }
    }
    function leaves(floating: HTMLElement): PopupStand | undefined {
        return lastStood?.anchor === popup.anchor && otherLit(floating).length === 0
            ? lastStood.stand
            : undefined
    }

    function closesOutside(box: HTMLElement) {
        const close = popup.close
        if (!close) {
            return
        }
        const root = titleRootOf(box)
        const pressed = (event: Event) => {
            const target = event.target
            if (
                !covered &&
                target instanceof Element &&
                !box.contains(target) &&
                target.closest('[data-board-view]') &&
                !(popup.paidOnPlate && target.closest('[data-own-plate], [data-pay-box]')) &&
                !target.closest(`[data-pick="${popup.anchor}"]`)
            ) {
                close()
            }
        }
        root.addEventListener('click', pressed, { capture: true })
        return () => root.removeEventListener('click', pressed, { capture: true })
    }

    /** R-3.11.2 */
    const drawnHeight = $derived(
        Math.max(
            0,
            ...(popup.rows && phone.phone ? popup.choices : []).map(({ art }) =>
                art?.kind === 'harvest'
                    ? splitHeight(art.seat ? [art.farm, art.seat] : [art.farm], phone.hold)
                    : 0
            )
        )
    )
    const padding = $derived(
        strip > 0
            ? inFullScreen(strip)
            : wholeHeight
              ? { left: CornerRowWidth }
              : { bottom: CornerRowBand }
    )
    const PopupGap = 8
    const boardViewport = getBoardViewport()
    let boardView: Element | null | undefined
    const isAway = () => !!boardView && isTableAway(boardView)
    function cramped(size: RectangleDimensions) {
        if (gameSession.popupRoom === undefined && !isAway()) {
            gameSession.popupRoom = { ...size, side: asOnPhone && !inLowView ? 'top' : 'right' }
        }
    }
    function stands(now?: PopupRoom) {
        if (isAway()) {
            return
        }
        const room = roomHeld(gameSession.popupRoom, now)
        if (room !== gameSession.popupRoom) {
            gameSession.popupRoom = room
        }
    }
    let tail = $state.raw<Tail>()
    const roomGoes: Attachment<HTMLElement> = () => () => {
        gameSession.popupRoom = undefined
    }

    /** The Floater hears of a space past the view's edge only a second after it moves. */
    let moves = $state(0)
    const followTheTable: Attachment<HTMLElement> = (box) => {
        boardView = tableOf(box)?.closest('[data-board-view]')
        const viewport = boardViewport()
        return viewport && onEachTableMove(viewport, () => (moves += 1))
    }

    const stayInView = $derived.by(() => {
        // Another rest places it anew too, before the table has moved.
        void [moves, rests, pay]
        const resting = (placing: readonly Middleware[]) =>
            placedAtRest(placing, () => (way = toRest?.()))
        const onPhone = popup.byChip && phone.upright ? UnderFirst : PhonePlacements
        const order = asOnPhone ? onPhone : DeskPlacements
        const further = asOnPhone ? PhoneSides : []
        const firstOnly = popup.byChip && phone.sideways
        const options = { padding, gap: PopupGap, cramped, firstOnly, atLeast: drawnHeight }
        if (tailed) {
            return leavingInPlace(
                resting(
                    tailedPlacement(
                        {
                            padding,
                            feet:
                                phone.sideways && strip === 0
                                    ? [CornerRowBand, CornerRowHeight]
                                    : undefined,
                            gap: PopupGap,
                            ground: tailedGround,
                            joined: popup.joined ? joinedOptions() : undefined,
                            stands,
                            tail: (now) => (tail = now)
                        },
                        boardPopupPlacement(order, otherLit, further, options)
                    )
                ),
                leaves,
                stood
            )
        }
        return popup.pointed
            ? leavingInPlace(
                  resting([
                      ...clearPopupPlacement(
                          phone.phone ? PhoneClearSides : DeskClearSides,
                          order,
                          otherLit,
                          further,
                          { ...options, stands }
                      ),
                      pointAtSpace()
                  ]),
                  leaves,
                  stood
              )
            : resting([
                  ...boardPopupPlacement(order, otherLit, further, options),
                  ...(phone.sideways
                      ? [
                            besideTheRow(
                                [...order, ...further],
                                otherLit,
                                zoomRow,
                                PopupGap,
                                strip > 0 ? padding : 0
                            )
                        ]
                      : [])
              ])
    })
</script>

{#key popup.anchor}
    <Floater
        {reference}
        placement={asOnPhone ? 'top' : 'right-start'}
        strategy="fixed"
        trigger="manual"
        middlewares={stayInView}
        offset={PopupGap}
        {...popoverAttributes}
    >
        <div {@attach gameSession.leavingAnimator.popup} {@attach closesOutside}>
            {#if popup.cost && popup.cost.length > 0}
                <div class="relative z-10 flex w-fit {dice ? 'ml-2' : 'mx-auto'}" data-popup-tab>
                    <CostTab costs={popup.cost} paint={gameSession.paintOf(seatOf(gameSession))} />
                </div>
            {:else if tabOverChoice}
                <div style:height="{CostTabHeight}px" data-popup-tab-room></div>
            {/if}
            <div class="relative">
                <div
                    class="relative rounded-lg border-2 border-feudum-accent bg-feudum-surface-raised
                        {small
                        ? 'p-[5px]'
                        : popup.split
                          ? 'p-0'
                          : closeGoods
                            ? 'px-1.5 py-0.5'
                            : snugRewards
                              ? 'p-[3px]'
                              : 'p-[7px]'}
                        {small
                        ? phone.upright
                            ? 'grid grid-cols-6 gap-[3px]'
                            : 'grid grid-cols-3 gap-[3px]'
                        : dice
                          ? popup.pointed && phone.phone
                              ? 'grid grid-cols-3 justify-items-center gap-x-2 gap-y-1'
                              : 'grid grid-cols-3 justify-items-center gap-x-3 gap-y-2'
                          : popup.goods
                            ? `grid justify-center ${closeGoods ? 'gap-x-[3px] gap-y-[2px]' : 'gap-1'}`
                            : grid
                              ? 'grid justify-center gap-1.5'
                              : popup.rows
                                ? 'flex flex-col'
                                : popup.pictures
                                  ? `flex flex-wrap items-center justify-center ${snugRewards ? 'gap-[3px]' : 'gap-1'}`
                                  : discs
                                    ? 'flex max-w-xs flex-wrap items-center gap-1'
                                    : 'flex flex-col items-stretch gap-1'}"
                    style:grid-template-columns={columns ? `repeat(${columns}, auto)` : undefined}
                    data-popup-panel
                    data-popup-dice={dice ? '' : undefined}
                    data-popup-ways={popup.rows ? '' : undefined}
                    {@attach roomGoes}
                    {@attach followTheTable}
                >
                    {#if popup.pointed && !tailed}
                        <span class="pointer" aria-hidden="true" data-popup-pointer></span>
                    {/if}
                    {#if popup.heading && !dice}
                        <p class="w-full text-sm" data-popup-heading>
                            {popup.heading}
                        </p>
                    {/if}
                    {#if popup.split}
                        <HarvestSplit
                            split={popup.split}
                            paint={gameSession.paintOf(popup.split.playerId)}
                            hold={phone.hold}
                        />
                    {/if}
                    {#each popup.choices as choice (choice.label)}
                        {#if popup.rows && choice.art?.kind === 'harvest'}
                            <HarvestWay
                                {choice}
                                art={choice.art}
                                paint={gameSession.paintOf(seatOf(gameSession))}
                                small={phone.phone}
                                onPress={(row) => void gameSession.pressPopupChoice(row)}
                            />
                        {:else if popup.pictures || popup.goods}
                            <PictureChoice
                                {choice}
                                sizes={grid?.sizes}
                                vessel={phone.sideways ? LowVessel : undefined}
                                unseen={popup.unseen}
                                close={closeGoods}
                                snug={snugRewards}
                                paint={gameSession.paintOf(seatOf(gameSession))}
                                onPress={(row) => void gameSession.pressPopupChoice(row)}
                            />
                        {:else if choice.art?.kind === 'disc'}
                            <RowChoice
                                row={{
                                    choice,
                                    art: choice.art,
                                    press: () => gameSession.pressPopupChoice(choice)
                                }}
                                pointer={gameSession}
                            />
                        {:else if choice.art?.kind === 'die'}
                            <DieChoice
                                {choice}
                                art={choice.art}
                                size={small ? SmallDie : PopupDie}
                                phoneSize={popup.pointed ? NamedPhoneDie : undefined}
                                named={popup.pointed}
                                {small}
                                pointer={gameSession}
                                onPress={(row) => void gameSession.pressPopupChoice(row)}
                            />
                        {:else}
                            <PanelRow
                                {choice}
                                pointer={gameSession}
                                onPress={(row) => void gameSession.pressPopupChoice(row)}
                            />
                        {/if}
                    {/each}
                    {#if (popup.decline && !outside) || popup.send}
                        <div
                            class="answers {popup.pictures || dice ? 'col-span-full' : ''}"
                            class:in-row={popup.pictures && phone.sideways}
                        >
                            {#if popup.send}
                                {@const send = popup.send}
                                <button
                                    type="button"
                                    class="answer tick"
                                    aria-label={send.label}
                                    title={send.label}
                                    data-popup-send
                                    onclick={() => void send.press()}
                                >
                                    <svg
                                        viewBox="0 0 16 16"
                                        width="16"
                                        height="16"
                                        aria-hidden="true"
                                    >
                                        <path
                                            d="M3 8.5 L6.5 12 L13 4.5"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.4"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        ></path>
                                    </svg>
                                </button>
                            {/if}
                            {#if popup.decline && !outside}
                                {@const decline = popup.decline}
                                <button
                                    type="button"
                                    class="answer cross"
                                    aria-label={decline.label}
                                    title={decline.label}
                                    data-popup-decline
                                    onclick={() => void decline.press()}
                                >
                                    <svg
                                        viewBox="0 0 16 16"
                                        width="16"
                                        height="16"
                                        aria-hidden="true"
                                    >
                                        <path
                                            d="M4 4 L12 12 M12 4 L4 12"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.4"
                                            stroke-linecap="round"
                                        ></path>
                                    </svg>
                                </button>
                            {/if}
                        </div>
                    {/if}
                    {#if outside}
                        <OutsideDecline decline={outside} hold={phone.hold} {...outsideStand} />
                    {/if}
                </div>
                {#if tailed && tail}
                    <PopupTail {tail} />
                {/if}
            </div>
        </div>
    </Floater>
{/key}

<style>
    .pointer {
        position: absolute;
        width: 16px;
        height: 16px;
        border: 2px solid var(--feudum-accent);
        background-color: var(--feudum-surface-raised);
        clip-path: polygon(0 0, 100% 0, 0 100%);
        pointer-events: none;
    }

    :global([data-popup-edge='top']) .pointer {
        top: -10px;
        left: calc(var(--popup-pointer) - 10px);
        transform: rotate(45deg);
    }

    :global([data-popup-edge='right']) .pointer {
        top: calc(var(--popup-pointer) - 10px);
        right: -10px;
        transform: rotate(135deg);
    }

    :global([data-popup-edge='bottom']) .pointer {
        bottom: -10px;
        left: calc(var(--popup-pointer) - 10px);
        transform: rotate(225deg);
    }

    :global([data-popup-edge='left']) .pointer {
        top: calc(var(--popup-pointer) - 10px);
        left: -10px;
        transform: rotate(315deg);
    }

    .answers {
        display: flex;
        width: 100%;
        justify-content: flex-end;
        gap: 4px;
    }

    .answers.in-row {
        width: auto;
        margin-left: 4px;
    }

    /* About 44 px, the reach of a finger. */
    .answer {
        display: flex;
        width: 44px;
        height: 44px;
        align-items: center;
        justify-content: center;
        border: 2px solid currentColor;
        border-radius: 50%;
        background-color: var(--feudum-surface-raised);
    }

    .tick {
        color: var(--feudum-accent);
    }

    .cross {
        color: var(--feudum-danger);
    }
</style>
