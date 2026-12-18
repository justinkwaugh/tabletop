<script lang="ts">
    import { MachineState } from '@tabletop/coiffeur-jass'
    import { MediaQuery } from 'svelte/reactivity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardBack from './CardBack.svelte'
    import Card from './Card.svelte'
    import Hand from './Hand.svelte'
    import HandSummary from './HandSummary.svelte'
    import Seat from './Seat.svelte'
    import TrickArea from './TrickArea.svelte'

    let { room }: { room?: { width: number; height: number } } = $props()

    const gameSession = getGameSession()
    const seats = $derived(gameSession.seatsFromMe)
    // Phones get a narrower table, nearly the shape of the room under the action area, with the
    // hand in one row of larger, overlapping cards.
    const narrow = new MediaQuery('max-width: 640px')
    const PortraitWidth = 740
    const portraitHeight = $derived(
        room && room.width > 0 && room.height > 0
            ? Math.round(Math.min(Math.max((PortraitWidth * room.height) / room.width, 780), 1300))
            : 800
    )
    // The trick grows into the room between the side seats and my hand, up to 1.6 times.
    const trickScale = $derived(Math.min(Math.max((portraitHeight - 520) / 280, 1), 1.6))

    // Closing the summary hides it until the next hand ends.
    let closedAfterHand: number | undefined = $state()
    const handsPlayed = $derived(gameSession.handsFinished)

    // A wheel over the summary scrolls its score sheet instead of zooming the table behind it; a
    // pinch (ctrl-wheel) still zooms.
    function keepWheel(event: WheelEvent) {
        if (!event.ctrlKey) {
            event.stopPropagation()
        }
    }
</script>

<div
    class="table"
    class:portrait={narrow.current}
    style:--table-h={narrow.current ? `${portraitHeight}px` : undefined}
    style:--trick-scale={narrow.current ? trickScale : undefined}
    data-drop-zone
    {@attach gameSession.cardPlaces.board()}
>
    <div class="seat left">
        <Seat playerId={seats[1]} />
    </div>
    <div class="seat right">
        <Seat playerId={seats[2]} />
    </div>
    <div class="center"><TrickArea captionInside={narrow.current} /></div>
    <!-- Always mounted, so its wheel listener is added once (docs/phone-rendering.md). -->
    <div class="hand-summary" onwheel={keepWheel}>
        {#if gameSession.showsHandSummary && gameSession.lastHandResult && closedAfterHand !== handsPlayed}
            <HandSummary
                result={gameSession.lastHandResult}
                hand={handsPlayed}
                sheet={gameSession.scoreSheet}
                final={gameSession.machineState === MachineState.EndOfGame}
                settled={gameSession.slateSettlement}
                onclose={() => (closedAfterHand = handsPlayed)}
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
        <div data-drop-edge><Seat playerId={seats[0]} showBacks={false} /></div>
        <Hand cardWidth={narrow.current ? 132 : 112} width={narrow.current ? 724 : 1000} />
    </div>
</div>

<style>
    /* The trick centres on the room above my seat, which starts at about 560px. */
    .table {
        --middle: 290px;
        position: relative;
        width: 1200px;
        height: 860px;
        border-radius: 28px;
        /* The edges darken in the gradient itself: a blurred inset shadow this size is slow to
           repaint on phones. */
        background: radial-gradient(
            ellipse at center,
            #2f6b45 0%,
            #1f4d31 62%,
            #173b26 88%,
            #10291b 100%
        );
    }

    .table.portrait {
        width: 740px;
        height: var(--table-h);
    }

    .seat {
        position: absolute;
        top: 40px;
    }

    .left {
        left: 48px;
    }

    .right {
        right: 48px;
    }

    /* Below the zoom controls, which sit in the top right corner on phones. */
    .portrait .seat {
        top: 76px;
    }

    .portrait .left {
        left: 16px;
    }

    .portrait .right {
        right: 16px;
    }

    /* Above the hand, so a card played from it flies over the rest. */
    .center {
        position: absolute;
        z-index: 2;
        top: calc(var(--middle) - 140px);
        left: 50%;
        transform: translateX(-50%);
    }

    /* Scaled within the transform, after the centring: the separate `scale` property would apply
       after `transform` and scale the centring with it, pulling the trick to the left. */
    .portrait .center {
        top: 190px;
        transform: translateX(-50%) scale(var(--trick-scale));
        transform-origin: top center;
    }

    .hand-summary {
        position: absolute;
        top: 16px;
        --summary-height: 540px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 5;
    }

    /* On phones the summary covers the seats instead of the hand, a little larger to stay readable,
       and below the zoom controls in the top right corner, which would cover its ×. */
    .portrait .hand-summary {
        top: 96px;
        --summary-width: 700px;
        --summary-scale: 1.15;
        --summary-height: calc(var(--table-h) - 422px);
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
