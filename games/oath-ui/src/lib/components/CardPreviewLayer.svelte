<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { PlayerName } from '@tabletop/frontend-components'
    import { edificeName, siteHolding, siteReference } from '@tabletop/oath'
    import CardImage from '$lib/components/CardImage.svelte'
    import CardWarbands from '$lib/components/CardWarbands.svelte'
    import SiteSentence from '$lib/components/SiteSentence.svelte'
    import { cardAspect } from '$lib/images/cardShape.js'
    import { cardSideImage } from '$lib/images/cardImages.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import { siteRowCards } from '$lib/model/siteRow.js'
    import {
        cardPreview,
        type CardPreview,
        type PreviewGroupCard
    } from '$lib/model/cardPreview.svelte.js'
    import {
        GOAL_CARD_ASPECT,
        GOAL_CARD_GAP,
        SIDE_CARD_GAP,
        SIDE_CARD_SCALE,
        goalCardsGrid,
        pagedScale,
        previewSourceWidth,
        previewWidth
    } from '$lib/model/previewSize.js'
    import { goalCards } from '$lib/model/goalCards.js'
    import { banditsDoing, cardNameInPlay, plural } from '$lib/model/names.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { pawnImage, siteBanditsImage, warbandImage } from '$lib/images/pieceImages.js'
    import TokenBadge from '$lib/components/TokenBadge.svelte'
    import TokenPair from '$lib/components/TokenPair.svelte'
    import { cardRulerIds, sitePieces } from '$lib/model/siteRule.js'
    import { warbandsOnCardOf } from '$lib/model/cardWarbands.js'

    // Mounted outside the table layout: a transformed ancestor would be the containing block of this fixed layer.
    // Rule 5 — an enlarged site offers to focus the board on its row.
    let { onZoomSite }: { onZoomSite?: (slotId: string) => void } = $props()

    let areaWidth = $state(0)
    let areaHeight = $state(0)
    let stackHeight = $state(0)

    let preview = $derived(cardPreview.current)

    let gameSession = getGameSession()
    let pieces = $derived.by(() => {
        const slotId = preview?.slotId
        if (!slotId) return undefined
        const gameState = gameSession.gameState
        const onSite = sitePieces(gameState, slotId)
        const pawns = onSite.pawns.map((p) => ({
            playerId: p.playerId,
            name: gameSession.getPlayerName(p.playerId),
            color: gameSession.colors.getPlayerColor(p.playerId)
        }))
        const cardId = gameState.siteCardAt(slotId)
        const tokens = cardId ? gameState.tokensOn(cardId) : { favor: 0, secrets: 0 }
        // R-2.9 — an edifice is named with the denizens, by its face-up side.
        const denizens = siteRowCards(gameState, slotId).map((id) => cardNameInPlay(gameState, id))
        const relics = gameState.relicSlotsAt(slotId).length
        return { ...onSite, pawns, tokens, denizens, relics }
    })

    let sentence = $derived(
        preview?.cardId && preview.back === undefined ? siteReference(preview.cardId) : undefined
    )

    // R-10.21 — a denizen's ruler, which the Grand Mask can part from its site's.
    let cardFacts = $derived.by(() => {
        const cardId = preview?.cardId
        if (!cardId || preview?.back !== undefined || preview?.slotId) return undefined
        const gameState = gameSession.gameState
        const hasWarbands = warbandsOnCardOf(gameState, cardId).length > 0
        const rulerIds = siteHolding(gameState, cardId) ? cardRulerIds(gameState, cardId) : []
        if (!hasWarbands && rulerIds.length === 0) return undefined
        return { cardId, hasWarbands, rulerIds }
    })

    // R-2.9 — both sides of an edifice are public: the other one is drawn small beside the card
    // (under its boxes on a phone), and a ruin says what its missing suit means.
    const OTHER_SIDE_WIDTH = 150
    const OTHER_SIDE_WIDTH_PHONE = 96
    const layout = new PhoneLayout()

    let edifice = $derived.by(() => {
        const cardId = preview?.cardId
        if (!cardId || preview?.back !== undefined || preview?.slotId) return undefined
        const gameState = gameSession.gameState
        if (!gameState.isEdifice(cardId)) return undefined
        const ruined = gameState.isRuined(cardId)
        const otherWidth = layout.narrow ? OTHER_SIDE_WIDTH_PHONE : OTHER_SIDE_WIDTH
        return {
            ruined,
            other: {
                src: cardSideImage(cardId, !ruined),
                name: edificeName(cardId, !ruined),
                width: otherWidth,
                height: Math.round(otherWidth / cardAspect({ cardId }))
            }
        }
    })

    const measureArea: Attachment<HTMLElement> = (node) => {
        const read = () => {
            areaWidth = node.clientWidth
            areaHeight = node.clientHeight
        }
        const observer = new ResizeObserver(read)
        observer.observe(node)
        read()
        return () => observer.disconnect()
    }

    // A transform leaves layout alone, so the stack's height is read unscaled.
    const measureStack: Attachment<HTMLElement> = (node) => {
        const read = () => {
            stackHeight = node.offsetHeight
        }
        const observer = new ResizeObserver(read)
        observer.observe(node)
        read()
        return () => observer.disconnect()
    }

    // Today's enlarged size for a card, alone on the screen.
    function fullWidth(card: CardPreview): number {
        return previewWidth(
            { width: areaWidth, height: areaHeight },
            card.aspect ?? cardAspect(card),
            previewSourceWidth(card)
        )
    }

    // Rule 4 — a card of a group pages to the cards either side. On a desktop they stand beside it,
    // three across, all shrunk together where the row would not fit; on a phone a 48 px strip each
    // side of the card pages, and the card is drawn 96 px narrower to leave them room.
    const STRIP_WIDTH = 48
    const SWIPE_DISTANCE = 40
    let sides = $derived(cardPreview.sides)

    let paged = $derived.by(() => {
        if (!preview || !sides || layout.narrow) return undefined
        const beside = edifice?.other.src ? SIDE_CARD_GAP + OTHER_SIDE_WIDTH : 0
        const previous = sides.previous ? fullWidth(sides.previous) : undefined
        const next = sides.next ? fullWidth(sides.next) : undefined
        const scale = pagedScale(
            areaWidth,
            fullWidth(preview),
            beside,
            [previous, next].filter((side) => side !== undefined)
        )
        const sized = (side: number | undefined) =>
            side === undefined ? undefined : Math.round(side * SIDE_CARD_SCALE * scale)
        const otherGap = beside > 0 ? Math.round(SIDE_CARD_GAP * scale) : 0
        const otherWidth = beside > 0 ? Math.round(OTHER_SIDE_WIDTH * scale) : 0
        return {
            scale,
            previous: sized(previous),
            next: sized(next),
            otherGap,
            otherWidth,
            // The card and its other side are centred together.
            besideWidth: beside > 0 ? otherGap + otherWidth : 0
        }
    })

    let width = $derived.by(() => {
        if (!preview) return 0
        const alone = fullWidth(preview)
        if (paged) return Math.round(alone * paged.scale)
        if (sides && layout.narrow) return Math.min(alone, areaWidth - 2 * STRIP_WIDTH)
        return alone
    })

    let otherSize = $derived.by(() => {
        if (!edifice) return undefined
        if (!paged) return edifice.other
        const otherWidth = paged.otherWidth
        return { width: otherWidth, height: Math.round(otherWidth / cardAspect(preview ?? {})) }
    })

    // A sideways swipe pages; the click it ends in neither closes the card nor pages again.
    let swipeFrom: { x: number; y: number } | undefined
    let swiped = false

    function swipeStart(event: PointerEvent) {
        swipeFrom = { x: event.clientX, y: event.clientY }
        swiped = false
    }

    function swipeEnd(event: PointerEvent) {
        const from = swipeFrom
        swipeFrom = undefined
        if (!from || !sides) return
        const dx = event.clientX - from.x
        const dy = event.clientY - from.y
        if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) <= Math.abs(dy)) return
        swiped = true
        cardPreview.page(dx < 0 ? 1 : -1)
    }

    function endedSwipe(): boolean {
        const was = swiped
        swiped = false
        return was
    }

    function pageTo(event: MouseEvent, step: -1 | 1) {
        event.preventDefault()
        event.stopPropagation()
        if (endedSwipe()) return
        cardPreview.page(step)
    }

    // R-2.10, R-3.3.1 — the four goal cards, the displayed game's Oath first, as large as fit.
    let goalCardList = $derived(goalCards(gameSession.gameState.oathType))
    let goalGrid = $derived(goalCardsGrid({ width: areaWidth, height: areaHeight }))

    // The goal cards hold the focus while open and hand it back to the control that showed them.
    const holdsFocus: Attachment<HTMLElement> = (node) => {
        const opener = cardPreview.goalCardsOpener
        node.focus({ preventScroll: true })
        return () => {
            if (opener?.isConnected) opener.focus({ preventScroll: true })
        }
    }

    // Rule 4 — the press that closes the goal cards does nothing else.
    function closeGoalCards(event: Event) {
        event.preventDefault()
        event.stopPropagation()
        cardPreview.dismiss()
    }

    // The boxes under the card can outgrow what the card leaves; the whole stack shrinks to fit.
    let stackScale = $derived(stackHeight > areaHeight ? areaHeight / stackHeight : 1)
    // Three across, the card and its other side are centred together, so the stack moves left by
    // half of what stands beside the card.
    let stackTransform = $derived.by(() => {
        const shift = paged ? (paged.besideWidth / 2) * stackScale : 0
        const parts = [
            shift > 0 ? `translateX(${-shift}px)` : '',
            stackScale < 1 ? `scale(${stackScale})` : ''
        ].filter((part) => part !== '')
        return parts.length > 0 ? parts.join(' ') : 'none'
    })
</script>

<!-- Each ruler is their colour chip; a long line wraps between chips, never inside one. -->
{#snippet ruledBy(playerIds: string[])}
    <span class="piece muted ruled-by"
        >ruled by {#each playerIds as playerId, index (playerId)}<span class="ruler"
                ><PlayerName {playerId} />{index < playerIds.length - 1 ? ',' : ''}</span
            >{/each}</span
    >
{/snippet}

<!-- Rule 4 — the previous or next card of the group, at 60% and dimmed; a press shows it. -->
{#snippet sideCard(card: PreviewGroupCard, cardWidth: number, step: -1 | 1)}
    <button
        type="button"
        class="card-preview__side"
        style={step < 0
            ? `right: calc(100% + ${SIDE_CARD_GAP}px);`
            : `left: calc(100% + ${(paged?.besideWidth ?? 0) + SIDE_CARD_GAP}px);`}
        aria-label="{step < 0 ? 'Previous' : 'Next'} card: {card.label}"
        onclick={(event) => pageTo(event, step)}
        onkeydown={(event) => event.stopPropagation()}
    >
        <CardImage cardId={card.cardId} label={card.label} width={cardWidth} />
    </button>
{/snippet}

<!-- On a phone, a strip each side of the card with a gold chevron. -->
{#snippet strip(step: -1 | 1)}
    <button
        type="button"
        class="card-preview__strip"
        class:card-preview__strip--next={step > 0}
        aria-label={step < 0 ? 'Previous card' : 'Next card'}
        onclick={(event) => pageTo(event, step)}
        onkeydown={(event) => event.stopPropagation()}
    >
        <span class="card-preview__mark">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d={step < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}></path>
            </svg>
        </span>
    </button>
{/snippet}

{#if preview}
    <!-- Rule 4 — over a backdrop that takes the next press, so the press that closes it does nothing else. -->
    <div
        class="card-preview"
        role="button"
        tabindex="0"
        aria-label="Close the enlarged card"
        class:card-preview--paged={sides !== undefined}
        onpointerdown={(event) => {
            event.preventDefault()
            event.stopPropagation()
            swipeStart(event)
        }}
        onpointerup={swipeEnd}
        onpointercancel={() => (swipeFrom = undefined)}
        onclick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            if (endedSwipe()) return
            cardPreview.dismiss()
        }}
        onkeydown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') cardPreview.dismiss()
        }}
    >
        <div class="card-preview__area" {@attach measureArea}>
            {#if width > 0}
                <div
                    class="card-preview__stack"
                    {@attach measureStack}
                    style="transform:{stackTransform};"
                >
                    {#snippet otherSide(phone: boolean)}
                        {#if edifice?.other.src && otherSize}
                            <figure
                                class="card-preview__other"
                                class:card-preview__other--beside={!phone}
                                style:left={!phone && paged
                                    ? `calc(100% + ${paged.otherGap}px)`
                                    : undefined}
                                data-other-side
                            >
                                <figcaption>Other side</figcaption>
                                <img
                                    src={edifice.other.src}
                                    alt={edifice.other.name}
                                    style="width:{otherSize.width}px; height:{otherSize.height}px;"
                                />
                            </figure>
                        {/if}
                    {/snippet}
                    <div class="card-preview__card">
                        <div class="card-preview__frame">
                            {#if preview.imageSrc}
                                <img
                                    src={preview.imageSrc}
                                    alt={preview.label ?? ''}
                                    style="width:{width}px; height:auto; border-radius:8px;"
                                />
                            {:else}
                                <CardImage
                                    cardId={preview.cardId}
                                    back={preview.back}
                                    label={preview.label}
                                    {width}
                                />
                            {/if}
                        </div>
                        {#if !layout.narrow}{@render otherSide(false)}{/if}
                        {#if paged && sides}
                            {#if sides.previous && paged.previous}
                                {@render sideCard(sides.previous, paged.previous, -1)}
                            {/if}
                            {#if sides.next && paged.next}
                                {@render sideCard(sides.next, paged.next, 1)}
                            {/if}
                        {/if}
                    </div>
                    {#if preview.badge}
                        <div class="card-preview__pieces" style="width:{width}px;">
                            <span class="piece">
                                <TokenBadge
                                    kind={preview.badge.kind}
                                    count={preview.badge.count}
                                    size={40}
                                />
                                on it
                            </span>
                        </div>
                    {/if}
                    {#if pieces}
                        <div class="card-preview__pieces" style="width:{width}px;">
                            {#if pieces.warbands.length > 0}
                                {#each pieces.warbands as [owner, n] (owner)}
                                    <span class="piece">
                                        <img
                                            class="figure"
                                            src={warbandImage(gameSession.warbandColor(owner))}
                                            alt="{gameSession.warbandOwnerName(owner)} warband"
                                        />
                                        {plural(n, 'warband')}
                                    </span>
                                {/each}
                            {:else if pieces.bandits}
                                <span class="piece">
                                    <!-- The board's figure, in the colour the board draws. -->
                                    <img
                                        class="figure"
                                        src={siteBanditsImage(pieces.rule, (id) =>
                                            gameSession.colors.getPlayerColor(id)
                                        )}
                                        alt=""
                                    />
                                    {#if pieces.rule.banditsHolderId === undefined}
                                        {banditsDoing(pieces.banditCount, 'rule')} here
                                    {:else}
                                        <!-- R-7.6.5 — "your warbands": the holder alone, while every Imperial player may rule. -->
                                        {banditsDoing(pieces.banditCount, 'serve')}
                                        <PlayerName playerId={pieces.rule.banditsHolderId} /> here
                                    {/if}
                                </span>
                            {:else}
                                <span class="piece muted">no warbands</span>
                            {/if}
                            {#each pieces.pawns as pawn (pawn.playerId)}
                                <span class="piece">
                                    <img
                                        class="figure figure--pawn"
                                        src={pawnImage(pawn.color)}
                                        alt="{pawn.name}'s pawn"
                                    />
                                    <PlayerName playerId={pawn.playerId} />
                                </span>
                            {/each}
                            <TokenPair
                                favor={pieces.tokens.favor}
                                secrets={pieces.tokens.secrets}
                                size={40}
                            />
                            {#if pieces.denizens.length > 0}
                                <span class="piece muted">{pieces.denizens.join(' · ')}</span>
                            {/if}
                            {#if pieces.relics > 0}
                                <span class="piece muted">{plural(pieces.relics, 'relic')}</span>
                            {/if}
                            {#if pieces.rule.rulerIds.length > 0}
                                {@render ruledBy(pieces.rule.rulerIds)}
                            {/if}
                        </div>
                    {/if}
                    {#if cardFacts}
                        <div class="card-preview__pieces" style="width:{width}px;">
                            {#if cardFacts.hasWarbands}
                                <span class="piece">
                                    <CardWarbands cardId={cardFacts.cardId} size={26} /> on this card
                                </span>
                            {/if}
                            {#if cardFacts.rulerIds.length > 0}
                                {@render ruledBy(cardFacts.rulerIds)}
                            {/if}
                        </div>
                    {/if}
                    {#if edifice?.ruined}
                        <div class="card-preview__pieces" style="width:{width}px;">
                            <span class="piece">No suit; can’t be used to Muster or Trade.</span>
                        </div>
                    {/if}
                    {#if layout.narrow}{@render otherSide(true)}{/if}
                    {#if sentence}
                        <div class="card-preview__pieces" style="width:{width}px;">
                            <SiteSentence {sentence} />
                        </div>
                    {/if}
                    {#if preview.slotId && onZoomSite}
                        {@const slotId = preview.slotId}
                        <button
                            type="button"
                            class="rounded-md bg-oath-primary px-3.5 py-1.5 text-[15px] font-bold
                                   border-[1.5px] border-oath-primary-border text-oath-primary-text hover:bg-oath-primary-hover"
                            onclick={(event) => {
                                event.stopPropagation()
                                onZoomSite(slotId)
                                cardPreview.dismiss()
                            }}
                        >
                            Zoom the board here
                        </button>
                    {/if}
                </div>
            {/if}
            {#if layout.narrow && sides}
                {#if sides.previous}{@render strip(-1)}{/if}
                {#if sides.next}{@render strip(1)}{/if}
            {/if}
        </div>
    </div>
{:else if cardPreview.goalCards}
    <!-- Rule 4 — the four goal cards over the same shade, each in the enlarged card's frame; the
         next press anywhere, or Escape, closes them and does nothing else. -->
    <div
        class="card-preview card-preview--goals"
        role="dialog"
        aria-modal="true"
        aria-label="Goal cards"
        tabindex="-1"
        {@attach holdsFocus}
        onpointerdown={(event) => {
            event.preventDefault()
            event.stopPropagation()
        }}
        onclick={closeGoalCards}
        onkeydown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') closeGoalCards(event)
            // Nothing inside takes the focus, so Tab and Shift+Tab leave it here: the sheet
            // beneath cannot be reached until the goal cards close.
            else if (event.key === 'Tab') event.preventDefault()
        }}
    >
        <div class="card-preview__area" {@attach measureArea}>
            {#if goalGrid.width > 0}
                <ul
                    class="goal-cards"
                    style="grid-template-columns:repeat({goalGrid.columns}, {goalGrid.width}px); gap:{GOAL_CARD_GAP}px;"
                >
                    {#each goalCardList as card (card.oathType)}
                        <li class="goal-cards__card" class:goal-cards__card--sworn={card.thisGame}>
                            <div class="card-preview__frame">
                                <img
                                    src={card.imageSrc}
                                    alt={card.alt}
                                    style="width:{goalGrid.width}px; height:{Math.round(
                                        goalGrid.width / GOAL_CARD_ASPECT
                                    )}px; border-radius:8px;"
                                />
                            </div>
                            <span class="goal-cards__tag">{card.tag}</span>
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
    </div>
{/if}

<style>
    .card-preview {
        position: fixed;
        inset: 0;
        z-index: 60;
        padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px)
            env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
        background: rgba(0, 0, 0, 0.35);
        cursor: pointer;
    }

    .card-preview--paged {
        touch-action: pan-y pinch-zoom;
    }

    .card-preview__area {
        position: relative;
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .figure {
        height: 26px;
        width: auto;
        vertical-align: middle;
        margin-right: 6px;
    }
    .figure--pawn {
        height: 32px;
    }

    .card-preview__stack {
        flex-shrink: 0;
        transform-origin: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
    }

    .card-preview__pieces {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 12px;
        padding: 8px 12px;
        border-radius: 10px;
        background: var(--oath-surface-raised);
        border: 1px solid var(--oath-frame);
        color: var(--oath-text);
        font-size: 15px;
        font-weight: 600;
        line-height: 1.2;
    }

    .piece {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .piece.muted {
        color: var(--oath-text-muted);
        font-weight: 400;
    }

    .ruled-by {
        flex-wrap: wrap;
    }

    .ruler {
        white-space: nowrap;
    }

    .card-preview__card {
        position: relative;
    }

    /* Beside the card on a desktop, its foot on the card's foot, out of the stack's flow so the
       boxes stay under the card. */
    .card-preview__other {
        margin: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        line-height: 1.2;
    }
    .card-preview__other--beside {
        position: absolute;
        width: max-content;
        left: calc(100% + 16px);
        bottom: 0;
    }
    .card-preview__other figcaption {
        color: var(--oath-text-muted);
        font-size: 13px;
    }
    .card-preview__other img {
        max-width: none;
        border-radius: 5px;
        box-shadow: 0 0 0 1px var(--oath-frame);
    }

    /* Rule 4 — a side card stands 16 px off the card, centred on it, dimmed. */
    .card-preview__side {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        display: block;
        padding: 0;
        border: 0;
        background: none;
        border-radius: 8px;
        overflow: hidden;
        line-height: 0;
        cursor: pointer;
        box-shadow:
            0 0 0 1px var(--oath-control-hover),
            0 12px 30px rgba(0, 0, 0, 0.55);
    }
    .card-preview__side :global(img) {
        display: block;
        max-width: none;
        border-radius: 0;
        box-shadow: none;
        filter: brightness(0.55);
    }

    /* On a phone, the full height of the screen beside the card, its chevron in the middle. */
    .card-preview__strip {
        position: absolute;
        top: 0;
        left: 0;
        width: 48px;
        height: 100%;
        z-index: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 0;
        background: transparent;
        cursor: pointer;
    }
    .card-preview__strip--next {
        left: auto;
        right: 0;
    }
    .card-preview__mark {
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background: rgba(28, 25, 23, 0.88);
        border: 1.5px solid var(--oath-accent);
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
    }
    .card-preview__mark path {
        fill: none;
        stroke: var(--oath-accent);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .card-preview__frame {
        border-radius: 12px;
        box-shadow:
            0 0 0 var(--frame-width, 2px) var(--frame-colour, var(--oath-frame)),
            0 24px 60px rgba(0, 0, 0, 0.65);
        overflow: hidden;
        line-height: 0;
    }

    /* The goal cards hold the focus for Escape and a screen reader; the whole screen wears no ring. */
    .card-preview--goals:focus {
        outline: none;
    }

    .goal-cards {
        display: grid;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    /* A card over its tag: 6 px and 26 px, the room `GOAL_CARD_TAG_ROOM` leaves. */
    .goal-cards__card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
    }

    /* This game's Oath is ringed in gold in place of the plain frame. */
    .goal-cards__card--sworn .card-preview__frame {
        --frame-width: 3px;
        --frame-colour: var(--oath-accent);
    }

    .goal-cards__tag {
        display: inline-flex;
        align-items: center;
        box-sizing: border-box;
        height: 26px;
        padding: 0 10px;
        border-radius: 8px;
        border: 1px solid var(--oath-control-hover);
        background: var(--oath-surface-raised);
        color: var(--oath-text);
        font-size: 15px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
    }
    .goal-cards__card--sworn .goal-cards__tag {
        border-color: var(--oath-accent);
        color: var(--oath-accent);
    }
</style>
