<script lang="ts">
    import { MediaQuery } from 'svelte/reactivity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { keepSummaryScroll } from '$lib/utils/summaryScroll.js'
    import Card from './Card.svelte'
    import CardBack from './CardBack.svelte'
    import Hand from './Hand.svelte'
    import HandSummary from './HandSummary.svelte'
    import Seat from './Seat.svelte'
    import Talon from './Talon.svelte'
    import TrickArea from './TrickArea.svelte'
    import { TalonPlace } from '$lib/utils/talonView.js'

    let { room }: { room?: { width: number; height: number } } = $props()

    const gameSession = getGameSession()
    const seats = $derived(gameSession.seatsFromMe)
    // Phones get a narrower table, nearly the shape of the room under the action area, with the
    // hand in one row of larger, overlapping cards.
    const narrow = new MediaQuery('max-width: 640px')
    // The phone table is this wide and as tall as the room's shape allows, within limits.
    const PortraitWidth = 740
    const portraitHeight = $derived(
        room && room.width > 0 && room.height > 0
            ? Math.round(Math.min(Math.max((PortraitWidth * room.height) / room.width, 780), 1300))
            : 800
    )
    // The trick grows into the room above my hand. Up to 1.5 times it fits between the side seats;
    // beyond that, up to 1.8, only once it starts below them.
    const trickScale = $derived.by(() => {
        const middle = (portraitHeight - 194) / 2
        const fits = Math.min((portraitHeight - 466) / 300, Math.max(1.5, (middle - 280) / 150))
        return Math.min(Math.max(fits, 1), 1.8)
    })

    // A desktop table takes the room's shape between these widths, so in a narrower window the hand
    // closes up and the seats draw in before the whole table shrinks.
    const TableHeight = 860
    const MinTableWidth = 960
    const MaxTableWidth = 1200
    // On a desktop each card of a full hand shows at most this much, so the hand stays gathered;
    // a phone's hand spreads across its row, so each card is a larger target for a finger.
    const HandRestingShare = 0.62
    const tableWidth = $derived(
        room && room.width > 0 && room.height > 0
            ? Math.round(
                  Math.min(
                      Math.max((TableHeight * (room.width - 32)) / (room.height - 28), MinTableWidth),
                      MaxTableWidth
                  )
              )
            : MaxTableWidth
    )

    // Closing the summary hides it until the next hand ends.
    let closedAfterHand: number | undefined = $state()
    const handsPlayed = $derived(gameSession.handsFinished)
</script>

<div
    class="table"
    class:portrait={narrow.current}
    style:--table-h={narrow.current ? `${portraitHeight}px` : undefined}
    style:--table-w={narrow.current ? undefined : `${tableWidth}px`}
    style:--trick-scale={narrow.current ? trickScale : undefined}
    style:--talon-scale={narrow.current ? Math.min(trickScale, 1.1) : undefined}
    data-drop-zone
    {@attach gameSession.cardPlaces.board()}
    {@attach keepSummaryScroll}
>
    <div class="talon"><Talon place={TalonPlace.Corner} /></div>
    <div class="seat top">
        <Seat playerId={seats[2]} />
    </div>
    <div class="seat left">
        <Seat playerId={seats[1]} />
    </div>
    <div class="seat right">
        <Seat playerId={seats[3]} />
    </div>
    <div class="center"><TrickArea captionInside={narrow.current} /></div>
    <div class="middle-talon"><Talon place={TalonPlace.Middle} /></div>
    {#if gameSession.showsHandSummary && gameSession.lastHandResult && closedAfterHand !== handsPlayed}
        <div class="hand-summary">
            <HandSummary
                result={gameSession.lastHandResult}
                onclose={() => (closedAfterHand = handsPlayed)}
            />
        </div>
    {/if}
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
                        <Card cardId={card.cardId} style={gameSession.cardStyle} />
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
        <Hand
            cardWidth={narrow.current ? 134 : 112}
            width={narrow.current ? 724 : tableWidth - 200}
            restingShare={narrow.current ? 1 : HandRestingShare}
        />
    </div>
</div>

<style>
    /* The trick, and the talon in the middle, centre on the room between the top seat (to 153px)
       and my seat (from 554px). */
    .table {
        --middle: 353px;
        position: relative;
        width: var(--table-w, 1200px);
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

    /* The trick, side seats and middle talon centre on the room between the top seat and my hand. */
    .table.portrait {
        --middle: calc((var(--table-h) - 194px) / 2);
        width: 740px;
        height: var(--table-h);
    }

    .talon {
        position: absolute;
        top: 16px;
        left: 20px;
    }

    .seat {
        position: absolute;
    }

    .top {
        top: 18px;
        left: 50%;
        transform: translateX(-50%);
    }

    /* An open hand across the table runs its rows side by side (Seat.svelte). */
    .top {
        --open-flow: row;
        --open-w: 560px;
    }

    .portrait .top {
        --open-w: 330px;
    }

    .left {
        top: 300px;
        left: 40px;
    }

    .right {
        top: 300px;
        right: 40px;
    }

    .portrait .left,
    .portrait .right {
        top: 150px;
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
        top: calc(var(--middle) - 150px);
        left: 50%;
        transform: translateX(-50%);
    }

    /* Scaled within the transform, after the centring: the separate `scale` property would apply
       after `transform` and scale the centring with it, pulling the trick to the left. */
    .portrait .center {
        top: calc(var(--middle) - 150px * var(--trick-scale));
        transform: translateX(-50%) scale(var(--trick-scale));
        transform-origin: top center;
    }

    /* Centred on the trick area, which is empty while the talon is in the middle. */
    .middle-talon {
        position: absolute;
        z-index: 3;
        top: var(--middle);
        left: 50%;
        transform: translate(-50%, -50%);
    }

    /* Low enough to clear the side seats on a short table. */
    .portrait .middle-talon {
        top: max(var(--middle), 375px);
        transform: translate(-50%, -50%) scale(var(--talon-scale));
    }

    /* Over the top seat, whose hidden hand shows nothing between hands, so the score sheet has room
       for most of a game's hands above my hand. */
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

    /* As wide as the place it left, with a narrower pack's card centred in it. */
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
