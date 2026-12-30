<script lang="ts">
    import { MediaQuery } from 'svelte/reactivity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardBack from './CardBack.svelte'
    import Card from './Card.svelte'
    import Hand from './Hand.svelte'
    import MyDiscards from './MyDiscards.svelte'
    import HandSummary from './HandSummary.svelte'
    import Seat from './Seat.svelte'
    import TableCentre from './TableCentre.svelte'
    import TrickArea from './TrickArea.svelte'
    import TurnedCards from './TurnedCards.svelte'

    let { room }: { room?: { width: number; height: number } } = $props()

    const gameSession = getGameSession()
    const seats = $derived(gameSession.seatsFromMe)
    // Phones get a narrower table, nearly the shape of the room under the action area, with the
    // hand in one row of larger, overlapping cards.
    const narrow = new MediaQuery('max-width: 640px')
    const PortraitWidth = 740
    const portraitHeight = $derived(
        room && room.width > 0 && room.height > 0
            ? Math.round(Math.min(Math.max((PortraitWidth * room.height) / room.width, 830), 1400))
            : 960
    )
    // The trick grows into the room between the table's centre and my hand, up to 1.5 times,
    // keeping 300px below it for my hand.
    const trickScale = $derived(Math.min(Math.max((portraitHeight - 536) / 280, 1), 1.5))
    // The side seats start below the zoom controls, which keep their size on screen as the table
    // shrinks.
    const ZoomControlsHeight = 40
    const seatTop = $derived(
        room && room.width > 0 && room.height > 0
            ? Math.max(
                  Math.round(
                      ZoomControlsHeight /
                          Math.min(room.width / PortraitWidth, room.height / portraitHeight)
                  ),
                  76
              )
            : 76
    )

    // A wheel over the summary scrolls it while it has further to scroll that way; otherwise, and
    // for a pinch (ctrl-wheel), the wheel zooms the table as it does anywhere else (playtest: a
    // summary that fits caught the wheel and nothing happened).
    function keepWheel(event: WheelEvent & { currentTarget: HTMLElement }) {
        if (event.ctrlKey || !(event.target instanceof Element)) {
            return
        }
        const zone = event.currentTarget
        for (
            let node: Element | null = event.target;
            node && node !== zone;
            node = node.parentElement
        ) {
            if (canScroll(node, event.deltaY)) {
                event.stopPropagation()
                return
            }
        }
    }

    function canScroll(element: Element, deltaY: number): boolean {
        const overflow = getComputedStyle(element).overflowY
        if (overflow !== 'auto' && overflow !== 'scroll') {
            return false
        }
        return deltaY < 0
            ? element.scrollTop > 0
            : element.scrollTop + element.clientHeight < element.scrollHeight - 1
    }
</script>

<div
    class="table"
    class:portrait={narrow.current}
    style:--table-h={narrow.current ? `${portraitHeight}px` : undefined}
    style:--trick-scale={narrow.current ? trickScale : undefined}
    style:--seat-top={narrow.current ? `${seatTop}px` : undefined}
    data-drop-zone
    {@attach gameSession.cardPlaces.board()}
>
    <div class="seat left">
        <Seat playerId={seats[1]} />
    </div>
    <div class="seat right">
        <Seat playerId={seats[2]} />
    </div>
    <div class="strip"><TableCentre stacked={narrow.current} /></div>
    {#if gameSession.shownTurned.length > 0}
        <div class="center"><TurnedCards /></div>
    {:else}
        <div class="center"><TrickArea captionInside={narrow.current} /></div>
    {/if}
    <!-- Always mounted, so its wheel listener is added once (docs/phone-rendering.md). -->
    <div class="hand-summary" onwheel={keepWheel}>
        {#if gameSession.openSummary}
            <HandSummary
                result={gameSession.openSummary}
                onclose={() => gameSession.closeSummary()}
            />
        {/if}
    </div>
    {#if gameSession.flyingCards.length > 0}
        <div class="flights" aria-hidden="true">
            {#each gameSession.flyingCards as card (card.key)}
                <div
                    class="flying"
                    style:left="{card.left}px"
                    style:top="{card.top}px"
                    style:--card-w="{card.width}px"
                    {@attach gameSession.cardFlights.attach(card.key)}
                >
                    {#if card.cardId}
                        <Card cardId={card.cardId} />
                    {:else}
                        {#each { length: card.count ?? 1 }, index (index)}
                            <div class="packet-back" style:--i={index}><CardBack /></div>
                        {/each}
                    {/if}
                </div>
            {/each}
        </div>
    {/if}
    <div class="me">
        <div class="my-discards" {@attach gameSession.cardPlaces.myDiscards()}><MyDiscards /></div>
        <div data-drop-edge><Seat playerId={seats[0]} showBacks={false} /></div>
        <Hand
            cardWidth={narrow.current ? 132 : 112}
            width={narrow.current ? 724 : 1000}
            rowLimit={narrow.current ? 16 : undefined}
        />
    </div>
</div>

<style>
    .table {
        position: relative;
        width: 1200px;
        height: 880px;
        border-radius: 28px;
        /* The edges darken in the gradient itself: a blurred inset shadow this size is slow to
           repaint on phones. */
        background: radial-gradient(
            ellipse at center,
            #2b5878 0%,
            #1f4563 58%,
            #163349 86%,
            #0e2333 100%
        );
    }

    .table.portrait {
        width: 740px;
        height: var(--table-h);
    }

    .seat {
        position: absolute;
        top: 28px;
    }

    .left {
        left: 40px;
    }

    .right {
        right: 40px;
    }

    /* Below the zoom controls, which sit in the top right corner on phones, and narrow enough to
       leave the table's centre between them. */
    .portrait .seat {
        --plate-room: 220px;
        --backs-room: 120px;
        --open-step: 15px;
        top: var(--seat-top);
    }

    .portrait .left {
        left: 12px;
    }

    .portrait .right {
        right: 12px;
    }

    .strip {
        position: absolute;
        top: 24px;
        left: 50%;
        width: 500px;
        transform: translateX(-50%);
    }

    .portrait .strip {
        top: 20px;
        width: 260px;
    }

    /* Above the hand, so a card played from it flies over the rest. Below the strip,
       trick count included (playtest: at 190px the top card of a trick covered it). */
    .center {
        position: absolute;
        z-index: 2;
        top: 236px;
        left: 50%;
        transform: translateX(-50%);
        /* It lies over the upper row of a two-row hand on phones: only its cards take the pointer. */
        pointer-events: none;
    }

    .center :global(.card) {
        pointer-events: auto;
    }

    /* Scaled within the transform, after the centring: the separate `scale` property would apply
       after `transform` and scale the centring with it, pulling the trick to the left. */
    .portrait .center {
        transform: translateX(-50%) scale(var(--trick-scale));
        transform-origin: top center;
    }

    /* In the middle of the table above my seat and hand, between the other two seats' cards. Only
       the summary itself takes the pointer. */
    .hand-summary {
        position: absolute;
        inset: 16px 0 267px;
        z-index: 5;
        display: flex;
        flex-direction: column;
        align-items: center;
        pointer-events: none;
    }

    /* Room for the table's centre strip, which only a summary too long for the rest covers. */
    .hand-summary::before {
        content: '';
        flex: 0 1000 96px;
    }

    .portrait .hand-summary::before {
        display: none;
    }

    /* On phones it covers the seats, as wide as the table and in larger type to stay readable. */
    .portrait .hand-summary {
        inset: 8px 0 236px;
        --summary-width: 716px;
        --summary-type: 1.45rem;
        --summary-card: 60px;
        --summary-card-gap: -23px;
        --summary-table-gap: 0.5em;
    }

    /* Over the seats and hand, under the hand summary. */
    .flights {
        position: absolute;
        inset: 0;
        z-index: 4;
        pointer-events: none;
    }

    .flying {
        position: absolute;
        display: flex;
        justify-content: center;
        width: var(--card-w);
    }

    /* A packet: backs fanned a little from the first. */
    .packet-back + .packet-back {
        position: absolute;
        top: calc(var(--i) * -2px);
        left: calc(var(--i) * 3px);
    }

    /* Just above my hand, at its right. */
    .my-discards {
        position: absolute;
        right: 48px;
        bottom: calc(100% + 8px);
    }

    .portrait .my-discards {
        --discard-w: 64px;
        right: 16px;
    }

    .me {
        position: absolute;
        bottom: 14px;
        left: 0;
        right: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
    }
</style>
