<script lang="ts">
    import { getTableSession } from '../model/tableContext.svelte.js'
    import { FLYER_WIDTH } from '../animators/cardFlights.svelte.js'
    import { backLook, tarotBackground } from '../board/cardBacks.js'
    import { coinEdge, coinSlots, coinSpots } from '../board/coins.js'
    import BackPicture from './BackPicture.svelte'
    import CardDrawing from './CardDrawing.svelte'
    import PileCount from './PileCount.svelte'

    // Cards on their way between the hand, the piles and the board, over everything on the table:
    // each drawn at the shape it has come to (animators/cardFlights), from a tarot card's to a
    // square tile's or back, its coins standing as the board's do once it lies on the table.
    const session = getTableSession()
    const flights = session.cardFlights
    const backs = $derived(backLook(session.faces))
    // The piles' counts over the cards being shuffled, which cover their own.
    const counts = $derived.by(() => {
        const piles = session.handMotion.piles
        if (!piles) return []
        const [deck, discard] = [flights.drawPileSpot()?.(), flights.discardPileSpot()?.()]
        // Nothing counts an empty place while its cards are in the air.
        return [
            ...(deck ? [{ key: 'deck', spot: deck, count: piles.deck }] : []),
            ...(discard ? [{ key: 'discard', spot: discard, count: piles.discard }] : [])
        ].filter(({ count }) => piles.whole || count > 0)
    })
</script>

<div class="flights" aria-hidden="true">
    {#each flights.flying as flight, index (flight.key)}
        {@const { width, height, turn, tilt } = flight.shape}
        {@const lying = Math.abs(Math.sin((turn * Math.PI) / 180))}
        <!-- Clipped to past the board's edge while the board draws the rest of it. -->
        <div class="clip">
            <div
                class="flyer"
                class:packed={flight.packed}
                style:width="{FLYER_WIDTH}px"
                style:--over={flights.flying.length - index}
                {@attach flights.flyer(flight.key)}
            >
                {#if !flight.faceDown && !flight.unfaced}<svg
                        viewBox="{-width / 2} {-height / 2} {width} {height}"
                        style:border-radius="6% / {(6 * width) / height}%"
                    >
                        <CardDrawing
                            cardId={flight.cardId}
                            {width}
                            {height}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                            coins={coinSpots(
                                { width, height },
                                coinSlots(flight.cardId, flight.place).length,
                                coinEdge(tilt) * lying,
                                true
                            )}
                            table={{ turn, tilt }}
                            place={flight.place}
                        />
                    </svg>{/if}
                {#if flight.turnsOver || flight.faceDown}
                    <div
                        class="back"
                        style:background={backs === 'tarot' ? tarotBackground() : undefined}
                    >
                        {#if backs !== 'tarot'}<BackPicture look={backs} />{/if}
                    </div>
                {/if}
            </div>
        </div>
    {/each}
    {#each counts as { key, spot, count } (key)}
        <span
            class="pile-count"
            style:left="{spot.x + spot.width * (72 / 140)}px"
            style:top="{spot.y - spot.height / 2 - spot.width * (2 / 140)}px"
        >
            <PileCount {count} />
        </span>
    {/each}
</div>

<style>
    /* Where the piles' own counts stand (Hand). */
    .pile-count {
        position: absolute;
        z-index: 200;
        transform: translate(calc(6px - 100%), -6px);
    }

    .flights {
        position: fixed;
        inset: 0;
        z-index: 60;
        pointer-events: none;
        overflow: hidden;
    }

    .clip {
        position: absolute;
        inset: 0;
    }

    .flyer {
        position: absolute;
        top: 0;
        left: 0;
        /* Until it flies: some never do, their card brought by the board's own flight. */
        opacity: 0;
        transform-origin: 50% 50%;
        will-change: transform;
    }

    /* As a card in hand is drawn (HandCard), its shadow a box shadow round its own corners. */
    .flyer > svg {
        display: block;
        width: 100%;
        height: 100%;
        overflow: visible;
        box-shadow: 0 10px 18px -4px rgb(0 0 0 / 0.55);
    }

    /* Many lie on each other, whose shadows would add up. */
    .flyer.packed > svg {
        box-shadow: 0 1px 3px rgb(0 0 0 / 0.4);
    }

    /* Its box as the lifted card's, whose place it takes. */
    .back {
        position: absolute;
        inset: 0;
        overflow: hidden;
        border-radius: 6% / 3.5%;
        visibility: hidden;
    }

    /* Off the pile the top card goes first, over the rest; in the hand each lies over the one
       before. They change over as each turns, edge on. */
    .flyer:global(.face-down) {
        z-index: var(--over);
    }

    .flyer:global(.face-down) .back {
        visibility: visible;
    }

    .flyer > svg :global(image) {
        image-rendering: smooth;
    }
</style>
