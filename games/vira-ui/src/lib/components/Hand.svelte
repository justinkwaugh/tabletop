<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { dragToPlay } from '$lib/utils/dragToPlay.js'
    import { exposureShifts, handMargins } from '$lib/utils/handSpacing.js'
    import { handRows } from '$lib/utils/handOrder.js'
    import { holdTouches } from '$lib/utils/holdTouches.js'
    import Card from './Card.svelte'

    // A row of cards `cardWidth` wide across `width`; they overlap once they no longer fit side by
    // side, each keeping its left edge and index in view. A hand of more than `rowLimit` cards takes
    // two rows. The card reached with the keyboard, under the mouse with "Lift card under pointer",
    // or else the card picked to play, opens up past its index.
    let {
        cardWidth = 112,
        width = 1000,
        rowLimit
    }: { cardWidth?: number; width?: number; rowLimit?: number } = $props()

    const gameSession = getGameSession()
    const deal = $derived(gameSession.gameState.dealNumber())

    const choice = $derived(gameSession.cardChoice)
    const keeping = $derived(choice?.kind === 'keep')
    const choosing = $derived(choice !== undefined || gameSession.playableCards.length > 0)

    // In a discard or exchange any card may be chosen, until as many are chosen as may be.
    function isSelectable(cardId: string): boolean {
        if (choice === undefined) {
            return gameSession.playableCards.includes(cardId)
        }
        return (
            gameSession.chosenCards.includes(cardId) || gameSession.chosenCards.length < choice.max
        )
    }

    let focused: string | undefined = $state()
    let hovered: string | undefined = $state()
    const lifted = $derived(gameSession.liftsOnHover ? hovered : undefined)
    const exposed = $derived(focused ?? lifted ?? gameSession.pickedCard)
    // The row is laid out closed, so a new state places its cards at once; opening a card only
    // shifts the cards, which slide while the player looks (`gameSession.handMayShift`).
    const rows = $derived(
        handRows(gameSession.myHand, rowLimit).map((cards) => ({
            cards,
            margins: handMargins(cards.length, cardWidth, width),
            shifts: exposureShifts(
                cards.length,
                cardWidth,
                width,
                exposed === undefined ? undefined : cards.indexOf(exposed)
            )
        }))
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
        class="rows"
        role="group"
        aria-label="Your hand"
        onfocusin={onFocusIn}
        onfocusout={() => (focused = undefined)}
        onpointerover={onPointerOver}
        onpointerleave={() => (hovered = undefined)}
        {@attach holdTouches(() => gameSession.playableCards.length > 0)}
    >
        {#each rows as { cards, margins, shifts }, row (row)}
            <div class="row">
                <!-- Keyed by deal too: the last card of a hand, hidden as it was played, may be dealt again. -->
                {#each cards as cardId, index (`${deal}:${cardId}`)}
                    {@const playable = gameSession.playableCards.includes(cardId)}
                    {@const selectable = isSelectable(cardId)}
                    <div
                        class="slot"
                        class:draggable={playable}
                        class:shifting={gameSession.handMayShift}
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
                                {selectable}
                                chosen={gameSession.pickedCard === cardId}
                                marked={!keeping && gameSession.chosenCards.includes(cardId)}
                                kept={keeping && gameSession.chosenCards.includes(cardId)}
                                dimmed={choosing && !selectable}
                                onclick={() => gameSession.clickCard(cardId)}
                            />
                        </div>
                    </div>
                {/each}
            </div>
        {/each}
    </div>
</div>

<style>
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

    /* The upper of two rows keeps its indices in view, even over a card raised in the lower one. */
    .row + .row {
        margin-top: calc(var(--card-w) * -0.76);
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

    .draggable {
        touch-action: none;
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
</style>
