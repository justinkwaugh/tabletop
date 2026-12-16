<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { dragToPlay } from '$lib/utils/dragToPlay.js'
    import { cardWidthShare } from '$lib/utils/cardStyle.js'
    import { exposureShifts, handMargins } from '$lib/utils/handSpacing.js'
    import Card from './Card.svelte'

    // One row of cards `cardWidth` wide within `width`; they overlap, each keeping its left edge and
    // index in view, by at least `restingShare` of a card, so a full hand gathers in the middle and
    // only spreads to the row's ends once it must. The card reached with the keyboard, under the
    // mouse with "Lift card under pointer", or else the card picked to play, opens up past its
    // numeral.
    let {
        cardWidth = 112,
        width = 1000,
        restingShare = 1
    }: { cardWidth?: number; width?: number; restingShare?: number } = $props()

    const gameSession = getGameSession()
    const deal = $derived(gameSession.gameState.dealNumber())

    // Laying away chooses cards; in play the first click picks a card and the second plays it.
    function choose(cardId: string) {
        if (gameSession.isLayingAway) {
            gameSession.toggleLayAway(cardId)
        } else {
            void gameSession.pickOrPlay(cardId)
        }
    }

    function isRaised(cardId: string): boolean {
        return gameSession.chosenToLayAway.includes(cardId) || gameSession.pickedCard === cardId
    }

    function isSelectable(cardId: string): boolean {
        return gameSession.isLayingAway
            ? gameSession.chosenToLayAway.includes(cardId) ||
                  gameSession.layAwayChoices.includes(cardId)
            : gameSession.playableCards.includes(cardId)
    }

    const choosing = $derived(gameSession.isLayingAway || gameSession.playableCards.length > 0)

    let focused: string | undefined = $state()
    let hovered: string | undefined = $state()
    const lifted = $derived(gameSession.liftsOnHover ? hovered : undefined)
    const exposed = $derived(focused ?? lifted ?? gameSession.pickedCard)
    const shownWidth = $derived(cardWidth * cardWidthShare(gameSession.cardStyle))
    const room = $derived(
        Math.min(width, shownWidth * (1 + (gameSession.myHand.length - 1) * restingShare))
    )
    // The row is laid out closed, so a new state places its cards at once; opening a card only
    // shifts the cards, which slide while the player looks (`gameSession.handMayShift`).
    const margins = $derived(handMargins(gameSession.myHand.length, shownWidth, room))
    const shifts = $derived(
        exposureShifts(
            gameSession.myHand.length,
            shownWidth,
            room,
            exposed === undefined ? undefined : gameSession.myHand.indexOf(exposed)
        )
    )

    function cardAt(target: EventTarget | null): string | undefined {
        const slot = target instanceof Element ? target.closest<HTMLElement>('[data-card]') : null
        return slot?.dataset.card
    }

    function onFocusIn(event: FocusEvent) {
        gameSession.handMayShift = true
        focused =
            event.target instanceof Element && event.target.matches(':focus-visible')
                ? cardAt(event.target)
                : undefined
    }

    // Only a mouse hovers; a touch would open a card on its way to playing it. Leaving the row
    // ends the hover, not a gap between cards, so a card does not drop and rise again.
    function onPointerOver(event: PointerEvent) {
        const cardId = cardAt(event.target)
        if (event.pointerType !== 'mouse' || cardId === undefined) {
            return
        }
        gameSession.handMayShift = true
        hovered = cardId
    }
</script>

<div class="hand" style:--card-w="{cardWidth}px" {@attach gameSession.cardPlaces.myHand()}>
    <div
        class="row"
        role="group"
        aria-label="Your hand"
        onfocusin={onFocusIn}
        onfocusout={() => (focused = undefined)}
        onpointerover={onPointerOver}
        onpointerleave={() => (hovered = undefined)}
    >
        <!-- Keyed by deal too: a card dealt again is a new slot, never one an animation hid when
             it was played as the last hand's final card (playtest: a gap in the hand). -->
        {#each gameSession.myHand as cardId, index (`${deal}:${cardId}`)}
            {@const selectable = isSelectable(cardId)}
            {@const playable = gameSession.playableCards.includes(cardId)}
            {@const warned = gameSession.timingWarnings.some((entry) => entry.cardId === cardId)}
            <div
                class="slot"
                class:draggable={playable}
                class:shifting={gameSession.handMayShift}
                class:warned
                data-card={cardId}
                style:margin-left="{margins[index]}px"
                style:translate="{shifts[index] ?? 0}px 0"
                {@attach dragToPlay({
                    enabled: playable,
                    onDrop: () => gameSession.playCard(cardId)
                })}
                {@attach gameSession.cardPlaces.heldCard(cardId)}
            >
                <!-- The slot keeps its place under the pointer; only this rises. -->
                <div class="lift" class:lifted={lifted === cardId}>
                    <Card
                        {cardId}
                        style={gameSession.cardStyle}
                        {selectable}
                        chosen={isRaised(cardId)}
                        dimmed={choosing && !selectable}
                        onclick={() => choose(cardId)}
                    />
                    {#if warned}<span class="warning" aria-hidden="true">!</span>{/if}
                </div>
            </div>
        {/each}
    </div>
</div>

<style>
    /* A card whose play decides a bonus: a red ring over the gold, and a red mark in its corner. */
    .warned :global(.face) {
        outline: 3px solid #e0533f;
    }

    .warning {
        position: absolute;
        top: -9px;
        left: 4px;
        display: grid;
        place-items: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #e0533f;
        color: #fff;
        font-size: 12px;
        font-weight: 800;
        pointer-events: none;
    }

    .hand {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding-top: 26px;
    }

    .row {
        display: flex;
        justify-content: center;
    }

    .slot {
        position: relative;
        transition: transform 160ms ease;
    }

    .slot.shifting {
        transition:
            transform 160ms ease,
            translate 120ms ease;
    }

    .lift {
        position: relative;
        transition: transform 160ms ease;
    }

    /* Rises a little under the mouse, less than a card chosen to play. */
    .lifted {
        transform: translateY(-6%);
    }

    .lifted :global(.selectable:hover) {
        transform: none;
    }

    .draggable {
        touch-action: none;
    }
</style>
