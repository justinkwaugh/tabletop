<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { innerHeight, innerWidth } from 'svelte/reactivity/window'
    import { cardRules, type CoinPlace } from '../board/cardRules.js'
    import { coinSlots, coinSpots } from '../board/coins.js'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import CardDrawing from './CardDrawing.svelte'
    import type { CloseLookAt } from './closeLook.svelte.js'
    import { closeLookPlace } from './closeLookPlace.js'

    // A card of a panel drawn large, to read. It lets a mouse through; a tap puts it away.
    let {
        at,
        place = 'hand',
        onclose
    }: { at: CloseLookAt; place?: CoinPlace; onclose: () => void } = $props()

    const session = getTableSession()
    const long = cardRules.tallLong
    const screen = $derived({ width: innerWidth.current ?? 0, height: innerHeight.current ?? 0 })
    const spot = $derived(closeLookPlace(at.card, at.panel, screen, long / 140))
    const coins = $derived(
        coinSpots({ width: 140, height: long }, coinSlots(at.cardId, place).length)
    )

    // Over the view of the pile, which is in the page's top layer.
    const onTop: Attachment<HTMLElement> = (node) => node.showPopover()
</script>

<div
    class="close-look"
    class:touched={at.touched}
    popover="manual"
    role="presentation"
    aria-hidden="true"
    style:left="{spot.x}px"
    style:top="{spot.y}px"
    style:width="{spot.width}px"
    style:height="{spot.height}px"
    onclick={(event) => {
        event.stopPropagation()
        onclose()
    }}
    {@attach onTop}
>
    <svg viewBox="-70 {-long / 2} 140 {long}">
        <CardDrawing
            cardId={at.cardId}
            width={140}
            height={long}
            plain={session.plainFaces}
            pipNames={session.pipNames}
            indices={session.cornerNumbers}
            {coins}
            {place}
        />
    </svg>
</div>

<style>
    .close-look {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 0;
        border: none;
        overflow: visible;
        background: none;
        pointer-events: none;
        user-select: none;
        -webkit-user-select: none;
    }
    .close-look.touched {
        pointer-events: auto;
    }
    svg {
        display: block;
        width: 100%;
        height: 100%;
        overflow: visible;
        border-radius: 6% / 3.6%;
        box-shadow:
            0 0 0 1px rgb(0 0 0 / 0.4),
            0 10px 30px rgb(0 0 0 / 0.65);
    }
</style>
