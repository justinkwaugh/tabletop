<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { dragToPlay } from './dragToPlay.js'
    import { exposureShifts, handMargins, handRoom } from './handSpacing.js'

    let {
        cardIds,
        dealKey,
        card,
        label = 'Your hand',
        cardWidth,
        shownShare = 1,
        width,
        restingShare = 1,
        openCard,
        liftOnHover = false,
        slides = $bindable(false),
        draggable = [],
        ondrop,
        handPlace,
        cardPlace
    }: {
        cardIds: readonly string[]
        dealKey: string | number
        card: Snippet<[cardId: string]>
        label?: string
        cardWidth: number
        shownShare?: number
        width: number
        restingShare?: number
        openCard?: string
        liftOnHover?: boolean
        slides?: boolean
        draggable?: readonly string[]
        ondrop?: (cardId: string) => Promise<void>
        handPlace?: Attachment<HTMLElement>
        cardPlace?: (cardId: string) => Attachment<HTMLElement>
    } = $props()

    let focused: string | undefined = $state()
    let hovered: string | undefined = $state()
    const lifted = $derived(liftOnHover ? hovered : undefined)
    const exposed = $derived(focused ?? lifted ?? openCard)
    const shownWidth = $derived(cardWidth * shownShare)
    const room = $derived(handRoom(cardIds.length, shownWidth, width, restingShare))
    // The row is laid out closed, so a new state places its cards at once; opening a card only
    // shifts the cards, which slide while `slides` is on.
    const margins = $derived(handMargins(cardIds.length, shownWidth, room))
    const shifts = $derived(
        exposureShifts(
            cardIds.length,
            shownWidth,
            room,
            exposed === undefined ? undefined : cardIds.indexOf(exposed)
        )
    )

    function cardAt(target: EventTarget | null): string | undefined {
        const slot = target instanceof Element ? target.closest<HTMLElement>('[data-card]') : null
        return slot?.dataset.card
    }

    function onFocusIn(event: FocusEvent) {
        slides = true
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
        slides = true
        hovered = cardId
    }
</script>

<div class="hand" style:--card-w="{cardWidth}px" {@attach handPlace}>
    <div
        class="row"
        role="group"
        aria-label={label}
        onfocusin={onFocusIn}
        onfocusout={() => (focused = undefined)}
        onpointerover={onPointerOver}
        onpointerleave={() => (hovered = undefined)}
    >
        <!-- Keyed by deal too: a card dealt again is a new slot, never one an animation hid when
             it was played as the last deal's final card. -->
        {#each cardIds as cardId, index (`${dealKey}:${cardId}`)}
            {@const canDrag = ondrop !== undefined && draggable.includes(cardId)}
            <div
                class="slot"
                class:draggable={canDrag}
                class:shifting={slides}
                data-card={cardId}
                style:margin-left="{margins[index]}px"
                style:translate="{shifts[index] ?? 0}px 0"
                {@attach dragToPlay({
                    enabled: canDrag,
                    onDrop: async () => ondrop?.(cardId)
                })}
                {@attach cardPlace?.(cardId)}
            >
                <!-- The slot keeps its place under the pointer; only this rises. -->
                <div class="lift" class:lifted={lifted === cardId}>
                    {@render card(cardId)}
                </div>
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
