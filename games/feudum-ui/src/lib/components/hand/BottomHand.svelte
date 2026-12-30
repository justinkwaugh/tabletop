<script lang="ts">
    import { onDestroy, onMount, tick } from 'svelte'
    import type { HandNow } from '$lib/animators/handAnimator.svelte.js'
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import { DejaVuLabel } from '$lib/model/turnDraft.svelte.js'
    import { getTableLayers } from '$lib/components/table/tableLayersContext.js'
    import type { ActionCardKind } from '@tabletop/feudum'
    import type { BottomHandView, HandCardView } from '$lib/model/bottomHand.js'
    import type { MatView } from '$lib/model/writMat.js'
    import { HandCardWidth } from '$lib/model/playedSlot.js'
    import { isChord } from '$lib/utils/chord.js'
    import { writPiece } from '$lib/utils/writPiece.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import { OwnHandSet, type ReadPiece } from '$lib/model/tableLayers.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        AboveGap,
        BesideRepeat,
        cardHeight,
        fanFits,
        fanRoom,
        handGeometry,
        HandPadding,
        inCarousel,
        placeTransform,
        PouchColumn,
        PouchGap,
        pouchSize,
        RaisedLift,
        replayRow,
        snapFocus,
        swipeFocus
    } from '$lib/utils/handLayout.js'
    import KingSeal from './KingSeal.svelte'
    import PlayedInHand from './PlayedInHand.svelte'
    import PouchDisc from './PouchDisc.svelte'
    import SulfurToken from './SulfurToken.svelte'

    let {
        hand,
        mat,
        fitWidth,
        column,
        underView = false,
        least = 0,
        rowUnderMat
    }: {
        hand: BottomHandView
        mat?: MatView
        underView?: boolean
        /** In px. */
        least?: number
        /**
         * With the mat's room, so the mat beside a desk's hand never turns its fan into a carousel.
         */
        fitWidth?: number
        /** In px. */
        column?: number
        /** In px. */
        rowUnderMat?: number
    } = $props()

    const gameSession = getGameSession()
    const glide = gameSession.cardGlide
    const { toHand, writToHand, rise } = glide
    const layers = getTableLayers()
    const layout = new PhoneLayout()
    const owner = {}
    onDestroy(() => layers?.ownerGone(owner))

    const KingSize = { desk: 130, tablet: 112, phone: 100, sideways: 76 }
    /** The king's height by his width, as his seal draws him. */
    const KingTall = 136 / 120

    let width = $state(0)
    let height = $state(0)
    let chosen: string | undefined = $state(glide.returning)
    let drag:
        | {
              readonly pointer: number
              readonly x: number
              readonly from: number
              live: number
              moved: boolean
          }
        | undefined = $state()
    let swiped = false

    const count = $derived(hand.cards.length)
    const writs = $derived(mat?.writs ?? [])
    const keys = $derived([
        ...hand.cards.map(({ kind }) => kind),
        ...writs.map(({ writId }) => writId)
    ])
    const dims = $derived(mat?.raised !== undefined)
    const fitOn = $derived(fitWidth ?? width)
    const carousel = $derived(layout.carousel || (fitOn > 0 && !fanFits(fitOn)))
    const phone = $derived(layout.phone)
    const discSize = $derived(pouchSize(layout.hold))
    const focus = $derived.by(() => {
        const at = keys.findIndex((key) => key === chosen)
        // R-3.14.1, R-3.15
        const lit = hand.cards.findIndex(
            ({ kind }) => kind === hand.answering?.lit || hand.replaying?.lit.includes(kind)
        )
        return at >= 0 ? at : lit >= 0 ? lit : Math.floor((count - 1) / 2)
    })
    const shownFocus = $derived(drag?.moved ? drag.live : focus)
    /** R-3.15 */
    const replayAt = $derived(
        hand.replaying && carousel
            ? replayRow({ carousel, hold: layout.hold, width, column, drafting: false })
            : undefined
    )
    const shape = $derived({
        carousel,
        hold: layout.hold,
        width: carousel || hand.replaying ? fitOn : width,
        column,
        drafting: hand.drafting,
        writs: writs.length,
        matOver: rowUnderMat !== undefined,
        ...(hand.replaying
            ? {
                  replay: {
                      room: replayAt?.room ?? 0,
                      cards: gameSession.ownHandCount,
                      writs: gameSession.mat?.writs.length ?? 0
                  }
              }
            : {})
    })
    const kingBeside = $derived(carousel && layout.sideways)
    const BesideGap = 12
    const KingInset = 8 + pouchSize('sideways') + BesideGap
    const kingRoom = $derived(
        kingBeside && hand.drafting ? KingInset + KingSize.sideways + BesideGap : 0
    )
    const live: HandNow = $derived({
        shape,
        kinds: hand.cards.map(({ kind }) => kind),
        picked: hand.cards.filter(({ picked }) => picked).map(({ kind }) => kind),
        focus: shownFocus,
        ...(hand.saltpeterOn ? { saltpeterOn: hand.saltpeterOn } : {}),
        kingRoom,
        underView,
        tall: height,
        least
    })
    /** So none of the hand's own transforms reaches a card the timeline moves. */
    const held = $derived(gameSession.handAnimator.held)
    const drawn = $derived(held ?? live)
    const geometry = $derived(
        handGeometry(drawn.shape, drawn.kinds.length, drawn.focus, (at) =>
            drawn.picked.includes(drawn.kinds[at])
        )
    )
    const pouchAt = $derived({
        left: geometry.fanRight + PouchGap,
        top: geometry.top + geometry.cardHeight / 2
    })
    /** R-3.15 The row's own width is known as they come up; the hand's, a layout later. */
    const besideFan = $derived.by(() => {
        if (!hand.replaying || carousel) {
            return undefined
        }
        const fan = 2 * geometry.fanRight
        const both = HandCardWidth + BesideRepeat.gap + fan
        return { fan, lead: Math.max(0, Math.min((fitOn - both) / 2, width - both)) }
    })
    const cardWidth = $derived(geometry.cardWidth)
    const writWidth = $derived(geometry.writWidth)
    const places = $derived(geometry.places)
    const rowHeight = $derived(geometry.rowHeight)
    const refused = $derived(hand.refused)
    /** R-3.1-H1 */
    const set = $derived(!hand.drafting && !hand.playing && !hand.answering && !hand.replaying)
    /** R-3.3, R-3.14.1 */
    const raised = $derived(hand.playing || hand.answering ? hand.raised : undefined)
    /** R-3.15 */
    const raisedOf = (kind: ActionCardKind) =>
        raised === kind || hand.replaying?.lit.includes(kind) === true
    /** R-3.15 */
    const darkOf = (kind: ActionCardKind) =>
        hand.replaying !== undefined && !hand.replaying.lit.includes(kind)
    function nameOf(card: HandCardView): string {
        if (hand.replaying) {
            if (darkOf(card.kind)) {
                return `${card.label} card`
            }
            return hand.replaying.dejaVu.includes(card.kind)
                ? `${card.label} · ${DejaVuLabel}`
                : card.label
        }
        return hand.drafting || hand.playing || hand.answering?.lit === card.kind
            ? card.label
            : `${card.label} card`
    }
    /** R-3.3 */
    const onThePouch = $derived(!geometry.overCard)
    const BesideGaps = 6
    const kingSize = $derived.by(() => {
        if (!carousel) {
            return KingSize.desk
        }
        if (!phone) {
            return KingSize.tablet
        }
        if (!kingBeside) {
            return KingSize.phone
        }
        const tall = height > 0 ? Math.floor((height - BesideGaps) / KingTall) : Infinity
        return Math.min(KingSize.sideways, tall)
    })
    const refusedSaltpeter = $derived(refused?.cause === 'saltpeter' ? refused.card : undefined)
    const OverDisc = 14
    const OverMat = 4
    const kingRise = $derived.by(() => {
        if (carousel && !layout.upright) {
            return 0
        }
        if (rowUnderMat !== undefined) {
            return Math.max(0, rowUnderMat - height) + OverMat
        }
        return hand.saltpeterOn || refusedSaltpeter ? geometry.disc + AboveGap + OverDisc : 0
    })
    /** R-3.3 */
    const refusedRise = $derived.by(() => {
        const at = refusedSaltpeter ? drawn.kinds.indexOf(refusedSaltpeter) : -1
        if (at < 0) {
            return 0
        }
        const raised = handGeometry(
            drawn.shape,
            drawn.kinds.length,
            drawn.focus,
            (index) => index === at || drawn.picked.includes(drawn.kinds[index])
        )
        return places[at].y - raised.places[at].y
    })
    const sulfurFlashes = $derived(
        refused !== undefined &&
            (refused.cause === 'sulfur' || (!refused.card && refused.cause === 'full'))
    )

    let row: HTMLElement | undefined = $state.raw(undefined)

    const pieceOf = ({ kind, number }: HandCardView): ReadPiece => ({
        key: kind,
        face: () => ({ kind: 'card', faceShown: true, card: kind, number, paint: hand.paint }),
        place: () => row?.querySelector(`[data-hand-card="${kind}"] .face`) ?? undefined
    })

    onMount(() =>
        layers?.lay(owner, {
            set: OwnHandSet,
            pieces: () => [
                ...hand.cards.map(pieceOf),
                ...writs.map(({ writId }) => writPiece(writId, () => row))
            ],
            stands: () => row,
            putBack: (key) => {
                if (carousel && !held && key !== chosen && keys.some((one) => one === key)) {
                    gameSession.handAnimator.pressed()
                    chosen = key
                    return () =>
                        row?.querySelector<HTMLElement>('[data-focus] .magnifier') ?? undefined
                }
                return undefined
            }
        })
    )

    function read({ key, face, place }: ReadPiece, pressed: HTMLElement) {
        layers?.enlarge(owner, face, { key, place, pressed })
    }

    function press(at: number, pressed: HTMLElement) {
        if (swiped) {
            swiped = false
            return
        }
        if (held) {
            return
        }
        if (carousel && at !== focus) {
            gameSession.handAnimator.pressed()
            chosen = keys[at]
            return
        }
        if (at >= count) {
            const raise = writs[at - count].press
            if (raise) {
                void gameSession.pressDraftChoice({ press: raise })
            }
            return
        }
        const card = hand.cards[at]
        if (hand.drafting) {
            gameSession.handAnimator.pressed()
            gameSession.toggleHandCard(card.kind)
        } else if (hand.playing) {
            gameSession.leaveRow(owners(card.kind))
            void gameSession.playFromHand(card.kind)
        } else if (hand.answering?.lit === card.kind) {
            void gameSession.answerWithCard(card.kind)
        } else if (hand.replaying) {
            if (!darkOf(card.kind)) {
                gameSession.leaveRow(owners(card.kind))
                void gameSession.replayFromHand(card.kind)
            }
        } else {
            read(pieceOf(card), pressed)
        }
    }

    const pointers = new Map<ActionCardKind, object>()
    function owners(kind: ActionCardKind): object {
        const known = pointers.get(kind) ?? {}
        pointers.set(kind, known)
        return known
    }

    // Over and out are delegated, so a hand mounted again on Undo adds no listener of its own.
    function pointAt(event: PointerEvent, kind: ActionCardKind) {
        if (
            (hand.playing || (hand.replaying && !darkOf(kind))) &&
            !carousel &&
            event.pointerType === 'mouse'
        ) {
            gameSession.pointAtRow(owners(kind), () => gameSession.cardLights(kind))
        }
    }

    function pointAway(event: PointerEvent & { currentTarget: HTMLElement }, kind: ActionCardKind) {
        const into = event.relatedTarget
        if (!(into instanceof Node && event.currentTarget.contains(into))) {
            gameSession.leaveRow(owners(kind))
        }
    }

    onDestroy(() => {
        for (const owner of pointers.values()) {
            gameSession.leaveRow(owner)
        }
    })

    /** Delegated where Svelte can: WebKit restyles the page as a pointer listener comes or goes. */
    function down(event: PointerEvent) {
        swiped = false
        if (carousel && event.isPrimary && !held) {
            drag = {
                pointer: event.pointerId,
                x: event.clientX,
                from: focus,
                live: focus,
                moved: false
            }
        }
    }

    function move(event: PointerEvent & { currentTarget: HTMLElement }) {
        if (!drag || event.pointerId !== drag.pointer) {
            return
        }
        const dx = event.clientX - drag.x
        if (!drag.moved && Math.abs(dx) < 8) {
            return
        }
        if (!drag.moved) {
            event.currentTarget.setPointerCapture(event.pointerId)
        }
        drag.moved = true
        drag.live = swipeFocus(drag.from, dx, geometry.step, keys.length)
    }

    function up(event: PointerEvent) {
        if (!drag || event.pointerId !== drag.pointer) {
            return
        }
        if (drag.moved) {
            gameSession.handAnimator.pressed()
            chosen = keys[snapFocus(drag.live, keys.length)]
            swiped = true
        }
        drag = undefined
    }

    /** Let go off the row before it was captured, the mouse tells nobody here: its drag ends as it leaves. */
    function out(event: PointerEvent & { currentTarget: HTMLElement }) {
        const into = event.relatedTarget
        const leaves = !(into instanceof Node && event.currentTarget.contains(into))
        if (drag && !drag.moved && event.pointerId === drag.pointer && leaves) {
            drag = undefined
        }
    }

    /** The table tells it, as Svelte would add a listener for it each time the hand comes back. */
    export function takenBack({ pointerId }: PointerEvent) {
        if (pointerId === drag?.pointer) {
            drag = undefined
        }
    }

    /** It scrolls nothing: a card on its way there would have a phone's page turn to it. */
    async function focusTheMiddle(onItsMagnifier: boolean) {
        await tick()
        const middle = row?.querySelector('[data-focus]')
        const magnifier = onItsMagnifier && middle?.querySelector<HTMLElement>('.magnifier')
        const next = magnifier || middle?.querySelector<HTMLElement>('.face')
        next?.focus({ preventScroll: true })
    }

    function keyed(event: KeyboardEvent & { currentTarget: HTMLElement }) {
        swiped = false
        const isArrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
        if (held || !carousel || !isArrow || isChord(event)) {
            return
        }
        event.preventDefault()
        gameSession.handAnimator.pressed()
        chosen = keys[snapFocus(focus + (event.key === 'ArrowLeft' ? -1 : 1), keys.length)]
        void focusTheMiddle(event.currentTarget.matches('.magnifier'))
    }

    function pop(_node: Element, { duration }: { duration: number }) {
        const centred = kingBeside ? '' : 'translateX(-50%) '
        return {
            duration: layout.reducedMotion ? 0 : duration,
            css: (t: number) => `transform: ${centred}scale(${0.5 + 0.5 * t})`
        }
    }
</script>

{#snippet magnifier(label: string, piece: ReadPiece)}
    <button
        type="button"
        class="magnifier"
        class:large={carousel && !phone}
        class:small={phone}
        aria-label="Enlarge {label}"
        data-enlarge={label}
        onclick={({ currentTarget }) => read(piece, currentTarget)}
        onkeydown={keyed}
    >
        <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6"
            ></circle>
            <line x1="10.4" y1="10.4" x2="14" y2="14" stroke="currentColor" stroke-width="1.6"
            ></line>
        </svg>
    </button>
{/snippet}

{#snippet shade(share: number)}
    {#if share > 0}
        <span
            class="shade"
            aria-hidden="true"
            style:background-color="color-mix(in srgb, var(--feudum-ink) {Math.round(share * 100)}%,
            transparent)"
        ></span>
    {/if}
{/snippet}

{#snippet pouchSide()}
    <div
        class="side"
        class:phone
        class:stacked={hand.drafting && !carousel}
        style:--pouch-column="{PouchColumn}px"
        data-hand-side
        {@attach gameSession.handAnimator.handSide}
    >
        {#if onThePouch && refusedSaltpeter}
            <span class="disc" data-refused-saltpeter>
                <PouchDisc crossed size={discSize} />
            </span>
        {:else if onThePouch || !hand.saltpeterOn}
            <span class="disc" data-hand-pouch {@attach gameSession.handAnimator.pouch}>
                <PouchDisc good={hand.pouchGood} size={discSize} />
            </span>
        {/if}
        {#if hand.drafting && hand.sulfur}
            <SulfurToken token={hand.sulfur} size={phone ? 30 : 36} flash={sulfurFlashes} />
        {/if}
    </div>
{/snippet}

<!-- R-3.3 -->
{#snippet playingPouch(two: { readonly on: boolean })}
    <div class="side" class:phone data-hand-side>
        <button
            type="button"
            class="two-cards"
            class:on={two.on}
            aria-label="Play two cards this turn"
            aria-pressed={two.on}
            data-sulfur-token={two.on ? 'on' : 'off'}
            onclick={() => gameSession.pressTwoCards()}
        >
            <PouchDisc good="sulfur" size={discSize} />
        </button>
    </div>
{/snippet}

{#snippet side()}
    {#if hand.playing && hand.two}
        {@render playingPouch(hand.two)}
    {:else if !hand.replaying}
        {@render pouchSide()}
    {/if}
{/snippet}

<div
    class="bottom-hand"
    class:carousel
    class:fan={!carousel}
    class:sideways={carousel && layout.sideways}
    class:replaying={hand.replaying}
    class:under-view={underView && geometry.overView > 0}
    style:--hand-padding="{HandPadding}px"
    style:--raised="{RaisedLift}px"
    style:margin-top={underView && geometry.overView > 0 ? `${-geometry.overView}px` : undefined}
    style:min-width={carousel || fitWidth === undefined ? undefined : `${fanRoom(count)}px`}
    bind:clientWidth={width}
    bind:clientHeight={height}
    data-bottom-hand={carousel ? 'carousel' : 'fan'}
    data-hand-of={gameSession.myPlayerId}
    data-mat-of={mat?.playerId}
    {@attach gameSession.handAnimator.hand(() => live)}
    data-hand-mode={hand.drafting
        ? 'drafting'
        : hand.playing
          ? 'playing'
          : hand.answering
            ? 'answering'
            : hand.replaying
              ? 'replaying'
              : 'set'}
    {@attach glide.hand}
>
    {#if hand.king}
        <button
            type="button"
            class="king"
            class:over-row={carousel && !phone}
            class:beside={kingBeside}
            style:width="{kingSize}px"
            style:left={kingBeside ? undefined : `calc(50% + ${geometry.middle}px)`}
            style:--king-rise="{kingRise}px"
            style:right={kingBeside ? `${KingInset}px` : undefined}
            aria-label={hand.king}
            data-king
            {@attach gameSession.handAnimator.king}
            onclick={() => void gameSession.finaliseHand()}
            in:pop={{ duration: 220 }}
        >
            <KingSeal size={kingSize} />
        </button>
    {/if}
    <div class="room">
        {#if hand.replaying}
            <!-- R-3.15 -->
            <span
                class="lead"
                style:--frame="{besideFan ? 0 : BesideRepeat.frame}px"
                style:flex-basis="{besideFan?.lead ??
                    (layout.sideways ? BesideRepeat.sidewaysLead : BesideRepeat.lead)}px"
            ></span>
            <div
                class="replay-slot"
                class:upright={layout.upright}
                style:margin-right="{replayAt?.after ?? BesideRepeat.gap}px"
                style:--under-view="{geometry.overView + BesideRepeat.under}px"
            >
                <PlayedInHand besideRound={carousel} {column} />
            </div>
        {/if}
        <div
            class="row"
            class:dragging={drag?.moved}
            class:slides={gameSession.handAnimator.slides}
            style:width={besideFan && `${besideFan.fan}px`}
            style:min-width={replayAt && `${replayAt.least}px`}
            style:height="{rowHeight}px"
            style:margin-right="{kingRoom}px"
            role="group"
            aria-label="Your hand"
            bind:this={row}
            onpointerdown={down}
            onpointermove={move}
            onpointerup={up}
            onpointerout={out}
            {@attach gameSession.handAnimator.handRow}
            {@attach gameSession.handAnimator.kingRoom}
            data-hand-row
        >
            <div class="cut" {@attach gameSession.handAnimator.cut}>
                <div class="uncut" {@attach gameSession.handAnimator.uncut}>
                    {#each hand.cards as card, at (card.kind)}
                        {@const place = places[at]}
                        {@const focused = !carousel || at === focus}
                        {@const near = !carousel || inCarousel(at, drawn.focus)}
                        {@const waits = !near && !held}
                        {#if near || (hand.drafting && card.picked)}
                            <div
                                class="slot"
                                class:waits
                                style:width="{cardWidth}px"
                                style:margin-left="{-cardWidth / 2}px"
                                style:top="{geometry.top}px"
                                style:transform={placeTransform(place)}
                                style:z-index={place.z}
                                data-hand-card={card.kind}
                                {@attach gameSession.handAnimator.slot(card.kind)}
                                in:toHand|global={card.kind}
                                data-picked={card.picked ? '' : undefined}
                                data-focus={carousel && at === focus ? '' : undefined}
                            >
                                <div class="lift" class:raised={raisedOf(card.kind)} data-hand-lift>
                                    <button
                                        type="button"
                                        class="face"
                                        class:refused={refused?.card === card.kind}
                                        aria-label={nameOf(card)}
                                        aria-disabled={darkOf(card.kind) ? 'true' : undefined}
                                        data-dark={darkOf(card.kind) ? '' : undefined}
                                        aria-pressed={hand.drafting
                                            ? card.picked
                                            : hand.playing && hand.two?.on
                                              ? card.picked
                                              : undefined}
                                        tabindex={focused ? 0 : -1}
                                        onclick={({ currentTarget }) => press(at, currentTarget)}
                                        onkeydown={keyed}
                                        onpointerover={(event) => pointAt(event, card.kind)}
                                        onpointerout={(event) => pointAway(event, card.kind)}
                                    >
                                        <ActionCardFace
                                            faceShown
                                            kind={card.kind}
                                            number={card.number}
                                            paint={hand.paint}
                                            width={cardWidth}
                                        />
                                        {#if card.picked && !waits && (hand.drafting || hand.playing || hand.answering || hand.replaying)}
                                            <span class="glow" aria-hidden="true" data-glow></span>
                                        {/if}
                                        {#if hand.replaying?.dejaVu.includes(card.kind)}
                                            <span class="tab" aria-hidden="true" data-deja-vu-tab>
                                                <GoodToken
                                                    good="saltpeter"
                                                    size={phone ? 16 : 20}
                                                />
                                            </span>
                                        {/if}
                                        {#if darkOf(card.kind) || dims}
                                            <span class="dark" aria-hidden="true"></span>
                                        {/if}
                                        {@render shade(place.shade)}
                                    </button>
                                    {#if focused}
                                        {@render magnifier(`${card.label} card`, pieceOf(card))}
                                    {/if}
                                    {#if !onThePouch && hand.saltpeterOn === card.kind}
                                        <span
                                            class="above"
                                            data-hand-pouch="above"
                                            {@attach gameSession.handAnimator.pouchOverCard}
                                        >
                                            <PouchDisc good="saltpeter" size={geometry.disc} />
                                        </span>
                                    {:else if !onThePouch && refusedSaltpeter === card.kind}
                                        <span
                                            class="above"
                                            style:translate="0 {-refusedRise}px"
                                            data-refused-saltpeter
                                        >
                                            <PouchDisc crossed size={geometry.disc} />
                                        </span>
                                    {/if}
                                </div>
                            </div>
                        {/if}
                    {/each}
                    {#each writs as writ, index (writ.writId)}
                        {@const at = count + index}
                        {@const place = places[at]}
                        {@const focused = !carousel || at === focus}
                        {#if !carousel || inCarousel(at, drawn.focus)}
                            <div
                                class="slot"
                                style:width="{writWidth}px"
                                style:margin-left="{-writWidth / 2}px"
                                style:top="{geometry.top +
                                    geometry.cardHeight -
                                    cardHeight(writWidth)}px"
                                style:transform={placeTransform(place)}
                                style:z-index={place.z}
                                data-mat-writ={writ.writId}
                                data-focus={carousel && at === focus ? '' : undefined}
                                in:writToHand|global={writ.writId}
                            >
                                <div class="lift">
                                    <button
                                        type="button"
                                        class="face"
                                        class:gap={writ.raised}
                                        aria-label={writ.label}
                                        aria-pressed={writ.raised}
                                        aria-disabled={writ.press ? undefined : 'true'}
                                        tabindex={focused ? 0 : -1}
                                        onclick={({ currentTarget }) => press(at, currentTarget)}
                                        onkeydown={keyed}
                                    >
                                        <WritFace
                                            faceShown
                                            writId={writ.writId}
                                            width={writWidth}
                                        />
                                        {#if dims && !writ.raised}
                                            <span class="dark" aria-hidden="true"></span>
                                        {/if}
                                        {#if !writ.raised}
                                            {@render shade(place.shade)}
                                        {/if}
                                    </button>
                                    {#if focused && !writ.raised}
                                        {@render magnifier(
                                            writ.label,
                                            writPiece(writ.writId, () => row)
                                        )}
                                    {/if}
                                </div>
                            </div>
                        {/if}
                    {/each}
                </div>
            </div>
            {#if !carousel}
                <div
                    class="beside-fan"
                    style:left="calc(50% + {pouchAt.left}px)"
                    style:top="{pouchAt.top}px"
                    in:rise|global
                >
                    {@render side()}
                </div>
            {/if}
        </div>
    </div>
    {#if carousel}
        <div
            class="dots-line"
            style:margin-right="{kingRoom}px"
            style:min-height={(hand.drafting || hand.replaying) && !phone
                ? `${discSize}px`
                : undefined}
            {@attach gameSession.handAnimator.kingRoom}
            in:rise|global
        >
            <span
                class="dots"
                aria-hidden="true"
                data-hand-dots
                {@attach gameSession.handAnimator.handDots}
            >
                {#each hand.cards as card, at (card.kind)}
                    <span
                        class="dot"
                        class:picked={!set && card.picked}
                        class:focus={at === focus}
                        data-dot={card.kind}
                        data-picked={!set && card.picked ? '' : undefined}
                    ></span>
                {/each}
                {#each writs as writ, index (writ.writId)}
                    <span
                        class="dot writ"
                        class:apart={index === 0}
                        class:focus={count + index === focus}
                        data-writ-dot={writ.writId}
                    ></span>
                {/each}
            </span>
            {@render side()}
        </div>
    {/if}
</div>

<style>
    /*
     * The hand's own stacking context: a read guild, a scrim and the flights stand over all of it.
     */
    .bottom-hand {
        position: relative;
        z-index: 30;
        flex-shrink: 0;
        width: 100%;
        padding-bottom: var(--hand-padding);
        user-select: none;
    }

    .room {
        display: flex;
        align-items: flex-end;
    }

    .lead {
        flex: 0 1 auto;
        min-width: var(--frame);
    }

    .fan.replaying .row {
        flex: none;
    }

    .replay-slot {
        flex-shrink: 0;
        align-self: center;
    }

    .carousel .replay-slot {
        display: flex;
        height: 0;
        align-items: center;
    }

    .carousel .replay-slot.upright {
        align-items: flex-start;
        align-self: flex-start;
        margin-top: var(--under-view);
    }

    .row {
        position: relative;
        flex: 1 1 auto;
        min-width: 0;
        outline: none;
    }

    /* Safari would take a swipe that drifts down at first for the page's bounce, and cancel it. */
    .carousel .row,
    .carousel .cut {
        touch-action: none;
    }

    .cut,
    .uncut {
        position: absolute;
        inset: 0;
    }

    .carousel :is(.row, .cut) {
        overflow: hidden;
    }

    @supports (overflow: clip) {
        .carousel :is(.row, .cut) {
            overflow: clip visible;
        }
    }

    /* R-3.15 */
    .carousel.replaying :is(.row, .cut) {
        overflow: visible;
    }

    .slot {
        position: absolute;
        left: 50%;
        transform-origin: 50% 100%;
    }

    .waits {
        visibility: hidden;
    }

    /*
     * The finalise's timeline moves them alone: from its change to the next press, no transition.
     */
    .slides .slot {
        transition: transform 0.28s ease;
    }

    .dragging .slot {
        transition: none;
    }

    .lift {
        position: relative;
        transition: transform 0.15s ease;
    }

    .face {
        position: relative;
        display: block;
        width: 100%;
        border-radius: 8px;
        line-height: 0;
    }

    .face.gap {
        outline: 2px dashed var(--feudum-frame);
        outline-offset: -2px;
    }

    .sideways [data-mat-writ] .face::before {
        position: absolute;
        inset: -4px 0 auto;
        height: 4px;
        content: '';
    }

    .face.gap > :global(*) {
        visibility: hidden;
    }

    @media (hover: hover) {
        .fan .lift:hover {
            transform: translateY(-8px);
        }
    }

    /* R-3.3 */
    .lift.raised,
    .fan .lift.raised:hover {
        transform: translateY(calc(-1 * var(--raised)));
    }

    .two-cards {
        --pouch-ring: 3px;

        display: flex;
        min-width: 44px;
        min-height: 44px;
        align-items: center;
        justify-content: center;
        border: var(--pouch-ring) solid transparent;
        border-radius: 50%;
    }

    .two-cards.on {
        border-color: var(--feudum-accent);
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--feudum-accent) 35%, transparent);
    }

    .glow {
        position: absolute;
        inset: -3px;
        border: 3px solid var(--feudum-accent);
        border-radius: 10px;
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--feudum-accent) 35%, transparent);
        pointer-events: none;
    }

    .shade {
        position: absolute;
        inset: 0;
        border-radius: 8px;
        pointer-events: none;
    }

    /* R-3.15 */
    .dark {
        position: absolute;
        inset: 0;
        border-radius: 8px;
        background-color: color-mix(in srgb, var(--feudum-ink) 55%, transparent);
        pointer-events: none;
    }

    /* R-3.15.2 Inside the card, so no row clips it. */
    .tab {
        position: absolute;
        top: 3px;
        left: 50%;
        display: flex;
        padding: 2px;
        border: 1.5px solid var(--feudum-accent);
        border-radius: 6px;
        background-color: var(--feudum-parchment);
        line-height: 0;
        transform: translateX(-50%);
        pointer-events: none;
    }

    .refused {
        outline: 3px solid var(--feudum-danger);
        outline-offset: 1px;
        animation: hand-refused 0.4s ease-in-out;
    }

    @keyframes hand-refused {
        0%,
        100% {
            transform: translateX(0);
        }
        20% {
            transform: translateX(-8px);
        }
        40% {
            transform: translateX(8px);
        }
        60% {
            transform: translateX(-5px);
        }
        80% {
            transform: translateX(3px);
        }
    }

    .magnifier {
        position: absolute;
        bottom: 4px;
        left: 4px;
        display: flex;
        width: 24px;
        height: 24px;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--feudum-frame);
        border-radius: 50%;
        background-color: var(--feudum-surface-raised);
        color: var(--feudum-text);
    }

    .magnifier svg {
        width: 60%;
        height: 60%;
    }

    .magnifier.large {
        bottom: 6px;
        left: 6px;
        width: 32px;
        height: 32px;
    }

    .magnifier.large::before {
        position: absolute;
        inset: -7px;
        content: '';
    }

    /* Its press reaches 44 px, past the card's foot, so the card's middle keeps its own. */
    .magnifier.small {
        bottom: 3px;
        left: 3px;
        width: 26px;
        height: 26px;
    }

    .magnifier.small::before {
        position: absolute;
        inset: -4px -16px -16px -4px;
        content: '';
    }

    @media (pointer: coarse) {
        .magnifier:not(.large, .small)::before {
            position: absolute;
            inset: -11px;
            content: '';
        }
    }

    /* R-3.3 The disc is for looking: a press on it reaches the board. */
    .above {
        position: absolute;
        bottom: calc(100% + 4px);
        pointer-events: none;
        left: 50%;
        transform: translateX(-50%);
        line-height: 0;
    }

    .side {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 8px;
    }

    .beside-fan {
        position: absolute;
        z-index: 40;
        transform: translateY(-50%);
    }

    /* The hand's own boxes let presses through to the board; what stands in them takes its own. */
    .under-view,
    .under-view .room,
    .under-view .row {
        pointer-events: none;
    }

    .under-view :is(.slot, .side, .replay-slot, .dots-line) {
        pointer-events: auto;
    }

    .side.stacked {
        width: var(--pouch-column);
        flex-direction: column-reverse;
    }

    .bottom-hand:not(.sideways) .dots-line .two-cards {
        margin-block: calc(-1 * var(--pouch-ring));
    }

    .side.phone {
        width: auto;
        gap: 4px;
    }

    .disc {
        line-height: 0;
    }

    .king {
        position: absolute;
        bottom: calc(100% - 2px);
        z-index: 200;
        transform: translateX(-50%);
        translate: 0 calc(-1 * var(--king-rise));
        transition: translate 0.2s ease;
        line-height: 0;
        /* He takes a press on his round seal, not on his box's corners. */
        pointer-events: none;
    }

    .king.over-row {
        bottom: calc(100% + 52px);
    }

    .king.beside {
        top: 4px;
        bottom: auto;
        left: auto;
        transform: none;
    }

    /* Keeps the end dot's focus ring (4 px out) clear of the pouch disc and the sulfur. */
    .dots-line {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        column-gap: 10px;
        align-items: center;
        min-height: 44px;
        padding-inline: 8px;
    }

    .dots-line > :global([data-hand-side]) {
        justify-self: end;
    }

    .bottom-hand.sideways {
        padding-bottom: 0;
    }

    .sideways .dots-line {
        min-height: 16px;
        margin-block: -1px 4px;
        padding-inline: 0;
        column-gap: 0;
    }

    .sideways .dots {
        align-self: end;
    }

    .sideways .side {
        flex-direction: column-reverse;
    }

    .sideways .dots-line > :global([data-hand-side]) {
        position: absolute;
        z-index: 110;
        right: 8px;
        bottom: 6px;
    }

    .dots {
        display: flex;
        grid-column: 2;
        gap: 6px;
    }

    .dot {
        width: 9px;
        height: 9px;
        border: 1px solid var(--feudum-text-muted);
        border-radius: 50%;
    }

    .dot.picked {
        border-color: var(--feudum-accent);
        background-color: var(--feudum-accent);
    }

    .dot.writ {
        border-radius: 1px;
    }

    .dot.apart {
        margin-left: 6px;
    }

    .dot.focus {
        outline: 2px solid var(--feudum-text);
        outline-offset: 2px;
    }

    @media (prefers-reduced-motion: reduce) {
        .slides .slot,
        .lift,
        .king {
            transition: none;
        }

        .refused {
            animation: none;
        }
    }
</style>
